const { body } = require('express-validator');

const upsertSalaryValidator = [
  body('basicSalary')
    .isFloat({ min: 0 })
    .withMessage('Basic salary must be a non-negative number.'),
  body('hra')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('HRA must be a non-negative number.'),
  body('otherAllowances')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Other allowances must be a non-negative number.'),
  body('bonus')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Bonus must be a non-negative number.'),
  body('deductions')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Deductions must be a non-negative number.'),
  body('effectiveDate')
    .notEmpty()
    .withMessage('Effective date is required.')
    .isISO8601()
    .withMessage('Effective date must be a valid date.'),
  body('remarks')
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage('Remarks cannot exceed 300 characters.'),
];

const generatePayrollValidator = [
  body('month')
    .isInt({ min: 1, max: 12 })
    .withMessage('Month must be between 1 and 12.'),
  body('year')
    .isInt({ min: 2000, max: 2100 })
    .withMessage('Year must be between 2000 and 2100.'),
  body('mode')
    .optional()
    .isIn(['single', 'all'])
    .withMessage('Mode must be single or all.'),
  body('employeeId')
    .if((_val, { req }) => req.body.mode !== 'all')
    .notEmpty()
    .withMessage('Employee ID is required for single-employee payroll generation.')
    .isMongoId()
    .withMessage('Invalid employee ID.'),
  body('remarks')
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage('Remarks cannot exceed 300 characters.'),
];

const updatePayrollStatusValidator = [
  body('status')
    .isIn(['Pending', 'Processed', 'Paid'])
    .withMessage('Status must be Pending, Processed, or Paid.'),
  body('paymentDate')
    .optional({ nullable: true, checkFalsy: true })
    .isISO8601()
    .withMessage('Payment date must be a valid date.'),
  body('paymentReference')
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage('Payment reference cannot exceed 100 characters.'),
  body('remarks')
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage('Remarks cannot exceed 300 characters.'),
];

module.exports = {
  upsertSalaryValidator,
  generatePayrollValidator,
  updatePayrollStatusValidator,
};
