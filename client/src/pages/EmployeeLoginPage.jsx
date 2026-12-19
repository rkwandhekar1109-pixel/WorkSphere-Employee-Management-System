import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { UserCheck, Eye, EyeOff, Lock, Mail, AlertCircle, Clock } from 'lucide-react';
import PublicHeader from '../components/PublicHeader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useLoginLockout } from '../hooks/useLoginLockout';
import { getErrorMessage } from '../utils/formatters';

const EmployeeLoginPage = () => {
  const { loginEmployee, isAuthenticated } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { isLocked, lockout, remainingFormatted, lockoutMessage, applyServerError, clearLockout } =
    useLoginLockout('employee');

  const [form, setForm] = useState({ identifier: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [attemptsRemaining, setAttemptsRemaining] = useState(null);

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
      setErrorMsg('Please enter your email or mobile number and password.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    setAttemptsRemaining(null);
    try {
      const user = await loginEmployee({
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
        setErrorMsg(getErrorMessage(err, 'Invalid credentials. Please try again.'));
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
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
              <UserCheck className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Employee Login</h1>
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
                  htmlFor="emp-identifier"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Email or Mobile Number
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="emp-identifier"
                    name="identifier"
                    type="text"
                    autoComplete="username"
                    required
                    value={form.identifier}
                    onChange={handleChange}
                    placeholder="you@company.com or 9876543210"
                    className="block w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="emp-password"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Password
                  </label>
                  <Link
                    to="/forgot-password?portal=employee"
                    className="text-xs font-medium text-brand-600 hover:text-brand-700"
                  >
                    Forgot Password?
                  </Link>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="emp-password"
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
                  ? 'Logging in...'
                  : 'Login'}
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-500">
              Don&apos;t have an account?{' '}
              <Link
                to="/employee/register"
                className="font-medium text-brand-600 hover:text-brand-700"
              >
                Register
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};

export default EmployeeLoginPage;
