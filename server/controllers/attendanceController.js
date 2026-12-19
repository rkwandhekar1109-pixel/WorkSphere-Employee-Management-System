const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const Holiday = require('../models/Holiday');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const {
  IST_TIMEZONE,
  normalizeToUTCDate,
  formatDateKey,
  getISTDateKey,
  getISTWorkingDate,
  formatISTTime,
  computeAttendanceMetrics,
} = require('../utils/dateUtils');
const {
  getOrCreateOfficeSchedule,
  classifyCalendarDay,
  classifyAttendanceRecordForDay,
  evaluateCheckIn,
  evaluateCheckOut,
  formatDDMMYYYY,
} = require('../utils/scheduleUtils');

/**
 * Formats an Attendance document with live calculated duration fields for API responses.
 */
const serializeAttendance = (doc, now = new Date(), holidayInfo = null) => {
  if (!doc) return null;
  const json = typeof doc.toJSON === 'function' ? doc.toJSON() : { ...doc };
  const isNonWorkingHoliday = Boolean(
    holidayInfo?.meta && (holidayInfo.meta.isWeeklyOff || holidayInfo.meta.isPaidHoliday)
  );
  const metrics = computeAttendanceMetrics(json, now, { isHoliday: isNonWorkingHoliday });
  const base = {
    ...json,
    totalDurationSeconds: metrics.totalDurationSeconds,
    totalBreakSeconds: metrics.totalBreakSeconds,
    netWorkingSeconds: metrics.netWorkingSeconds,
    currentBreakSeconds: metrics.currentBreakSeconds,
    hasWorkingHours: metrics.hasWorkingHours,
  };
  if (holidayInfo) {
    const { meta, holiday } = holidayInfo;
    const classified = classifyAttendanceRecordForDay(json, meta, holiday);
    return {
      ...base,
      displayStatus: classified.displayStatus || json.status,
      dayType: meta.dayType,
      isHoliday: classified.isHoliday,
      isWorkedOnHoliday: classified.isWorkedOnHoliday,
      isHrMarkedPresentHoliday: classified.isHrMarkedPresentHoliday,
      isHrMarkedAbsentHoliday: classified.isHrMarkedAbsentHoliday,
      holidayName: classified.holidayLabel,
      statusReason: classified.reason || json.statusReason || '',
    };
  }
  return base;
};

/**
 * Helper to enrich a list of Attendance docs with holiday / weekly-off classification in one batch query.
 */
const enrichAttendanceWithHolidays = async (records, now = new Date()) => {
  if (!records || records.length === 0) return [];
  const dates = records.map((r) => new Date(r.date).getTime());
  const minDate = new Date(Math.min(...dates));
  const maxDate = new Date(Math.max(...dates));
  const [schedule, holidays] = await Promise.all([
    getOrCreateOfficeSchedule(),
    Holiday.find({ date: { $gte: minDate, $lte: maxDate }, isPublished: true }).lean(),
  ]);
  const holidayMap = new Map();
  for (const h of holidays) holidayMap.set(formatDateKey(h.date), h);
  return records.map((rec) => {
    const dk = formatDateKey(rec.date);
    const holiday = holidayMap.get(dk) || null;
    const meta = classifyCalendarDay(dk, schedule, holiday);
    return serializeAttendance(rec, now, { meta, holiday });
  });
};

/**
 * Helper to ensure an authenticated request has a linked Employee profile.
 */
const requireEmployeeProfile = (req) => {
  if (!req.employee) {
    throw new ApiError(
      400,
      'Your account is not linked to an employee profile. Please contact HR.'
    );
  }
  return req.employee;
};

/**
 * Loads the server reference timestamp and IST working date.
 * In test mode only, an optional header `x-test-now` is NOT supported — callers
 * should manipulate records or use Jest fake timers so production stays 100% server-authoritative.
 */
const getServerContext = () => {
  const now = new Date();
  return {
    now,
    dateKey: getISTDateKey(now),
    workingDate: getISTWorkingDate(now),
  };
};

// @desc    Get current employee's attendance session for today (Asia/Kolkata)
// @route   GET /api/attendance/today
// @access  Private
const getTodayAttendance = asyncHandler(async (req, res) => {
  const { now, dateKey, workingDate } = getServerContext();

  const [record, schedule, todayHoliday] = await Promise.all([
    req.employee
      ? Attendance.findOne({ employee: req.employee._id, date: workingDate }).populate('markedBy', 'name role')
      : Promise.resolve(null),
    getOrCreateOfficeSchedule(),
    Holiday.findOne({ date: workingDate, isPublished: true }),
  ]);

  const dayMeta = classifyCalendarDay(dateKey, schedule, todayHoliday);

  if (!req.employee) {
    return sendSuccess(res, 200, 'No employee profile linked to this account.', {
      dateKey,
      displayDate: formatDDMMYYYY(dateKey),
      timezone: IST_TIMEZONE,
      serverTime: now.toISOString(),
      hasEmployeeProfile: false,
      schedule,
      holiday: todayHoliday || null,
      dayMeta,
      record: null,
    });
  }

  return sendSuccess(res, 200, "Today's attendance status retrieved.", {
    dateKey,
    displayDate: formatDDMMYYYY(dateKey),
    timezone: IST_TIMEZONE,
    serverTime: now.toISOString(),
    hasEmployeeProfile: true,
    schedule,
    holiday: todayHoliday || null,
    dayMeta,
    record: record ? serializeAttendance(record, now) : null,
  });
});

// @desc    Employee Check In (server timestamp, Asia/Kolkata working date)
// @route   POST /api/attendance/check-in
// @access  Private
const checkIn = asyncHandler(async (req, res) => {
  const employee = requireEmployeeProfile(req);
  const { now, dateKey, workingDate } = getServerContext();

  const existing = await Attendance.findOne({
    employee: employee._id,
    date: workingDate,
  });

  if (existing) {
    if (existing.sessionState === 'Completed') {
      throw new ApiError(409, 'Attendance has already been completed for today.');
    }
    if (existing.sessionState === 'Working' || existing.sessionState === 'On Break') {
      throw new ApiError(409, 'You have already checked in today.');
    }
    throw new ApiError(409, `Attendance has already been recorded for today (${dateKey}).`);
  }

  const [schedule, todayHoliday] = await Promise.all([
    getOrCreateOfficeSchedule(),
    Holiday.findOne({ date: workingDate, isPublished: true }),
  ]);
  const checkInEval = evaluateCheckIn(now, schedule, todayHoliday);

  // Unique compound index { employee, date } guarantees no duplicate check-in under concurrency
  let record;
  try {
    record = await Attendance.create({
      employee: employee._id,
      date: workingDate,
      status: 'Present',
      sessionState: 'Working',
      checkInAt: now,
      checkOutAt: null,
      checkInTime: formatISTTime(now),
      checkOutTime: '',
      breaks: [],
      totalDurationSeconds: 0,
      totalBreakSeconds: 0,
      netWorkingSeconds: 0,
      isLate: checkInEval.isLate,
      lateByMinutes: checkInEval.lateByMinutes,
      statusReason: checkInEval.statusReason,
      markedBy: req.user._id,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new ApiError(409, 'You have already checked in today.');
    }
    throw err;
  }

  return sendSuccess(res, 201, 'Checked in successfully.', {
    dateKey,
    displayDate: formatDDMMYYYY(dateKey),
    timezone: IST_TIMEZONE,
    serverTime: now.toISOString(),
    schedule,
    holiday: todayHoliday || null,
    dayMeta: classifyCalendarDay(dateKey, schedule, todayHoliday),
    record: serializeAttendance(record, now),
  });
});

// @desc    Start a Break (repeatable, atomic state transition Working -> On Break)
// @route   POST /api/attendance/break
// @access  Private
const startBreak = asyncHandler(async (req, res) => {
  const employee = requireEmployeeProfile(req);
  const { now, dateKey, workingDate } = getServerContext();

  const updated = await Attendance.findOneAndUpdate(
    {
      employee: employee._id,
      date: workingDate,
      sessionState: 'Working',
    },
    {
      $set: { sessionState: 'On Break' },
      $push: {
        breaks: {
          startTime: now,
          endTime: null,
          durationSeconds: 0,
        },
      },
    },
    { new: true }
  );

  if (!updated) {
    const existing = await Attendance.findOne({ employee: employee._id, date: workingDate });
    if (!existing) {
      throw new ApiError(400, 'Please check in before starting a break.');
    }
    if (existing.sessionState === 'On Break') {
      throw new ApiError(409, 'You are already on a break. Please resume first.');
    }
    if (existing.sessionState === 'Completed') {
      throw new ApiError(400, 'Attendance is already completed for today.');
    }
    throw new ApiError(400, 'Break cannot be started for the current attendance status.');
  }

  return sendSuccess(res, 200, 'Break started.', {
    dateKey,
    timezone: IST_TIMEZONE,
    serverTime: now.toISOString(),
    record: serializeAttendance(updated, now),
  });
});

// @desc    Resume Work from an active Break (atomic state transition On Break -> Working)
// @route   POST /api/attendance/resume
// @access  Private
const resumeWork = asyncHandler(async (req, res) => {
  const employee = requireEmployeeProfile(req);
  const { now, dateKey, workingDate } = getServerContext();

  const existing = await Attendance.findOne({ employee: employee._id, date: workingDate });
  if (!existing) {
    throw new ApiError(400, 'Please check in before resuming work.');
  }
  if (existing.sessionState === 'Completed') {
    throw new ApiError(400, 'Attendance is already completed for today.');
  }
  if (existing.sessionState !== 'On Break') {
    throw new ApiError(400, 'You are not currently on a break.');
  }

  const activeBreak = [...existing.breaks].reverse().find((b) => !b.endTime);
  if (!activeBreak) {
    throw new ApiError(400, 'No active break found to resume.');
  }

  const durationSeconds = Math.max(
    0,
    Math.round((now.getTime() - new Date(activeBreak.startTime).getTime()) / 1000)
  );

  // Atomically close only the exact active break while verifying sessionState is still On Break
  const updated = await Attendance.findOneAndUpdate(
    {
      _id: existing._id,
      sessionState: 'On Break',
      breaks: { $elemMatch: { _id: activeBreak._id, endTime: null } },
    },
    {
      $set: {
        sessionState: 'Working',
        'breaks.$.endTime': now,
        'breaks.$.durationSeconds': durationSeconds,
      },
      $inc: {
        totalBreakSeconds: durationSeconds,
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(409, 'Break was already resumed or attendance state changed. Please refresh.');
  }

  return sendSuccess(res, 200, 'Work resumed.', {
    dateKey,
    timezone: IST_TIMEZONE,
    serverTime: now.toISOString(),
    record: serializeAttendance(updated, now),
  });
});

// @desc    Check Out (auto-closes active break if on break, computes final durations atomically)
// @route   POST /api/attendance/check-out
// @access  Private
const checkOut = asyncHandler(async (req, res) => {
  const employee = requireEmployeeProfile(req);
  const { now, dateKey, workingDate } = getServerContext();

  const existing = await Attendance.findOne({ employee: employee._id, date: workingDate });
  if (!existing) {
    throw new ApiError(400, 'Please check in before checking out.');
  }
  if (existing.sessionState === 'Completed') {
    throw new ApiError(409, 'You have already checked out for today.');
  }
  if (!['Working', 'On Break'].includes(existing.sessionState) || !existing.checkInAt) {
    throw new ApiError(400, 'Cannot check out for the current attendance record.');
  }

  const checkInMs = new Date(existing.checkInAt).getTime();
  const closedBreaks = existing.breaks.map((brk) => {
    const plain = typeof brk.toObject === 'function' ? brk.toObject() : { ...brk };
    if (!plain.endTime) {
      const startMs = new Date(plain.startTime).getTime();
      const dur = Math.max(0, Math.round((now.getTime() - startMs) / 1000));
      return {
        ...plain,
        endTime: now,
        durationSeconds: dur,
      };
    }
    return plain;
  });

  const totalDurationSeconds = Math.max(0, Math.round((now.getTime() - checkInMs) / 1000));
  const totalBreakSeconds = closedBreaks.reduce((sum, b) => sum + (b.durationSeconds || 0), 0);
  const netWorkingSeconds = Math.max(0, totalDurationSeconds - totalBreakSeconds);

  const autoClosedBreak = existing.sessionState === 'On Break';

  const [schedule, todayHoliday] = await Promise.all([
    getOrCreateOfficeSchedule(),
    Holiday.findOne({ date: workingDate, isPublished: true }),
  ]);
  const checkOutEval = evaluateCheckOut(
    existing.checkInAt,
    now,
    netWorkingSeconds,
    schedule,
    todayHoliday
  );

  // Conditional atomic update prevents concurrent duplicate checkouts
  const updated = await Attendance.findOneAndUpdate(
    {
      _id: existing._id,
      sessionState: existing.sessionState,
    },
    {
      $set: {
        status: checkOutEval.status,
        sessionState: 'Completed',
        checkOutAt: now,
        checkOutTime: formatISTTime(now),
        breaks: closedBreaks,
        totalDurationSeconds,
        totalBreakSeconds,
        netWorkingSeconds,
        isLate: checkOutEval.isLate,
        lateByMinutes: checkOutEval.lateByMinutes,
        isEarlyDeparture: checkOutEval.isEarlyDeparture,
        earlyByMinutes: checkOutEval.earlyByMinutes,
        overtimeMinutes: checkOutEval.overtimeMinutes,
        statusReason: checkOutEval.statusReason,
      },
    },
    { new: true }
  );

  if (!updated) {
    throw new ApiError(409, 'Checkout already processed or session state changed. Please refresh.');
  }

  return sendSuccess(
    res,
    200,
    autoClosedBreak
      ? 'Active break closed and checked out successfully.'
      : 'Checked out successfully. Attendance completed for today.',
    {
      dateKey,
      displayDate: formatDDMMYYYY(dateKey),
      timezone: IST_TIMEZONE,
      serverTime: now.toISOString(),
      schedule,
      holiday: todayHoliday || null,
      dayMeta: classifyCalendarDay(dateKey, schedule, todayHoliday),
      autoClosedBreak,
      record: serializeAttendance(updated, now),
    }
  );
});

// @desc    Get attendance records (admin: all with filters, employee: own only)
// @route   GET /api/attendance
// @access  Private
const getAttendance = asyncHandler(async (req, res) => {
  const {
    employee = '',
    department = '',
    status = '',
    startDate = '',
    endDate = '',
    page = 1,
    limit = 15,
  } = req.query;

  const query = {};

  if (req.user.role !== 'admin') {
    if (!req.employee) {
      return sendSuccess(res, 200, 'No employee profile linked to this account.', [], {
        total: 0,
        page: 1,
        limit: 15,
        totalPages: 1,
      });
    }
    query.employee = req.employee._id;
  } else {
    if (employee && employee.trim()) {
      if (!/^[a-fA-F0-9]{24}$/.test(employee.trim())) {
        throw new ApiError(400, 'Invalid employee filter ID.');
      }
      query.employee = employee.trim();
    }

    if (department && department.trim()) {
      if (!/^[a-fA-F0-9]{24}$/.test(department.trim())) {
        throw new ApiError(400, 'Invalid department filter ID.');
      }
      const deptEmployees = await Employee.find({ department: department.trim() }).select('_id');
      const deptEmpIds = deptEmployees.map((e) => e._id);
      if (query.employee) {
        const match = deptEmpIds.some((id) => id.toString() === query.employee);
        query.employee = match ? query.employee : { $in: [] };
      } else {
        query.employee = { $in: deptEmpIds };
      }
    }
  }

  if (status && ['Present', 'Absent', 'Half Day'].includes(status.trim())) {
    query.status = status.trim();
  }

  if (startDate || endDate) {
    query.date = {};
    if (startDate) {
      const start = normalizeToUTCDate(startDate);
      if (!start) throw new ApiError(400, 'Invalid startDate filter.');
      query.date.$gte = start;
    }
    if (endDate) {
      const end = normalizeToUTCDate(endDate);
      if (!end) throw new ApiError(400, 'Invalid endDate filter.');
      query.date.$lte = end;
    }
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
  const skip = (pageNum - 1) * limitNum;

  const [records, total] = await Promise.all([
    Attendance.find(query)
      .populate({
        path: 'employee',
        select: 'employeeId fullName email designation department avatarUrl',
        populate: { path: 'department', select: 'name code' },
      })
      .populate('markedBy', 'name email role')
      .sort({ date: -1, createdAt: -1 })
      .skip(skip)
      .limit(limitNum),
    Attendance.countDocuments(query),
  ]);

  const now = new Date();
  const serialized = await enrichAttendanceWithHolidays(records, now);

  return sendSuccess(res, 200, 'Attendance records retrieved successfully.', serialized, {
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
  });
});

// @desc    Get logged-in employee's own attendance history & summary
// @route   GET /api/attendance/my
// @access  Private
const getMyAttendance = asyncHandler(async (req, res) => {
  const rawPage = req.query.page;
  const rawLimit = req.query.limit;

  let pageNum = 1;
  if (rawPage !== undefined && rawPage !== '') {
    if (!/^\d+$/.test(String(rawPage).trim())) {
      throw new ApiError(400, 'Invalid page parameter. Must be a positive integer.');
    }
    pageNum = parseInt(String(rawPage).trim(), 10);
    if (pageNum < 1) {
      throw new ApiError(400, 'Invalid page parameter. Must be at least 1.');
    }
  }

  let limitNum = 15;
  if (rawLimit !== undefined && rawLimit !== '') {
    if (!/^\d+$/.test(String(rawLimit).trim())) {
      throw new ApiError(400, 'Invalid limit parameter. Must be a positive integer.');
    }
    limitNum = parseInt(String(rawLimit).trim(), 10);
    if (limitNum < 1 || limitNum > 100) {
      throw new ApiError(400, 'Invalid limit parameter. Must be between 1 and 100.');
    }
  }

  if (!req.employee) {
    const emptyPagination = { total: 0, page: pageNum, limit: limitNum, totalPages: 1 };
    return sendSuccess(
      res,
      200,
      'No employee profile linked to this account.',
      {
        records: [],
        summary: {
          total: 0,
          present: 0,
          absent: 0,
          halfDay: 0,
          workedOnHoliday: 0,
          hrMarkedPresentHoliday: 0,
          hrMarkedAbsentHoliday: 0,
        },
        pagination: emptyPagination,
      },
      emptyPagination
    );
  }

  const { startDate = '', endDate = '', status = '' } = req.query;
  const query = { employee: req.employee._id };

  if (status && ['Present', 'Absent', 'Half Day'].includes(status.trim())) {
    query.status = status.trim();
  }

  if (startDate || endDate) {
    query.date = {};
    if (startDate) {
      const start = normalizeToUTCDate(startDate);
      if (!start) throw new ApiError(400, 'Invalid startDate.');
      query.date.$gte = start;
    }
    if (endDate) {
      const end = normalizeToUTCDate(endDate);
      if (!end) throw new ApiError(400, 'Invalid endDate.');
      query.date.$lte = end;
    }
  }

  const records = await Attendance.find(query)
    .populate('markedBy', 'name role')
    .sort({ date: -1 });

  const now = new Date();
  const serialized = await enrichAttendanceWithHolidays(records, now);

  const summary = serialized.reduce(
    (acc, rec) => {
      acc.total += 1;
      if (rec.isWorkedOnHoliday) acc.workedOnHoliday += 1;
      else if (rec.isHrMarkedPresentHoliday) acc.hrMarkedPresentHoliday += 1;
      else if (rec.isHrMarkedAbsentHoliday) acc.hrMarkedAbsentHoliday += 1;
      else if (rec.status === 'Present') acc.present += 1;
      else if (rec.status === 'Absent') acc.absent += 1;
      else if (rec.status === 'Half Day') acc.halfDay += 1;
      return acc;
    },
    {
      total: 0,
      present: 0,
      absent: 0,
      halfDay: 0,
      workedOnHoliday: 0,
      hrMarkedPresentHoliday: 0,
      hrMarkedAbsentHoliday: 0,
    }
  );

  const total = serialized.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const skip = (pageNum - 1) * limitNum;
  const paginatedRecords = serialized.slice(skip, skip + limitNum);
  const pagination = {
    total,
    page: pageNum,
    limit: limitNum,
    totalPages,
  };

  return sendSuccess(
    res,
    200,
    'Attendance history retrieved successfully.',
    {
      records: paginatedRecords,
      summary,
      pagination,
    },
    pagination
  );
});

// @desc    Get single attendance record with full break history (Admin or owner)
// @route   GET /api/attendance/:id
// @access  Private
const getAttendanceById = asyncHandler(async (req, res) => {
  const record = await Attendance.findById(req.params.id)
    .populate({
      path: 'employee',
      select: 'employeeId fullName email designation department user avatarUrl',
      populate: { path: 'department', select: 'name code' },
    })
    .populate('markedBy', 'name email role');

  if (!record) {
    throw new ApiError(404, 'Attendance record not found.');
  }

  if (req.user.role !== 'admin' && record.employee?.user?.toString() !== req.user._id.toString()) {
    throw new ApiError(403, 'You do not have permission to view this attendance record.');
  }

  const [enriched] = await enrichAttendanceWithHolidays([record]);
  return sendSuccess(res, 200, 'Attendance record retrieved.', enriched);
});

// @desc    Mark attendance for an employee (Admin manual override / backfill)
// @route   POST /api/attendance
// @access  Private/Admin
const markAttendance = asyncHandler(async (req, res) => {
  const { employee, date, status, checkInTime, checkOutTime, notes } = req.body;

  const employeeDoc = await Employee.findById(employee);
  if (!employeeDoc) {
    throw new ApiError(404, 'Employee not found.');
  }

  const normalizedDate = normalizeToUTCDate(date);
  if (!normalizedDate) {
    throw new ApiError(400, 'Invalid attendance date.');
  }

  const existing = await Attendance.findOne({ employee: employeeDoc._id, date: normalizedDate });
  if (existing) {
    throw new ApiError(
      409,
      `Attendance has already been recorded for ${employeeDoc.fullName} on ${normalizedDate.toISOString().slice(0, 10)}.`
    );
  }

  const record = await Attendance.create({
    employee: employeeDoc._id,
    date: normalizedDate,
    status,
    sessionState: status === 'Absent' ? 'Completed' : checkOutTime ? 'Completed' : 'Not Started',
    checkInTime: status === 'Absent' ? '' : (checkInTime ?? '').trim(),
    checkOutTime: status === 'Absent' ? '' : (checkOutTime ?? '').trim(),
    notes: (notes ?? '').trim(),
    markedBy: req.user._id,
  });

  const populated = await Attendance.findById(record._id)
    .populate({
      path: 'employee',
      select: 'employeeId fullName designation department',
      populate: { path: 'department', select: 'name code' },
    })
    .populate('markedBy', 'name email role');

  return sendSuccess(res, 201, 'Attendance marked successfully.', serializeAttendance(populated));
});

// @desc    Update an attendance record (Admin)
// @route   PUT /api/attendance/:id
// @access  Private/Admin
const updateAttendance = asyncHandler(async (req, res) => {
  const record = await Attendance.findById(req.params.id);
  if (!record) {
    throw new ApiError(404, 'Attendance record not found.');
  }

  const { status, checkInTime, checkOutTime, notes } = req.body;

  if (status !== undefined) record.status = status;
  if (record.status === 'Absent') {
    record.checkInTime = '';
    record.checkOutTime = '';
    record.checkInAt = null;
    record.checkOutAt = null;
    record.breaks = [];
    record.totalDurationSeconds = 0;
    record.totalBreakSeconds = 0;
    record.netWorkingSeconds = 0;
    record.sessionState = 'Completed';
  } else {
    if (checkInTime !== undefined) record.checkInTime = (checkInTime ?? '').trim();
    if (checkOutTime !== undefined) record.checkOutTime = (checkOutTime ?? '').trim();
  }
  if (notes !== undefined) record.notes = (notes ?? '').trim();
  record.markedBy = req.user._id;

  await record.save();

  const populated = await Attendance.findById(record._id)
    .populate({
      path: 'employee',
      select: 'employeeId fullName designation department',
      populate: { path: 'department', select: 'name code' },
    })
    .populate('markedBy', 'name email role');

  return sendSuccess(res, 200, 'Attendance record updated successfully.', serializeAttendance(populated));
});

// @desc    Delete an attendance record (Admin)
// @route   DELETE /api/attendance/:id
// @access  Private/Admin
const deleteAttendance = asyncHandler(async (req, res) => {
  const record = await Attendance.findById(req.params.id);
  if (!record) {
    throw new ApiError(404, 'Attendance record not found.');
  }

  await Attendance.findByIdAndDelete(record._id);

  return sendSuccess(res, 200, 'Attendance record deleted successfully.', { id: record._id });
});

module.exports = {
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
};
