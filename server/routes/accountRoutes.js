const express = require('express');
const {
  listEmployeeAccounts,
  toggleAccountStatus,
  adminResetEmployeePassword,
  getDemoAdminStatus,
  createDemoAdmin,
  deleteDemoAdmin,
} = require('../controllers/accountController');
const { protect, authorize } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { mongoIdParam } = require('../validators/employeeValidators');
const { createDemoAdminValidator } = require('../validators/authValidators');

const router = express.Router();

// Strictly Admin/HR only
router.use(protect, authorize('admin'));

router.get('/demo-admin', getDemoAdminStatus);
router.post('/demo-admin', createDemoAdminValidator, validateRequest, createDemoAdmin);
router.delete('/demo-admin', deleteDemoAdmin);

router.get('/', listEmployeeAccounts);
router.patch('/:userId/status', mongoIdParam('userId'), validateRequest, toggleAccountStatus);
router.post('/:userId/reset-password', mongoIdParam('userId'), validateRequest, adminResetEmployeePassword);

module.exports = router;
