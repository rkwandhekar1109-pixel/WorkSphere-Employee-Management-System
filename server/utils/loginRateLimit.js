const LoginAttempt = require('../models/LoginAttempt');
const ApiError = require('./ApiError');

const MAX_FAILED_ATTEMPTS = 5;
const IP_MAX_FAILED_ATTEMPTS = 20; // Higher ceiling for shared office NAT/Wi-Fi anti-spraying
const ATTEMPT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const LOCKOUT_DURATIONS_MINUTES = [5, 15, 30]; // Progressive: 5m -> 15m -> 30m max
const MAX_LOCKOUT_LEVEL = LOCKOUT_DURATIONS_MINUTES.length; // 3
const RECORD_TTL_MS = 24 * 60 * 60 * 1000; // Auto-clean stale records after 24 hours idle

/**
 * Formats seconds as MM:SS (e.g., 299 -> "04:59").
 */
const formatCountdownMMSS = (totalSeconds) => {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

/**
 * Builds the standardized 12-hour IST unlock label (e.g., "04:02:15 PM IST").
 */
const formatUnlocksAtIST = (date) => {
  const formatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(new Date(date));
  return `${formatted.toUpperCase()} IST`;
};

/**
 * Builds a structured lockout payload & user-facing message.
 */
const buildLockoutPayload = (doc, now = new Date()) => {
  const remainingMs = Math.max(0, new Date(doc.lockedUntil).getTime() - now.getTime());
  const retryAfterSeconds = Math.max(1, Math.ceil(remainingMs / 1000));
  const remainingFormatted = formatCountdownMMSS(retryAfterSeconds);
  const level = Math.min(MAX_LOCKOUT_LEVEL, Math.max(1, doc.lockoutLevel || 1));
  const lockoutMinutes = LOCKOUT_DURATIONS_MINUTES[level - 1];

  return {
    message: `Too many failed attempts. Please try again in ${remainingFormatted}.`,
    retryAfterSeconds,
    lockout: {
      isLocked: true,
      retryAfterSeconds,
      remainingFormatted,
      lockedUntil: new Date(doc.lockedUntil).toISOString(),
      unlocksAtIST: formatUnlocksAtIST(doc.lockedUntil),
      lockoutLevel: level,
      lockoutMinutes,
      maxLockoutMinutes: LOCKOUT_DURATIONS_MINUTES[MAX_LOCKOUT_LEVEL - 1],
    },
  };
};

/**
 * Creates a 429 ApiError carrying Retry-After and structured lockout metadata.
 */
const createLockoutError = (doc, now = new Date()) => {
  const payload = buildLockoutPayload(doc, now);
  const err = new ApiError(429, payload.message);
  err.retryAfterSeconds = payload.retryAfterSeconds;
  err.extra = { lockout: payload.lockout };
  return err;
};

/**
 * Builds the list of tracking keys for a login attempt.
 * - `id:<identifier>` tracks the normalized email or 10-digit mobile across rotating IPs.
 * - `user:<userId>` prevents bypassing lockout by switching between email and mobile.
 * - `ip:<ip>` guards against spraying many accounts from one IP.
 */
const buildTrackingKeys = ({ identifierKey, user = null, ip = '' }) => {
  const entries = [];
  if (identifierKey) {
    entries.push({ key: `id:${identifierKey}`, threshold: MAX_FAILED_ATTEMPTS });
  }
  if (user?._id) {
    entries.push({ key: `user:${user._id.toString()}`, threshold: MAX_FAILED_ATTEMPTS });
  }
  const cleanIp = String(ip || '').trim();
  if (cleanIp) {
    entries.push({ key: `ip:${cleanIp}`, threshold: IP_MAX_FAILED_ATTEMPTS });
  }
  return entries;
};

/**
 * Checks whether any tracking key is currently under an active temporary lockout.
 * Throws 429 with the longest remaining lockout if blocked.
 */
const assertNotLocked = async ({ identifierKey, user = null, ip = '', now = new Date() }) => {
  const keys = buildTrackingKeys({ identifierKey, user, ip }).map((e) => e.key);
  if (keys.length === 0) return;

  const activeLocks = await LoginAttempt.find({
    key: { $in: keys },
    lockedUntil: { $gt: now },
  }).lean();

  if (activeLocks.length === 0) return;

  // Enforce the longest active lockout across identifier/user/IP
  activeLocks.sort((a, b) => new Date(b.lockedUntil).getTime() - new Date(a.lockedUntil).getTime());
  throw createLockoutError(activeLocks[0], now);
};

/**
 * Records a failed login attempt for each tracking key with progressive escalation:
 * 5 failures in 10 min -> 5 min lockout -> 15 min -> 30 min max (never permanent).
 *
 * Returns either `{ isLocked: true, lockoutError }` (when a threshold is reached)
 * or `{ isLocked: false, attemptsRemaining, failedAttempts }`.
 */
const recordFailedAttempt = async ({ identifierKey, user = null, ip = '', now = new Date() }) => {
  const entries = buildTrackingKeys({ identifierKey, user, ip });
  let triggeredDoc = null;
  let minAttemptsRemaining = MAX_FAILED_ATTEMPTS;
  let maxFailedCount = 0;

  for (const { key, threshold } of entries) {
    let doc = await LoginAttempt.findOne({ key });

    if (!doc) {
      doc = new LoginAttempt({
        key,
        failedCount: 0,
        windowStartAt: now,
        lockoutLevel: 0,
        lockedUntil: null,
        expiresAt: new Date(now.getTime() + RECORD_TTL_MS),
      });
    } else if (doc.lockedUntil && new Date(doc.lockedUntil).getTime() <= now.getTime()) {
      // Previous lockout expired: start a fresh counting cycle while preserving escalation level
      // so repeated bursts escalate 5m -> 15m -> 30m (capped)
      doc.lockedUntil = null;
      doc.failedCount = 0;
      doc.windowStartAt = now;
    } else if (!doc.lockedUntil) {
      const windowAge = now.getTime() - new Date(doc.windowStartAt).getTime();
      if (windowAge > ATTEMPT_WINDOW_MS) {
        // 10-minute window expired without a lockout: reset consecutive count
        doc.failedCount = 0;
        doc.windowStartAt = now;
      }
      // If idle for > 24 hours without any lockout, reset escalation level too
      if (doc.lastFailedAt && now.getTime() - new Date(doc.lastFailedAt).getTime() > RECORD_TTL_MS) {
        doc.lockoutLevel = 0;
      }
    }

    // Ignore increments if somehow still actively locked (race safety)
    if (doc.lockedUntil && new Date(doc.lockedUntil).getTime() > now.getTime()) {
      if (!triggeredDoc || new Date(doc.lockedUntil) > new Date(triggeredDoc.lockedUntil)) {
        triggeredDoc = doc;
      }
      continue;
    }

    doc.failedCount += 1;
    doc.lastFailedAt = now;

    if (doc.failedCount >= threshold) {
      const nextLevel = Math.min(MAX_LOCKOUT_LEVEL, (doc.lockoutLevel || 0) + 1);
      const lockoutMinutes = LOCKOUT_DURATIONS_MINUTES[nextLevel - 1];
      doc.lockoutLevel = nextLevel;
      doc.lockedUntil = new Date(now.getTime() + lockoutMinutes * 60 * 1000);
      doc.failedCount = 0;
      doc.windowStartAt = now;
      doc.expiresAt = new Date(doc.lockedUntil.getTime() + RECORD_TTL_MS);
      await doc.save();

      if (!triggeredDoc || new Date(doc.lockedUntil) > new Date(triggeredDoc.lockedUntil)) {
        triggeredDoc = doc;
      }
    } else {
      doc.expiresAt = new Date(now.getTime() + RECORD_TTL_MS);
      await doc.save();

      if (threshold === MAX_FAILED_ATTEMPTS) {
        minAttemptsRemaining = Math.min(minAttemptsRemaining, Math.max(0, threshold - doc.failedCount));
        maxFailedCount = Math.max(maxFailedCount, doc.failedCount);
      }
    }
  }

  if (triggeredDoc) {
    return {
      isLocked: true,
      lockoutError: createLockoutError(triggeredDoc, now),
    };
  }

  return {
    isLocked: false,
    attemptsRemaining: minAttemptsRemaining,
    failedAttempts: maxFailedCount,
  };
};

/**
 * Resets consecutive failed attempts & lockout escalation after a successful login.
 * Clears identifier, linked user email/mobile, and userId keys (leaves User record untouched).
 */
const resetFailedAttempts = async ({ identifierKey, user = null }) => {
  const keys = new Set();
  if (identifierKey) keys.add(`id:${identifierKey}`);
  if (user) {
    keys.add(`user:${user._id.toString()}`);
    if (user.email) keys.add(`id:${user.email.toLowerCase()}`);
    if (user.mobile) keys.add(`id:${user.mobile}`);
  }
  if (keys.size === 0) return;

  await LoginAttempt.deleteMany({ key: { $in: [...keys] } });
};

module.exports = {
  MAX_FAILED_ATTEMPTS,
  IP_MAX_FAILED_ATTEMPTS,
  ATTEMPT_WINDOW_MS,
  LOCKOUT_DURATIONS_MINUTES,
  MAX_LOCKOUT_LEVEL,
  formatCountdownMMSS,
  formatUnlocksAtIST,
  assertNotLocked,
  recordFailedAttempt,
  resetFailedAttempts,
};
