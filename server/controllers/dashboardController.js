const Employee = require('../models/Employee');
const Department = require('../models/Department');
const Attendance = require('../models/Attendance');
const Holiday = require('../models/Holiday');
const LeaveRequest = require('../models/LeaveRequest');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { formatDateKey, getISTDateKey, getISTWorkingDate, computeAttendanceMetrics } = require('../utils/dateUtils');
const {
  getOrCreateOfficeSchedule,
  classifyCalendarDay,
  classifyAttendanceRecordForDay,
  STATUS_WORKED_ON_HOLIDAY,
  STATUS_HR_MARKED_PRESENT_HOLIDAY,
} = require('../utils/scheduleUtils');

// @desc    Get Admin Dashboard KPIs, chart data, recent employees, and recent activity
// @route   GET /api/dashboard/admin
// @access  Private/Admin
const getAdminDashboard = asyncHandler(async (_req, res) => {
  const now = new Date();
  const todayKey = getISTDateKey(now);
  const today = getISTWorkingDate(now);
  const sevenDaysAgo = new Date(today.getTime() - 6 * 24 * 60 * 60 * 1000);

  const [
    totalEmployees,
    activeEmployees,
    onLeaveEmployees,
    departmentCount,
    pendingLeaves,
    schedule,
    trendHolidays,
    trendAttendance,
    departmentBreakdown,
    recentEmployees,
    recentLeaves,
    recentAttendance,
  ] = await Promise.all([
    Employee.countDocuments(),
    Employee.countDocuments({ employmentStatus: 'Active' }),
    Employee.countDocuments({ employmentStatus: 'On Leave' }),
    Department.countDocuments(),
    LeaveRequest.countDocuments({ status: 'Pending' }),
    getOrCreateOfficeSchedule(),
    Holiday.find({
      date: { $gte: sevenDaysAgo, $lte: today },
      isPublished: true,
    }).lean(),
    Attendance.find({ date: { $gte: sevenDaysAgo, $lte: today } })
      .select('date status sessionState checkInAt checkOutAt checkInTime checkOutTime')
      .lean(),
    Department.aggregate([
      {
        $lookup: {
          from: 'employees',
          localField: '_id',
          foreignField: 'department',
          as: 'employees',
        },
      },
      {
        $project: {
          name: 1,
          code: 1,
          count: { $size: '$employees' },
        },
      },
      { $sort: { count: -1, name: 1 } },
    ]),
    Employee.find()
      .populate('department', 'name code')
      .sort({ createdAt: -1 })
      .limit(5)
      .select('employeeId fullName email designation employmentStatus joiningDate createdAt department avatarUrl'),
    LeaveRequest.find()
      .populate('employee', 'fullName employeeId')
      .sort({ updatedAt: -1 })
      .limit(5),
    Attendance.find()
      .populate('employee', 'fullName employeeId')
      .sort({ createdAt: -1 })
      .limit(4),
  ]);

  const holidayMap = new Map();
  for (const h of trendHolidays) {
    holidayMap.set(formatDateKey(h.date), h);
  }

  const todayHoliday = holidayMap.get(todayKey) || null;
  const todayDayMeta = classifyCalendarDay(todayKey, schedule, todayHoliday);
  const isTodayHoliday = Boolean(todayDayMeta.isWeeklyOff || todayDayMeta.isPaidHoliday);

  const todaySummary = {
    dayType: todayDayMeta.dayType,
    isHoliday: isTodayHoliday,
    isWeeklyOff: Boolean(todayDayMeta.isWeeklyOff),
    isSpecialWorkingDay: todayDayMeta.dayType === 'Special Working Day',
    holidayName: todayHoliday
      ? `${todayHoliday.nameEn}${todayHoliday.nameMr ? ` (${todayHoliday.nameMr})` : ''}`
      : todayDayMeta.isWeeklyOff
      ? 'Weekly Off (Saturday / Sunday)'
      : '',
    present: 0,
    absent: 0,
    halfDay: 0,
    workedOnHoliday: 0,
    hrMarkedPresentHoliday: 0,
    hrMarkedAbsentHoliday: 0,
    marked: 0,
  };

  // Build continuous 7-day trend array in IST
  const trendMap = new Map();
  const dayMetaMap = new Map();
  for (let i = 6; i >= 0; i -= 1) {
    const day = new Date(today.getTime() - i * 24 * 60 * 60 * 1000);
    const key = formatDateKey(day);
    const hol = holidayMap.get(key) || null;
    const meta = classifyCalendarDay(key, schedule, hol);
    dayMetaMap.set(key, { meta, hol });
    trendMap.set(key, {
      date: key,
      label: day.toLocaleDateString('en-IN', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }),
      dayType: meta.dayType,
      isHoliday: Boolean(meta.isWeeklyOff || meta.isPaidHoliday),
      Present: 0,
      Absent: 0,
      'Half Day': 0,
      [STATUS_WORKED_ON_HOLIDAY]: 0,
      [STATUS_HR_MARKED_PRESENT_HOLIDAY]: 0,
    });
  }

  for (const att of trendAttendance) {
    const key = formatDateKey(att.date);
    const info = dayMetaMap.get(key);
    if (!info) continue;
    const classified = classifyAttendanceRecordForDay(att, info.meta, info.hol);
    const entry = trendMap.get(key);

    if (entry) {
      if (classified.isWorkedOnHoliday) {
        entry[STATUS_WORKED_ON_HOLIDAY] += 1;
      } else if (classified.isHrMarkedPresentHoliday) {
        entry[STATUS_HR_MARKED_PRESENT_HOLIDAY] += 1;
      } else if (classified.countsAsNormalPresent) {
        entry.Present += 1;
      } else if (classified.countsAsNormalHalfDay) {
        entry['Half Day'] += 1;
      } else if (classified.countsAsNormalAbsent) {
        entry.Absent += 1;
      }
    }

    if (key === todayKey) {
      todaySummary.marked += 1;
      if (classified.isWorkedOnHoliday) {
        todaySummary.workedOnHoliday += 1;
      } else if (classified.isHrMarkedPresentHoliday) {
        todaySummary.hrMarkedPresentHoliday += 1;
      } else if (classified.isHrMarkedAbsentHoliday) {
        todaySummary.hrMarkedAbsentHoliday += 1;
      } else if (classified.countsAsNormalPresent) {
        todaySummary.present += 1;
      } else if (classified.countsAsNormalHalfDay) {
        todaySummary.halfDay += 1;
      } else if (classified.countsAsNormalAbsent) {
        todaySummary.absent += 1;
      }
    }
  }

  // Compose recent activity feed (holiday-aware labels while keeping raw DB records untouched)
  const activity = [];
  for (const emp of recentEmployees.slice(0, 4)) {
    activity.push({
      id: `emp-${emp._id}`,
      type: 'employee',
      title: `${emp.fullName} added`,
      subtitle: `${emp.designation} • ${emp.department?.name || 'Unassigned'}`,
      status: emp.employmentStatus,
      timestamp: emp.createdAt,
    });
  }
  for (const lv of recentLeaves) {
    activity.push({
      id: `leave-${lv._id}`,
      type: 'leave',
      title: `${lv.employee?.fullName || 'Employee'} • ${lv.leaveType} leave`,
      subtitle: `${lv.totalDays} day(s) — ${lv.status}`,
      status: lv.status,
      timestamp: lv.updatedAt || lv.createdAt,
    });
  }
  for (const att of recentAttendance) {
    const dk = formatDateKey(att.date);
    const info = dayMetaMap.get(dk) || {
      meta: classifyCalendarDay(dk, schedule, holidayMap.get(dk) || null),
      hol: holidayMap.get(dk) || null,
    };
    const classified = classifyAttendanceRecordForDay(att, info.meta, info.hol);
    const displayStatus = classified.displayStatus || att.status;
    activity.push({
      id: `att-${att._id}`,
      type: 'attendance',
      title: `${att.employee?.fullName || 'Employee'} • ${displayStatus}`,
      subtitle: `Date: ${dk}${classified.isHoliday ? ` (${info.meta.dayType})` : ''}`,
      status: displayStatus,
      timestamp: att.createdAt,
    });
  }

  activity.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return sendSuccess(res, 200, 'Admin dashboard summary retrieved.', {
    stats: {
      totalEmployees,
      activeEmployees,
      onLeaveEmployees,
      departmentCount,
      pendingLeaves,
      todayAttendance: todaySummary,
    },
    attendanceTrend: Array.from(trendMap.values()),
    departmentBreakdown,
    recentEmployees,
    recentActivity: activity.slice(0, 8),
  });
});

// @desc    Get Employee Dashboard summary for the logged-in employee
// @route   GET /api/dashboard/employee
// @access  Private
const getEmployeeDashboard = asyncHandler(async (req, res) => {
  if (!req.employee) {
    return sendSuccess(res, 200, 'Employee dashboard retrieved.', {
      employee: null,
      attendanceSummary: {
        present: 0,
        absent: 0,
        halfDay: 0,
        workedOnHoliday: 0,
        hrMarkedPresentHoliday: 0,
        total: 0,
      },
      leaveSummary: { pending: 0, approved: 0, rejected: 0, total: 0 },
      recentAttendance: [],
      recentLeaves: [],
    });
  }

  const now = new Date();
  const todayKey = getISTDateKey(now);
  const [yr, mo] = todayKey.split('-').map(Number);
  const monthStart = new Date(Date.UTC(yr, mo - 1, 1));

  const [employee, schedule, monthHolidays, monthAttendance, leaveAgg, recentAttendance, recentLeaves] =
    await Promise.all([
      Employee.findById(req.employee._id).populate('department', 'name code'),
      getOrCreateOfficeSchedule(),
      Holiday.find({ date: { $gte: monthStart }, isPublished: true }).lean(),
      Attendance.find({
        employee: req.employee._id,
        date: { $gte: monthStart },
      }).lean(),
      LeaveRequest.aggregate([
        { $match: { employee: req.employee._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Attendance.find({ employee: req.employee._id }).sort({ date: -1 }).limit(6).lean(),
      LeaveRequest.find({ employee: req.employee._id })
        .populate('reviewedBy', 'name')
        .sort({ createdAt: -1 })
        .limit(5),
    ]);

  const holidayMap = new Map();
  for (const h of monthHolidays) holidayMap.set(formatDateKey(h.date), h);

  const attendanceSummary = monthAttendance.reduce(
    (acc, rec) => {
      const dk = formatDateKey(rec.date);
      const hol = holidayMap.get(dk) || null;
      const meta = classifyCalendarDay(dk, schedule, hol);
      const classified = classifyAttendanceRecordForDay(rec, meta, hol);
      acc.total += 1;
      if (classified.isWorkedOnHoliday) acc.workedOnHoliday += 1;
      else if (classified.isHrMarkedPresentHoliday) acc.hrMarkedPresentHoliday += 1;
      else if (classified.countsAsNormalPresent) acc.present += 1;
      else if (classified.countsAsNormalAbsent) acc.absent += 1;
      else if (classified.countsAsNormalHalfDay) acc.halfDay += 1;
      return acc;
    },
    { present: 0, absent: 0, halfDay: 0, workedOnHoliday: 0, hrMarkedPresentHoliday: 0, total: 0 }
  );

  const enrichedRecentAttendance = recentAttendance.map((rec) => {
    const dk = formatDateKey(rec.date);
    const hol = holidayMap.get(dk) || null;
    const meta = classifyCalendarDay(dk, schedule, hol);
    const classified = classifyAttendanceRecordForDay(rec, meta, hol);
    const metrics = computeAttendanceMetrics(rec, now, { isHoliday: classified.isHoliday });
    return {
      ...rec,
      totalDurationSeconds: metrics.totalDurationSeconds,
      totalBreakSeconds: metrics.totalBreakSeconds,
      netWorkingSeconds: metrics.netWorkingSeconds,
      currentBreakSeconds: metrics.currentBreakSeconds,
      hasWorkingHours: metrics.hasWorkingHours,
      displayStatus: classified.displayStatus || rec.status,
      isHoliday: classified.isHoliday,
      dayType: meta.dayType,
    };
  });

  const leaveSummary = { pending: 0, approved: 0, rejected: 0, total: 0 };
  for (const row of leaveAgg) {
    if (row._id === 'Pending') leaveSummary.pending = row.count;
    if (row._id === 'Approved') leaveSummary.approved = row.count;
    if (row._id === 'Rejected') leaveSummary.rejected = row.count;
    leaveSummary.total += row.count;
  }

  return sendSuccess(res, 200, 'Employee dashboard summary retrieved.', {
    employee,
    attendanceSummary,
    leaveSummary,
    recentAttendance: enrichedRecentAttendance,
    recentLeaves,
  });
});

module.exports = { getAdminDashboard, getEmployeeDashboard };
