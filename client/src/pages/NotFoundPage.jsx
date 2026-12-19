import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const NotFoundPage = () => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
    <p className="text-sm font-semibold text-brand-600">404</p>
    <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">Page not found</h1>
    <p className="mt-2 max-w-sm text-sm text-slate-500">
      The page you are looking for does not exist or has been moved.
    </p>
    <Link to="/dashboard" className="btn-primary mt-6">
      <ArrowLeft className="h-4 w-4" />
      Back to Dashboard
    </Link>
  </div>
);

export default NotFoundPage;
