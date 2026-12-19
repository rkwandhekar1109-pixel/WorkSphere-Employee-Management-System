import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users,
  UserCheck,
  Building2,
  CalendarClock,
  CalendarCheck,
  UserPlus,
  ArrowRight,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { dashboardService } from '../services/hrService';
import { useAuth } from '../context/AuthContext';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import HrLiveMonitoring from '../components/HrLiveMonitoring';
import DemoAdminManagement from '../components/DemoAdminManagement';
import UserAvatar from '../components/UserAvatar';
import { formatDate, formatDateTime, getErrorMessage } from '../utils/formatters';

const AdminDashboardPage = () => {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await dashboardService.getAdminDashboard();
      setData(result);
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
    return <LoadingSpinner label="Loading HR overview..." />;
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

  const { stats, attendanceTrend, departmentBreakdown, recentEmployees, recentActivity } = data;
  const todayAtt = stats.todayAttendance;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">HR Overview</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Real-time snapshot of workforce metrics, attendance, and leave requests.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/invitations" className="btn-secondary">
            <UserPlus className="h-4 w-4" />
            Employee Access
          </Link>
          <Link to="/attendance" className="btn-secondary">
            <CalendarCheck className="h-4 w-4" />
            Mark Attendance
          </Link>
          <Link to="/employees" className="btn-primary">
            <Users className="h-4 w-4" />
            Manage Employees
          </Link>
        </div>
      </div>

      {/* Real-Time HR Attendance Monitoring Dashboard */}
      <HrLiveMonitoring />

      {/* Workforce KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Employees"
          value={stats.totalEmployees}
          subtitle={`${stats.onLeaveEmployees} currently on leave`}
          icon={Users}
          accent="indigo"
        />
        <StatCard
          title="Active Employees"
          value={stats.activeEmployees}
          subtitle={
            stats.totalEmployees
              ? `${Math.round((stats.activeEmployees / stats.totalEmployees) * 100)}% of workforce`
              : 'No employees yet'
          }
          icon={UserCheck}
          accent="emerald"
        />
        <StatCard
          title="Departments"
          value={stats.departmentCount}
          subtitle="Active organizational units"
          icon={Building2}
          accent="slate"
        />
        <StatCard
          title="Pending Leaves"
          value={stats.pendingLeaves}
          subtitle="Awaiting admin review"
          icon={CalendarClock}
          accent={stats.pendingLeaves > 0 ? 'amber' : 'emerald'}
        />
      </div>

      {/* Today's Attendance Summary Strip */}
      <div className="card p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Today&apos;s Attendance Summary</h3>
              {todayAtt.isHoliday && (
                <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-medium text-brand-700 ring-1 ring-inset ring-brand-200">
                  {todayAtt.holidayName || todayAtt.dayType}
                </span>
              )}
              {todayAtt.isSpecialWorkingDay && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  Special Working Day
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {todayAtt.isHoliday
                ? `${todayAtt.marked} record(s) preserved today (excluded from normal Present/Absent)`
                : `${todayAtt.marked} record(s) marked today`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-lg bg-emerald-50 px-3.5 py-2 text-center">
              <p className="text-lg font-semibold text-emerald-700">{todayAtt.present}</p>
              <p className="text-[11px] font-medium text-emerald-600">Present</p>
            </div>
            <div className="rounded-lg bg-amber-50 px-3.5 py-2 text-center">
              <p className="text-lg font-semibold text-amber-700">{todayAtt.halfDay}</p>
              <p className="text-[11px] font-medium text-amber-600">Half Day</p>
            </div>
            <div className="rounded-lg bg-rose-50 px-3.5 py-2 text-center">
              <p className="text-lg font-semibold text-rose-700">{todayAtt.absent}</p>
              <p className="text-[11px] font-medium text-rose-600">Absent</p>
            </div>
            {(todayAtt.isHoliday ||
              todayAtt.workedOnHoliday > 0 ||
              todayAtt.hrMarkedPresentHoliday > 0) && (
              <>
                <div className="rounded-lg bg-indigo-50 px-3.5 py-2 text-center">
                  <p className="text-lg font-semibold text-indigo-700">
                    {todayAtt.workedOnHoliday || 0}
                  </p>
                  <p className="text-[11px] font-medium text-indigo-600">Worked on Holiday</p>
                </div>
                <div className="rounded-lg bg-amber-50 px-3.5 py-2 text-center ring-1 ring-inset ring-amber-200">
                  <p className="text-lg font-semibold text-amber-800">
                    {todayAtt.hrMarkedPresentHoliday || 0}
                  </p>
                  <p className="text-[11px] font-medium text-amber-700">HR Marked – Holiday</p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <div className="card p-5 lg:col-span-3">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Attendance Trend (Last 7 Days)</h3>
            <p className="text-xs text-slate-500">Daily breakdown by attendance status</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attendanceTrend} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.08)',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="Present" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Half Day" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Absent" fill="#F43F5E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Worked on Holiday" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                <Bar dataKey="HR Marked Present – Holiday" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Employees by Department</h3>
              <p className="text-xs text-slate-500">Current headcount distribution</p>
            </div>
            <Link to="/departments" className="text-xs font-medium text-brand-600 hover:text-brand-700">
              View all
            </Link>
          </div>
          {departmentBreakdown.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">No departments created yet.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={departmentBreakdown}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={100}
                    tick={{ fontSize: 12, fill: '#334155' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="count" name="Employees" fill="#4F46E5" radius={[0, 4, 4, 0]} barSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Grid: Recent Employees & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent Employees</h3>
            <Link
              to="/employees"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              View directory
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentEmployees.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">No employees added yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentEmployees.map((emp) => (
                <li key={emp._id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar name={emp.fullName} src={emp.avatarUrl} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">{emp.fullName}</p>
                      <p className="truncate text-xs text-slate-500">
                        {emp.designation} &bull; {emp.department?.name || '—'}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StatusBadge status={emp.employmentStatus} />
                    <span className="text-[11px] text-slate-400">
                      Joined {formatDate(emp.joiningDate)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <h3 className="text-sm font-semibold text-slate-900">Recent Activity</h3>
            <Link
              to="/leaves"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
            >
              Review leaves
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentActivity.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-slate-500">No recent activity.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recentActivity.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 px-5 py-3.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{item.title}</p>
                    <p className="truncate text-xs text-slate-500">{item.subtitle}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <StatusBadge status={item.status} />
                    <span className="text-[11px] text-slate-400">
                      {formatDateTime(item.timestamp)}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Primary Admin Only: Demo Admin Management */}
      {!user?.isDemoAdmin && <DemoAdminManagement />}
    </div>
  );
};

export default AdminDashboardPage;
