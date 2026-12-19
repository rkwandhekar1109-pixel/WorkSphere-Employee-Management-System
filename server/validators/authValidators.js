const { body } = require('express-validator');
const { normalizeIndianMobile, isEmailIdentifier } = require('../utils/phoneUtils');

const identifierRule = body('identifier').custom((value, { req }) => {
  // Backward-compatible: accept either `identifier` or legacy `email`
  const raw = value !== undefined && value !== '' ? value : req.body.email;
  if (!raw || !String(raw).trim()) {
    throw new Error('Please enter your registered email address or mobile number.');
  }
  const trimmed = String(raw).trim();
  if (isEmailIdentifier(trimmed)) {
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) {
      throw new Error('Please enter a valid email address.');
    }
  } else if (!normalizeIndianMobile(trimmed)) {
    throw new Error('Please enter a valid email address or 10-digit Indian mobile number.');
  }
  return true;
});

const loginValidator = [
  identifierRule,
  body('password').notEmpty().withMessage('Password is required.'),
];

const employeeRegisterValidator = [
  body('fullName')
    .trim()
    .notEmpty()
    .withMessage('Full name is required.')
    .isLength({ min: 2, max: 120 })
    .withMessage('Full name must be between 2 and 120 characters.'),
  body('mobile')
    .trim()
    .notEmpty()
    .withMessage('Mobile number is required.')
    .custom((value) => {
      if (!normalizeIndianMobile(value)) {
        throw new Error('Please enter a valid 10-digit Indian mobile number.');
      }
      return true;
    }),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Work email is required.')
    .isEmail()
    .withMessage('Please enter a valid work email address.')
    .toLowerCase(),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long.')
    .matches(/[A-Z]/)
    .withMessage('Password must contain at least one uppercase letter.')
    .matches(/[a-z]/)
    .withMessage('Password must contain at least one lowercase letter.')
    .matches(/\d/)
    .withMessage('Password must contain at least one number.')
    .matches(/[^A-Za-z0-9]/)
    .withMessage('Password must contain at least one special character.'),
  body('confirmPassword')
    .notEmpty()
    .withMessage('Please confirm your password.')
    .custom((value, { req }) => {
      if (value !== req.body.password) {
        throw new Error('Passwords do not match.');
      }
      return true;
    }),
];

const changePasswordValidator = [
  body('currentPassword').notEmpty().withMessage('Current password is required.'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('New password must be at least 8 characters long.')
    .matches(/[A-Za-z]/)
    .withMessage('New password must contain at least one letter.')
    .matches(/\d/)
    .withMessage('New password must contain at least one number.'),
  body('confirmPassword')
    .optional()
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('Passwords do not match.');
      }
      return true;
    }),
];

const forgotPasswordValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Please enter your registered email address.')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .toLowerCase(),
  body('portal')
    .optional()
    .isIn(['hr', 'employee'])
    .withMessage('Invalid portal type.'),
];

const verifyResetOtpValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required.')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .toLowerCase(),
  body('otp')
    .trim()
    .matches(/^\d{6}$/)
    .withMessage('OTP must be a 6-digit number.'),
  body('portal')
    .optional()
    .isIn(['hr', 'employee'])
    .withMessage('Invalid portal type.'),
];

const resetPasswordValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required.')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .toLowerCase(),
  body('resetToken').trim().notEmpty().withMessage('Reset token is required.'),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long.')
    .matches(/[A-Z]/)
    .withMessage('Password must contain at least one uppercase letter.')
    .matches(/[a-z]/)
    .withMessage('Password must contain at least one lowercase letter.')
    .matches(/\d/)
    .withMessage('Password must contain at least one number.')
    .matches(/[^A-Za-z0-9]/)
    .withMessage('Password must contain at least one special character.'),
  body('confirmPassword')
    .notEmpty()
    .withMessage('Please confirm your new password.')
    .custom((value, { req }) => {
      if (value !== req.body.newPassword) {
        throw new Error('Passwords do not match.');
      }
      return true;
    }),
  body('portal')
    .optional()
    .isIn(['hr', 'employee'])
    .withMessage('Invalid portal type.'),
];

const createDemoAdminValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Demo Admin name is required.')
    .isLength({ min: 2, max: 100 })
    .withMessage('Name must be between 2 and 100 characters.'),
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Demo Admin email is required.')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .toLowerCase(),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long.')
    .matches(/[A-Z]/)
    .withMessage('Password must contain at least one uppercase letter.')
    .matches(/[a-z]/)
    .withMessage('Password must contain at least one lowercase letter.')
    .matches(/\d/)
    .withMessage('Password must contain at least one number.')
    .matches(/[^A-Za-z0-9]/)
    .withMessage('Password must contain at least one special character.'),
];

module.exports = {
  loginValidator,
  employeeRegisterValidator,
  changePasswordValidator,
  forgotPasswordValidator,
  verifyResetOtpValidator,
  resetPasswordValidator,
  createDemoAdminValidator,
};
