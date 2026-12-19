import { Link } from 'react-router-dom';
import { Briefcase, ArrowLeft } from 'lucide-react';

const PublicHeader = ({ backTo = '/', backLabel = 'Back to Home' }) => {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
            <Briefcase className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="block text-base font-semibold tracking-tight text-slate-900">
              WorkSphere
            </span>
            <span className="block text-[11px] font-medium text-slate-500">
              Employee Management System
            </span>
          </div>
        </Link>

        <Link
          to={backTo}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{backLabel}</span>
        </Link>
      </div>
    </header>
  );
};

export default PublicHeader;
