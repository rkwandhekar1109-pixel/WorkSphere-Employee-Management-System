import { Menu, LogOut } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import StatusBadge from './StatusBadge';
import UserAvatar from './UserAvatar';

const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/employees': 'Employees',
  '/departments': 'Departments',
  '/attendance': 'Attendance',
  '/calendar': 'Yearly Calendar & Holidays',
  '/holidays': 'Holidays & Office Rules',
  '/leaves': 'Leave Requests',
  '/payroll': 'Salary & Payroll',
  '/my-salary': 'My Salary & Payslips',
  '/invitations': 'Employee Access / Invitations',
  '/accounts': 'Employee Account Management',
  '/profile': 'Profile',
};

const Navbar = ({ onMenuClick }) => {
  const { user, logout } = useAuth();
  const location = useLocation();
  const title = PAGE_TITLES[location.pathname] || 'WorkSphere';

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700 lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-slate-900">{title}</h1>
        </div>
      </div>

      <div className="flex items-center gap-3 sm:gap-4">
        <div className="hidden sm:block">
          <StatusBadge
            status={user?.role}
            label={user?.role === 'admin' ? 'Administrator' : 'Employee'}
          />
        </div>

        <div className="flex items-center gap-2.5 border-l border-slate-200 pl-3 sm:pl-4">
          <UserAvatar name={user?.name} src={user?.avatarUrl} size="sm" />
          <div className="hidden text-left sm:block">
            <p className="text-sm font-medium leading-tight text-slate-900">{user?.name}</p>
            <p className="text-xs leading-tight text-slate-500">{user?.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={logout}
          className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600 sm:hidden"
          aria-label="Sign out"
        >
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};

export default Navbar;
