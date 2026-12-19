import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, CalendarClock, CalendarDays, Clock, CheckCircle2, AlertCircle, ArrowRight } from 'lucide-react';
import { attendanceService, dashboardService } from '../services/hrService';
import { useAuth } from '../context/AuthContext';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import AttendanceTracker from '../components/AttendanceTracker';
import { formatDate, formatDurationShort, getErrorMessage } from '../utils/formatters';

const EmployeeDashboardPage = () => {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [workSummary, setWorkSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [result, summaryResult] = await Promise.all([
        dashboardService.getEmployeeDashboard(),
        attendanceService.getSummary(),
      ]);
      setData(result);
      setWorkSummary(summaryResult);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  if (loading) {
    return <LoadingSpinner label="Loading your dashboard..." />;
  }

  if (error) {
    return (
      <div className="card flex flex-col items-center justify-center gap-3 p-10 text-center">
        <AlertCircle className="h-8 w-8 text-rose-500" />
        <p className="text-sm font-medium text-slate-900">{error}</p>
        <button type="button" onClick={fetchDashboard} className="btn-secondary">
          Retry
        </button>
      </div>
    );
  }

  const { employee, attendanceSummary, leaveSummary, recentAttendance, recentLeaves } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Welcome back, {employee?.fullName || user?.name}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {employee
              ? `${employee.designation} • ${employee.department?.name || '—'} • ID: ${employee.employeeId}`
              : 'Your personal workspace overview.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/calendar" className="btn-secondary">
            <CalendarDays className="h-4 w-4" />
            Calendar
          </Link>
          <Link to="/profile" className="btn-secondary">
            My Profile
          </Link>
          <Link to="/leaves" className="btn-primary">
            <CalendarClock className="h-4 w-4" />
            Request Leave
          </Link>
        </div>
      </div>

      {/* Live Daily Check-In / Break / Resume / Check-Out Tracker */}
      <AttendanceTracker onUpdated={() => fetchDashboard()} />

      {/* Daily / Weekly / Monthly / Yearly Working Hours Summary */}
      {workSummary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <StatCard
            title="Today Net Hours"
            value={formatDurationShort(workSummary.daily.netWorkingSeconds)}
            subtitle={`Break: ${formatDurationShort(workSummary.daily.breakSeconds)}`}
            icon={Clock}
            accent="emerald"
          />
          <StatCard
            title="This Week (Mon–Sun)"
            value={formatDurationShort(workSummary.weekly.netWorkingSeconds)}
            subtitle={`${workSummary.weekly.present} Present • ${workSummary.weekly.lateArrivals} Late`}
            icon={CalendarCheck}
            accent="indigo"
          />
          <StatCard
            title="This Month"
            value={formatDurationShort(workSummary.monthly.netWorkingSeconds)}
            subtitle={`${workSummary.monthly.halfDay} Half • ${workSummary.holidaysCount.monthlyWeekdayHolidays} Holiday(s)`}
            icon={CalendarDays}
            accent="amber"
          />
          <StatCard
            title={`Year ${workSummary.year}`}
            value={formatDurationShort(workSummary.yearly.netWorkingSeconds)}
            subtitle={`${workSummary.yearly.overtimeMinutes}m OT • ${workSummary.holidaysCount.yearlyWeekdayHolidays} Wkday Hols`}
            icon={CheckCircle2}
            accent="slate"
          />
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Present (This Month)"
          value={attendanceSummary.present}
          subtitle={`${attendanceSummary.total} day(s) recorded`}
          icon={CalendarCheck}
          accent="emerald"
        />
        <StatCard
          title="Half Day / Absent"
          value={`${attendanceSummary.halfDay} / ${attendanceSummary.absent}`}
          subtitle="Current month summary"
          icon={Clock}
          accent="amber"
        />
        <StatCard
          title="Pending Leaves"
          value={leaveSummary.pending}
          subtitle="Awaiting approval"
          icon={CalendarClock}
          accent={leaveSummary.pending > 0 ? 'amber' : 'slate'}
        />
        <StatCard
          title="Approved Leaves"
          value={leaveSummary.approved}
          subtitle={`${leaveSummary.rejected} rejected total`}
          icon={CheckCircle2}
          accent="indigo"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Attendance */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent Attendance</h3>
            <Link
              to="/attendance"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              View history
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentAttendance.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              No attendance records yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentAttendance.map((rec) => (
                <li key={rec._id} className="flex items-center justify-between px-5 py-3.5">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{formatDate(rec.date)}</p>
                    <p className="text-xs text-slate-500">
                      {rec.checkInTime ? `In: ${rec.checkInTime}` : 'No check-in logged'}
                      {rec.checkOutTime ? ` • Out: ${rec.checkOutTime}` : ''}
                      {rec.hasWorkingHours || rec.checkInAt
                        ? ` • Net: ${formatDurationShort(rec.netWorkingSeconds)}`
                        : ' • Not Recorded'}
                    </p>
                  </div>
                  <StatusBadge status={rec.displayStatus || rec.status} />
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Leaves */}
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent Leave Requests</h3>
            <Link
              to="/leaves"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              Manage leaves
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentLeaves.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">
              You haven&apos;t submitted any leave requests yet.
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentLeaves.map((lv) => (
                <li key={lv._id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">
                      {lv.leaveType} Leave ({lv.totalDays} day{lv.totalDays > 1 ? 's' : ''})
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {formatDate(lv.startDate)} – {formatDate(lv.endDate)}
                    </p>
                  </div>
                  <StatusBadge status={lv.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default EmployeeDashboardPage;
