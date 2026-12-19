import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  Activity,
  Coffee,
  LogOut,
  CalendarOff,
  CalendarDays,
  RefreshCw,
  Download,
  Search,
  ArrowUpDown,
  Clock,
  AlertCircle,
} from 'lucide-react';
import { dashboardService, departmentService, employeeService } from '../services/hrService';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import StatusBadge from './StatusBadge';
import Modal from './Modal';
import LoadingSpinner from './LoadingSpinner';
import UserAvatar from './UserAvatar';
import {
  formatDurationHMS,
  formatDurationShort,
  formatISTTime,
  formatMinutesShort,
  getErrorMessage,
} from '../utils/formatters';

const PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'custom', label: 'Custom Range' },
];

const POLL_INTERVAL_MS = 5000;

const HrLiveMonitoring = () => {
  const toast = useToast();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [departments, setDepartments] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [preset, setPreset] = useState('today');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');

  const [selectedRow, setSelectedRow] = useState(null);

  // Server-synced live clock & IST date rollover detector
  const clockOffsetRef = useRef(0);
  const lastDateKeyRef = useRef('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);

  useEffect(() => {
    Promise.all([
      departmentService.list(),
      employeeService.list({ limit: 100, sortBy: 'fullName', order: 'asc' }),
    ])
      .then(([depts, emps]) => {
        setDepartments(depts || []);
        setEmployees(emps.data || []);
      })
      .catch(() => {});
  }, []);

  const buildQueryParams = useCallback(() => {
    const params = {
      preset,
      sortBy,
      order: sortOrder,
    };
    if (preset === 'custom') {
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
    }
    if (departmentFilter) params.department = departmentFilter;
    if (employeeFilter) params.employee = employeeFilter;
    if (statusFilter) params.status = statusFilter;
    if (debouncedSearch.trim()) params.search = debouncedSearch.trim();
    return params;
  }, [preset, startDate, endDate, departmentFilter, employeeFilter, statusFilter, debouncedSearch, sortBy, sortOrder]);

  const fetchMonitoring = useCallback(
    async (isBackground = false) => {
      if (preset === 'custom' && (!startDate || !endDate)) {
        return;
      }
      if (isBackground) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError('');
      try {
        const result = await dashboardService.getLiveMonitoring(buildQueryParams());
        setData(result);
        const serverMs = new Date(result.serverTime).getTime();
        if (!Number.isNaN(serverMs)) {
          clockOffsetRef.current = serverMs - Date.now();
          setNowMs(serverMs);
          setLastUpdatedAt(result.serverTime);
        }
      } catch (err) {
        if (!isBackground) {
          setError(getErrorMessage(err, 'Failed to load live attendance monitoring.'));
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [preset, startDate, endDate, buildQueryParams]
  );

  useEffect(() => {
    fetchMonitoring(false);
  }, [fetchMonitoring]);

  // Automatic 10-second polling + IST midnight date rollover refresh
  useEffect(() => {
    if (!autoRefresh) return undefined;
    const interval = setInterval(() => {
      const currentISTKey = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date(Date.now() + clockOffsetRef.current));
      if (lastDateKeyRef.current && currentISTKey !== lastDateKeyRef.current) {
        lastDateKeyRef.current = currentISTKey;
        fetchMonitoring(false);
        return;
      }
      lastDateKeyRef.current = currentISTKey;
      fetchMonitoring(true);
    }, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [autoRefresh, fetchMonitoring]);

  // Local 1-second tick for live working/break durations (server-synced)
  useEffect(() => {
    const tick = setInterval(() => {
      setNowMs(Date.now() + clockOffsetRef.current);
    }, 1000);
    return () => clearInterval(tick);
  }, []);

  const handleSort = (col) => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortOrder('asc');
    }
  };

  const handleExport = async () => {
    if (preset === 'custom' && (!startDate || !endDate)) {
      toast.error('Please select both start and end dates before exporting.');
      return;
    }
    setExporting(true);
    try {
      const response = await dashboardService.exportLiveMonitoringCsv(buildQueryParams());
      const blob = new Blob([response.data], { type: 'text/csv;charset=utf-8;' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const disposition = response.headers?.['content-disposition'] || '';
      const match = disposition.match(/filename="?([^"]+)"?/i);
      link.download = match ? match[1] : `worksphere-attendance-${preset}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Attendance report exported (Excel-compatible CSV).');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to export attendance report.'));
    } finally {
      setExporting(false);
    }
  };

  /**
   * Computes live ticking durations for active Working / On Break rows using server clock.
   */
  const computeLiveRowTimes = (row) => {
    if (!row.checkInAt || row.sessionState === 'Completed') {
      return {
        grossSeconds: row.grossWorkingSeconds || 0,
        netSeconds: row.netWorkingSeconds || 0,
        breakSeconds: row.totalBreakSeconds || 0,
        currentBreakSeconds: 0,
        hasWorkingHours: Boolean(row.hasWorkingHours || row.checkInAt),
      };
    }

    const checkInMs = new Date(row.checkInAt).getTime();
    const totalElapsed = Math.max(0, Math.floor((nowMs - checkInMs) / 1000));
    let breakSeconds = 0;
    let currentBreakSeconds = 0;

    for (const brk of row.breaks || []) {
      const startMs = new Date(brk.startTime).getTime();
      if (brk.endTime) {
        breakSeconds +=
          typeof brk.durationSeconds === 'number'
            ? brk.durationSeconds
            : Math.max(0, Math.floor((new Date(brk.endTime).getTime() - startMs) / 1000));
      } else {
        const live = Math.max(0, Math.floor((nowMs - startMs) / 1000));
        currentBreakSeconds = live;
        breakSeconds += live;
      }
    }

    return {
      grossSeconds: totalElapsed,
      netSeconds: Math.max(0, totalElapsed - breakSeconds),
      breakSeconds,
      currentBreakSeconds,
      hasWorkingHours: true,
    };
  };

  const cards = data?.cards || {
    totalEmployees: 0,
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
  const singleMeta = data?.singleDayMeta || null;
  const isSingleHoliday = Boolean(
    singleMeta && (singleMeta.isWeeklyOff || singleMeta.isPaidHoliday)
  );

  const report = data?.reportSummary;
  const rows = data?.rows || [];

  const summaryCards = [
    { title: 'Total Employees', value: cards.totalEmployees, icon: Users, color: 'bg-brand-50 text-brand-600' },
    { title: 'Present Today', value: cards.presentToday, icon: UserCheck, color: 'bg-emerald-50 text-emerald-600' },
    {
      title: 'Absent Today',
      value: cards.absentToday,
      subtitle: cards.notCheckedIn > 0 ? `${cards.notCheckedIn} not checked in yet` : '',
      icon: UserX,
      color: 'bg-rose-50 text-rose-600',
    },
    { title: 'Currently Working', value: cards.currentlyWorking, icon: Activity, color: 'bg-emerald-50 text-emerald-700' },
    { title: 'Currently On Break', value: cards.currentlyOnBreak, icon: Coffee, color: 'bg-orange-50 text-orange-600' },
    { title: 'Checked Out', value: cards.checkedOut, icon: LogOut, color: 'bg-blue-50 text-blue-600' },
    { title: 'On Approved Leave', value: cards.onApprovedLeave, icon: CalendarOff, color: 'bg-purple-50 text-purple-600' },
    { title: 'Weekly Holidays', value: cards.weeklyHolidays, icon: CalendarDays, color: 'bg-slate-100 text-slate-600' },
  ];

  return (
    <div className="space-y-5">
      {/* Live Status Control Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 shadow-card lg:flex-row lg:items-center">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200">
            <span
              className={`h-2 w-2 rounded-full bg-emerald-500 ${
                autoRefresh ? 'animate-pulse' : ''
              }`}
            />
            {autoRefresh ? 'Live (5s)' : 'Paused'}
          </span>
          <span className="font-mono font-semibold text-slate-800">
            {new Intl.DateTimeFormat('en-GB', {
              timeZone: 'Asia/Kolkata',
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            })
              .format(new Date(nowMs))
              .replace(/\//g, '-')}{' '}
            &bull; {formatISTTime(nowMs, true)} IST
          </span>
          <span className="text-slate-500">
            Updated:{' '}
            <strong className="font-mono text-slate-700">
              {lastUpdatedAt ? formatISTTime(lastUpdatedAt, true) : '—'}
            </strong>
          </span>
          {data?.cutoffTime && (
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Clock className="h-3.5 w-3.5" />
              Cutoff: {data.cutoffTime} IST
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            {autoRefresh ? 'Pause Live' : 'Resume Live'}
          </button>
          <button
            type="button"
            onClick={() => fetchMonitoring(true)}
            disabled={refreshing}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting}
            className="btn-primary px-3.5 py-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting...' : 'Export CSV (Excel)'}
          </button>
        </div>
      </div>

      {/* Holiday / Weekly Off Banner */}
      {isSingleHoliday && (
        <div className="flex flex-col justify-between gap-2 rounded-xl border border-brand-200 bg-brand-50/70 px-4 py-3 text-xs text-brand-900 sm:flex-row sm:items-center">
          <span className="font-semibold">
            OFF &mdash;{' '}
            {singleMeta.holiday
              ? `${singleMeta.holiday.nameEn}${singleMeta.holiday.nameMr ? ` (${singleMeta.holiday.nameMr})` : ''}`
              : 'Weekly Off (Saturday / Sunday)'}
          </span>
          <span className="text-brand-700">
            No absent penalty applies &bull; 0 normal Present / Absent
            {cards.hrRecordsPreservedOnHoliday > 0
              ? ` • ${cards.hrRecordsPreservedOnHoliday} holiday record(s) preserved separately`
              : ''}
          </span>
        </div>
      )}

      {/* 8 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.title} className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${card.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
                <span className="text-xl font-semibold text-slate-900">{card.value}</span>
              </div>
              <p className="mt-2.5 text-xs font-medium leading-tight text-slate-600">{card.title}</p>
              {card.subtitle && <p className="mt-0.5 text-[10px] text-slate-400">{card.subtitle}</p>}
            </div>
          );
        })}
      </div>

      {/* Holiday Activity Breakdown (shown whenever on a holiday or holiday records exist) */}
      {(isSingleHoliday ||
        cards.workedOnHoliday > 0 ||
        cards.hrMarkedPresentHoliday > 0 ||
        cards.hrMarkedAbsentHoliday > 0) && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="card flex items-center justify-between border-indigo-200 bg-indigo-50/50 px-4 py-3">
            <div>
              <p className="text-xs font-semibold text-indigo-900">Worked on Holiday</p>
              <p className="text-[11px] text-indigo-700">Actual employee check-in sessions</p>
            </div>
            <span className="text-2xl font-semibold text-indigo-700">{cards.workedOnHoliday}</span>
          </div>
          <div className="card flex items-center justify-between border-amber-200 bg-amber-50/60 px-4 py-3">
            <div>
              <p className="text-xs font-semibold text-amber-900">HR Marked Present – Holiday</p>
              <p className="text-[11px] text-amber-700">Manual HR records preserved (no live session)</p>
            </div>
            <span className="text-2xl font-semibold text-amber-800">
              {cards.hrMarkedPresentHoliday}
            </span>
          </div>
          <div className="card flex items-center justify-between border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <p className="text-xs font-semibold text-slate-800">Preserved Holiday Records</p>
              <p className="text-[11px] text-slate-500">
                Total DB rows retained ({cards.hrMarkedAbsentHoliday} HR Absent ignored)
              </p>
            </div>
            <span className="text-2xl font-semibold text-slate-700">
              {cards.hrRecordsPreservedOnHoliday}
            </span>
          </div>
        </div>
      )}

      {/* Filters & Report Summary */}
      <div className="card space-y-4 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPreset(p.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                preset === p.key
                  ? 'bg-brand-600 text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {p.label}
            </button>
          ))}
          {preset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                aria-label="Start date"
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
              <span className="text-xs text-slate-400">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                aria-label="End date"
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee or ID..."
              className="block w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            aria-label="Filter by employee"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All Employees</option>
            {employees.map((e) => (
              <option key={e._id} value={e._id}>
                {e.fullName} ({e.employeeId})
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by attendance status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="Present">Present (Working)</option>
            <option value="On Break">On Break</option>
            <option value="Checked Out">Checked Out</option>
            <option value="Absent">Absent</option>
            <option value="On Leave">On Leave</option>
            <option value="Holiday">Holiday</option>
            <option value="Worked on Holiday">Worked on Holiday</option>
            <option value="HR Marked Present – Holiday">HR Marked Present – Holiday</option>
            <option value="Not Checked In">Not Checked In</option>
            <option value="Half Day">Half Day</option>
            <option value="Late">Late Arrivals</option>
            <option value="Early">Early Departures</option>
            <option value="Overtime">Overtime</option>
          </select>
        </div>

        {report && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
            <span>
              Range:{' '}
              <strong className="text-slate-800">
                {data.range.isSingleDay
                  ? data.range.displayStart
                  : `${data.range.displayStart} – ${data.range.displayEnd}`}
              </strong>
            </span>
            <span>
              Net Work:{' '}
              <strong className="font-mono text-emerald-700">
                {formatDurationShort(report.netWorkingSeconds)}
              </strong>
            </span>
            <span>
              Break Total:{' '}
              <strong className="font-mono text-orange-700">
                {formatDurationShort(report.totalBreakSeconds)}
              </strong>
            </span>
            <span>
              Present / Half / Absent:{' '}
              <strong className="text-slate-800">
                {report.presentCount} / {report.halfDayCount} / {report.absentCount}
              </strong>
            </span>
            {(report.workedOnHolidayCount > 0 || report.hrMarkedPresentHolidayCount > 0) && (
              <span>
                Worked on Holiday:{' '}
                <strong className="text-indigo-700">{report.workedOnHolidayCount}</strong> &bull; HR
                Marked – Holiday:{' '}
                <strong className="text-amber-800">{report.hrMarkedPresentHolidayCount}</strong>
              </span>
            )}
            <span>
              Late: <strong className="text-rose-700">{report.lateArrivals}</strong>
            </span>
            <span>
              Early Out: <strong className="text-amber-700">{report.earlyDepartures}</strong>
            </span>
            <span>
              Overtime:{' '}
              <strong className="font-mono text-indigo-700">
                {formatMinutesShort(report.overtimeMinutes)}
              </strong>
            </span>
          </div>
        )}
      </div>

      {/* Live Employee Status Table */}
      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Live Employee Attendance Status ({rows.length})
          </h3>
          <p className="text-xs text-slate-400">Click any row to view full break history</p>
        </div>

        {error ? (
          <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
            <AlertCircle className="h-7 w-7 text-rose-500" />
            <p className="text-sm font-medium text-slate-900">{error}</p>
            <button type="button" onClick={() => fetchMonitoring(false)} className="btn-secondary">
              Retry
            </button>
          </div>
        ) : loading ? (
          <LoadingSpinner label="Loading live monitoring table..." />
        ) : rows.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            No employee records match your current filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
              <thead className="bg-slate-50/80">
                <tr>
                  {[
                    { key: 'name', label: 'Employee' },
                    { key: 'department', label: 'Department' },
                    { key: 'checkIn', label: 'In / Out (IST)' },
                    { key: 'breakTime', label: 'Break' },
                    { key: 'workingHours', label: 'Gross / Net Hrs' },
                    { key: 'status', label: 'Status' },
                    { key: 'date', label: 'Last Activity' },
                  ].map((col) => (
                    <th
                      key={col.key}
                      scope="col"
                      className="whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500"
                    >
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-slate-900"
                      >
                        {col.label}
                        <ArrowUpDown className="h-3 w-3 text-slate-400" />
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {rows.map((row) => {
                  const live = computeLiveRowTimes(row);
                  return (
                    <tr
                      key={row.rowId}
                      onClick={() => setSelectedRow(row)}
                      className="cursor-pointer transition-colors hover:bg-brand-50/30"
                    >
                      <td className="max-w-[200px] px-4 py-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <UserAvatar
                            name={row.employee.fullName}
                            src={row.employee.avatarUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">
                              {row.employee.fullName}
                            </p>
                            <p className="truncate text-[11px] text-slate-500">
                              {row.employee.employeeId}
                              {!data?.range?.isSingleDay ? ` • ${row.displayDate}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-[130px] truncate px-4 py-3 text-slate-600">
                        {row.employee.department?.name || '—'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="font-mono text-xs text-slate-800">
                          {row.checkInAt
                            ? formatISTTime(row.checkInAt)
                            : row.checkInTime || (
                                <span className="font-sans text-slate-400">Not Recorded</span>
                              )}
                          {' / '}
                          {row.checkOutAt
                            ? formatISTTime(row.checkOutAt)
                            : row.checkOutTime || (
                                <span className="font-sans text-slate-400">
                                  {row.checkInAt ? 'Active' : 'Not Recorded'}
                                </span>
                              )}
                        </div>
                        {row.isLate && (
                          <span className="mt-0.5 inline-block rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700">
                            Late {row.lateByMinutes}m
                          </span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="font-mono text-xs text-orange-700">
                          {live.breakSeconds > 0 || row.breakCount > 0
                            ? `${row.breakCount || 0} (${formatDurationShort(live.breakSeconds)})`
                            : <span className="font-sans text-slate-400">0</span>}
                        </div>
                        {row.sessionState === 'On Break' && (
                          <p className="text-[10px] font-medium text-orange-600">
                            Active: {formatDurationHMS(live.currentBreakSeconds)}
                          </p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {live.hasWorkingHours ? (
                          <div>
                            <div className="font-mono text-xs font-semibold text-emerald-700">
                              Net: {formatDurationShort(live.netSeconds)}
                            </div>
                            <div className="font-mono text-[10px] text-slate-500">
                              Gross: {formatDurationShort(live.grossSeconds)}
                            </div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Not Recorded</span>
                        )}
                        <div className="flex gap-1">
                          {row.isEarlyDeparture && (
                            <span className="text-[10px] font-medium text-amber-700">
                              Early -{row.earlyByMinutes}m
                            </span>
                          )}
                          {row.overtimeMinutes > 0 && (
                            <span className="text-[10px] font-medium text-indigo-700">
                              +{row.overtimeMinutes}m OT
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <StatusBadge
                          status={row.liveStatus}
                          label={row.currentStatus || row.liveStatus}
                        />
                      </td>
                      <td className="max-w-[170px] truncate px-4 py-3 text-xs text-slate-500">
                        <span title={row.lastActivityLabel}>{row.lastActivityLabel}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Employee Attendance Details Modal */}
      <Modal
        isOpen={Boolean(selectedRow)}
        onClose={() => setSelectedRow(null)}
        title="Employee Attendance Details"
        subtitle={
          selectedRow
            ? `${selectedRow.employee.fullName} (${selectedRow.employee.employeeId}) • ${selectedRow.displayDate}`
            : ''
        }
        size="md"
        footer={
          <button type="button" onClick={() => setSelectedRow(null)} className="btn-secondary">
            Close
          </button>
        }
      >
        {selectedRow && (() => {
          const live = computeLiveRowTimes(selectedRow);
          const gross = selectedRow.checkInAt && selectedRow.sessionState !== 'Completed'
            ? Math.max(0, Math.floor((nowMs - new Date(selectedRow.checkInAt).getTime()) / 1000))
            : selectedRow.grossWorkingSeconds || 0;

          return (
            <div className="space-y-4">
              <div className="flex items-center gap-3.5 rounded-xl border border-slate-100 bg-slate-50 p-4 text-xs text-slate-600">
                <UserAvatar
                  name={selectedRow.employee.fullName}
                  src={selectedRow.employee.avatarUrl}
                  size="lg"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {selectedRow.employee.fullName}
                  </p>
                  <p className="mt-0.5 truncate">
                    ID: <span className="font-mono">{selectedRow.employee.employeeId}</span> &bull;{' '}
                    {selectedRow.employee.department?.name || '—'} &bull;{' '}
                    {selectedRow.employee.email}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusBadge
                      status={selectedRow.liveStatus}
                      label={selectedRow.currentStatus || selectedRow.liveStatus}
                    />
                    {!selectedRow.isHoliday &&
                      selectedRow.attendanceStatus &&
                      selectedRow.attendanceStatus !== selectedRow.liveStatus && (
                        <StatusBadge status={selectedRow.attendanceStatus} />
                      )}
                    {selectedRow.isLate && (
                      <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200">
                        Late by {selectedRow.lateByMinutes}m
                      </span>
                    )}
                    {selectedRow.isEarlyDeparture && (
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200">
                        Early Checkout by {selectedRow.earlyByMinutes}m
                      </span>
                    )}
                    {selectedRow.overtimeMinutes > 0 && (
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200">
                        Overtime: {formatMinutesShort(selectedRow.overtimeMinutes)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                <div className="rounded-lg border border-slate-100 bg-white p-3">
                  <p className="text-slate-500">Check In (IST)</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                    {selectedRow.checkInAt
                      ? formatISTTime(selectedRow.checkInAt, true)
                      : selectedRow.checkInTime || '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-white p-3">
                  <p className="text-slate-500">Check Out (IST)</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-900">
                    {selectedRow.checkOutAt
                      ? formatISTTime(selectedRow.checkOutAt, true)
                      : selectedRow.checkOutTime || '—'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-white p-3">
                  <p className="text-slate-500">Total Breaks</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-orange-700">
                    {selectedRow.breakCount} ({formatDurationHMS(live.breakSeconds)})
                  </p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-white p-3">
                  <p className="text-slate-500">Gross Duration</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-800">
                    {formatDurationHMS(gross)}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-100 bg-white p-3 sm:col-span-2">
                  <p className="text-slate-500">Net Working Hours (Gross − Breaks)</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-emerald-700">
                    {live.hasWorkingHours
                      ? `${formatDurationShort(live.netSeconds)} (${formatDurationHMS(live.netSeconds)})`
                      : 'Not Recorded'}
                  </p>
                </div>
              </div>

              {selectedRow.statusReason && (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  <strong>Status Reason:</strong> {selectedRow.statusReason}
                </p>
              )}

              <div>
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Break History ({selectedRow.breaks.length})
                </h4>
                {selectedRow.breaks.length === 0 ? (
                  <p className="text-xs text-slate-500">No breaks recorded for this date.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 text-xs">
                    {selectedRow.breaks.map((brk, idx) => {
                      const active = !brk.endTime && selectedRow.sessionState !== 'Completed';
                      const dur = active ? live.currentBreakSeconds : brk.durationSeconds || 0;
                      return (
                        <li
                          key={brk._id || idx}
                          className="flex items-center justify-between bg-white px-4 py-2.5"
                        >
                          <span className="font-mono text-slate-700">
                            Break #{idx + 1}: {formatISTTime(brk.startTime, true)} &rarr;{' '}
                            {brk.endTime ? formatISTTime(brk.endTime, true) : 'In progress'}
                          </span>
                          <span className="font-mono font-medium text-orange-700">
                            {formatDurationHMS(dur)}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
};

export default HrLiveMonitoring;
