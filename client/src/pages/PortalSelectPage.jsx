import { Link, Navigate } from 'react-router-dom';
import { ShieldCheck, UserCheck, Briefcase } from 'lucide-react';
import PublicHeader from '../components/PublicHeader';
import { useAuth } from '../context/AuthContext';

const PortalSelectPage = () => {
  const { isAuthenticated } = useAuth();

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader backTo="/" backLabel="Back" />

      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-xl text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-sm">
            <Briefcase className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            WorkSphere
          </h1>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2">
            <Link
              to="/hr/login"
              className="card flex flex-col items-center justify-center gap-4 px-8 py-12 transition-colors hover:border-brand-400 hover:bg-brand-50/30"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                <ShieldCheck className="h-7 w-7" />
              </div>
              <span className="text-lg font-semibold text-slate-900">Admin</span>
            </Link>

            <Link
              to="/employee/login"
              className="card flex flex-col items-center justify-center gap-4 px-8 py-12 transition-colors hover:border-slate-400 hover:bg-slate-50"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-800">
                <UserCheck className="h-7 w-7" />
              </div>
              <span className="text-lg font-semibold text-slate-900">Employee</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
};

export default PortalSelectPage;
