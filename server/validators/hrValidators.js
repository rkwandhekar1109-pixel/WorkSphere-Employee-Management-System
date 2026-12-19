const { body, param } = require('express-validator');

const createDepartmentValidator = [
  body('name')
    .trim()
    .notEmpty()
    .withMessage('Department name is required.')
    .isLength({ max: 80 })
    .withMessage('Department name cannot exceed 80 characters.'),
  body('code')
    .optional()
    .trim()
    .isLength({ max: 12 })
    .withMessage('Department code cannot exceed 12 characters.'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 400 })
    .withMessage('Description cannot exceed 400 characters.'),
];

const updateDepartmentValidator = [
  param('id').isMongoId().withMessage('Invalid department ID format.'),
  body('name')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('Department name cannot be empty.')
    .isLength({ max: 80 })
    .withMessage('Department name cannot exceed 80 characters.'),
  body('code')
    .optional()
    .trim()
    .isLength({ max: 12 })
    .withMessage('Department code cannot exceed 12 characters.'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 400 })
    .withMessage('Description cannot exceed 400 characters.'),
];

const createAttendanceValidator = [
  body('employee')
    .notEmpty()
    .withMessage('Employee is required.')
    .isMongoId()
    .withMessage('Please select a valid employee.'),
  body('date')
    .notEmpty()
    .withMessage('Date is required.')
    .isISO8601()
    .withMessage('Please provide a valid date.'),
  body('status')
    .isIn(['Present', 'Absent', 'Half Day'])
    .withMessage('Status must be Present, Absent, or Half Day.'),
  body('checkInTime').optional().trim().isLength({ max: 10 }).withMessage('Invalid check-in time.'),
  body('checkOutTime').optional().trim().isLength({ max: 10 }).withMessage('Invalid check-out time.'),
  body('notes').optional().trim().isLength({ max: 300 }).withMessage('Notes cannot exceed 300 characters.'),
];

const updateAttendanceValidator = [
  param('id').isMongoId().withMessage('Invalid attendance ID format.'),
  body('status')
    .optional()
    .isIn(['Present', 'Absent', 'Half Day'])
    .withMessage('Status must be Present, Absent, or Half Day.'),
  body('checkInTime').optional().trim().isLength({ max: 10 }).withMessage('Invalid check-in time.'),
  body('checkOutTime').optional().trim().isLength({ max: 10 }).withMessage('Invalid check-out time.'),
  body('notes').optional().trim().isLength({ max: 300 }).withMessage('Notes cannot exceed 300 characters.'),
];

const createLeaveValidator = [
  body('leaveType')
    .isIn(['Sick', 'Casual', 'Annual', 'Emergency', 'Unpaid'])
    .withMessage('Please select a valid leave type.'),
  body('startDate')
    .notEmpty()
    .withMessage('Start date is required.')
    .isISO8601()
    .withMessage('Start date must be a valid date.'),
  body('endDate')
    .notEmpty()
    .withMessage('End date is required.')
    .isISO8601()
    .withMessage('End date must be a valid date.'),
  body('reason')
    .trim()
    .notEmpty()
    .withMessage('Reason is required.')
    .isLength({ min: 5, max: 600 })
    .withMessage('Reason must be between 5 and 600 characters.'),
];

const reviewLeaveValidator = [
  param('id').isMongoId().withMessage('Invalid leave request ID format.'),
  body('status')
    .isIn(['Approved', 'Rejected'])
    .withMessage('Decision status must be Approved or Rejected.'),
  body('reviewComment')
    .optional()
    .trim()
    .isLength({ max: 400 })
    .withMessage('Review comment cannot exceed 400 characters.'),
];

module.exports = {
  createDepartmentValidator,
  updateDepartmentValidator,
  createAttendanceValidator,
  updateAttendanceValidator,
  createLeaveValidator,
  reviewLeaveValidator,
};
