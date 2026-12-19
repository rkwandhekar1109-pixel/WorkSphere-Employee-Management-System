import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LogIn,
  Coffee,
  Play,
  LogOut,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { attendanceService } from '../services/hrService';
import { useToast } from '../context/ToastContext';
import StatusBadge from './StatusBadge';
import {
  formatDurationHMS,
  formatDurationShort,
  formatISTDateLabel,
  formatISTTime,
  getErrorMessage,
} from '../utils/formatters';

const AttendanceTracker = ({ onUpdated = null }) => {
  const toast = useToast();

  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(''); // 'check-in' | 'break' | 'resume' | 'check-out'
  const [errorMsg, setErrorMsg] = useState('');

  // Server-authoritative clock offset (serverTime - browserNow) & IST midnight rollover detector
  const clockOffsetRef = useRef(0);
  const lastDateKeyRef = useRef('');
  const [serverNowMs, setServerNowMs] = useState(() => Date.now());

  const syncClock = useCallback((serverTimeIso) => {
    if (!serverTimeIso) return;
    const serverMs = new Date(serverTimeIso).getTime();
    if (!Number.isNaN(serverMs)) {
      clockOffsetRef.current = serverMs - Date.now();
      setServerNowMs(serverMs);
      lastDateKeyRef.current = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(serverMs));
    }
  }, []);

  const fetchToday = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await attendanceService.getToday();
      setSession(data);
      syncClock(data.serverTime);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to load today’s attendance status.'));
    } finally {
      setLoading(false);
    }
  }, [syncClock]);

  useEffect(() => {
    fetchToday();
  }, [fetchToday]);

  // Live 1-second tick synchronized to the server clock + IST midnight date rollover refresh
  useEffect(() => {
    const timer = setInterval(() => {
      const nextMs = Date.now() + clockOffsetRef.current;
      setServerNowMs(nextMs);
      const currentISTKey = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(nextMs));
      if (lastDateKeyRef.current && currentISTKey !== lastDateKeyRef.current) {
        lastDateKeyRef.current = currentISTKey;
        fetchToday();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [fetchToday]);

  const runAction = async (actionKey, fn, successFallback) => {
    setActionLoading(actionKey);
    setErrorMsg('');
    try {
      const res = await fn();
      setSession(res.data);
      syncClock(res.data?.serverTime);
      toast.success(res.message || successFallback);
      if (onUpdated) onUpdated(res.data?.record);
    } catch (err) {
      const message = getErrorMessage(err, 'Attendance action failed. Please try again.');
      setErrorMsg(message);
      toast.error(message);
      // Re-sync state from server in case another tab already changed it
      fetchToday();
    } finally {
      setActionLoading('');
    }
  };

  const record = session?.record || null;
  const sessionState = record?.sessionState || 'Not Started';
  const hasEmployeeProfile = session?.hasEmployeeProfile !== false;

  // Distinguish manual HR-marked Absent/Completed without live timestamps
  const isHrMarkedWithoutCheckIn =
    record && !record.checkInAt && (record.status === 'Absent' || record.checkOutTime);

  const liveMetrics = useMemo(() => {
    if (!record || !record.checkInAt) {
      return {
        totalDurationSeconds: 0,
        totalBreakSeconds: 0,
        netWorkingSeconds: 0,
        currentBreakSeconds: 0,
        activeBreak: null,
      };
    }

    const checkInMs = new Date(record.checkInAt).getTime();
    const endRefMs =
      sessionState === 'Completed' && record.checkOutAt
        ? new Date(record.checkOutAt).getTime()
        : serverNowMs;

    const totalDurationSeconds = Math.max(0, Math.floor((endRefMs - checkInMs) / 1000));

    let totalBreakSeconds = 0;
    let currentBreakSeconds = 0;
    let activeBreak = null;

    for (const brk of record.breaks || []) {
      const startMs = new Date(brk.startTime).getTime();
      if (brk.endTime) {
        totalBreakSeconds +=
          typeof brk.durationSeconds === 'number'
            ? brk.durationSeconds
            : Math.max(0, Math.floor((new Date(brk.endTime).getTime() - startMs) / 1000));
      } else if (sessionState !== 'Completed') {
        activeBreak = brk;
        currentBreakSeconds = Math.max(0, Math.floor((endRefMs - startMs) / 1000));
        totalBreakSeconds += currentBreakSeconds;
      }
    }

    const netWorkingSeconds = Math.max(0, totalDurationSeconds - totalBreakSeconds);

    return {
      totalDurationSeconds,
      totalBreakSeconds,
      netWorkingSeconds,
      currentBreakSeconds,
      activeBreak,
    };
  }, [record, sessionState, serverNowMs]);

  const isNonWorkingHoliday = Boolean(
    session?.dayMeta && (session.dayMeta.isPaidHoliday || session.dayMeta.isWeeklyOff)
  );
  const hrHolidayBadge =
    isNonWorkingHoliday && isHrMarkedWithoutCheckIn
      ? record.status === 'Absent'
        ? 'Holiday'
        : 'HR Marked Present – Holiday'
      : record?.status;

  const badgeLabel =
    sessionState === 'Completed'
      ? isNonWorkingHoliday && record?.checkInAt
        ? 'Worked on Holiday'
        : 'Attendance Completed'
      : sessionState === 'Working'
      ? isNonWorkingHoliday
        ? 'Worked on Holiday'
        : 'Working'
      : sessionState === 'On Break'
      ? 'On Break'
      : 'Not Checked In';

  if (loading) {
    return (
      <div className="card p-6">
        <div className="flex items-center gap-3 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin text-brand-600" />
          <span>Syncing today&apos;s attendance with server...</span>
        </div>
      </div>
    );
  }

  return (
    <section className="card overflow-hidden" aria-label="Daily Attendance Tracker">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 px-6 py-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-semibold text-slate-900">Today&apos;s Attendance</h3>
            <StatusBadge
              status={isHrMarkedWithoutCheckIn ? hrHolidayBadge : sessionState}
              label={isHrMarkedWithoutCheckIn ? hrHolidayBadge : badgeLabel}
            />
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {session?.displayDate || formatISTDateLabel(serverNowMs)} &bull; Server Time:{' '}
            <span className="font-mono font-medium text-slate-700">
              {formatISTTime(serverNowMs, true)} IST
            </span>
            {session?.schedule && (
              <span>
                {' '}
                &bull; Shift: {session.schedule.openTime}–{session.schedule.closeTime}
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <Clock className="h-3.5 w-3.5" />
          <span>Asia/Kolkata (IST)</span>
        </div>
      </div>

      <div className="space-y-6 p-6">
        {errorMsg && (
          <div
            className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            role="alert"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!hasEmployeeProfile ? (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Your account is not linked to an employee profile yet. Contact HR to enable daily
            attendance tracking.
          </p>
        ) : !record && session?.dayMeta && (session.dayMeta.isPaidHoliday || session.dayMeta.isWeeklyOff) ? (
          <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-5 text-center">
            <p className="text-sm font-semibold text-brand-900">
              OFF &mdash;{' '}
              {session.holiday
                ? `${session.holiday.nameEn}${session.holiday.nameMr ? ` (${session.holiday.nameMr})` : ''}`
                : 'WEEKLY OFF (Saturday / Sunday)'}
            </p>
            <p className="mt-1 text-xs text-brand-700">
              No check-in required today. You are never marked Absent on a holiday or weekly off.
            </p>
          </div>
        ) : isHrMarkedWithoutCheckIn ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center">
            <p className="text-sm font-semibold text-slate-800">
              {isNonWorkingHoliday
                ? record.status === 'Absent'
                  ? 'OFF — Weekly / Company Holiday (no absent penalty applies).'
                  : 'Today is a holiday — HR Marked Present – Holiday (no live check-in session).'
                : <>Today&apos;s attendance was recorded as <span className="text-brand-700">{record.status}</span> by HR.</>}
            </p>
            {record.notes && <p className="mt-1 text-xs text-slate-500">{record.notes}</p>}
          </div>
        ) : (
          <>
            {/* Action Buttons Area */}
            {sessionState === 'Not Started' && (
              <button
                type="button"
                onClick={() => runAction('check-in', attendanceService.checkIn, 'Checked in successfully.')}
                disabled={Boolean(actionLoading)}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-xl bg-emerald-600 px-6 py-4 text-base font-semibold tracking-wide text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto sm:min-w-[240px]"
              >
                {actionLoading === 'check-in' ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <LogIn className="h-5 w-5" />
                )}
                <span>{actionLoading === 'check-in' ? 'Checking In...' : 'CHECK IN'}</span>
              </button>
            )}

            {sessionState === 'Working' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => runAction('break', attendanceService.startBreak, 'Break started.')}
                  disabled={Boolean(actionLoading)}
                  className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-amber-500 px-6 py-4 text-base font-semibold tracking-wide text-white shadow-sm transition-colors hover:bg-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {actionLoading === 'break' ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <Coffee className="h-5 w-5" />
                  )}
                  <span>{actionLoading === 'break' ? 'Starting Break...' : 'BREAK'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    runAction('check-out', attendanceService.checkOut, 'Checked out successfully.')
                  }
                  disabled={Boolean(actionLoading)}
                  className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-rose-600 px-6 py-4 text-base font-semibold tracking-wide text-white shadow-sm transition-colors hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {actionLoading === 'check-out' ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : (
                    <LogOut className="h-5 w-5" />
                  )}
                  <span>{actionLoading === 'check-out' ? 'Checking Out...' : 'CHECK OUT'}</span>
                </button>
              </div>
            )}

            {sessionState === 'On Break' && (
              <div className="space-y-4">
                {liveMetrics.activeBreak && (
                  <div className="flex flex-col justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-2 text-sm font-medium text-amber-900">
                      <Coffee className="h-4 w-4 text-amber-600" />
                      <span>
                        Break started at{' '}
                        <span className="font-mono font-semibold">
                          {formatISTTime(liveMetrics.activeBreak.startTime, true)}
                        </span>
                      </span>
                    </div>
                    <div className="font-mono text-sm font-semibold text-amber-800">
                      Current Break: {formatDurationHMS(liveMetrics.currentBreakSeconds)}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => runAction('resume', attendanceService.resumeWork, 'Work resumed.')}
                    disabled={Boolean(actionLoading)}
                    className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-emerald-600 px-6 py-4 text-base font-semibold tracking-wide text-white shadow-sm transition-colors hover:bg-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {actionLoading === 'resume' ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Play className="h-5 w-5" />
                    )}
                    <span>{actionLoading === 'resume' ? 'Resuming...' : 'RESUME'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      runAction(
                        'check-out',
                        attendanceService.checkOut,
                        'Active break closed and checked out.'
                      )
                    }
                    disabled={Boolean(actionLoading)}
                    className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-rose-600 px-6 py-4 text-base font-semibold tracking-wide text-white shadow-sm transition-colors hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {actionLoading === 'check-out' ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <LogOut className="h-5 w-5" />
                    )}
                    <span>{actionLoading === 'check-out' ? 'Checking Out...' : 'CHECK OUT'}</span>
                  </button>
                </div>
              </div>
            )}

            {sessionState === 'Completed' && (
              <div className="flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600" />
                  <div>
                    <h4 className="text-sm font-semibold text-emerald-900">Attendance Completed</h4>
                    <p className="mt-0.5 text-xs text-emerald-700">
                      Net Working Hours:{' '}
                      <span className="font-mono font-semibold">
                        {formatDurationHMS(liveMetrics.netWorkingSeconds)}
                      </span>{' '}
                      ({formatDurationShort(liveMetrics.netWorkingSeconds)}) &bull; Check In will
                      be available again on the next working day.
                    </p>
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  Day Closed
                </span>
              </div>
            )}

            {/* Live Counters Grid */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                <p className="text-xs font-medium text-slate-500">Check In</p>
                <p className="mt-1 font-mono text-base font-semibold text-slate-900">
                  {record?.checkInAt ? formatISTTime(record.checkInAt) : record?.checkInTime || '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                <p className="text-xs font-medium text-slate-500">Check Out</p>
                <p className="mt-1 font-mono text-base font-semibold text-slate-900">
                  {record?.checkOutAt
                    ? formatISTTime(record.checkOutAt)
                    : record?.checkOutTime || '—'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                <p className="text-xs font-medium text-slate-500">
                  {sessionState === 'Completed' ? 'Net Working Hours' : 'Live Working Time'}
                </p>
                <p className="mt-1 font-mono text-base font-semibold text-emerald-700">
                  {record?.checkInAt ? formatDurationHMS(liveMetrics.netWorkingSeconds) : '00:00:00'}
                </p>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3.5">
                <p className="text-xs font-medium text-slate-500">Total Break Time</p>
                <p className="mt-1 font-mono text-base font-semibold text-amber-700">
                  {record?.checkInAt ? formatDurationHMS(liveMetrics.totalBreakSeconds) : '00:00:00'}
                </p>
              </div>
            </div>

            {sessionState === 'Completed' && record?.checkInAt && (
              <div className="space-y-1.5 text-xs text-slate-500">
                <p>
                  Total Span (Check-in to Check-out):{' '}
                  <span className="font-mono font-medium text-slate-700">
                    {formatDurationHMS(liveMetrics.totalDurationSeconds)}
                  </span>{' '}
                  &minus; Breaks:{' '}
                  <span className="font-mono font-medium text-slate-700">
                    {formatDurationHMS(liveMetrics.totalBreakSeconds)}
                  </span>{' '}
                  = Net Working Hours:{' '}
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatDurationHMS(liveMetrics.netWorkingSeconds)}
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {record.isLate && (
                    <span className="rounded bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                      Late by {record.lateByMinutes}m
                    </span>
                  )}
                  {record.isEarlyDeparture && (
                    <span className="rounded bg-amber-50 px-2 py-0.5 font-medium text-amber-700">
                      Early out by {record.earlyByMinutes}m
                    </span>
                  )}
                  {record.overtimeMinutes > 0 && (
                    <span className="rounded bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700">
                      Overtime: {record.overtimeMinutes}m
                    </span>
                  )}
                </div>
                {record.statusReason && (
                  <p className="text-slate-600">Status Reason: {record.statusReason}</p>
                )}
              </div>
            )}

            {/* Break History List */}
            {record?.breaks && record.breaks.length > 0 && (
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/80 px-4 py-2.5">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Break History ({record.breaks.length})
                  </h4>
                  <span className="font-mono text-xs font-medium text-amber-700">
                    Total: {formatDurationShort(liveMetrics.totalBreakSeconds)}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100 bg-white text-sm">
                  {record.breaks.map((brk, index) => {
                    const isActive = !brk.endTime && sessionState !== 'Completed';
                    const dur = isActive
                      ? liveMetrics.currentBreakSeconds
                      : brk.durationSeconds || 0;
                    return (
                      <li
                        key={brk._id || `${brk.startTime}-${index}`}
                        className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-50 text-xs font-semibold text-amber-700">
                            {index + 1}
                          </span>
                          <span className="font-mono text-xs text-slate-700">
                            {formatISTTime(brk.startTime, true)} &rarr;{' '}
                            {brk.endTime ? formatISTTime(brk.endTime, true) : 'In progress'}
                          </span>
                        </div>
                        <span
                          className={`font-mono text-xs font-medium ${
                            isActive ? 'text-amber-700' : 'text-slate-600'
                          }`}
                        >
                          {formatDurationHMS(dur)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};

export default AttendanceTracker;
