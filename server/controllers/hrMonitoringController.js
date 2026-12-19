const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const Holiday = require('../models/Holiday');
const LeaveRequest = require('../models/LeaveRequest');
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
  formatDDMMYYYY,
  timeToMinutes,
} = require('../utils/scheduleUtils');

/**
 * Resolves start/end UTC working dates for filter presets in Asia/Kolkata.
 */
const resolveDateRange = (query, now = new Date()) => {
  const preset = (query.preset || 'today').toLowerCase();
  const todayDate = getISTWorkingDate(now);
  const todayKey = getISTDateKey(now);

  if (preset === 'yesterday') {
    const y = new Date(todayDate.getTime() - 24 * 60 * 60 * 1000);
    return { preset: 'yesterday', startDate: y, endDate: y, isSingleDay: true };
  }

  if (preset === 'week') {
    const wd = todayDate.getUTCDay(); // 0=Sun..6=Sat
    const diffToMon = wd === 0 ? -6 : 1 - wd;
    const mon = new Date(todayDate.getTime() + diffToMon * 24 * 60 * 60 * 1000);
    const sun = new Date(mon.getTime() + 6 * 24 * 60 * 60 * 1000);
    return { preset: 'week', startDate: mon, endDate: sun, isSingleDay: false };
  }

  if (preset === 'month') {
    const [y, m] = todayKey.split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1, 1));
    const end = new Date(Date.UTC(y, m, 0));
    return { preset: 'month', startDate: start, endDate: end, isSingleDay: false };
  }

  if (preset === 'custom') {
    const start = normalizeToUTCDate(query.startDate);
    const end = normalizeToUTCDate(query.endDate || query.startDate);
    if (!start || !end) {
      throw new ApiError(400, 'Please provide valid start and end dates for custom range.');
    }
    if (end < start) {
      throw new ApiError(400, 'End date cannot be earlier than start date.');
    }
    const maxRangeMs = 93 * 24 * 60 * 60 * 1000;
    if (end.getTime() - start.getTime() > maxRangeMs) {
      throw new ApiError(400, 'Custom date range cannot exceed 93 days.');
    }
    return {
      preset: 'custom',
      startDate: start,
      endDate: end,
      isSingleDay: start.getTime() === end.getTime(),
    };
  }

  return { preset: 'today', startDate: todayDate, endDate: todayDate, isSingleDay: true };
};

/**
 * Determines the most recent activity timestamp and readable description for an attendance record.
 */
const getLastActivity = (att) => {
  if (!att) return { at: null, label: 'No activity yet' };

  if (att.checkOutAt) {
    return { at: att.checkOutAt, label: `Checked out at ${formatISTTime(att.checkOutAt)}` };
  }

  if (Array.isArray(att.breaks) && att.breaks.length > 0) {
    const lastBreak = att.breaks[att.breaks.length - 1];
    if (lastBreak.endTime) {
      return { at: lastBreak.endTime, label: `Resumed at ${formatISTTime(lastBreak.endTime)}` };
    }
    return { at: lastBreak.startTime, label: `Break started at ${formatISTTime(lastBreak.startTime)}` };
  }

  if (att.checkInAt) {
    return { at: att.checkInAt, label: `Checked in at ${formatISTTime(att.checkInAt)}` };
  }

  if (att.updatedAt) {
    return { at: att.updatedAt, label: `Marked ${att.status} by HR` };
  }

  return { at: null, label: `Status: ${att.status}` };
};

/**
 * Shared live monitoring builder used by both JSON API and CSV export.
 */
const buildMonitoringData = async (query) => {
  const now = new Date();
  const todayKey = getISTDateKey(now);
  const nowISTHHMM = formatISTTime(now);
  const range = resolveDateRange(query, now);
  const schedule = await getOrCreateOfficeSchedule();

  const cutoffMinutes = timeToMinutes(schedule.closeTime || '18:00');
  const nowMinutes = timeToMinutes(nowISTHHMM);
  const isPastCutoffToday = nowMinutes >= cutoffMinutes;

  const { department = '', employee = '', status = '', search = '', sortBy = 'name', order = 'asc' } = query;

  // Build employee query
  const empQuery = {};
  if (department && department.trim()) {
    if (!/^[a-fA-F0-9]{24}$/.test(department.trim())) {
      throw new ApiError(400, 'Invalid department filter ID.');
    }
    empQuery.department = department.trim();
  }
  if (employee && employee.trim()) {
    if (!/^[a-fA-F0-9]{24}$/.test(employee.trim())) {
      throw new ApiError(400, 'Invalid employee filter ID.');
    }
    empQuery._id = employee.trim();
  }

  const [allEmployeesCount, filteredEmployees, attendanceRecords, holidays, approvedLeaves] =
    await Promise.all([
      Employee.countDocuments(),
      Employee.find(empQuery)
        .populate('department', 'name code')
        .select('employeeId fullName email designation employmentStatus department avatarUrl')
        .sort({ fullName: 1 })
        .lean(),
      Attendance.find({
        date: { $gte: range.startDate, $lte: range.endDate },
      }).lean(),
      Holiday.find({
        date: { $gte: range.startDate, $lte: range.endDate },
        isPublished: true,
      }).lean(),
      LeaveRequest.find({
        status: 'Approved',
        startDate: { $lte: range.endDate },
        endDate: { $gte: range.startDate },
      }).lean(),
    ]);

  // Index holidays and attendance for O(1) lookup
  const holidayMap = new Map();
  for (const h of holidays) holidayMap.set(formatDateKey(h.date), h);

  const attByEmpAndDate = new Map();
  for (const rec of attendanceRecords) {
    attByEmpAndDate.set(`${rec.employee.toString()}_${formatDateKey(rec.date)}`, rec);
  }

  const findLeave = (empIdStr, dateMs) =>
    approvedLeaves.find(
      (lv) =>
        lv.employee.toString() === empIdStr &&
        dateMs >= new Date(lv.startDate).getTime() &&
        dateMs <= new Date(lv.endDate).getTime()
    ) || null;

  // Build rows across every date in range (sorted newest date first for multi-day ranges)
  const rows = [];
  const summaryCounts = {
    totalEmployees: allEmployeesCount,
    presentToday: 0,
    absentToday: 0,
    currentlyWorking: 0,
    currentlyOnBreak: 0,
    checkedOut: 0,
    onApprovedLeave: 0,
    weeklyHolidays: 0,
    notCheckedIn: 0,
    workedOnHoliday: 0,
    hrMarkedPresentHoliday: 0,
    hrMarkedAbsentHoliday: 0,
    hrRecordsPreservedOnHoliday: 0,
  };

  const reportSummary = {
    totalRows: 0,
    presentCount: 0,
    halfDayCount: 0,
    absentCount: 0,
    onLeaveCount: 0,
    holidayCount: 0,
    workedOnHolidayCount: 0,
    hrMarkedPresentHolidayCount: 0,
    hrMarkedAbsentHolidayCount: 0,
    lateArrivals: 0,
    earlyDepartures: 0,
    overtimeMinutes: 0,
    grossWorkingSeconds: 0,
    totalBreakSeconds: 0,
    netWorkingSeconds: 0,
  };

  // Count weekly offs & weekday holidays across selected range
  let rangeHolidayDays = 0;
  for (
    let cursor = new Date(range.startDate.getTime());
    cursor.getTime() <= range.endDate.getTime();
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000)
  ) {
    const dk = formatDateKey(cursor);
    const meta = classifyCalendarDay(dk, schedule, holidayMap.get(dk) || null);
    if (meta.isWeeklyOff || meta.isPaidHoliday) rangeHolidayDays += 1;
  }
  summaryCounts.weeklyHolidays = rangeHolidayDays;

  // Cap future dates inside rolling 'week'/'month' presets so upcoming days don't spam Absent;
  // respect explicit 'custom' ranges so Admin can inspect 2027 leave/holiday plans.
  const effectiveEndDate =
    (range.preset === 'week' || range.preset === 'month') &&
    range.endDate.getTime() > getISTWorkingDate(now).getTime()
      ? getISTWorkingDate(now)
      : range.endDate;

  for (
    let cursor = new Date(effectiveEndDate.getTime());
    cursor.getTime() >= range.startDate.getTime();
    cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000)
  ) {
    const dk = formatDateKey(cursor);
    const dateMs = cursor.getTime();
    const holiday = holidayMap.get(dk) || null;
    const dayMeta = classifyCalendarDay(dk, schedule, holiday);
    const isToday = dk === todayKey;
    const isFuture = dk > todayKey;

    for (const emp of filteredEmployees) {
      const empIdStr = emp._id.toString();
      const att = attByEmpAndDate.get(`${empIdStr}_${dk}`) || null;
      const leave = findLeave(empIdStr, dateMs);

      const classified = classifyAttendanceRecordForDay(att, dayMeta, holiday);
      let liveStatus = 'Not Checked In';
      let statusReason = '';
      let grossWorkingSeconds = 0;
      let totalBreakSeconds = 0;
      let currentBreakSeconds = 0;
      let netWorkingSeconds = 0;
      let hasWorkingHours = false;
      let isLate = false;
      let lateByMinutes = 0;
      let isEarlyDeparture = false;
      let earlyByMinutes = 0;
      let overtimeMinutes = 0;
      let breaks = [];
      let lastActivity = { at: null, label: 'No activity yet' };

      if (att) {
        const m = computeAttendanceMetrics(att, now, { isHoliday: classified.isHoliday });
        grossWorkingSeconds = m.totalDurationSeconds;
        totalBreakSeconds = m.totalBreakSeconds;
        currentBreakSeconds = m.currentBreakSeconds;
        netWorkingSeconds = m.netWorkingSeconds;
        hasWorkingHours = m.hasWorkingHours;
        isLate = Boolean(att.isLate);
        lateByMinutes = att.lateByMinutes || 0;
        isEarlyDeparture = Boolean(att.isEarlyDeparture);
        earlyByMinutes = att.earlyByMinutes || 0;
        overtimeMinutes = att.overtimeMinutes || 0;
        breaks = att.breaks || [];
        liveStatus = classified.liveStatus;
        statusReason = classified.reason || att.statusReason || att.notes || '';
        lastActivity = getLastActivity(att);
      } else if (leave && dayMeta.isWorkingDay) {
        liveStatus = 'On Leave';
        statusReason = `Approved ${leave.leaveType} Leave`;
        lastActivity = { at: leave.reviewedAt || leave.createdAt, label: `${leave.leaveType} Leave` };
      } else if (dayMeta.isWeeklyOff || dayMeta.isPaidHoliday) {
        liveStatus = 'Holiday';
        statusReason = classified.reason;
        lastActivity = { at: null, label: statusReason };
      } else if (emp.employmentStatus === 'Inactive') {
        continue;
      } else if (isFuture) {
        liveStatus = 'Not Checked In';
        statusReason = 'Upcoming working day';
      } else if (isToday && !isPastCutoffToday) {
        liveStatus = 'Not Checked In';
        statusReason = `Pending check-in (Absent cutoff: ${schedule.closeTime} IST)`;
      } else {
        liveStatus = 'Absent';
        statusReason = isToday
          ? `No check-in recorded before ${schedule.closeTime} IST cutoff.`
          : 'No attendance recorded on eligible working day.';
      }

      // Accumulate KPI counts (normal working-day counts remain strictly 0 on weekly offs / holidays)
      if (classified.isWorkedOnHoliday) {
        summaryCounts.workedOnHoliday += 1;
        summaryCounts.hrRecordsPreservedOnHoliday += 1;
      } else if (classified.isHrMarkedPresentHoliday) {
        summaryCounts.hrMarkedPresentHoliday += 1;
        summaryCounts.hrRecordsPreservedOnHoliday += 1;
      } else if (classified.isHrMarkedAbsentHoliday) {
        summaryCounts.hrMarkedAbsentHoliday += 1;
        summaryCounts.hrRecordsPreservedOnHoliday += 1;
      } else if (liveStatus === 'Present') {
        summaryCounts.currentlyWorking += 1;
        summaryCounts.presentToday += 1;
      } else if (liveStatus === 'On Break') {
        summaryCounts.currentlyOnBreak += 1;
        summaryCounts.presentToday += 1;
      } else if (liveStatus === 'Checked Out') {
        summaryCounts.checkedOut += 1;
        summaryCounts.presentToday += 1;
      } else if (liveStatus === 'Absent') {
        summaryCounts.absentToday += 1;
      } else if (liveStatus === 'On Leave') {
        summaryCounts.onApprovedLeave += 1;
      } else if (liveStatus === 'Not Checked In') {
        summaryCounts.notCheckedIn += 1;
      }

      // Report summary across all employee-days before status/search filters
      reportSummary.totalRows += 1;
      if (classified.isWorkedOnHoliday) {
        reportSummary.workedOnHolidayCount += 1;
      } else if (classified.isHrMarkedPresentHoliday) {
        reportSummary.hrMarkedPresentHolidayCount += 1;
      } else if (classified.isHrMarkedAbsentHoliday) {
        reportSummary.hrMarkedAbsentHolidayCount += 1;
        reportSummary.holidayCount += 1;
      } else if (att) {
        if (classified.countsAsNormalPresent) reportSummary.presentCount += 1;
        if (classified.countsAsNormalHalfDay) reportSummary.halfDayCount += 1;
        if (classified.countsAsNormalAbsent) reportSummary.absentCount += 1;
      } else if (liveStatus === 'Absent') {
        reportSummary.absentCount += 1;
      } else if (liveStatus === 'On Leave') {
        reportSummary.onLeaveCount += 1;
      } else if (liveStatus === 'Holiday') {
        reportSummary.holidayCount += 1;
      }
      if (!classified.isHoliday) {
        if (isLate) reportSummary.lateArrivals += 1;
        if (isEarlyDeparture) reportSummary.earlyDepartures += 1;
      }
      reportSummary.overtimeMinutes += overtimeMinutes;
      reportSummary.grossWorkingSeconds += grossWorkingSeconds;
      reportSummary.totalBreakSeconds += totalBreakSeconds;
      reportSummary.netWorkingSeconds += netWorkingSeconds;

      rows.push({
        rowId: `${empIdStr}_${dk}`,
        employee: {
          _id: emp._id,
          employeeId: emp.employeeId,
          fullName: emp.fullName,
          email: emp.email,
          designation: emp.designation,
          department: emp.department || null,
          employmentStatus: emp.employmentStatus,
          avatarUrl: emp.avatarUrl || '',
        },
        dateKey: dk,
        displayDate: formatDDMMYYYY(dk),
        dayType: dayMeta.dayType,
        attendanceId: att?._id || null,
        attendanceStatus: att?.status || null,
        sessionState: att?.sessionState || 'Not Started',
        liveStatus,
        currentStatus: liveStatus === 'Present' ? 'Working' : liveStatus,
        isHoliday: classified.isHoliday,
        isWorkedOnHoliday: classified.isWorkedOnHoliday,
        isHrMarkedPresentHoliday: classified.isHrMarkedPresentHoliday,
        isHrMarkedAbsentHoliday: classified.isHrMarkedAbsentHoliday,
        statusReason,
        checkInAt: att?.checkInAt || null,
        checkInTime: att?.checkInAt ? formatISTTime(att.checkInAt) : att?.checkInTime || '',
        checkOutAt: att?.checkOutAt || null,
        checkOutTime: att?.checkOutAt ? formatISTTime(att.checkOutAt) : att?.checkOutTime || '',
        breaks,
        breakCount: breaks.length,
        totalBreakSeconds,
        currentBreakSeconds,
        grossWorkingSeconds,
        netWorkingSeconds,
        hasWorkingHours,
        isLate,
        lateByMinutes,
        isEarlyDeparture,
        earlyByMinutes,
        overtimeMinutes,
        lastActivityAt: lastActivity.at,
        lastActivityLabel: lastActivity.label,
        holiday: holiday
          ? { nameEn: holiday.nameEn, nameMr: holiday.nameMr, type: holiday.type }
          : null,
        leave: leave ? { leaveType: leave.leaveType, reason: leave.reason } : null,
      });
    }
  }

  // Apply status & search filters on built rows
  let filteredRows = rows;
  if (status && status.trim()) {
    const s = status.trim().toLowerCase();
    filteredRows = filteredRows.filter((r) => {
      if (s === 'late') return r.isLate;
      if (s === 'early') return r.isEarlyDeparture;
      if (s === 'overtime') return r.overtimeMinutes > 0;
      if (s === 'half day') return r.attendanceStatus === 'Half Day';
      return r.liveStatus.toLowerCase() === s;
    });
  }
  if (search && search.trim()) {
    const q = search.trim().toLowerCase();
    filteredRows = filteredRows.filter(
      (r) =>
        r.employee.fullName.toLowerCase().includes(q) ||
        r.employee.employeeId.toLowerCase().includes(q) ||
        r.employee.email.toLowerCase().includes(q) ||
        (r.employee.department?.name || '').toLowerCase().includes(q)
    );
  }

  // Sort rows
  const dir = order === 'desc' ? -1 : 1;
  filteredRows.sort((a, b) => {
    switch (sortBy) {
      case 'department':
        return (a.employee.department?.name || '').localeCompare(b.employee.department?.name || '') * dir;
      case 'checkIn':
        return ((a.checkInAt ? new Date(a.checkInAt).getTime() : 0) - (b.checkInAt ? new Date(b.checkInAt).getTime() : 0)) * dir;
      case 'breakTime':
        return (a.totalBreakSeconds - b.totalBreakSeconds) * dir;
      case 'workingHours':
        return (a.netWorkingSeconds - b.netWorkingSeconds) * dir;
      case 'status':
        return a.liveStatus.localeCompare(b.liveStatus) * dir;
      case 'date':
        return a.dateKey.localeCompare(b.dateKey) * dir;
      case 'name':
      default:
        return a.employee.fullName.localeCompare(b.employee.fullName) * dir;
    }
  });

  // Compute dayMeta for the single selected day (works even if filtered rows are empty)
  let singleDayMeta = null;
  if (range.isSingleDay) {
    const dk = formatDateKey(range.startDate);
    const hol = holidayMap.get(dk) || null;
    const meta = classifyCalendarDay(dk, schedule, hol);
    singleDayMeta = {
      dateKey: dk,
      displayDate: formatDDMMYYYY(dk),
      ...meta,
      holiday: hol ? { nameEn: hol.nameEn, nameMr: hol.nameMr, type: hol.type } : null,
    };
  }

  return {
    serverTime: now.toISOString(),
    timezone: IST_TIMEZONE,
    cutoffTime: schedule.closeTime,
    isPastCutoffToday,
    schedule,
    singleDayMeta,
    range: {
      preset: range.preset,
      startDate: formatDateKey(range.startDate),
      endDate: formatDateKey(range.endDate),
      displayStart: formatDDMMYYYY(formatDateKey(range.startDate)),
      displayEnd: formatDDMMYYYY(formatDateKey(range.endDate)),
      isSingleDay: range.isSingleDay,
    },
    cards: summaryCounts,
    reportSummary,
    rows: filteredRows,
  };
};

// @desc    HR Live Attendance Monitoring Dashboard
// @route   GET /api/dashboard/admin/live-monitoring
// @access  Private/Admin
const getLiveMonitoring = asyncHandler(async (req, res) => {
  const data = await buildMonitoringData(req.query);
  return sendSuccess(res, 200, 'Live attendance monitoring data retrieved.', data);
});

/**
 * Escapes CSV cell values safely and guards against spreadsheet formula injection.
 */
const csvCell = (val) => {
  let str = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const formatSecToHHMMSS = (sec = 0) => {
  const safe = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, '0')).join(':');
};

// @desc    Export filtered HR attendance report as Excel-compatible UTF-8 BOM CSV
// @route   GET /api/dashboard/admin/live-monitoring/export
// @access  Private/Admin
const exportLiveMonitoringCsv = asyncHandler(async (req, res) => {
  const data = await buildMonitoringData(req.query);

  const headers = [
    'Date (IST)',
    'Employee ID',
    'Employee Name',
    'Email',
    'Department',
    'Check In (IST)',
    'Check Out (IST)',
    'Breaks Count',
    'Total Break (HH:MM:SS)',
    'Gross Duration (HH:MM:SS)',
    'Net Working Hours (HH:MM:SS)',
    'Live Status',
    'Late (min)',
    'Early Departure (min)',
    'Overtime (min)',
    'Reason',
  ];

  const lines = [headers.map(csvCell).join(',')];
  for (const r of data.rows) {
    lines.push(
      [
        r.displayDate,
        r.employee.employeeId,
        r.employee.fullName,
        r.employee.email,
        r.employee.department?.name || '—',
        r.checkInTime || '—',
        r.checkOutTime || '—',
        r.breakCount,
        formatSecToHHMMSS(r.totalBreakSeconds),
        formatSecToHHMMSS(r.grossWorkingSeconds),
        formatSecToHHMMSS(r.netWorkingSeconds),
        r.liveStatus,
        r.lateByMinutes,
        r.earlyByMinutes,
        r.overtimeMinutes,
        r.statusReason,
      ]
        .map(csvCell)
        .join(',')
    );
  }

  const filename = `worksphere-attendance-${data.range.startDate}-to-${data.range.endDate}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  // UTF-8 BOM ensures Excel opens Unicode/Marathi characters cleanly
  return res.status(200).send(`\uFEFF${lines.join('\r\n')}`);
});

module.exports = {
  getLiveMonitoring,
  exportLiveMonitoringCsv,
};
