const express = require('express');
const {
  getEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  deleteEmployee,
  uploadEmployeeAvatar,
  removeEmployeeAvatar,
} = require('../controllers/employeeController');
const { protect, authorize } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { uploadAvatarMiddleware } = require('../utils/avatarUpload');
const {
  mongoIdParam,
  createEmployeeValidator,
  updateEmployeeValidator,
} = require('../validators/employeeValidators');

const router = express.Router();

router.use(protect);

router.get('/', authorize('admin'), getEmployees);
router.post('/', authorize('admin'), createEmployeeValidator, validateRequest, createEmployee);
router.get('/:id', mongoIdParam('id'), validateRequest, getEmployeeById);
router.put('/:id', authorize('admin'), updateEmployeeValidator, validateRequest, updateEmployee);
router.delete('/:id', authorize('admin'), mongoIdParam('id'), validateRequest, deleteEmployee);
router.post(
  '/:id/avatar',
  authorize('admin'),
  mongoIdParam('id'),
  validateRequest,
  uploadAvatarMiddleware,
  uploadEmployeeAvatar
);
router.delete(
  '/:id/avatar',
  authorize('admin'),
  mongoIdParam('id'),
  validateRequest,
  removeEmployeeAvatar
);

module.exports = router;
