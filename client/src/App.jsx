import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardLayout from './layouts/DashboardLayout';
import LandingPage from './pages/LandingPage';
import PortalSelectPage from './pages/PortalSelectPage';
import HrLoginPage from './pages/HrLoginPage';
import EmployeeLoginPage from './pages/EmployeeLoginPage';
import EmployeeRegisterPage from './pages/EmployeeRegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ForcePasswordChangePage from './pages/ForcePasswordChangePage';
import AccountsPage from './pages/AccountsPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import EmployeeDashboardPage from './pages/EmployeeDashboardPage';
import EmployeesPage from './pages/EmployeesPage';
import DepartmentsPage from './pages/DepartmentsPage';
import AttendancePage from './pages/AttendancePage';
import CalendarPage from './pages/CalendarPage';
import HolidaysPage from './pages/HolidaysPage';
import LeavesPage from './pages/LeavesPage';
import PayrollPage from './pages/PayrollPage';
import MySalaryPage from './pages/MySalaryPage';
import InvitationsPage from './pages/InvitationsPage';
import ProfilePage from './pages/ProfilePage';
import NotFoundPage from './pages/NotFoundPage';

const DashboardSwitch = () => {
  const { isAdmin } = useAuth();
  return isAdmin ? <AdminDashboardPage /> : <EmployeeDashboardPage />;
};

const App = () => {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public landing & multi-step authentication flow */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/get-started" element={<PortalSelectPage />} />
            <Route path="/employee-portal" element={<Navigate to="/employee/login" replace />} />
            <Route path="/hr/login" element={<HrLoginPage />} />
            <Route path="/employee/login" element={<EmployeeLoginPage />} />
            <Route path="/employee/register" element={<EmployeeRegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/change-initial-password" element={<ForcePasswordChangePage />} />
            <Route path="/login" element={<Navigate to="/get-started" replace />} />

            {/* Protected dashboard layout (existing routes preserved) */}
            <Route
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardSwitch />} />
              <Route
                path="/employees"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <EmployeesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/departments"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <DepartmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/invitations"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <InvitationsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/accounts"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AccountsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/calendar" element={<CalendarPage />} />
              <Route
                path="/holidays"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <HolidaysPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/leaves" element={<LeavesPage />} />
              <Route
                path="/payroll"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <PayrollPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/my-salary" element={<MySalaryPage />} />
              <Route path="/profile" element={<ProfilePage />} />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
};

export default App;
