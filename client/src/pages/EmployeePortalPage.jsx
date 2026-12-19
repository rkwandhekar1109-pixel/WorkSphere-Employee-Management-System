import { Link, Navigate } from 'react-router-dom';
import { LogIn, UserPlus, ArrowRight, ShieldCheck } from 'lucide-react';
import PublicHeader from '../components/PublicHeader';
import { useAuth } from '../context/AuthContext';

const EmployeePortalPage = () => {
  const { isAuthenticated } = useAuth();

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader backTo="/get-started" backLabel="All Portals" />

      <main className="flex flex-1 items-center justify-center px-4 py-14 sm:px-6">
        <div className="w-full max-w-2xl">
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              Employee Portal
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Welcome to your employee workspace
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Sign in with your existing account or register using an email approved by HR.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Link
              to="/employee/login"
              className="card group flex flex-col justify-between p-6 transition-colors hover:border-brand-300"
            >
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <LogIn className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-lg font-semibold text-slate-900">Employee Login</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  Already registered? Sign in using your email address or mobile number and
                  password.
                </p>
              </div>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 transition-transform group-hover:translate-x-0.5">
                Go to Login
                <ArrowRight className="h-4 w-4" />
              </span>
            </Link>

            <Link
              to="/employee/register"
              className="card group flex flex-col justify-between p-6 transition-colors hover:border-emerald-300"
            >
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                  <UserPlus className="h-5 w-5" />
                </div>
                <h2 className="mt-4 text-lg font-semibold text-slate-900">Employee Registration</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  New to WorkSphere? Activate your account with your HR-whitelisted work email.
                </p>
              </div>
              <span className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 transition-transform group-hover:translate-x-0.5">
                Register Account
                <ArrowRight className="h-4 w-4" />
              </span>
            </Link>
          </div>

          <div className="mt-6 flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
            <span>
              Only employees whose email addresses have been pre-approved by HR can register.
              Registration always creates a standard Employee account.
            </span>
          </div>
        </div>
      </main>
    </div>
  );
};

export default EmployeePortalPage;
