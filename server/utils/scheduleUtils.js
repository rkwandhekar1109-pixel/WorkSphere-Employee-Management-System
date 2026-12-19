const OfficeSchedule = require('../models/OfficeSchedule');
const { IST_TIMEZONE, formatISTTime, formatDateKey } = require('./dateUtils');

const DEFAULT_SCHEDULE = {
  key: 'default',
  workingDays: [1, 2, 3, 4, 5],
  openTime: '09:00',
  closeTime: '18:00',
  halfDayOpenTime: '09:00',
  halfDayCloseTime: '13:30',
  timezone: IST_TIMEZONE,
  lateGraceMinutes: 15,
  earlyDepartureGraceMinutes: 15,
  halfDayThresholdMinutes: 240,
  fullDayThresholdMinutes: 480,
  standardBreakMinutes: 60,
  overtimeAfterMinutes: 480,
};

/**
 * Converts "HH:mm" to minutes since midnight.
 */
const timeToMinutes = (hhmm = '09:00') => {
  const [h, m] = String(hhmm).split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
};

/**
 * Converts a YYYY-MM-DD key to Indian date string DD-MM-YYYY.
 */
const formatDDMMYYYY = (dateKey) => {
  if (!dateKey || typeof dateKey !== 'string') return '';
  const parts = dateKey.slice(0, 10).split('-');
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}-${parts[1]}-${parts[0]}`;
};

/**
 * Gets (or creates) the singleton OfficeSchedule configuration document.
 */
const getOrCreateOfficeSchedule = async () => {
  let schedule = await OfficeSchedule.findOne({ key: 'default' });
  if (!schedule) {
    schedule = await OfficeSchedule.create(DEFAULT_SCHEDULE);
  }
  return schedule;
};

/**
 * Gets UTC weekday (0=Sun..6=Sat) for a YYYY-MM-DD date key.
 */
const getWeekdayFromDateKey = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
};

/**
 * Classifies a calendar day based on office weekly-off rules and holiday overrides.
 * Ensures a festival falling on Saturday/Sunday is flagged (`isHolidayOnWeekend`) so it is NEVER double-counted.
 */
const classifyCalendarDay = (dateKey, schedule, holiday = null) => {
  const weekday = getWeekdayFromDateKey(dateKey);
  const workingDays = Array.isArray(schedule?.workingDays) ? schedule.workingDays : [1, 2, 3, 4, 5];
  const isWeeklyOff = !workingDays.includes(weekday);

  if (holiday && holiday.type === 'Special Working Day') {
    return {
      dayType: 'Special Working Day',
      isWeeklyOff: false,
      isWorkingDay: true,
      isPaidHoliday: false,
      isHolidayOnWeekend: false,
      openTime: holiday.halfDayOpenTime || schedule.openTime,
      closeTime: holiday.halfDayCloseTime || schedule.closeTime,
    };
  }

  if (holiday && holiday.type === 'Full Day Holiday') {
    return {
      dayType: isWeeklyOff ? 'Weekly Off' : 'Full Day Holiday',
      isWeeklyOff,
      isWorkingDay: false,
      isPaidHoliday: !isWeeklyOff, // Never double-count weekend festivals
      isHolidayOnWeekend: isWeeklyOff,
      openTime: schedule.openTime,
      closeTime: schedule.closeTime,
    };
  }

  if (holiday && holiday.type === 'Half Day Holiday') {
    return {
      dayType: isWeeklyOff ? 'Weekly Off' : 'Half Day Holiday',
      isWeeklyOff,
      isWorkingDay: !isWeeklyOff,
      isPaidHoliday: false,
      isHolidayOnWeekend: isWeeklyOff,
      openTime: holiday.halfDayOpenTime || schedule.halfDayOpenTime,
      closeTime: holiday.halfDayCloseTime || schedule.halfDayCloseTime,
    };
  }

  if (isWeeklyOff) {
    return {
      dayType: 'Weekly Off',
      isWeeklyOff: true,
      isWorkingDay: false,
      isPaidHoliday: false,
      isHolidayOnWeekend: Boolean(holiday),
      openTime: schedule.openTime,
      closeTime: schedule.closeTime,
    };
  }

  if (holiday && holiday.type === 'Optional Holiday') {
    return {
      dayType: 'Optional Holiday',
      isWeeklyOff: false,
      isWorkingDay: true,
      isPaidHoliday: false,
      isHolidayOnWeekend: false,
      openTime: schedule.openTime,
      closeTime: schedule.closeTime,
    };
  }

  return {
    dayType: 'Working Day',
    isWeeklyOff: false,
    isWorkingDay: true,
    isPaidHoliday: false,
    isHolidayOnWeekend: false,
    openTime: schedule.openTime,
    closeTime: schedule.closeTime,
  };
};

/**
 * Evaluates late arrival at check-in time in Asia/Kolkata.
 */
const evaluateCheckIn = (checkInAt, schedule, holiday = null) => {
  const dateKey = formatDateKey(checkInAt);
  const effectiveOpen =
    holiday && holiday.type === 'Half Day Holiday'
      ? holiday.halfDayOpenTime || schedule.halfDayOpenTime
      : schedule.openTime;

  const arrivalHHMM = formatISTTime(checkInAt);
  const arrivalMinutes = timeToMinutes(arrivalHHMM);
  const openMinutes = timeToMinutes(effectiveOpen);
  const grace = Number(schedule.lateGraceMinutes ?? 15);

  const lateRaw = arrivalMinutes - openMinutes;
  const isLate = lateRaw > grace;
  const lateByMinutes = isLate ? lateRaw : 0;

  const statusReason = isLate
    ? `Checked in at ${arrivalHHMM} IST (${lateByMinutes} min after ${effectiveOpen} opening).`
    : `Checked in on time at ${arrivalHHMM} IST (date ${formatDDMMYYYY(dateKey)}).`;

  return {
    isLate,
    lateByMinutes,
    statusReason,
  };
};

/**
 * Evaluates early departure, overtime, final attendance status, and clear human-readable reason at checkout.
 */
const evaluateCheckOut = (checkInAt, checkOutAt, netWorkingSeconds, schedule, holiday = null) => {
  const isHalfDayHoliday = holiday && holiday.type === 'Half Day Holiday';
  const effectiveClose = isHalfDayHoliday
    ? holiday.halfDayCloseTime || schedule.halfDayCloseTime
    : schedule.closeTime;

  const checkOutHHMM = formatISTTime(checkOutAt);
  const checkOutMinutes = timeToMinutes(checkOutHHMM);
  const closeMinutes = timeToMinutes(effectiveClose);
  const earlyGrace = Number(schedule.earlyDepartureGraceMinutes ?? 15);

  const earlyRaw = closeMinutes - checkOutMinutes;
  const isEarlyDeparture = earlyRaw > earlyGrace;
  const earlyByMinutes = isEarlyDeparture ? earlyRaw : 0;

  const netMinutes = Math.floor(netWorkingSeconds / 60);
  const halfDayThreshold = Number(schedule.halfDayThresholdMinutes ?? 240);
  const fullDayThreshold = isHalfDayHoliday
    ? halfDayThreshold
    : Number(schedule.fullDayThresholdMinutes ?? 450);
  const overtimeAfter = Number(schedule.overtimeAfterMinutes ?? 540);

  const overtimeMinutes = netMinutes > overtimeAfter ? netMinutes - overtimeAfter : 0;

  const checkInInfo = evaluateCheckIn(checkInAt, schedule, holiday);

  const hrs = Math.floor(netMinutes / 60);
  const mins = netMinutes % 60;
  const netLabel = `${hrs}h ${mins}m`;

  let status = 'Present';
  const reasons = [];

  if (netMinutes < halfDayThreshold) {
    status = 'Absent';
    reasons.push(
      `Net work ${netLabel} is below minimum half-day threshold (${Math.floor(halfDayThreshold / 60)}h ${halfDayThreshold % 60}m).`
    );
  } else if (netMinutes < fullDayThreshold) {
    status = 'Half Day';
    reasons.push(
      `Net work ${netLabel} is below full-day threshold (${Math.floor(fullDayThreshold / 60)}h ${fullDayThreshold % 60}m).`
    );
  } else {
    status = 'Present';
    reasons.push(`Net work ${netLabel} met full-day requirement.`);
  }

  if (checkInInfo.isLate) {
    reasons.push(`Late arrival by ${checkInInfo.lateByMinutes} min.`);
  }
  if (isEarlyDeparture) {
    reasons.push(`Early departure by ${earlyByMinutes} min.`);
  }
  if (overtimeMinutes > 0) {
    reasons.push(`Overtime: ${overtimeMinutes} min.`);
  }

  return {
    status,
    isLate: checkInInfo.isLate,
    lateByMinutes: checkInInfo.lateByMinutes,
    isEarlyDeparture,
    earlyByMinutes,
    overtimeMinutes,
    statusReason: reasons.join(' '),
  };
};

/**
 * Classifies an attendance record (or lack thereof) with holiday / weekly-off awareness.
 *
 * Rules:
 * - Special Working Days are already classified as `isWorkingDay: true, isWeeklyOff: false, isPaidHoliday: false`
 *   by `classifyCalendarDay`, so normal attendance rules automatically apply to them.
 * - On Weekly Offs and published Full Day Holidays:
 *   - Actual employee check-in session (`att.checkInAt`) -> `Worked on Holiday` (keeps live session/breaks/hours)
 *   - HR manually marked Present / Half Day (no `checkInAt`) -> `HR Marked Present – Holiday`
 *   - HR manually marked Absent (no `checkInAt`) -> `Holiday` (preserved in DB; NO absent penalty!)
 *   - No record -> `Holiday`
 * - Never deletes or overwrites stored MongoDB attendance records.
 */
const STATUS_WORKED_ON_HOLIDAY = 'Worked on Holiday';
const STATUS_HR_MARKED_PRESENT_HOLIDAY = 'HR Marked Present – Holiday';

const classifyAttendanceRecordForDay = (att, dayMeta, holiday = null) => {
  const isNonWorkingHoliday = Boolean(dayMeta && (dayMeta.isWeeklyOff || dayMeta.isPaidHoliday));
  const holidayLabel = holiday
    ? `${holiday.nameEn}${holiday.nameMr ? ` (${holiday.nameMr})` : ''}`
    : 'Weekly Off (Saturday / Sunday)';

  if (isNonWorkingHoliday) {
    if (att) {
      const hasRealWorkSession = Boolean(att.checkInAt);
      if (hasRealWorkSession) {
        return {
          isHoliday: true,
          holidayLabel,
          isWorkedOnHoliday: true,
          isHrMarkedPresentHoliday: false,
          isHrMarkedAbsentHoliday: false,
          liveStatus: STATUS_WORKED_ON_HOLIDAY,
          displayStatus: STATUS_WORKED_ON_HOLIDAY,
          countsAsNormalPresent: false,
          countsAsNormalHalfDay: false,
          countsAsNormalAbsent: false,
          reason:
            att.statusReason ||
            att.notes ||
            `Employee checked in and worked on ${holidayLabel}.`,
        };
      }

      if (att.status === 'Absent') {
        return {
          isHoliday: true,
          holidayLabel,
          isWorkedOnHoliday: false,
          isHrMarkedPresentHoliday: false,
          isHrMarkedAbsentHoliday: true,
          liveStatus: 'Holiday',
          displayStatus: 'Holiday',
          countsAsNormalPresent: false,
          countsAsNormalHalfDay: false,
          countsAsNormalAbsent: false,
          reason: `${holidayLabel} — HR record ("Absent") preserved; no absent penalty applies on a holiday.`,
        };
      }

      // HR manually marked Present or Half Day on a Weekly Off / Holiday without an actual check-in session
      return {
        isHoliday: true,
        holidayLabel,
        isWorkedOnHoliday: false,
        isHrMarkedPresentHoliday: true,
        isHrMarkedAbsentHoliday: false,
        liveStatus: STATUS_HR_MARKED_PRESENT_HOLIDAY,
        displayStatus: STATUS_HR_MARKED_PRESENT_HOLIDAY,
        countsAsNormalPresent: false,
        countsAsNormalHalfDay: false,
        countsAsNormalAbsent: false,
        reason: `${holidayLabel} — Manually marked "${att.status}" by HR (no live check-in session).`,
      };
    }

    return {
      isHoliday: true,
      holidayLabel,
      isWorkedOnHoliday: false,
      isHrMarkedPresentHoliday: false,
      isHrMarkedAbsentHoliday: false,
      liveStatus: 'Holiday',
      displayStatus: 'Holiday',
      countsAsNormalPresent: false,
      countsAsNormalHalfDay: false,
      countsAsNormalAbsent: false,
      reason: holidayLabel,
    };
  }

  // Normal Working Day or Special Working Day
  if (!att) {
    return {
      isHoliday: false,
      holidayLabel: '',
      isWorkedOnHoliday: false,
      isHrMarkedPresentHoliday: false,
      isHrMarkedAbsentHoliday: false,
      liveStatus: null, // Caller resolves On Leave / Not Checked In / Absent based on cutoff & date
      displayStatus: null,
      countsAsNormalPresent: false,
      countsAsNormalHalfDay: false,
      countsAsNormalAbsent: false,
      reason: '',
    };
  }

  if (att.status === 'Absent' && !att.checkInAt) {
    return {
      isHoliday: false,
      holidayLabel: '',
      isWorkedOnHoliday: false,
      isHrMarkedPresentHoliday: false,
      isHrMarkedAbsentHoliday: false,
      liveStatus: 'Absent',
      displayStatus: 'Absent',
      countsAsNormalPresent: false,
      countsAsNormalHalfDay: false,
      countsAsNormalAbsent: true,
      reason: att.statusReason || att.notes || 'Marked Absent',
    };
  }

  let liveStatus = 'Present';
  if (att.sessionState === 'On Break') {
    liveStatus = 'On Break';
  } else if (att.sessionState === 'Working') {
    liveStatus = 'Present';
  } else if (att.sessionState === 'Completed' || att.checkOutAt || att.checkOutTime) {
    liveStatus = 'Checked Out';
  } else {
    liveStatus = att.status === 'Half Day' ? 'Checked Out' : 'Present';
  }

  return {
    isHoliday: false,
    holidayLabel: '',
    isWorkedOnHoliday: false,
    isHrMarkedPresentHoliday: false,
    isHrMarkedAbsentHoliday: false,
    liveStatus,
    displayStatus: att.status,
    countsAsNormalPresent: att.status === 'Present',
    countsAsNormalHalfDay: att.status === 'Half Day',
    countsAsNormalAbsent: att.status === 'Absent',
    reason: att.statusReason || att.notes || '',
  };
};

module.exports = {
  DEFAULT_SCHEDULE,
  STATUS_WORKED_ON_HOLIDAY,
  STATUS_HR_MARKED_PRESENT_HOLIDAY,
  timeToMinutes,
  formatDDMMYYYY,
  getOrCreateOfficeSchedule,
  getWeekdayFromDateKey,
  classifyCalendarDay,
  classifyAttendanceRecordForDay,
  evaluateCheckIn,
  evaluateCheckOut,
};
