/**
 * Formats an ISO date string into a readable date (e.g. "Dec 19, 2026").
 */
export const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
};

/**
 * Formats a timestamp into a short relative or date-time label.
 */
export const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Converts a Date or ISO string into YYYY-MM-DD for HTML date inputs.
 */
export const toInputDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

/**
 * Returns today's date in YYYY-MM-DD format (UTC).
 */
export const getTodayInputDate = () => new Date().toISOString().slice(0, 10);

/**
 * Extracts a clean user-facing error message from an Axios error.
 */
export const getErrorMessage = (error, fallback = 'Something went wrong. Please try again.') => {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.message === 'Network Error') {
    return 'Unable to reach the server. Please make sure the backend is running.';
  }
  if (error?.response?.status >= 500 && !error?.response?.data) {
    return 'Server is currently unreachable or returned an internal error. Please ensure the backend server is running.';
  }
  return error?.message || fallback;
};

/**
 * Generates up to 2 uppercase initials from a full name.
 */
export const getInitials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'WS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
};

export const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Formats a timestamp in Asia/Kolkata (IST) as e.g. "09:32:15 AM" or "09:32 AM".
 */
export const formatISTTime = (value, includeSeconds = false) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-IN', {
    timeZone: IST_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: true,
  });
};

/**
 * Formats a YYYY-MM-DD or Date into a readable IST date label.
 */
export const formatISTDateLabel = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', {
    timeZone: IST_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

/**
 * Formats a duration in seconds as HH:MM:SS (e.g. "02:15:09").
 */
export const formatDurationHMS = (totalSeconds = 0) => {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
};

/**
 * Formats a duration in seconds concisely (e.g. "7h 45m" or "12m 30s").
 */
export const formatDurationShort = (totalSeconds = 0) => {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
};

/**
 * Formats a YYYY-MM-DD key or ISO date as Indian DD-MM-YYYY.
 */
export const formatDDMMYYYY = (value) => {
  if (!value) return '—';
  const str = typeof value === 'string' ? value.slice(0, 10) : new Date(value).toISOString().slice(0, 10);
  const parts = str.split('-');
  if (parts.length !== 3) return str;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
};

/**
 * Formats minutes concisely (e.g. 90 -> "1h 30m").
 */
export const formatMinutesShort = (minutes = 0) => {
  const safe = Math.max(0, Math.floor(minutes || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
};
