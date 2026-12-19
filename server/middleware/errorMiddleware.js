const ApiError = require('../utils/ApiError');

const redactSensitiveText = (value) =>
  String(value || '')
    .replace(/mongodb(?:\+srv)?:\/\/[^/\s"'<>]+/gi, 'mongodb://[REDACTED]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]')
    .replace(
      /((?:password|passwd|pwd|token|secret|api[_-]?key|authorization|access[_-]?token|refresh[_-]?token)\s*[:=]\s*)(["']?)[^\s"',;)}]+/gi,
      '$1[REDACTED]'
    );

const logServerError = (err) => {
  const details = {
    name: redactSensitiveText(err.name || 'Error'),
    message: redactSensitiveText(err.message || 'Internal server error'),
  };

  if (err.stack) {
    details.stack = redactSensitiveText(err.stack);
  }

  console.error('[ERROR]', details);
};

/**
 * Handles requests to unknown routes.
 */
const notFound = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

/**
 * Centralized error handler producing consistent JSON error responses.
 */
const errorHandler = (err, _req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let errors = err.errors || null;

  // Invalid MongoDB ObjectId
  if (err.name === 'CastError') {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
  }

  // Mongoose duplicate key error
  if (err.code === 11000) {
    statusCode = 409;
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    if (fields.includes('employee') && fields.includes('date')) {
      message = 'Attendance has already been recorded for this employee on the selected date.';
    } else if (fields.includes('mobile')) {
      message = 'An account with this mobile number already exists.';
    } else if (fields.includes('email')) {
      message = 'A record with this email address already exists.';
    } else if (fields.length > 0) {
      const formatted = fields.map((f) => (f === 'employeeId' ? 'Employee ID' : f)).join(', ');
      message = `A record with this ${formatted} already exists.`;
    } else {
      message = 'Duplicate record detected.';
    }
  }

  // Mongoose validation error
  if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed.';
    errors = Object.values(err.errors).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  }

  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token.';
  }

  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Your session has expired. Please log in again.';
  }

  // Malformed JSON payload
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON payload.';
  }

  const isProductionServerError = process.env.NODE_ENV === 'production' && statusCode >= 500;

  if (process.env.NODE_ENV !== 'test' && statusCode >= 500) {
    logServerError(err);
  }

  if (isProductionServerError) {
    message = 'Internal server error';
    errors = null;
  }

  const response = {
    success: false,
    message,
  };

  if (errors) {
    response.errors = errors;
  }

  if (!isProductionServerError && err.extra && typeof err.extra === 'object') {
    Object.assign(response, err.extra);
  }

  if (!isProductionServerError && err.retryAfterSeconds) {
    res.set('Retry-After', String(err.retryAfterSeconds));
  }

  return res.status(statusCode).json(response);
};

module.exports = { notFound, errorHandler };
