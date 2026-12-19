import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { UserPlus, Eye, EyeOff, AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react';
import PublicHeader from '../components/PublicHeader';
import FormInput from '../components/FormInput';
import { authService } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/formatters';

const validateIndianMobile = (raw) => {
  if (!raw || !/^\+?[\d\s\-()]+$/.test(raw.trim())) return false;
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits);
};

const EmployeeRegisterPage = () => {
  const { isAuthenticated } = useAuth();
  const toast = useToast();

  const [form, setForm] = useState({
    fullName: '',
    mobile: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [registeredInfo, setRegisteredInfo] = useState(null);

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (serverError) setServerError('');
  };

  const validate = () => {
    const nextErrors = {};
    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      nextErrors.fullName = 'Please enter your full name (at least 2 characters).';
    }
    if (!form.mobile.trim()) {
      nextErrors.mobile = 'Mobile number is required.';
    } else if (!validateIndianMobile(form.mobile)) {
      nextErrors.mobile = 'Enter a valid 10-digit Indian mobile number (e.g. 9876543210).';
    }
    if (!form.email.trim()) {
      nextErrors.email = 'Work email is required.';
    } else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!form.password) {
      nextErrors.password = 'Password is required.';
    } else if (
      form.password.length < 8 ||
      !/[A-Z]/.test(form.password) ||
      !/[a-z]/.test(form.password) ||
      !/\d/.test(form.password) ||
      !/[^A-Za-z0-9]/.test(form.password)
    ) {
      nextErrors.password =
        'Min 8 characters with uppercase, lowercase, number, and special character.';
    }
    if (!form.confirmPassword) {
      nextErrors.confirmPassword = 'Please confirm your password.';
    } else if (form.password !== form.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setSubmitting(true);
    setServerError('');
    try {
      const res = await authService.registerEmployee({
        fullName: form.fullName.trim(),
        mobile: form.mobile.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      setRegisteredInfo({
        message: res.message,
        email: res.data?.user?.email || form.email.trim().toLowerCase(),
        employeeId: res.data?.employeeId || null,
      });
      toast.success('Account created successfully!');
    } catch (err) {
      setServerError(getErrorMessage(err, 'Registration failed. Please check your details.'));
      // Map field-level backend validation errors if present
      if (Array.isArray(err?.response?.data?.errors)) {
        const mapped = {};
        for (const item of err.response.data.errors) {
          if (item.field && !mapped[item.field]) {
            mapped[item.field] = item.message;
          }
        }
        if (Object.keys(mapped).length > 0) {
          setErrors(mapped);
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader backTo="/employee/login" backLabel="Back" />

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-md">
          <div className="mb-7 flex flex-col items-center text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
              <UserPlus className="h-6 w-6" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              Employee Registration
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Create your WorkSphere account using an HR-approved work email.
            </p>
          </div>

          <div className="card p-7">
            {registeredInfo ? (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">Registration Complete</h2>
                <p className="text-sm text-slate-600">{registeredInfo.message}</p>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs text-slate-600">
                  <p>
                    <span className="font-medium text-slate-800">Email:</span>{' '}
                    {registeredInfo.email}
                  </p>
                  {registeredInfo.employeeId && (
                    <p className="mt-1">
                      <span className="font-medium text-slate-800">Employee ID:</span>{' '}
                      <span className="font-mono">{registeredInfo.employeeId}</span>
                    </p>
                  )}
                </div>
                <Link to="/employee/login" className="btn-primary w-full justify-center py-2.5">
                  Proceed to Employee Login
                </Link>
              </div>
            ) : (
              <>
                <div className="mb-5 flex items-start gap-2 rounded-lg border border-brand-100 bg-brand-50/70 px-3 py-2.5 text-xs text-brand-800">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                  <span>
                    Only emails previously whitelisted by HR can register. Contact HR if your email
                    is not yet approved.
                  </span>
                </div>

                {serverError && (
                  <div
                    className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
                    role="alert"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{serverError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  <FormInput
                    label="Full Name"
                    name="fullName"
                    value={form.fullName}
                    onChange={handleChange}
                    error={errors.fullName}
                    placeholder="Rahul Sharma"
                    autoComplete="name"
                    required
                  />
                  <FormInput
                    label="Mobile Number"
                    name="mobile"
                    type="tel"
                    value={form.mobile}
                    onChange={handleChange}
                    error={errors.mobile}
                    placeholder="9876543210 or +91 98765 43210"
                    helperText="Valid 10-digit Indian mobile number."
                    autoComplete="tel"
                    required
                  />
                  <FormInput
                    label="Work Email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    error={errors.email}
                    placeholder="rahul@company.com"
                    autoComplete="email"
                    required
                  />

                  <div>
                    <label
                      htmlFor="reg-password"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Password<span className="ml-0.5 text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="reg-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        value={form.password}
                        onChange={handleChange}
                        placeholder="Create a strong password"
                        autoComplete="new-password"
                        className={`block w-full rounded-lg border bg-white px-3.5 py-2 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 ${
                          errors.password
                            ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                            : 'border-slate-200 focus:border-brand-500 focus:ring-brand-100'
                        }`}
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
                    {errors.password ? (
                      <p className="mt-1 text-xs text-rose-600">{errors.password}</p>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">
                        8+ chars with uppercase, lowercase, number, and symbol.
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="reg-confirm"
                      className="mb-1.5 block text-sm font-medium text-slate-700"
                    >
                      Confirm Password<span className="ml-0.5 text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="reg-confirm"
                        name="confirmPassword"
                        type={showConfirm ? 'text' : 'password'}
                        value={form.confirmPassword}
                        onChange={handleChange}
                        placeholder="Re-enter your password"
                        autoComplete="new-password"
                        className={`block w-full rounded-lg border bg-white px-3.5 py-2 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm focus:outline-none focus:ring-2 ${
                          errors.confirmPassword
                            ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-200'
                            : 'border-slate-200 focus:border-brand-500 focus:ring-brand-100'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((prev) => !prev)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-600"
                        aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      >
                        {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    {errors.confirmPassword && (
                      <p className="mt-1 text-xs text-rose-600">{errors.confirmPassword}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-primary mt-2 w-full py-2.5"
                  >
                    {submitting ? 'Creating Account...' : 'Create Employee Account'}
                  </button>
                </form>

                <p className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
                  Already have an account?{' '}
                  <Link
                    to="/employee/login"
                    className="font-medium text-brand-600 hover:text-brand-700"
                  >
                    Employee Login
                  </Link>
                </p>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default EmployeeRegisterPage;
