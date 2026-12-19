/**
 * Normalizes an Indian mobile number to its 10-digit form (e.g. "9876543210").
 * Accepts formats like: "9876543210", "+91 98765 43210", "+919876543210", "91-9876543210", "09876543210".
 * Returns null if the input is not a valid Indian mobile number.
 */
const normalizeIndianMobile = (input) => {
  if (input === null || input === undefined) return null;
  const raw = String(input).trim();
  if (!raw) return null;

  // Allow only digits, spaces, dashes, parentheses, and an optional leading '+'
  if (!/^\+?[\d\s\-()]+$/.test(raw)) return null;

  let digits = raw.replace(/\D/g, '');

  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return null;
  }

  return digits;
};

/**
 * Formats a 10-digit Indian mobile number for display (e.g. "+91 98765 43210").
 */
const formatIndianMobile = (normalized) => {
  if (!normalized || !/^\d{10}$/.test(normalized)) return normalized || '';
  return `+91 ${normalized.slice(0, 5)} ${normalized.slice(5)}`;
};

/**
 * Checks whether a login identifier looks like an email address.
 */
const isEmailIdentifier = (value) => {
  if (!value) return false;
  return String(value).trim().includes('@');
};

module.exports = {
  normalizeIndianMobile,
  formatIndianMobile,
  isEmailIdentifier,
};
