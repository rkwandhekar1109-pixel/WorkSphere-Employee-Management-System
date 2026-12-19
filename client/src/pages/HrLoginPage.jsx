import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Eye,
  EyeOff,
  Lock,
  UserCheck,
  AlertCircle,
  Clock,
  Copy,
  Check,
  KeyRound,
} from 'lucide-react';
import PublicHeader from '../components/PublicHeader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLoginLockout } from '../hooks/useLoginLockout';
import { authService } from '../services/authService';
import { getErrorMessage } from '../utils/formatters';

const HrLoginPage = () => {
  const { loginHr, isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { isLocked, lockout, remainingFormatted, lockoutMessage, applyServerError, clearLockout } =
    useLoginLockout('hr');

  const [form, setForm] = useState({ identifier: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [attemptsRemaining, setAttemptsRemaining] = useState(null);

  // Local development-only Admin demo credentials (never fetched or rendered in production builds)
  const [demoCreds, setDemoCreds] = useState(null);
  const [copiedField, setCopiedField] = useState('');

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    let active = true;
    authService
      .getDevAdminDemoCredentials()
      .then((creds) => {
        if (active && creds?.email && creds?.password) {
          setDemoCreds(creds);
        }
      })
      .catch(() => {
        // Silently ignore if unavailable (e.g., non-development server)
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async (field, value) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      toast.success(`${field === 'email' ? 'Admin email' : 'Admin password'} copied.`);
      setTimeout(() => setCopiedField((prev) => (prev === field ? '' : prev)), 2000);
    } catch {
      toast.error('Unable to copy to clipboard.');
    }
  };

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleChange = (e) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    if (errorMsg) setErrorMsg('');
    if (attemptsRemaining !== null) setAttemptsRemaining(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isLocked) return;
    if (!form.identifier.trim() || !form.password) {
      setErrorMsg('Please enter your registered email or mobile number and password.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    setAttemptsRemaining(null);
    try {
      const user = await loginHr({
        identifier: form.identifier.trim(),
        password: form.password,
      });
      clearLockout();
      toast.success(`Welcome back, ${user.name}!`);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      const result = applyServerError(err);
      if (result.isLocked) {
        setErrorMsg('');
        setAttemptsRemaining(null);
      } else {
        setErrorMsg(getErrorMessage(err, 'Invalid HR credentials.'));
        if (result.attemptsRemaining !== null) {
          setAttemptsRemaining(result.attemptsRemaining);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader backTo="/get-started" backLabel="Back" />

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="mb-7 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">HR Portal Login</h1>
            <p className="mt-1 text-sm text-slate-500">
              Authorized HR administrators only. Public registration is disabled.
            </p>
          </div>

          <div className="card p-7">
            {isLocked ? (
              <div
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-3 text-sm text-amber-900"
                role="alert"
                aria-live="polite"
              >
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="space-y-0.5">
                  <p className="font-semibold">{lockoutMessage}</p>
                  <p className="text-xs text-amber-800">
                    Unlocks at <span className="font-mono font-medium">{lockout.unlocksAtIST}</span>{' '}
                    ({lockout.lockoutMinutes}-minute temporary lockout).
                  </p>
                </div>
              </div>
            ) : errorMsg ? (
              <div
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
                role="alert"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p>{errorMsg}</p>
                  {attemptsRemaining !== null && attemptsRemaining <= 2 && attemptsRemaining > 0 && (
                    <p className="mt-1 text-xs font-medium text-rose-800">
                      {attemptsRemaining} attempt{attemptsRemaining === 1 ? '' : 's'} remaining
                      before a temporary lockout.
                    </p>
                  )}
                </div>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="hr-identifier"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Email or Mobile Number
                </label>
                <div className="relative">
                  <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="hr-identifier"
                    name="identifier"
                    type="text"
                    autoComplete="username"
                    required
                    value={form.identifier}
                    onChange={handleChange}
                    placeholder="hr@company.com or 9876543210"
                    className="block w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="hr-password"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Password
                  </label>
                  <Link
                    to="/forgot-password?portal=hr"
                    className="text-xs font-medium text-brand-600 hover:text-brand-700"
                  >
                    Forgot Password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="hr-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={form.password}
                    onChange={handleChange}
                    placeholder="Enter your password"
                    className="block w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || isLocked}
                className="btn-primary mt-2 w-full py-2.5 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isLocked
                  ? `Try again in ${remainingFormatted}`
                  : submitting
                  ? 'Signing in...'
                  : 'Sign In to HR Portal'}
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-500">
              Are you an employee?{' '}
              <Link to="/employee/login" className="font-medium text-brand-600 hover:text-brand-700">
                Go to Employee Login
              </Link>
            </p>
          </div>
{/* 
          {import.meta.env.DEV && demoCreds && (
            <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50/70 p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-brand-600" />
                  <h2 className="text-sm font-semibold text-slate-900">Admin Demo Credentials</h2>
                </div>
                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-700">
                  Local Dev Only
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500">Email</p>
                    <p className="truncate font-mono font-semibold text-slate-900">
                      {demoCreds.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('email', demoCreds.email)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                    aria-label="Copy admin email"
                  >
                    {copiedField === 'email' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500">Password</p>
                    <p className="truncate font-mono font-semibold text-slate-900">
                      {demoCreds.password}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy('password', demoCreds.password)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                    aria-label="Copy admin password"
                  >
                    {copiedField === 'password' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <p className="mt-2.5 text-[11px] text-slate-500">
                Displayed strictly in local development mode. Never shown in production.
              </p>
          //   </div> */}
          {/* // )} */}
        </div>
      </main>
    </div>
  );
};

export default HrLoginPage;
