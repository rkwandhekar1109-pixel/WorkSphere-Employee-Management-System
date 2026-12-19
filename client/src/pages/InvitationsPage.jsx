import { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Ban,
  Trash2,
  ShieldCheck,
  Mail,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { departmentService, invitationService } from '../services/hrService';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import StatCard from '../components/StatCard';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import FormInput from '../components/FormInput';
import StatusBadge from '../components/StatusBadge';
import { formatDate, formatDateTime, getErrorMessage } from '../utils/formatters';

const EMPTY_FORM = {
  email: '',
  invitedName: '',
  department: '',
  designation: '',
  notes: '',
};

const InvitationsPage = () => {
  const toast = useToast();

  const [invitations, setInvitations] = useState([]);
  const [summary, setSummary] = useState({ total: 0, approved: 0, used: 0, revoked: 0 });
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadDepartments = useCallback(async () => {
    try {
      const list = await departmentService.list();
      setDepartments(list || []);
    } catch {
      // Non-blocking for optional department selector
    }
  }, []);

  const loadInvitations = useCallback(async () => {
    setLoading(true);
    try {
      const res = await invitationService.list({
        search: debouncedSearch,
        status: statusFilter,
        page,
        limit: 15,
      });
      setInvitations(res.data?.items || []);
      setSummary(res.data?.summary || { total: 0, approved: 0, used: 0, revoked: 0 });
      setPagination(res.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load invitations.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, page, toast]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, statusFilter]);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const emailTrimmed = form.email.trim().toLowerCase();
    if (!emailTrimmed || !/^\S+@\S+\.\S+$/.test(emailTrimmed)) {
      setFormError('Please enter a valid work email address.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      const res = await invitationService.create({
        email: emailTrimmed,
        invitedName: form.invitedName.trim(),
        department: form.department || undefined,
        designation: form.designation.trim(),
        notes: form.notes.trim(),
      });
      toast.success(res.message || 'Employee email added to whitelist.');
      setAddOpen(false);
      setForm(EMPTY_FORM);
      loadInvitations();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await invitationService.revoke(revokeTarget._id);
      toast.success(`Invitation revoked for ${revokeTarget.email}.`);
      setRevokeTarget(null);
      loadInvitations();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setRevoking(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await invitationService.remove(deleteTarget._id);
      toast.success('Invitation removed.');
      setDeleteTarget(null);
      if (invitations.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        loadInvitations();
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: 'email',
      label: 'Approved Email',
      cellClassName: 'max-w-[230px]',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-900" title={row.email}>
            {row.email}
          </p>
          {row.invitedName && (
            <p className="truncate text-xs text-slate-500">{row.invitedName}</p>
          )}
        </div>
      ),
    },
    {
      key: 'assignment',
      label: 'Default Role / Dept',
      cellClassName: 'max-w-[160px]',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-sm text-slate-700">
            {row.department?.name || 'Default Dept'}
          </p>
          <p className="truncate text-xs text-slate-500">
            {row.designation || 'Team Member'}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'invitedBy',
      label: 'Approved By',
      cellClassName: 'max-w-[150px]',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-slate-700">
            {row.invitedBy?.name || '—'}
          </p>
          <p className="text-[11px] text-slate-400">{formatDate(row.createdAt)}</p>
        </div>
      ),
    },
    {
      key: 'usage',
      label: 'Usage Details',
      cellClassName: 'max-w-[170px]',
      render: (row) => {
        if (row.status === 'Used') {
          return (
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-emerald-700">
                {row.usedBy?.name || 'Registered'}
              </p>
              <p className="text-[11px] text-slate-400">{formatDateTime(row.usedAt)}</p>
            </div>
          );
        }
        if (row.status === 'Revoked') {
          return (
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-rose-700">
                Revoked by {row.revokedBy?.name || 'HR'}
              </p>
              <p className="text-[11px] text-slate-400">{formatDateTime(row.revokedAt)}</p>
            </div>
          );
        }
        return <span className="text-xs text-slate-400">Waiting for registration</span>;
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          {row.status === 'Approved' && (
            <button
              type="button"
              onClick={() => setRevokeTarget(row)}
              className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50"
              title="Revoke invitation"
              aria-label={`Revoke ${row.email}`}
            >
              <Ban className="h-4 w-4" />
            </button>
          )}
          {row.status !== 'Used' ? (
            <button
              type="button"
              onClick={() => setDeleteTarget(row)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
              title="Remove invitation"
              aria-label={`Remove ${row.email}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          ) : (
            <span className="px-2 text-[11px] text-slate-400">Locked</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Employee Access / Invitations
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Approve work emails before employees can self-register on the Employee Portal.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setForm(EMPTY_FORM);
            setFormError('');
            setAddOpen(true);
          }}
          className="btn-primary"
        >
          <Plus className="h-4 w-4" />
          Approve Email
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Invitations" value={summary.total} icon={Mail} accent="indigo" />
        <StatCard
          title="Approved (Unused)"
          value={summary.approved}
          subtitle="Ready for registration"
          icon={ShieldCheck}
          accent="amber"
        />
        <StatCard
          title="Used"
          value={summary.used}
          subtitle="Completed registration"
          icon={CheckCircle2}
          accent="emerald"
        />
        <StatCard
          title="Revoked"
          value={summary.revoked}
          subtitle="Blocked from registering"
          icon={XCircle}
          accent="rose"
        />
      </div>

      {/* Search & Filter */}
      <div className="card p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by email, name, designation, or notes..."
              className="block w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter invitations by status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          >
            <option value="">All Statuses</option>
            <option value="Approved">Approved (Pending Use)</option>
            <option value="Used">Used</option>
            <option value="Revoked">Revoked</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={invitations}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
        emptyTitle="No whitelisted emails found"
        emptyDescription="Add an employee work email to allow them to register through the Employee Portal."
        emptyAction={
          <button
            type="button"
            onClick={() => {
              setForm(EMPTY_FORM);
              setFormError('');
              setAddOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Approve Email
          </button>
        }
      />

      {/* Add Approved Email Modal */}
      <Modal
        isOpen={addOpen}
        onClose={() => !saving && setAddOpen(false)}
        title="Add Approved Employee Email"
        subtitle="Only exact whitelisted email addresses can complete self-registration."
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              disabled={saving}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" form="invite-form" disabled={saving} className="btn-primary">
              {saving ? 'Adding...' : 'Add to Whitelist'}
            </button>
          </>
        }
      >
        <form id="invite-form" onSubmit={handleAddSubmit} className="space-y-4">
          <FormInput
            label="Work Email"
            name="email"
            type="email"
            value={form.email}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, email: e.target.value }));
              if (formError) setFormError('');
            }}
            error={formError}
            placeholder="new.employee@company.com"
            helperText="Stored in lowercase and checked strictly on the server."
            required
          />
          <FormInput
            label="Employee Name (Optional)"
            name="invitedName"
            value={form.invitedName}
            onChange={(e) => setForm((prev) => ({ ...prev, invitedName: e.target.value }))}
            placeholder="Expected full name"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormInput
              label="Default Department (Optional)"
              name="department"
              type="select"
              value={form.department}
              onChange={(e) => setForm((prev) => ({ ...prev, department: e.target.value }))}
            >
              <option value="">First available department</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </FormInput>
            <FormInput
              label="Default Designation (Optional)"
              name="designation"
              value={form.designation}
              onChange={(e) => setForm((prev) => ({ ...prev, designation: e.target.value }))}
              placeholder="Software Engineer"
            />
          </div>
          <FormInput
            label="Notes (Optional)"
            name="notes"
            type="textarea"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
            placeholder="Offer letter reference or onboarding batch..."
          />
        </form>
      </Modal>

      {/* Revoke Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={handleRevoke}
        title="Revoke Invitation"
        message={
          revokeTarget
            ? `Are you sure you want to revoke registration access for ${revokeTarget.email}? They will no longer be able to register until re-approved.`
            : ''
        }
        confirmLabel="Revoke Access"
        loading={revoking}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Remove Invitation"
        message={
          deleteTarget
            ? `Permanently remove the whitelist entry for ${deleteTarget.email}?`
            : ''
        }
        confirmLabel="Remove Entry"
        loading={deleting}
      />
    </div>
  );
};

export default InvitationsPage;
