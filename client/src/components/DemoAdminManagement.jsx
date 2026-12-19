import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, UserPlus, Trash2, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { demoAdminService } from '../services/hrService';
import { useToast } from '../context/ToastContext';
import Modal from './Modal';
import ConfirmDialog from './ConfirmDialog';
import FormInput from './FormInput';
import StatusBadge from './StatusBadge';
import { formatDateTime, getErrorMessage } from '../utils/formatters';

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const STRONG_PW_RE = /^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;

const DemoAdminManagement = () => {
  const toast = useToast();

  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [formErrors, setFormErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await demoAdminService.getStatus();
      setStatusData(data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load Demo Admin status.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const validateForm = () => {
    const errs = {};
    const trimmedName = form.name.trim();
    const trimmedEmail = form.email.trim().toLowerCase();

    if (trimmedName.length < 2) {
      errs.name = 'Name must be at least 2 characters.';
    }
    if (!EMAIL_RE.test(trimmedEmail)) {
      errs.email = 'Please enter a valid email address.';
    }
    if (!STRONG_PW_RE.test(form.password)) {
      errs.password =
        'Password must be 8+ chars with uppercase, lowercase, number, and special character.';
    }
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleOpenAdd = () => {
    setForm({ name: '', email: '', password: '' });
    setFormErrors({});
    setShowPassword(false);
    setAddOpen(true);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const res = await demoAdminService.create({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
      });
      setStatusData(res.data);
      setAddOpen(false);
      setForm({ name: '', email: '', password: '' });
      toast.success(res.message || 'Demo Admin account created.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to create Demo Admin account.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await demoAdminService.remove();
      setStatusData(res.data);
      setConfirmDeleteOpen(false);
      toast.success(res.message || 'Demo Admin account deleted.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to delete Demo Admin account.'));
    } finally {
      setDeleting(false);
    }
  };

  const exists = Boolean(statusData?.exists && statusData?.demoAdmin);
  const demo = statusData?.demoAdmin || null;

  return (
    <section className="card p-5" aria-label="Demo Admin Management">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900">Demo Admin Management</h3>
              {!loading && !error && (
                <StatusBadge status={exists ? 'Active' : 'Not Configured'} />
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Manage a separate evaluation Admin account without affecting primary Admin credentials
              or HR data.
            </p>
          </div>
        </div>

        {!loading && !error && (
          <div className="shrink-0">
            {exists ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-rose-700"
              >
                <Trash2 className="h-4 w-4" />
                Delete Demo Admin
              </button>
            ) : (
              <button type="button" onClick={handleOpenAdd} className="btn-primary text-xs">
                <UserPlus className="h-4 w-4" />
                Add Demo Admin
              </button>
            )}
          </div>
        )}
      </div>

      {loading ? (
        <p className="mt-4 text-xs text-slate-500">Checking Demo Admin status...</p>
      ) : error ? (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
          <span className="inline-flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={loadStatus} className="btn-secondary px-2.5 py-1 text-xs">
            Retry
          </button>
        </div>
      ) : exists && demo ? (
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 sm:grid-cols-4">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Name</p>
            <p className="mt-0.5 text-sm font-medium text-slate-900">{demo.name}</p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Email</p>
            <p className="mt-0.5 truncate font-mono text-xs font-medium text-slate-800">
              {demo.email}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">Status</p>
            <p className="mt-0.5 text-xs font-semibold text-emerald-700">
              {demo.isActive ? 'Active (Admin Role)' : 'Inactive'}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
              Last Login
            </p>
            <p className="mt-0.5 text-xs text-slate-600">
              {demo.lastLoginAt ? formatDateTime(demo.lastLoginAt) : 'Never logged in'}
            </p>
          </div>
        </div>
      ) : (
        <p className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-500">
          No Demo Admin account currently exists. Click <strong>Add Demo Admin</strong> to create a
          temporary evaluation account.
        </p>
      )}

      {/* Add Demo Admin Modal */}
      <Modal
        isOpen={addOpen}
        onClose={() => !submitting && setAddOpen(false)}
        title="Add Demo Admin"
        subtitle="Create a separate Admin account for evaluation. Your primary Admin account remains unchanged."
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              disabled={submitting}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" form="demo-admin-form" disabled={submitting} className="btn-primary">
              {submitting ? 'Creating...' : 'Create Demo Admin'}
            </button>
          </>
        }
      >
        <form id="demo-admin-form" onSubmit={handleCreate} className="space-y-4" noValidate>
          <FormInput
            label="Full Name"
            name="name"
            value={form.name}
            onChange={(e) => {
              setForm((p) => ({ ...p, name: e.target.value }));
              if (formErrors.name) setFormErrors((p) => ({ ...p, name: '' }));
            }}
            placeholder="e.g., Demo Admin"
            error={formErrors.name}
            required
          />
          <FormInput
            label="Email Address"
            name="email"
            type="email"
            value={form.email}
            onChange={(e) => {
              setForm((p) => ({ ...p, email: e.target.value }));
              if (formErrors.email) setFormErrors((p) => ({ ...p, email: '' }));
            }}
            placeholder="e.g., demo.admin@company.com"
            error={formErrors.email}
            required
          />
          <div>
            <label
              htmlFor="demo-admin-password"
              className="mb-1.5 block text-sm font-medium text-slate-700"
            >
              Password <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <input
                id="demo-admin-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={(e) => {
                  setForm((p) => ({ ...p, password: e.target.value }));
                  if (formErrors.password) setFormErrors((p) => ({ ...p, password: '' }));
                }}
                placeholder="Strong password (8+ chars)"
                className={`block w-full rounded-lg border bg-white py-2 pl-3 pr-10 text-sm text-slate-900 shadow-sm focus:outline-none focus:ring-2 ${
                  formErrors.password
                    ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-100'
                    : 'border-slate-200 focus:border-brand-500 focus:ring-brand-100'
                }`}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {formErrors.password && (
              <p className="mt-1 text-xs text-rose-600">{formErrors.password}</p>
            )}
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        onClose={() => !deleting && setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Demo Admin Account"
        message={`Are you sure you want to permanently delete the Demo Admin account (${
          demo?.email || ''
        })? It will immediately lose login and API access. Employees and HR records will not be affected.`}
        confirmLabel="Delete Demo Admin"
        variant="danger"
      />
    </section>
  );
};

export default DemoAdminManagement;
