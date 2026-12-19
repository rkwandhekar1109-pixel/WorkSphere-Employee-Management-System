const { body, param } = require('express-validator');

const mongoIdParam = (name = 'id') => [
  param(name).isMongoId().withMessage(`Invalid ${name} format.`),
];

const createEmployeeValidator = [
  body('employeeId')
    .trim()
    .notEmpty()
    .withMessage('Employee ID is required.')
    .isLength({ max: 30 })
    .withMessage('Employee ID cannot exceed 30 characters.'),
  body('fullName')
    .trim()
    .notEmpty()
    .withMessage('Full name is required.')
    .isLength({ max: 120 })
    .withMessage('Full name cannot exceed 120 characters.'),
  body('email')
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail(),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Initial password must be at least 8 characters long.'),
  body('phone')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 25 })
    .withMessage('Phone number cannot exceed 25 characters.'),
  body('department')
    .notEmpty()
    .withMessage('Department is required.')
    .isMongoId()
    .withMessage('Please select a valid department.'),
  body('designation')
    .trim()
    .notEmpty()
    .withMessage('Designation is required.')
    .isLength({ max: 100 })
    .withMessage('Designation cannot exceed 100 characters.'),
  body('joiningDate')
    .notEmpty()
    .withMessage('Joining date is required.')
    .isISO8601()
    .withMessage('Joining date must be a valid date.'),
  body('employmentStatus')
    .optional()
    .isIn(['Active', 'Inactive', 'On Leave'])
    .withMessage('Employment status must be Active, Inactive, or On Leave.'),
  body('address').optional().trim().isLength({ max: 300 }).withMessage('Address cannot exceed 300 characters.'),
  body('dateOfBirth')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('Date of birth must be a valid date.'),
  body('emergencyContact')
    .optional()
    .trim()
    .isLength({ max: 120 })
    .withMessage('Emergency contact cannot exceed 120 characters.'),
  body('bio').optional().trim().isLength({ max: 500 }).withMessage('Bio cannot exceed 500 characters.'),
];

const updateEmployeeValidator = [
  param('id').isMongoId().withMessage('Invalid employee ID format.'),
  body('employeeId')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Employee ID cannot be empty.')
    .isLength({ max: 30 })
    .withMessage('Employee ID cannot exceed 30 characters.'),
  body('fullName')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Full name cannot be empty.')
    .isLength({ max: 120 })
    .withMessage('Full name cannot exceed 120 characters.'),
  body('email')
    .optional()
    .trim()
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .normalizeEmail(),
  body('phone')
    .optional()
    .trim()
    .isLength({ max: 25 })
    .withMessage('Phone number cannot exceed 25 characters.'),
  body('department')
    .optional()
    .isMongoId()
    .withMessage('Please select a valid department.'),
  body('designation')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Designation cannot be empty.')
    .isLength({ max: 100 })
    .withMessage('Designation cannot exceed 100 characters.'),
  body('joiningDate')
    .optional()
    .isISO8601()
    .withMessage('Joining date must be a valid date.'),
  body('employmentStatus')
    .optional()
    .isIn(['Active', 'Inactive', 'On Leave'])
    .withMessage('Employment status must be Active, Inactive, or On Leave.'),
  body('address').optional().trim().isLength({ max: 300 }).withMessage('Address cannot exceed 300 characters.'),
  body('dateOfBirth')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('Date of birth must be a valid date.'),
  body('emergencyContact')
    .optional()
    .trim()
    .isLength({ max: 120 })
    .withMessage('Emergency contact cannot exceed 120 characters.'),
  body('bio').optional().trim().isLength({ max: 500 }).withMessage('Bio cannot exceed 500 characters.'),
];

const updateProfileValidator = [
  body('fullName')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Full name cannot be empty.')
    .isLength({ max: 120 })
    .withMessage('Full name cannot exceed 120 characters.'),
  body('phone')
    .optional()
    .trim()
    .isLength({ max: 25 })
    .withMessage('Phone number cannot exceed 25 characters.'),
  body('address')
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage('Address cannot exceed 300 characters.'),
  body('dateOfBirth')
    .optional({ values: 'falsy' })
    .isISO8601()
    .withMessage('Date of birth must be a valid date.'),
  body('emergencyContact')
    .optional()
    .trim()
    .isLength({ max: 120 })
    .withMessage('Emergency contact cannot exceed 120 characters.'),
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Bio cannot exceed 500 characters.'),
];

module.exports = {
  mongoIdParam,
  createEmployeeValidator,
  updateEmployeeValidator,
  updateProfileValidator,
};
