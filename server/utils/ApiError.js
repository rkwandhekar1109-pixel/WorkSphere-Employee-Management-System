class ApiError extends Error {
  constructor(statusCode, message, errors = null, extra = null) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.extra = extra;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = ApiError;
