const express = require('express');
const {
  getOfficeSchedule,
  updateOfficeSchedule,
  getHolidays,
  createHoliday,
  updateHoliday,
  togglePublishHoliday,
  deleteHoliday,
} = require('../controllers/holidayController');
const { protect, authorize } = require('../middleware/authMiddleware');
const validateRequest = require('../middleware/validateMiddleware');
const {
  holidayIdValidator,
  createHolidayValidator,
  updateHolidayValidator,
  updateScheduleValidator,
} = require('../validators/holidayValidators');

const router = express.Router();

router.use(protect);

router.get('/schedule', getOfficeSchedule);
router.put('/schedule', authorize('admin'), updateScheduleValidator, validateRequest, updateOfficeSchedule);

router.get('/', getHolidays);
router.post('/', authorize('admin'), createHolidayValidator, validateRequest, createHoliday);
router.put('/:id', authorize('admin'), updateHolidayValidator, validateRequest, updateHoliday);
router.patch('/:id/publish', authorize('admin'), holidayIdValidator, validateRequest, togglePublishHoliday);
router.delete('/:id', authorize('admin'), holidayIdValidator, validateRequest, deleteHoliday);

module.exports = router;
