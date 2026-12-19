const express = require('express');
const {
  listEmployeeSalaries,
  getEmployeeSalary,
  upsertEmployeeSalary,
  generatePayroll,
  listPayrollRecords,
  updatePayrollStatus,
  getPayrollReports,
  exportPayrollCsv,
  getMySalaryAndPayrolls,
  downloadPayslipPdf,
} = require('../controllers/payrollController');
const { protect, authorize } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { mongoIdParam } = require('../validators/employeeValidators');
const {
  upsertSalaryValidator,
  generatePayrollValidator,
  updatePayrollStatusValidator,
} = require('../validators/payrollValidators');

const router = express.Router();

router.use(protect);

// Employee self-service routes (strictly scoped to req.user / req.employee)
router.get('/my', getMySalaryAndPayrolls);
router.get('/records/:id/payslip', mongoIdParam('id'), validateRequest, downloadPayslipPdf);

// HR / Admin-only routes
router.get('/salaries', authorize('admin'), listEmployeeSalaries);
router.get(
  '/salaries/:employeeId',
  authorize('admin'),
  mongoIdParam('employeeId'),
  validateRequest,
  getEmployeeSalary
);
router.put(
  '/salaries/:employeeId',
  authorize('admin'),
  mongoIdParam('employeeId'),
  upsertSalaryValidator,
  validateRequest,
  upsertEmployeeSalary
);

router.get('/records', authorize('admin'), listPayrollRecords);
router.post('/generate', authorize('admin'), generatePayrollValidator, validateRequest, generatePayroll);
router.patch(
  '/records/:id/status',
  authorize('admin'),
  mongoIdParam('id'),
  updatePayrollStatusValidator,
  validateRequest,
  updatePayrollStatus
);

router.get('/reports', authorize('admin'), getPayrollReports);
router.get('/reports/export', authorize('admin'), exportPayrollCsv);

module.exports = router;
