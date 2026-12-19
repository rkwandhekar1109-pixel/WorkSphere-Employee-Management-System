const express = require('express');
const {
  getInvitations,
  createInvitation,
  revokeInvitation,
  deleteInvitation,
} = require('../controllers/inviteController');
const { protect, authorize } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { createInviteValidator, inviteIdValidator } = require('../validators/inviteValidators');

const router = express.Router();

// Strictly HR / Admin only — never expose whitelist publicly or to employees
router.use(protect, authorize('admin'));

router.get('/', getInvitations);
router.post('/', createInviteValidator, validateRequest, createInvitation);
router.patch('/:id/revoke', inviteIdValidator, validateRequest, revokeInvitation);
router.delete('/:id', inviteIdValidator, validateRequest, deleteInvitation);

module.exports = router;
