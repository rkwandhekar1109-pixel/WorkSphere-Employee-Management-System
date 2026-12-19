const express = require('express');
const {
  getLeaveRequests,
  getLeaveById,
  createLeaveRequest,
  reviewLeaveRequest,
  deleteLeaveRequest,
} = require('../controllers/leaveController');
const { protect, authorize } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { mongoIdParam } = require('../validators/employeeValidators');
const { createLeaveValidator, reviewLeaveValidator } = require('../validators/hrValidators');

const router = express.Router();

router.use(protect);

router.get('/', getLeaveRequests);
router.post('/', createLeaveValidator, validateRequest, createLeaveRequest);
router.get('/:id', mongoIdParam('id'), validateRequest, getLeaveById);
router.patch('/:id/review', authorize('admin'), reviewLeaveValidator, validateRequest, reviewLeaveRequest);
router.delete('/:id', mongoIdParam('id'), validateRequest, deleteLeaveRequest);

module.exports = router;
