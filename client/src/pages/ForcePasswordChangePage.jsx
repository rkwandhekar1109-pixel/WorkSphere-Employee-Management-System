import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ShieldAlert, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { getErrorMessage } from '../utils/formatters';

const ForcePasswordChangePage = () => {
  const { user, isAuthenticated, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [form, setForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [show, setShow] = useState({ current: false, next: false, confirm: false });
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isAuthenticated) {
    return <Navigate to="/get-started" replace />;
  }

  if (!user?.forcePasswordChange) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.currentPassword) {
      setErrorMsg('Please enter your temporary current password.');
      return;
    }
    if (
      form.newPassword.length < 8 ||
      !/[A-Z]/.test(form.newPassword) ||
      !/[a-z]/.test(form.newPassword) ||
      !/\d/.test(form.newPassword) ||
      !/[^A-Za-z0-9]/.test(form.newPassword)
    ) {
      setErrorMsg(
        'New password must be 8+ characters with uppercase, lowercase, number, and symbol.'
      );
      return;
    }
    if (form.newPassword === form.currentPassword) {
      setErrorMsg('New password must be different from your temporary password.');
      return;
    }
    if (form.newPassword !== form.confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await authService.changePassword(form);
      toast.success('Password updated! Please sign in with your new password.');
      await logout();
      navigate(isAdmin ? '/hr/login' : '/employee/login', { replace: true });
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to change password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500 text-white shadow-sm">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Update Temporary Password
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Signed in as <strong>{user?.email}</strong>. For your security, set a new personal
            password before continuing.
          </p>
        </div>

        <div className="card p-7">
          {errorMsg && (
            <div
              className="mb-4 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
              role="alert"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {[
              { key: 'current', name: 'currentPassword', label: 'Current Temporary Password' },
              { key: 'next', name: 'newPassword', label: 'New Strong Password' },
              { key: 'confirm', name: 'confirmPassword', label: 'Confirm New Password' },
            ].map((f) => (
              <div key={f.name}>
                <label htmlFor={`init-${f.name}`} className="mb-1.5 block text-sm font-medium text-slate-700">
                  {f.label}
                </label>
                <div className="relative">
                  <input
                    id={`init-${f.name}`}
                    type={show[f.key] ? 'text' : 'password'}
                    value={form[f.name]}
                    onChange={(e) => {
                      setForm((p) => ({ ...p, [f.name]: e.target.value }));
                      if (errorMsg) setErrorMsg('');
                    }}
                    required
                    className="block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShow((p) => ({ ...p, [f.key]: !p[f.key] }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    aria-label={show[f.key] ? 'Hide password' : 'Show password'}
                  >
                    {show[f.key] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            ))}

            <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
              {submitting ? 'Updating...' : 'Set New Password'}
            </button>
            <button
              type="button"
              onClick={logout}
              className="btn-secondary w-full py-2 text-xs"
            >
              Sign Out
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default ForcePasswordChangePage;
