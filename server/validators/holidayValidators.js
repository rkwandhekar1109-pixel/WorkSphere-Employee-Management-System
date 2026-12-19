const { body, param } = require('express-validator');

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const holidayIdValidator = [param('id').isMongoId().withMessage('Invalid holiday ID format.')];

const createHolidayValidator = [
  body('date')
    .notEmpty()
    .withMessage('Holiday date is required.')
    .isISO8601()
    .withMessage('Please provide a valid date.'),
  body('nameEn')
    .trim()
    .notEmpty()
    .withMessage('English festival/holiday name is required.')
    .isLength({ max: 120 })
    .withMessage('English name cannot exceed 120 characters.'),
  body('nameMr')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 120 })
    .withMessage('Marathi name cannot exceed 120 characters.'),
  body('type')
    .isIn(['Full Day Holiday', 'Half Day Holiday', 'Optional Holiday', 'Special Working Day'])
    .withMessage('Invalid holiday type.'),
  body('category')
    .optional()
    .isIn([
      'National Holiday',
      'Official Public Holiday',
      'Company Holiday',
      'Optional Festival',
      'Special Working Day',
    ])
    .withMessage('Invalid holiday category.'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description cannot exceed 500 characters.'),
  body('isPublished').optional().isBoolean().withMessage('isPublished must be a boolean.'),
  body('isProvisional').optional().isBoolean().withMessage('isProvisional must be a boolean.'),
  body('halfDayOpenTime')
    .optional({ values: 'falsy' })
    .matches(HHMM_REGEX)
    .withMessage('Half-day open time must be in HH:mm format.'),
  body('halfDayCloseTime')
    .optional({ values: 'falsy' })
    .matches(HHMM_REGEX)
    .withMessage('Half-day close time must be in HH:mm format.'),
];

const updateHolidayValidator = [
  param('id').isMongoId().withMessage('Invalid holiday ID format.'),
  body('date').optional().isISO8601().withMessage('Please provide a valid date.'),
  body('nameEn')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('English name cannot be empty.')
    .isLength({ max: 120 })
    .withMessage('English name cannot exceed 120 characters.'),
  body('nameMr')
    .optional()
    .trim()
    .isLength({ max: 120 })
    .withMessage('Marathi name cannot exceed 120 characters.'),
  body('type')
    .optional()
    .isIn(['Full Day Holiday', 'Half Day Holiday', 'Optional Holiday', 'Special Working Day'])
    .withMessage('Invalid holiday type.'),
  body('category')
    .optional()
    .isIn([
      'National Holiday',
      'Official Public Holiday',
      'Company Holiday',
      'Optional Festival',
      'Special Working Day',
    ])
    .withMessage('Invalid holiday category.'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description cannot exceed 500 characters.'),
  body('isPublished').optional().isBoolean().withMessage('isPublished must be a boolean.'),
  body('isProvisional').optional().isBoolean().withMessage('isProvisional must be a boolean.'),
  body('halfDayOpenTime')
    .optional({ values: 'falsy' })
    .matches(HHMM_REGEX)
    .withMessage('Half-day open time must be in HH:mm format.'),
  body('halfDayCloseTime')
    .optional({ values: 'falsy' })
    .matches(HHMM_REGEX)
    .withMessage('Half-day close time must be in HH:mm format.'),
];

const updateScheduleValidator = [
  body('workingDays')
    .optional()
    .isArray({ min: 1 })
    .withMessage('Select at least one working day.')
    .custom((days) => days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6))
    .withMessage('Working days must be integers between 0 and 6.'),
  body('openTime').optional().matches(HHMM_REGEX).withMessage('Open time must be in HH:mm format.'),
  body('closeTime').optional().matches(HHMM_REGEX).withMessage('Close time must be in HH:mm format.'),
  body('halfDayOpenTime')
    .optional()
    .matches(HHMM_REGEX)
    .withMessage('Half-day open time must be in HH:mm format.'),
  body('halfDayCloseTime')
    .optional()
    .matches(HHMM_REGEX)
    .withMessage('Half-day close time must be in HH:mm format.'),
  body('lateGraceMinutes')
    .optional()
    .isInt({ min: 0, max: 180 })
    .withMessage('Late grace minutes must be between 0 and 180.'),
  body('earlyDepartureGraceMinutes')
    .optional()
    .isInt({ min: 0, max: 180 })
    .withMessage('Early departure grace minutes must be between 0 and 180.'),
  body('halfDayThresholdMinutes')
    .optional()
    .isInt({ min: 30, max: 720 })
    .withMessage('Half-day threshold must be between 30 and 720 minutes.'),
  body('fullDayThresholdMinutes')
    .optional()
    .isInt({ min: 60, max: 960 })
    .withMessage('Full-day threshold must be between 60 and 960 minutes.'),
  body('overtimeAfterMinutes')
    .optional()
    .isInt({ min: 60, max: 960 })
    .withMessage('Overtime threshold must be between 60 and 960 minutes.'),
];

module.exports = {
  holidayIdValidator,
  createHolidayValidator,
  updateHolidayValidator,
  updateScheduleValidator,
};
