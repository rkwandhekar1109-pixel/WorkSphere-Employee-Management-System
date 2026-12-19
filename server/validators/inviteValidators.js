const { body, param } = require('express-validator');

const createInviteValidator = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email address is required.')
    .isEmail()
    .withMessage('Please provide a valid email address.')
    .toLowerCase(),
  body('invitedName')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 120 })
    .withMessage('Name cannot exceed 120 characters.'),
  body('department')
    .optional({ values: 'falsy' })
    .isMongoId()
    .withMessage('Please select a valid department.'),
  body('designation')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 100 })
    .withMessage('Designation cannot exceed 100 characters.'),
  body('notes')
    .optional({ values: 'falsy' })
    .trim()
    .isLength({ max: 300 })
    .withMessage('Notes cannot exceed 300 characters.'),
];

const inviteIdValidator = [param('id').isMongoId().withMessage('Invalid invitation ID format.')];

module.exports = { createInviteValidator, inviteIdValidator };
