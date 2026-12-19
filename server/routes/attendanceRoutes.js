const express = require('express');
const {
  getTodayAttendance,
  checkIn,
  startBreak,
  resumeWork,
  checkOut,
  getAttendance,
  getMyAttendance,
  getAttendanceById,
  markAttendance,
  updateAttendance,
  deleteAttendance,
} = require('../controllers/attendanceController');
const {
  getAttendanceSummary,
  getAttendanceCalendar,
} = require('../controllers/attendanceCalendarController');
const { protect, authorize } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const { mongoIdParam } = require('../validators/employeeValidators');
const { createAttendanceValidator, updateAttendanceValidator } = require('../validators/hrValidators');

const router = express.Router();

router.use(protect);

// Employee self-service live attendance workflow (identity always derived from JWT)
router.get('/today', getTodayAttendance);
router.post('/check-in', checkIn);
router.post('/break', startBreak);
router.post('/resume', resumeWork);
router.post('/check-out', checkOut);

// History, Calendar, Summaries & Admin management
router.get('/summary', getAttendanceSummary);
router.get('/calendar', getAttendanceCalendar);
router.get('/my', getMyAttendance);
router.get('/', getAttendance);
router.get('/:id', mongoIdParam('id'), validateRequest, getAttendanceById);
router.post('/', authorize('admin'), createAttendanceValidator, validateRequest, markAttendance);
router.put('/:id', authorize('admin'), updateAttendanceValidator, validateRequest, updateAttendance);
router.delete('/:id', authorize('admin'), mongoIdParam('id'), validateRequest, deleteAttendance);

module.exports = router;
