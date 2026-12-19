const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Normalizes a date string (YYYY-MM-DD or ISO) to UTC midnight Date.
 * Ensures consistent duplicate detection and range queries across timezones.
 */
const normalizeToUTCDate = (value) => {
  if (!value) return null;

  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const [year, month, day] = value.trim().split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day
    ) {
      return null;
    }
    return date;
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Date(Date.UTC(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate(), 0, 0, 0, 0));
};

/**
 * Formats a Date as YYYY-MM-DD in UTC.
 */
const formatDateKey = (date) => {
  const d = new Date(date);
  return d.toISOString().slice(0, 10);
};

/**
 * Returns the calendar date string (YYYY-MM-DD) for a timestamp in Asia/Kolkata (IST).
 */
const getISTDateKey = (value = new Date()) => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value));

  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
};

/**
 * Converts an instant (defaults to server now) to a UTC-midnight Date representing
 * its working day in Asia/Kolkata (IST). Compatible with existing unique { employee, date } index.
 */
const getISTWorkingDate = (value = new Date()) => {
  return normalizeToUTCDate(getISTDateKey(value));
};

/**
 * Formats a Date timestamp as 24-hour HH:mm in Asia/Kolkata (IST).
 */
const formatISTTime = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
};

/**
 * Parses an "HH:mm" string into minutes since midnight, or null if invalid.
 */
const parseHHMMMinutes = (hhmm) => {
  if (!hhmm || typeof hhmm !== 'string') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
};

/**
 * Computes authoritative durations (in seconds) for an attendance record.
 * - Live / completed self-service sessions (`checkInAt` present): uses UTC timestamps
 *   (and `now` for active Working / On Break sessions) minus all break intervals.
 * - Manual HR records without `checkInAt` (unless `options.isHoliday` is true):
 *   if both `checkInTime` and `checkOutTime` are recorded (and not `Absent`), computes `out - in`.
 * - Otherwise returns `hasWorkingHours: false` and `0` seconds (never fabricates hours).
 */
const computeAttendanceMetrics = (record, now = new Date(), options = {}) => {
  const { isHoliday = false } = options;

  if (!record) {
    return {
      totalDurationSeconds: 0,
      totalBreakSeconds: 0,
      netWorkingSeconds: 0,
      currentBreakSeconds: 0,
      hasWorkingHours: false,
    };
  }

  if (!record.checkInAt) {
    // Never fabricate or show manual hours on a holiday without an actual check-in session
    if (isHoliday || record.status === 'Absent') {
      return {
        totalDurationSeconds: 0,
        totalBreakSeconds: 0,
        netWorkingSeconds: 0,
        currentBreakSeconds: 0,
        hasWorkingHours: false,
      };
    }

    const inMin = parseHHMMMinutes(record.checkInTime);
    const outMin = parseHHMMMinutes(record.checkOutTime);
    if (inMin !== null && outMin !== null && outMin >= inMin) {
      const spanSec = (outMin - inMin) * 60;
      let breakSec = 0;
      if (Array.isArray(record.breaks) && record.breaks.length > 0) {
        for (const brk of record.breaks) {
          if (typeof brk.durationSeconds === 'number' && brk.durationSeconds >= 0) {
            breakSec += brk.durationSeconds;
          } else if (brk.startTime && brk.endTime) {
            breakSec += Math.max(
              0,
              Math.round((new Date(brk.endTime).getTime() - new Date(brk.startTime).getTime()) / 1000)
            );
          }
        }
      } else {
        breakSec = record.totalBreakSeconds || 0;
      }
      return {
        totalDurationSeconds: spanSec,
        totalBreakSeconds: breakSec,
        netWorkingSeconds: Math.max(0, spanSec - breakSec),
        currentBreakSeconds: 0,
        hasWorkingHours: true,
      };
    }

    return {
      totalDurationSeconds: 0,
      totalBreakSeconds: 0,
      netWorkingSeconds: 0,
      currentBreakSeconds: 0,
      hasWorkingHours: false,
    };
  }

  const checkInMs = new Date(record.checkInAt).getTime();
  const endRefMs =
    record.sessionState === 'Completed' && record.checkOutAt
      ? new Date(record.checkOutAt).getTime()
      : new Date(now).getTime();

  const totalDurationSeconds = Math.max(0, Math.round((endRefMs - checkInMs) / 1000));

  let totalBreakSeconds = 0;
  let currentBreakSeconds = 0;

  for (const brk of record.breaks || []) {
    const startMs = new Date(brk.startTime).getTime();
    if (brk.endTime) {
      const endMs = new Date(brk.endTime).getTime();
      const dur =
        typeof brk.durationSeconds === 'number' && brk.durationSeconds >= 0
          ? brk.durationSeconds
          : Math.max(0, Math.round((endMs - startMs) / 1000));
      totalBreakSeconds += dur;
    } else if (record.sessionState !== 'Completed') {
      const liveDur = Math.max(0, Math.round((endRefMs - startMs) / 1000));
      currentBreakSeconds = liveDur;
      totalBreakSeconds += liveDur;
    }
  }

  const netWorkingSeconds = Math.max(0, totalDurationSeconds - totalBreakSeconds);

  return {
    totalDurationSeconds,
    totalBreakSeconds,
    netWorkingSeconds,
    currentBreakSeconds,
    hasWorkingHours: true,
  };
};

/**
 * Computes inclusive calendar day count between two normalized UTC dates.
 */
const countInclusiveDays = (startDate, endDate) => {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.floor((endDate.getTime() - startDate.getTime()) / msPerDay) + 1;
};

/**
 * Escapes special regex characters to prevent ReDoS/injection in search queries.
 */
const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

module.exports = {
  IST_TIMEZONE,
  normalizeToUTCDate,
  formatDateKey,
  getISTDateKey,
  getISTWorkingDate,
  formatISTTime,
  computeAttendanceMetrics,
  countInclusiveDays,
  escapeRegex,
};
