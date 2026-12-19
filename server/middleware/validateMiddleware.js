const { validationResult } = require('express-validator');
const ApiError = require('../utils/ApiError');

/**
 * Evaluates express-validator rules and returns a structured 400 error on failure.
 */
const validateRequest = (req, _res, next) => {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const formattedErrors = result.array().map((err) => ({
      field: err.path || err.param,
      message: err.msg,
    }));
    return next(new ApiError(400, formattedErrors[0].message, formattedErrors));
  }
  return next();
};

module.exports = validateRequest;
