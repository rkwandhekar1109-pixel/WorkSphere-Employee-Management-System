import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  UserCheck,
  UserX,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { accountService } from '../services/hrService';
import { useToast } from '../context/ToastContext';
import StatCard from '../components/StatCard';
import DataTable from '../components/DataTable';
import ConfirmDialog from '../components/ConfirmDialog';
import UserAvatar from '../components/UserAvatar';
import { formatDateTime, getErrorMessage } from '../utils/formatters';

const AccountsPage = () => {
  const toast = useToast();

  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    active: 0,
    inactive: 0,
    pendingPasswordChange: 0,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [statusTarget, setStatusTarget] = useState(null);
  const [toggling, setToggling] = useState(false);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await accountService.list({ search, status: statusFilter });
      setItems(data.items || []);
      setSummary(data.summary || { total: 0, active: 0, inactive: 0, pendingPasswordChange: 0 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load employee accounts.'));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, toast]);

  useEffect(() => {
    const t = setTimeout(() => loadAccounts(), 250);
    return () => clearTimeout(t);
  }, [loadAccounts]);

  const handleToggleStatus = async () => {
    if (!statusTarget) return;
    setToggling(true);
    try {
      const nextActive = !statusTarget.isActive;
      const res = await accountService.toggleStatus(statusTarget.userId, nextActive);
      toast.success(res.message);
      setStatusTarget(null);
      loadAccounts();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setToggling(false);
    }
  };

  const columns = [
    {
      key: 'employee',
      label: 'Employee',
      cellClassName: 'max-w-[210px]',
      render: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar name={row.fullName} src={row.avatarUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{row.fullName}</p>
            <p className="truncate text-[11px] text-slate-500">
              {row.employeeId} &bull; {row.department?.name || '—'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'loginEmail',
      label: 'Login Email / Username',
      cellClassName: 'max-w-[220px]',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-mono text-xs font-medium text-slate-800">{row.loginEmail}</p>
          <p className="truncate text-[11px] text-slate-400">
            {row.username ? `@${row.username}` : ''}
            {row.isGeneratedLogin ? ' • Generated login ID' : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'verifiedEmail',
      label: 'Verified Contact Email',
      cellClassName: 'max-w-[200px]',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs text-slate-700">{row.verifiedEmail || '—'}</p>
          <span
            className={`text-[10px] font-medium ${
              row.emailVerified ? 'text-emerald-700' : 'text-amber-600'
            }`}
          >
            {row.emailVerified ? 'Verified' : 'Unverified'}
          </span>
        </div>
      ),
    },
    {
      key: 'accountStatus',
      label: 'Status',
      render: (row) => (
        <div className="flex flex-col gap-1">
          <span
            className={`inline-flex w-fit items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
              row.isActive
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                : 'bg-slate-100 text-slate-600 ring-slate-200'
            }`}
          >
            {row.isActive ? 'Active' : 'Inactive'}
          </span>
          {row.forcePasswordChange && (
            <span className="inline-flex w-fit items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
              <ShieldAlert className="h-3 w-3" />
              Pwd Change Pending
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'lastLoginAt',
      label: 'Last Login',
      render: (row) => (
        <span className="text-xs text-slate-500">
          {row.lastLoginAt ? formatDateTime(row.lastLoginAt) : 'Never'}
        </span>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusTarget(row)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium ${
              row.isActive
                ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                : 'border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            {row.isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
            {row.isActive ? 'Deactivate' : 'Reactivate'}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Employee Account Management
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Manage login identifiers and account activation status. Existing passwords are never
            visible.
          </p>
        </div>
        <Link to="/employees" className="btn-primary">
          <Plus className="h-4 w-4" />
          Create Employee Account
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Total Accounts" value={summary.total} accent="indigo" />
        <StatCard title="Active Accounts" value={summary.active} accent="emerald" />
        <StatCard title="Inactive Accounts" value={summary.inactive} accent="slate" />
        <StatCard
          title="First-Login Pwd Pending"
          value={summary.pendingPasswordChange}
          accent="amber"
        />
      </div>

      <div className="card p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, employee ID, login email, or username..."
              className="block w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter accounts by status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="">All Accounts</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
            <option value="pending_change">Password Change Pending</option>
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={items}
        loading={loading}
        keyExtractor={(row) => row.userId}
        emptyTitle="No accounts found"
        emptyDescription="Create employees or adjust your search filter."
      />

      {/* Confirm Deactivate / Reactivate */}
      <ConfirmDialog
        isOpen={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        onConfirm={handleToggleStatus}
        title={statusTarget?.isActive ? 'Deactivate Account' : 'Reactivate Account'}
        message={
          statusTarget?.isActive
            ? `Deactivate ${statusTarget.fullName}'s login account? All active sessions will be signed out immediately.`
            : `Reactivate ${statusTarget?.fullName}'s login account?`
        }
        confirmLabel={statusTarget?.isActive ? 'Deactivate' : 'Reactivate'}
        variant={statusTarget?.isActive ? 'danger' : 'primary'}
        loading={toggling}
      />
    </div>
  );
};

export default AccountsPage;
