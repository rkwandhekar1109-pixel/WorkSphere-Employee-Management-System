import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  KeyRound,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import PublicHeader from '../components/PublicHeader';
import { authService } from '../services/authService';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/formatters';

const ForgotPasswordPage = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const portal = searchParams.get('portal') === 'hr' ? 'hr' : 'employee';
  const loginPath = portal === 'hr' ? '/hr/login' : '/employee/login';
  const portalTitle = portal === 'hr' ? 'Admin / HR' : 'Employee';

  const [step, setStep] = useState(1); // 1: email, 2: otp, 3: new password, 4: success
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [cooldown, setCooldown] = useState(0);
  const [otpExpiry, setOtpExpiry] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (cooldown <= 0 && otpExpiry <= 0) return undefined;
    const t = setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
      setOtpExpiry((e) => (e > 0 ? e - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [cooldown, otpExpiry]);

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !/^\S+@\S+\.\S+$/.test(cleaned)) {
      setErrorMsg('Please enter a valid registered email address.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await authService.forgotPassword({ email: cleaned, portal });
      setEmail(cleaned);
      setInfoMsg(res.message);
      setCooldown(res.data?.cooldownSeconds || 60);
      setOtpExpiry(res.data?.expiresInSeconds || 300);
      setStep(2);
      toast.info('OTP request processed. Check your email (or server console in dev mode).');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to send OTP right now.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setErrorMsg('Please enter the 6-digit OTP.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const res = await authService.verifyResetOtp({
        email,
        otp: otp.trim(),
        portal,
      });
      setResetToken(res.data.resetToken);
      setStep(3);
      toast.success('OTP verified. Set your new password.');
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Invalid or expired OTP.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (
      newPassword.length < 8 ||
      !/[A-Z]/.test(newPassword) ||
      !/[a-z]/.test(newPassword) ||
      !/\d/.test(newPassword) ||
      !/[^A-Za-z0-9]/.test(newPassword)
    ) {
      setErrorMsg(
        'Password must be 8+ characters with uppercase, lowercase, number, and special character.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      await authService.resetPassword({
        email,
        resetToken,
        newPassword,
        confirmPassword,
        portal,
      });
      setStep(4);
      toast.success('Password reset successfully!');
      setTimeout(() => navigate(loginPath, { replace: true }), 2500);
    } catch (err) {
      setErrorMsg(getErrorMessage(err, 'Unable to reset password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader backTo={loginPath} backLabel="Back to Login" />

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm">
              <KeyRound className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Forgot Password
            </h1>
            <p className="mt-1 text-sm text-slate-500">{portalTitle} Account Recovery</p>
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

            {step === 1 && (
              <form onSubmit={handleRequestOtp} className="space-y-4" noValidate>
                <p className="text-sm text-slate-600">
                  Enter your registered email address. We&apos;ll send a 6-digit OTP valid for 5
                  minutes.
                </p>
                <div>
                  <label htmlFor="fp-email" className="mb-1.5 block text-sm font-medium text-slate-700">
                    Registered Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="fp-email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="you@company.com"
                      required
                      className="block w-full rounded-lg border border-slate-200 bg-white py-2.5 pl-10 pr-3.5 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                    />
                  </div>
                </div>
                <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                  {submitting ? 'Sending OTP...' : 'Send Reset OTP'}
                </button>
              </form>
            )}

            {step === 2 && (
              <form onSubmit={handleVerifyOtp} className="space-y-4" noValidate>
                {infoMsg && (
                  <div className="rounded-lg border border-brand-100 bg-brand-50/70 px-3 py-2.5 text-xs text-brand-800">
                    {infoMsg}
                  </div>
                )}

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label htmlFor="fp-otp" className="text-sm font-medium text-slate-700">
                      6-Digit OTP
                    </label>
                    {otpExpiry > 0 && (
                      <span className="font-mono text-xs text-slate-500">
                        Expires in {formatTimer(otpExpiry)}
                      </span>
                    )}
                  </div>
                  <input
                    id="fp-otp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => {
                      setOtp(e.target.value.replace(/\D/g, ''));
                      if (errorMsg) setErrorMsg('');
                    }}
                    placeholder="Enter 6-digit OTP"
                    className="block w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-center font-mono text-lg tracking-[0.4em] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                    required
                  />
                </div>

                <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                  {submitting ? 'Verifying...' : 'Verify OTP'}
                </button>

                <div className="flex items-center justify-between text-xs text-slate-500">
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setOtp('');
                      setErrorMsg('');
                    }}
                    className="hover:text-slate-800"
                  >
                    Change email
                  </button>
                  <button
                    type="button"
                    disabled={cooldown > 0 || submitting}
                    onClick={() => handleRequestOtp()}
                    className="inline-flex items-center gap-1 font-medium text-brand-600 hover:text-brand-700 disabled:text-slate-400"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )}

            {step === 3 && (
              <form onSubmit={handleResetPassword} className="space-y-4" noValidate>
                <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  <span>OTP verified. Choose a strong new password.</span>
                </div>

                <div>
                  <label htmlFor="fp-new" className="mb-1.5 block text-sm font-medium text-slate-700">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      id="fp-new"
                      type={showNew ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => {
                        setNewPassword(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="Enter new password"
                      className="block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                      aria-label={showNew ? 'Hide password' : 'Show password'}
                    >
                      {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    8+ chars with uppercase, lowercase, number, and symbol.
                  </p>
                </div>

                <div>
                  <label htmlFor="fp-confirm" className="mb-1.5 block text-sm font-medium text-slate-700">
                    Confirm New Password
                  </label>
                  <div className="relative">
                    <input
                      id="fp-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (errorMsg) setErrorMsg('');
                      }}
                      placeholder="Re-enter new password"
                      className="block w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 pr-10 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={submitting} className="btn-primary w-full py-2.5">
                  {submitting ? 'Resetting...' : 'Reset Password'}
                </button>
              </form>
            )}

            {step === 4 && (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">Password Reset Successful</h2>
                <p className="text-sm text-slate-600">
                  All previous sessions have been invalidated. Redirecting you to {portalTitle}{' '}
                  Login...
                </p>
                <Link to={loginPath} className="btn-primary w-full justify-center py-2.5">
                  Go to Login
                </Link>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default ForgotPasswordPage;
