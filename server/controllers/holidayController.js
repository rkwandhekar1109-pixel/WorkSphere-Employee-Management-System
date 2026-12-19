const Holiday = require('../models/Holiday');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { normalizeToUTCDate, formatDateKey } = require('../utils/dateUtils');
const {
  getOrCreateOfficeSchedule,
  classifyCalendarDay,
  formatDDMMYYYY,
  timeToMinutes,
} = require('../utils/scheduleUtils');

// @desc    Get office schedule & attendance rules
// @route   GET /api/holidays/schedule
// @access  Private
const getOfficeSchedule = asyncHandler(async (_req, res) => {
  const schedule = await getOrCreateOfficeSchedule();
  return sendSuccess(res, 200, 'Office schedule retrieved.', schedule);
});

// @desc    Update office schedule & attendance rules
// @route   PUT /api/holidays/schedule
// @access  Private/Admin
const updateOfficeSchedule = asyncHandler(async (req, res) => {
  const schedule = await getOrCreateOfficeSchedule();

  const {
    workingDays,
    openTime,
    closeTime,
    halfDayOpenTime,
    halfDayCloseTime,
    lateGraceMinutes,
    earlyDepartureGraceMinutes,
    halfDayThresholdMinutes,
    fullDayThresholdMinutes,
    overtimeAfterMinutes,
  } = req.body;

  const nextOpen = openTime ?? schedule.openTime;
  const nextClose = closeTime ?? schedule.closeTime;
  if (timeToMinutes(nextClose) <= timeToMinutes(nextOpen)) {
    throw new ApiError(400, 'Office closing time must be after opening time.');
  }

  const nextHalfOpen = halfDayOpenTime ?? schedule.halfDayOpenTime;
  const nextHalfClose = halfDayCloseTime ?? schedule.halfDayCloseTime;
  if (timeToMinutes(nextHalfClose) <= timeToMinutes(nextHalfOpen)) {
    throw new ApiError(400, 'Half-day closing time must be after opening time.');
  }

  const nextHalfThreshold = halfDayThresholdMinutes ?? schedule.halfDayThresholdMinutes;
  const nextFullThreshold = fullDayThresholdMinutes ?? schedule.fullDayThresholdMinutes;
  if (nextFullThreshold <= nextHalfThreshold) {
    throw new ApiError(400, 'Full-day threshold must be greater than half-day threshold.');
  }

  if (workingDays !== undefined) schedule.workingDays = [...new Set(workingDays)].sort((a, b) => a - b);
  if (openTime !== undefined) schedule.openTime = openTime;
  if (closeTime !== undefined) schedule.closeTime = closeTime;
  if (halfDayOpenTime !== undefined) schedule.halfDayOpenTime = halfDayOpenTime;
  if (halfDayCloseTime !== undefined) schedule.halfDayCloseTime = halfDayCloseTime;
  if (lateGraceMinutes !== undefined) schedule.lateGraceMinutes = Number(lateGraceMinutes);
  if (earlyDepartureGraceMinutes !== undefined) {
    schedule.earlyDepartureGraceMinutes = Number(earlyDepartureGraceMinutes);
  }
  if (halfDayThresholdMinutes !== undefined) {
    schedule.halfDayThresholdMinutes = Number(halfDayThresholdMinutes);
  }
  if (fullDayThresholdMinutes !== undefined) {
    schedule.fullDayThresholdMinutes = Number(fullDayThresholdMinutes);
  }
  if (overtimeAfterMinutes !== undefined) {
    schedule.overtimeAfterMinutes = Number(overtimeAfterMinutes);
  }
  schedule.updatedBy = req.user._id;

  await schedule.save();

  return sendSuccess(res, 200, 'Office schedule and attendance rules updated.', schedule);
});

// @desc    List holidays for a year (Admin sees all; Employee sees published only)
// @route   GET /api/holidays
// @access  Private
const getHolidays = asyncHandler(async (req, res) => {
  const { year = 2027, type = '', category = '' } = req.query;
  const yearNum = parseInt(year, 10) || 2027;

  const query = { year: yearNum };
  if (req.user.role !== 'admin') {
    query.isPublished = true;
  }
  if (type && type.trim()) {
    query.type = type.trim();
  }
  if (category && category.trim()) {
    query.category = category.trim();
  }

  const [schedule, holidays] = await Promise.all([
    getOrCreateOfficeSchedule(),
    Holiday.find(query).sort({ date: 1 }),
  ]);

  const enriched = holidays.map((h) => {
    const json = h.toJSON();
    const dateKey = formatDateKey(json.date);
    const dayMeta = classifyCalendarDay(dateKey, schedule, json);
    return {
      ...json,
      dateKey,
      displayDate: formatDDMMYYYY(dateKey),
      isWeeklyOff: dayMeta.isWeeklyOff,
      isHolidayOnWeekend: dayMeta.isHolidayOnWeekend,
    };
  });

  // Compute summary without double-counting weekend holidays
  const summary = {
    total: enriched.length,
    fullDayWeekdayHolidays: enriched.filter(
      (h) => h.type === 'Full Day Holiday' && !h.isHolidayOnWeekend && h.isPublished
    ).length,
    halfDayHolidays: enriched.filter((h) => h.type === 'Half Day Holiday' && !h.isHolidayOnWeekend).length,
    optionalHolidays: enriched.filter((h) => h.type === 'Optional Holiday').length,
    specialWorkingDays: enriched.filter((h) => h.type === 'Special Working Day').length,
    weekendOverlapCount: enriched.filter((h) => h.isHolidayOnWeekend).length,
    provisionalCount: enriched.filter((h) => h.isProvisional).length,
  };

  return sendSuccess(res, 200, 'Holidays retrieved successfully.', {
    year: yearNum,
    items: enriched,
    summary,
  });
});

// @desc    Create a holiday
// @route   POST /api/holidays
// @access  Private/Admin
const createHoliday = asyncHandler(async (req, res) => {
  const {
    date,
    nameEn,
    nameMr = '',
    type,
    category = 'Company Holiday',
    description = '',
    isPublished = true,
    isProvisional = true,
    halfDayOpenTime = '',
    halfDayCloseTime = '',
  } = req.body;

  const normalizedDate = normalizeToUTCDate(date);
  if (!normalizedDate) {
    throw new ApiError(400, 'Invalid holiday date.');
  }

  const existing = await Holiday.findOne({ date: normalizedDate });
  if (existing) {
    throw new ApiError(
      409,
      `A holiday ("${existing.nameEn}") already exists on ${formatDDMMYYYY(formatDateKey(normalizedDate))}.`
    );
  }

  const holiday = await Holiday.create({
    date: normalizedDate,
    year: normalizedDate.getUTCFullYear(),
    nameEn: nameEn.trim(),
    nameMr: nameMr.trim(),
    type,
    category,
    description: description.trim(),
    isPublished,
    isProvisional,
    halfDayOpenTime: type === 'Half Day Holiday' || type === 'Special Working Day' ? halfDayOpenTime : '',
    halfDayCloseTime: type === 'Half Day Holiday' || type === 'Special Working Day' ? halfDayCloseTime : '',
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });

  const dateKey = formatDateKey(holiday.date);
  return sendSuccess(res, 201, 'Holiday added successfully.', {
    ...holiday.toJSON(),
    dateKey,
    displayDate: formatDDMMYYYY(dateKey),
  });
});

// @desc    Update a holiday
// @route   PUT /api/holidays/:id
// @access  Private/Admin
const updateHoliday = asyncHandler(async (req, res) => {
  const holiday = await Holiday.findById(req.params.id);
  if (!holiday) {
    throw new ApiError(404, 'Holiday not found.');
  }

  const {
    date,
    nameEn,
    nameMr,
    type,
    category,
    description,
    isPublished,
    isProvisional,
    halfDayOpenTime,
    halfDayCloseTime,
  } = req.body;

  if (date !== undefined) {
    const normalizedDate = normalizeToUTCDate(date);
    if (!normalizedDate) throw new ApiError(400, 'Invalid holiday date.');
    const conflict = await Holiday.findOne({ date: normalizedDate, _id: { $ne: holiday._id } });
    if (conflict) {
      throw new ApiError(
        409,
        `Another holiday ("${conflict.nameEn}") already exists on ${formatDDMMYYYY(formatDateKey(normalizedDate))}.`
      );
    }
    holiday.date = normalizedDate;
    holiday.year = normalizedDate.getUTCFullYear();
  }

  if (nameEn !== undefined) holiday.nameEn = nameEn.trim();
  if (nameMr !== undefined) holiday.nameMr = nameMr.trim();
  if (type !== undefined) holiday.type = type;
  if (category !== undefined) holiday.category = category;
  if (description !== undefined) holiday.description = description.trim();
  if (isPublished !== undefined) holiday.isPublished = Boolean(isPublished);
  if (isProvisional !== undefined) holiday.isProvisional = Boolean(isProvisional);
  if (halfDayOpenTime !== undefined) holiday.halfDayOpenTime = halfDayOpenTime;
  if (halfDayCloseTime !== undefined) holiday.halfDayCloseTime = halfDayCloseTime;
  holiday.updatedBy = req.user._id;

  await holiday.save();

  const dateKey = formatDateKey(holiday.date);
  return sendSuccess(res, 200, 'Holiday updated successfully.', {
    ...holiday.toJSON(),
    dateKey,
    displayDate: formatDDMMYYYY(dateKey),
  });
});

// @desc    Toggle publish status for a holiday
// @route   PATCH /api/holidays/:id/publish
// @access  Private/Admin
const togglePublishHoliday = asyncHandler(async (req, res) => {
  const holiday = await Holiday.findById(req.params.id);
  if (!holiday) {
    throw new ApiError(404, 'Holiday not found.');
  }

  holiday.isPublished =
    req.body && typeof req.body.isPublished === 'boolean'
      ? req.body.isPublished
      : !holiday.isPublished;
  holiday.updatedBy = req.user._id;
  await holiday.save();

  return sendSuccess(
    res,
    200,
    holiday.isPublished
      ? 'Holiday published to all employee calendars.'
      : 'Holiday unpublished (visible to Admin only).',
    holiday
  );
});

// @desc    Delete a holiday
// @route   DELETE /api/holidays/:id
// @access  Private/Admin
const deleteHoliday = asyncHandler(async (req, res) => {
  const holiday = await Holiday.findById(req.params.id);
  if (!holiday) {
    throw new ApiError(404, 'Holiday not found.');
  }

  await Holiday.findByIdAndDelete(holiday._id);

  return sendSuccess(res, 200, 'Holiday deleted successfully.', { id: holiday._id });
});

module.exports = {
  getOfficeSchedule,
  updateOfficeSchedule,
  getHolidays,
  createHoliday,
  updateHoliday,
  togglePublishHoliday,
  deleteHoliday,
};
