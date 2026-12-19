const express = require('express');
const { getAdminDashboard, getEmployeeDashboard } = require('../controllers/dashboardController');
const { getLiveMonitoring, exportLiveMonitoringCsv } = require('../controllers/hrMonitoringController');
const { protect, authorize } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect);

router.get('/admin', authorize('admin'), getAdminDashboard);
router.get('/admin/live-monitoring', authorize('admin'), getLiveMonitoring);
router.get('/admin/live-monitoring/export', authorize('admin'), exportLiveMonitoringCsv);
router.get('/employee', getEmployeeDashboard);

module.exports = router;
