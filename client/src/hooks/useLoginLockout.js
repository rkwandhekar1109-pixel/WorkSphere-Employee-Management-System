import { useCallback, useEffect, useState } from 'react';
import { formatISTTime } from '../utils/formatters';

export const formatCountdownMMSS = (totalSeconds = 0) => {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

const readStoredLockout = (storageKey) => {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.lockedUntilMs) return null;
    const remaining = Math.ceil((parsed.lockedUntilMs - Date.now()) / 1000);
    if (remaining <= 0) {
      sessionStorage.removeItem(storageKey);
      return null;
    }
    return { ...parsed, remainingSeconds: remaining };
  } catch {
    return null;
  }
};

/**
 * Manages live MM:SS lockout countdown UI synced to the server's 429 lockout payload.
 * Persists only the display timestamp in sessionStorage so a page refresh keeps the countdown visible.
 * All real rate limiting and lockout enforcement happens on the server (MongoDB).
 */
export const useLoginLockout = (portalKey = 'employee') => {
  const storageKey = `worksphere_lockout_${portalKey}`;
  const [lockout, setLockout] = useState(() => readStoredLockout(storageKey));

  // Tick every second while locked out
  useEffect(() => {
    if (!lockout?.lockedUntilMs) return undefined;

    const timer = setInterval(() => {
      const remaining = Math.ceil((lockout.lockedUntilMs - Date.now()) / 1000);
      if (remaining <= 0) {
        try {
          sessionStorage.removeItem(storageKey);
        } catch {
          // ignore storage errors
        }
        setLockout(null);
      } else {
        setLockout((prev) => (prev ? { ...prev, remainingSeconds: remaining } : null));
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [lockout?.lockedUntilMs, storageKey]);

  const applyServerError = useCallback(
    (err) => {
      const data = err?.response?.data;
      const serverLockout = data?.lockout;
      if (err?.response?.status === 429 && serverLockout?.isLocked) {
        const retrySec = Math.max(1, Number(serverLockout.retryAfterSeconds) || 60);
        const serverMs = serverLockout.lockedUntil
          ? new Date(serverLockout.lockedUntil).getTime()
          : Date.now() + retrySec * 1000;
        // Anchor local countdown to retryAfterSeconds so client clock skew cannot break MM:SS display
        const lockedUntilMs = Date.now() + retrySec * 1000;
        const unlocksAtIST =
          serverLockout.unlocksAtIST || `${formatISTTime(serverMs, true)} IST`;
        const nextState = {
          lockedUntilMs,
          remainingSeconds: retrySec,
          unlocksAtIST,
          lockoutMinutes: serverLockout.lockoutMinutes || 5,
          lockoutLevel: serverLockout.lockoutLevel || 1,
        };
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(nextState));
        } catch {
          // ignore storage errors
        }
        setLockout(nextState);
        return { isLocked: true, remainingFormatted: formatCountdownMMSS(retrySec) };
      }
      return {
        isLocked: false,
        attemptsRemaining:
          typeof data?.attemptsRemaining === 'number' ? data.attemptsRemaining : null,
      };
    },
    [storageKey]
  );

  const clearLockout = useCallback(() => {
    try {
      sessionStorage.removeItem(storageKey);
    } catch {
      // ignore storage errors
    }
    setLockout(null);
  }, [storageKey]);

  const isLocked = Boolean(lockout && lockout.remainingSeconds > 0);
  const remainingFormatted = isLocked ? formatCountdownMMSS(lockout.remainingSeconds) : '00:00';
  const lockoutMessage = isLocked
    ? `Too many failed attempts. Please try again in ${remainingFormatted}.`
    : '';

  return {
    isLocked,
    lockout,
    remainingFormatted,
    lockoutMessage,
    applyServerError,
    clearLockout,
  };
};
