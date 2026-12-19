const express = require('express');
const rateLimit = require('express-rate-limit');
const { createRateLimitStore } = require('../utils/rateLimitStore');
const {
  login,
  hrLogin,
  employeeLogin,
  registerEmployee,
  forgotPassword,
  verifyResetOtp,
  resetPassword,
  getMe,
  logout,
  changePassword,
  getDevAdminDemoCredentials,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const {
  loginValidator,
  employeeRegisterValidator,
  changePasswordValidator,
  forgotPasswordValidator,
  verifyResetOtpValidator,
  resetPasswordValidator,
} = require('../validators/authValidators');

const router = express.Router();

// Rate limiter for authentication endpoints to protect against brute-force attempts
const authLimiter = rateLimit({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 1000 : Number(process.env.AUTH_RATE_LIMIT_MAX) || 30,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore({ prefix: 'rl:auth:' }),
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

// Outer DoS shield for login endpoints; exact progressive lockout (5 fails / 10m -> 5m -> 15m -> 30m)
// is persisted in MongoDB by utils/loginRateLimit.js.
const loginOuterLimiter = rateLimit({
  windowMs: Number(process.env.AUTH_RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'test' ? 2000 : Number(process.env.LOGIN_OUTER_RATE_LIMIT_MAX) || 120,
  standardHeaders: true,
  legacyHeaders: false,
  store: createRateLimitStore({ prefix: 'rl:login:' }),
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

router.post('/login', loginOuterLimiter, loginValidator, validateRequest, login);
router.post('/hr/login', loginOuterLimiter, loginValidator, validateRequest, hrLogin);
router.post('/employee/login', loginOuterLimiter, loginValidator, validateRequest, employeeLogin);
router.post(
  '/employee/register',
  authLimiter,
  employeeRegisterValidator,
  validateRequest,
  registerEmployee
);
router.post(
  '/forgot-password',
  authLimiter,
  forgotPasswordValidator,
  validateRequest,
  forgotPassword
);
router.post(
  '/verify-reset-otp',
  authLimiter,
  verifyResetOtpValidator,
  validateRequest,
  verifyResetOtp
);
router.post(
  '/reset-password',
  authLimiter,
  resetPasswordValidator,
  validateRequest,
  resetPassword
);
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);
router.put('/change-password', protect, changePasswordValidator, validateRequest, changePassword);

// Mounted ONLY in local development (never registered in production or test)
if (process.env.NODE_ENV === 'development') {
  router.get('/dev-admin-demo', getDevAdminDemoCredentials);
}

module.exports = router;
