const express = require('express');
const {
  getDepartments,
  getDepartmentById,
  getDepartmentEmployees,
  createDepartment,
  updateDepartment,
  deleteDepartment,
} = require('../controllers/departmentController');
const { protect, authorize } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { mongoIdParam } = require('../validators/employeeValidators');
const { createDepartmentValidator, updateDepartmentValidator } = require('../validators/hrValidators');

const router = express.Router();

router.use(protect);

router.get('/', getDepartments);
router.get('/:id', authorize('admin'), mongoIdParam('id'), validateRequest, getDepartmentById);
router.get(
  '/:id/employees',
  authorize('admin'),
  mongoIdParam('id'),
  validateRequest,
  getDepartmentEmployees
);
router.post('/', authorize('admin'), createDepartmentValidator, validateRequest, createDepartment);
router.put('/:id', authorize('admin'), updateDepartmentValidator, validateRequest, updateDepartment);
router.delete('/:id', authorize('admin'), mongoIdParam('id'), validateRequest, deleteDepartment);

module.exports = router;
