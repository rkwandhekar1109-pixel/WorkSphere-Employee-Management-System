const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const Holiday = require('../models/Holiday');
const LeaveRequest = require('../models/LeaveRequest');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const {
  IST_TIMEZONE,
  formatDateKey,
  getISTDateKey,
  getISTWorkingDate,
  computeAttendanceMetrics,
} = require('../utils/dateUtils');
const {
  getOrCreateOfficeSchedule,
  classifyCalendarDay,
  formatDDMMYYYY,
} = require('../utils/scheduleUtils');

/**
 * Resolves which employee's data is being requested.
 * Employees can ONLY ever view their own attendance; Admins can choose an employee or company mode.
 */
const resolveTargetEmployee = async (req, allowCompanyMode = false) => {
  const requestedId = (req.query.employee || '').trim();

  if (req.user.role !== 'admin') {
    if (requestedId && req.employee && requestedId !== req.employee._id.toString()) {
      throw new ApiError(403, 'You can only view your own attendance and calendar.');
    }
    if (!req.employee) {
      return { employee: null, isCompanyMode: false };
    }
    const emp = await Employee.findById(req.employee._id).populate('department', 'name code');
    return { employee: emp, isCompanyMode: false };
  }

  if (!requestedId || requestedId === 'company') {
    if (allowCompanyMode) {
      return { employee: null, isCompanyMode: true };
    }
    return { employee: null, isCompanyMode: false };
  }

  if (!/^[a-fA-F0-9]{24}$/.test(requestedId)) {
    throw new ApiError(400, 'Invalid employee ID format.');
  }

  const emp = await Employee.findById(requestedId).populate('department', 'name code');
  if (!emp) {
    throw new ApiError(404, 'Employee not found.');
  }
  return { employee: emp, isCompanyMode: false };
};

/**
 * Aggregates working hours & status stats across a list of Attendance records.
 */
const aggregatePeriodStats = (records, now) => {
  const stats = {
    totalRecords: 0,
    present: 0,
    halfDay: 0,
    absent: 0,
    lateArrivals: 0,
    earlyDepartures: 0,
    grossSeconds: 0,
    breakSeconds: 0,
    netWorkingSeconds: 0,
    overtimeMinutes: 0,
  };

  for (const rec of records) {
    stats.totalRecords += 1;
    if (rec.status === 'Present') stats.present += 1;
    if (rec.status === 'Half Day') stats.halfDay += 1;
    if (rec.status === 'Absent') stats.absent += 1;
    if (rec.isLate) stats.lateArrivals += 1;
    if (rec.isEarlyDeparture) stats.earlyDepartures += 1;
    stats.overtimeMinutes += rec.overtimeMinutes || 0;

    if (rec.checkInAt) {
      const m = computeAttendanceMetrics(rec, now);
      stats.grossSeconds += m.totalDurationSeconds;
      stats.breakSeconds += m.totalBreakSeconds;
      stats.netWorkingSeconds += m.netWorkingSeconds;
    } else if (rec.netWorkingSeconds > 0) {
      stats.netWorkingSeconds += rec.netWorkingSeconds;
      stats.breakSeconds += rec.totalBreakSeconds || 0;
      stats.grossSeconds += rec.totalDurationSeconds || rec.netWorkingSeconds;
    }
  }

  return stats;
};

// @desc    Get daily, weekly (Mon-Sun IST), monthly, and yearly working-hour summaries
// @route   GET /api/attendance/summary
// @access  Private (Employee: own only; Admin: selected employee)
const getAttendanceSummary = asyncHandler(async (req, res) => {
  const now = new Date();
  const todayKey = getISTDateKey(now);
  const todayDate = getISTWorkingDate(now);
  const [currYear, currMonth] = todayKey.split('-').map(Number);

  const year = parseInt(req.query.year, 10) || currYear;
  const month = parseInt(req.query.month, 10) || currMonth;

  const { employee } = await resolveTargetEmployee(req, false);
  const schedule = await getOrCreateOfficeSchedule();

  if (!employee) {
    const empty = aggregatePeriodStats([], now);
    return sendSuccess(res, 200, 'Attendance summary retrieved.', {
      timezone: IST_TIMEZONE,
      year,
      month,
      schedule,
      daily: empty,
      weekly: empty,
      monthly: empty,
      yearly: empty,
      holidaysCount: { yearlyWeekdayHolidays: 0, monthlyWeekdayHolidays: 0 },
    });
  }

  // Compute IST Monday..Sunday window for the current week
  const weekday = todayDate.getUTCDay(); // 0=Sun..6=Sat
  const diffToMonday = weekday === 0 ? -6 : 1 - weekday;
  const weekStart = new Date(todayDate.getTime() + diffToMonday * 24 * 60 * 60 * 1000);
  const weekEnd = new Date(weekStart.getTime() + 6 * 24 * 60 * 60 * 1000);

  const yearStart = new Date(Date.UTC(year, 0, 1));
  const yearEnd = new Date(Date.UTC(year, 11, 31));
  const monthStart = new Date(Date.UTC(year, month - 1, 1));
  const monthEnd = new Date(Date.UTC(year, month, 0));

  // Query range covers requested year plus current week/day if different year
  const minDate = new Date(Math.min(yearStart.getTime(), weekStart.getTime()));
  const maxDate = new Date(Math.max(yearEnd.getTime(), weekEnd.getTime()));

  const [records, holidays] = await Promise.all([
    Attendance.find({
      employee: employee._id,
      date: { $gte: minDate, $lte: maxDate },
    }).lean(),
    Holiday.find({
      year,
      isPublished: true,
    }).lean(),
  ]);

  const dailyRecords = records.filter((r) => r.date.getTime() === todayDate.getTime());
  const weeklyRecords = records.filter(
    (r) => r.date.getTime() >= weekStart.getTime() && r.date.getTime() <= weekEnd.getTime()
  );
  const monthlyRecords = records.filter(
    (r) => r.date.getTime() >= monthStart.getTime() && r.date.getTime() <= monthEnd.getTime()
  );
  const yearlyRecords = records.filter(
    (r) => r.date.getTime() >= yearStart.getTime() && r.date.getTime() <= yearEnd.getTime()
  );

  // Count weekday holidays without double-counting weekend overlaps
  let yearlyWeekdayHolidays = 0;
  let monthlyWeekdayHolidays = 0;
  for (const h of holidays) {
    const dk = formatDateKey(h.date);
    const meta = classifyCalendarDay(dk, schedule, h);
    if (meta.isPaidHoliday) {
      yearlyWeekdayHolidays += 1;
      const mNum = Number(dk.slice(5, 7));
      if (mNum === month) monthlyWeekdayHolidays += 1;
    }
  }

  return sendSuccess(res, 200, 'Attendance summary retrieved.', {
    timezone: IST_TIMEZONE,
    employee: {
      _id: employee._id,
      employeeId: employee.employeeId,
      fullName: employee.fullName,
      designation: employee.designation,
      department: employee.department,
    },
    year,
    month,
    weekRange: {
      start: formatDDMMYYYY(formatDateKey(weekStart)),
      end: formatDDMMYYYY(formatDateKey(weekEnd)),
    },
    schedule,
    daily: aggregatePeriodStats(dailyRecords, now),
    weekly: aggregatePeriodStats(weeklyRecords, now),
    monthly: aggregatePeriodStats(monthlyRecords, now),
    yearly: aggregatePeriodStats(yearlyRecords, now),
    holidaysCount: {
      yearlyWeekdayHolidays,
      monthlyWeekdayHolidays,
    },
  });
});

// @desc    Get interactive calendar (single month OR full Jan-Dec year) with holidays, weekly offs & attendance
// @route   GET /api/attendance/calendar
// @access  Private (Employee: own only; Admin: selected employee OR overall company calendar)
const getAttendanceCalendar = asyncHandler(async (req, res) => {
  const now = new Date();
  const todayKey = getISTDateKey(now);
  const year = parseInt(req.query.year, 10) || 2027;
  const monthParam = req.query.month ? parseInt(req.query.month, 10) : null;

  if (year < 2000 || year > 2100) {
    throw new ApiError(400, 'Year must be between 2000 and 2100.');
  }
  if (monthParam !== null && (Number.isNaN(monthParam) || monthParam < 1 || monthParam > 12)) {
    throw new ApiError(400, 'Month must be between 1 and 12.');
  }

  const { employee, isCompanyMode } = await resolveTargetEmployee(req, true);
  const schedule = await getOrCreateOfficeSchedule();

  const rangeStart = monthParam
    ? new Date(Date.UTC(year, monthParam - 1, 1))
    : new Date(Date.UTC(year, 0, 1));
  const rangeEnd = monthParam
    ? new Date(Date.UTC(year, monthParam, 0))
    : new Date(Date.UTC(year, 11, 31));

  // Admin sees all holidays (indicating published vs draft); Employees see published only
  const holidayQuery = { year };
  if (req.user.role !== 'admin') {
    holidayQuery.isPublished = true;
  }

  const [holidays, attendanceRecords, approvedLeaves] = await Promise.all([
    Holiday.find(holidayQuery).sort({ date: 1 }).lean(),
    isCompanyMode
      ? Attendance.find({ date: { $gte: rangeStart, $lte: rangeEnd } }).lean()
      : employee
      ? Attendance.find({
          employee: employee._id,
          date: { $gte: rangeStart, $lte: rangeEnd },
        }).lean()
      : Promise.resolve([]),
    employee
      ? LeaveRequest.find({
          employee: employee._id,
          status: 'Approved',
          startDate: { $lte: rangeEnd },
          endDate: { $gte: rangeStart },
        }).lean()
      : Promise.resolve([]),
  ]);

  const holidayMap = new Map();
  for (const h of holidays) {
    holidayMap.set(formatDateKey(h.date), h);
  }

  // Build attendance lookup (per-date single doc for employee, counts for company mode)
  const attMap = new Map();
  const companyAttMap = new Map();
  for (const rec of attendanceRecords) {
    const key = formatDateKey(rec.date);
    if (isCompanyMode) {
      const bucket = companyAttMap.get(key) || { present: 0, halfDay: 0, absent: 0, total: 0 };
      bucket.total += 1;
      if (rec.status === 'Present') bucket.present += 1;
      if (rec.status === 'Half Day') bucket.halfDay += 1;
      if (rec.status === 'Absent') bucket.absent += 1;
      companyAttMap.set(key, bucket);
    } else {
      const metrics = computeAttendanceMetrics(rec, now);
      attMap.set(key, {
        ...rec,
        totalDurationSeconds: metrics.totalDurationSeconds,
        totalBreakSeconds: metrics.totalBreakSeconds,
        netWorkingSeconds: metrics.netWorkingSeconds,
        currentBreakSeconds: metrics.currentBreakSeconds,
      });
    }
  }

  // Helper to find approved leave covering a date
  const getLeaveForDate = (dateMs) =>
    approvedLeaves.find(
      (lv) => dateMs >= new Date(lv.startDate).getTime() && dateMs <= new Date(lv.endDate).getTime()
    ) || null;

  // Iterate through every date in the requested month or full year
  const days = [];
  const summary = {
    workingDays: 0,
    weeklyOffs: 0,
    holidays: 0, // Weekday full-day holidays ONLY (no weekend double-counting!)
    halfDayHolidays: 0,
    optionalHolidays: 0,
    weekendHolidayOverlaps: 0,
    specialWorkingDays: 0,
    present: 0,
    halfDay: 0,
    absent: 0,
    onLeave: 0,
    lateArrivals: 0,
    earlyDepartures: 0,
    netWorkingSeconds: 0,
    breakSeconds: 0,
    overtimeMinutes: 0,
  };

  for (
    let cursor = new Date(rangeStart.getTime());
    cursor.getTime() <= rangeEnd.getTime();
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000)
  ) {
    const dateKey = formatDateKey(cursor);
    const weekday = cursor.getUTCDay();
    const holiday = holidayMap.get(dateKey) || null;
    const dayMeta = classifyCalendarDay(dateKey, schedule, holiday);
    const isUpcoming = dateKey > todayKey;
    const isToday = dateKey === todayKey;
    const isUpcomingHoliday = Boolean(holiday && holiday.isPublished && isUpcoming && holiday.type !== 'Special Working Day');

    if (dayMeta.isWeeklyOff) summary.weeklyOffs += 1;
    if (dayMeta.isPaidHoliday) summary.holidays += 1;
    if (dayMeta.isHolidayOnWeekend) summary.weekendHolidayOverlaps += 1;
    if (dayMeta.dayType === 'Half Day Holiday') summary.halfDayHolidays += 1;
    if (dayMeta.dayType === 'Optional Holiday') summary.optionalHolidays += 1;
    if (dayMeta.dayType === 'Special Working Day') summary.specialWorkingDays += 1;
    if (dayMeta.isWorkingDay) summary.workingDays += 1;

    const attendance = isCompanyMode ? null : attMap.get(dateKey) || null;
    const companyCounts = isCompanyMode ? companyAttMap.get(dateKey) || null : null;
    const leave = isCompanyMode ? null : getLeaveForDate(cursor.getTime());

    let displayStatus = dayMeta.dayType;
    if (attendance) {
      displayStatus = attendance.status;
      if (attendance.status === 'Present') summary.present += 1;
      if (attendance.status === 'Half Day') summary.halfDay += 1;
      if (attendance.status === 'Absent') summary.absent += 1;
      if (attendance.isLate) summary.lateArrivals += 1;
      if (attendance.isEarlyDeparture) summary.earlyDepartures += 1;
      summary.netWorkingSeconds += attendance.netWorkingSeconds || 0;
      summary.breakSeconds += attendance.totalBreakSeconds || 0;
      summary.overtimeMinutes += attendance.overtimeMinutes || 0;
    } else if (leave && dayMeta.isWorkingDay) {
      displayStatus = 'On Leave';
      summary.onLeave += 1;
    } else if (isCompanyMode && companyCounts) {
      summary.present += companyCounts.present;
      summary.halfDay += companyCounts.halfDay;
      summary.absent += companyCounts.absent;
      displayStatus = dayMeta.dayType;
    }

    days.push({
      dateKey,
      displayDate: formatDDMMYYYY(dateKey),
      year: cursor.getUTCFullYear(),
      month: cursor.getUTCMonth() + 1,
      day: cursor.getUTCDate(),
      weekday,
      isToday,
      isUpcoming,
      isUpcomingHoliday,
      ...dayMeta,
      displayStatus,
      holiday: holiday
        ? {
            _id: holiday._id,
            nameEn: holiday.nameEn,
            nameMr: holiday.nameMr,
            type: holiday.type,
            category: holiday.category,
            description: holiday.description,
            isPublished: holiday.isPublished,
            isProvisional: holiday.isProvisional,
          }
        : null,
      leave: leave
        ? {
            _id: leave._id,
            leaveType: leave.leaveType,
            reason: leave.reason,
          }
        : null,
      attendance,
      companyCounts,
    });
  }

  return sendSuccess(res, 200, 'Calendar retrieved successfully.', {
    timezone: IST_TIMEZONE,
    todayKey,
    year,
    month: monthParam,
    mode: isCompanyMode ? 'company' : 'employee',
    employee: employee
      ? {
          _id: employee._id,
          employeeId: employee.employeeId,
          fullName: employee.fullName,
          designation: employee.designation,
          department: employee.department,
        }
      : null,
    schedule,
    summary,
    days,
  });
});

module.exports = {
  getAttendanceSummary,
  getAttendanceCalendar,
};
