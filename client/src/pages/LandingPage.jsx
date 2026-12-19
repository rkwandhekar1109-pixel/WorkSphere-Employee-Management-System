import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Briefcase,
  Users,
  CalendarCheck,
  CalendarClock,
  Building2,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
  UserCheck,
  Menu,
  X,
  Mail,
  MapPin,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: Users,
    title: 'Employee Management',
    description:
      'Maintain a centralized employee directory with unique IDs, department assignments, search, filtering, sorting, and controlled profile updates.',
  },
  {
    icon: CalendarCheck,
    title: 'Attendance Tracking',
    description:
      'Record daily Present, Absent, and Half Day logs with automatic duplicate prevention and full employee attendance history.',
  },
  {
    icon: CalendarClock,
    title: 'Leave Management',
    description:
      'Structured leave submission, date-range and overlap validation, one-click HR approvals or rejections, and reviewer audit trails.',
  },
  {
    icon: Building2,
    title: 'Department Management',
    description:
      'Organize teams across departments with live headcount aggregation and safe employee reassignment before removing any unit.',
  },
  {
    icon: ShieldCheck,
    title: 'Secure Access',
    description:
      'Invite-only employee registration backed by an HR-managed email whitelist, bcrypt password hashing, JWT authentication, and strict role checks.',
  },
];

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'Features', href: '#features' },
  { label: 'About', href: '#about' },
  { label: 'Contact', href: '#contact' },
];

const LandingPage = () => {
  const { isAuthenticated } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div id="home" className="min-h-screen bg-white text-slate-900">
      {/* Public Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#home" className="flex items-center gap-2.5">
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
          </a>

          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="text-sm font-medium text-slate-600 transition-colors hover:text-slate-900"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {isAuthenticated ? (
              <Link to="/dashboard" className="btn-primary">
                Go to Dashboard
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <Link to="/get-started" className="btn-primary">
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile menu */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-100 bg-white px-4 py-4 md:hidden">
            <nav className="flex flex-col gap-1">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  {item.label}
                </a>
              ))}
              <Link
                to={isAuthenticated ? '/dashboard' : '/get-started'}
                onClick={() => setMobileMenuOpen(false)}
                className="btn-primary mt-2 w-full"
              >
                {isAuthenticated ? 'Go to Dashboard' : 'Get Started'}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </nav>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="border-b border-slate-100 bg-slate-50/60">
        <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-24">
          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Role-Based HR &amp; Employee Platform
            </div>

            <h1 className="mt-5 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl lg:leading-[1.12]">
              Manage Your Workforce Smarter.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
              WorkSphere brings employee directories, daily attendance tracking, leave approvals,
              department organization, and invite-only onboarding together in one dependable HR
              workspace.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={isAuthenticated ? '/dashboard' : '/get-started'}
                className="btn-primary px-5 py-2.5 text-sm"
              >
                {isAuthenticated ? 'Open Dashboard' : 'Get Started'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a href="#features" className="btn-secondary px-5 py-2.5 text-sm">
                Explore Features
              </a>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                HR-approved whitelist onboarding
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Email &amp; mobile login
              </span>
            </div>
          </div>

          {/* Dashboard Preview Card (Structured UI illustration) */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-400">
                    HR Overview Preview
                  </p>
                  <h2 className="mt-0.5 text-sm font-semibold text-slate-900">
                    WorkSphere Operations Console
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  Live RBAC
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Employees</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">Directory</p>
                  <p className="mt-0.5 text-[11px] text-brand-600">Search &amp; Filter</p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Attendance</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">Daily Log</p>
                  <p className="mt-0.5 text-[11px] text-emerald-600">Duplicate Safe</p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50/80 p-3">
                  <p className="text-[11px] font-medium text-slate-500">Leaves</p>
                  <p className="mt-1 text-xl font-semibold text-slate-900">Approvals</p>
                  <p className="mt-0.5 text-[11px] text-amber-600">Audit Trail</p>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
                <div className="mb-3 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Weekly Attendance Snapshot</span>
                  <span className="text-slate-400">Mon – Fri</span>
                </div>
                <div className="flex h-24 items-end gap-3 px-1">
                  {[
                    { day: 'Mon', p: '88%', h: '12%' },
                    { day: 'Tue', p: '94%', h: '6%' },
                    { day: 'Wed', p: '80%', h: '14%' },
                    { day: 'Thu', p: '92%', h: '8%' },
                    { day: 'Fri', p: '86%', h: '10%' },
                  ].map((bar) => (
                    <div key={bar.day} className="flex flex-1 flex-col items-center gap-1.5">
                      <div className="flex h-20 w-full items-end gap-1">
                        <div
                          className="flex-1 rounded-t-md bg-brand-600"
                          style={{ height: bar.p }}
                        />
                        <div
                          className="w-2 rounded-t-md bg-emerald-400"
                          style={{ height: bar.h }}
                        />
                      </div>
                      <span className="text-[11px] font-medium text-slate-500">{bar.day}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-slate-100 px-3.5 py-2.5 text-xs">
                <span className="font-medium text-slate-700">
                  Employee registration whitelist protection
                </span>
                <span className="rounded-md bg-brand-50 px-2 py-0.5 font-medium text-brand-700">
                  Active
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            Platform Capabilities
          </p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Everything your team needs to run HR cleanly
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
            Designed around practical daily operations with clear separation between HR
            administration and employee self-service.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div key={feature.title} className="card p-6">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{feature.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Portal Entry Cards */}
      <section className="border-y border-slate-100 bg-slate-50/70">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              Dedicated Access
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Choose the right portal for your role
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Role permissions are enforced on the server for every API request.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {/* HR Portal Card */}
            <div className="card flex flex-col justify-between p-7">
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-600 text-white">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">HR Portal</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  For authorized HR administrators to manage employee records, departments, daily
                  attendance, leave approvals, and the employee registration whitelist.
                </p>
                <ul className="mt-4 space-y-2 text-sm text-slate-600">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-brand-600" />
                    Authorized HR account login only (no public sign-up)
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-brand-600" />
                    Sign in with registered email or mobile number
                  </li>
                </ul>
              </div>
              <div className="mt-6">
                <Link to="/hr/login" className="btn-primary w-full justify-center">
                  Enter HR Portal
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Employee Portal Card */}
            <div className="card flex flex-col justify-between p-7">
              <div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
                  <UserCheck className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">Employee Portal</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  For team members to view attendance history, submit and track leave requests,
                  manage personal profile details, or register using an HR-approved email.
                </p>
                <ul className="mt-4 space-y-2 text-sm text-slate-600">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Login with email or Indian mobile number
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    Self-registration restricted to HR-whitelisted emails
                  </li>
                </ul>
              </div>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row">
                <Link to="/employee/login" className="btn-primary flex-1 justify-center">
                  Employee Login
                </Link>
                <Link to="/employee/register" className="btn-secondary flex-1 justify-center">
                  Register Account
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
              About WorkSphere
            </p>
            <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Built to replace scattered HR spreadsheets with clarity
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-slate-600 sm:text-base">
              WorkSphere is a full-stack Employee Management System engineered with MongoDB,
              Express.js, React, and Node.js. It enforces real backend validation, duplicate-safe
              attendance tracking, atomic invite-only onboarding, and clean separation between HR
              operations and employee self-service.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[
              {
                title: 'Invite-Only Onboarding',
                text: 'Only HR-whitelisted email addresses can complete employee registration. Each invitation can be used once.',
              },
              {
                title: 'Backend-Enforced Security',
                text: 'JWT authentication, bcrypt hashing, rate limiting, Helmet headers, and role-scoped API middleware.',
              },
              {
                title: 'Consistent Workflows',
                text: 'Standardized validation messages, loading states, empty states, and confirmation dialogs across every screen.',
              },
              {
                title: 'Responsive Interface',
                text: 'Designed for HR administrators at desktop workstations and employees checking records on mobile.',
              },
            ].map((item) => (
              <div key={item.title} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="border-t border-slate-100 bg-slate-50/60">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="card flex flex-col justify-between gap-8 p-7 lg:flex-row lg:items-center">
            <div className="max-w-lg">
              <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">
                Contact &amp; Access Support
              </p>
              <h2 className="mt-1.5 text-xl font-semibold text-slate-900">
                Need access to the Employee Portal?
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                Employee self-registration requires pre-approval from your organization&apos;s HR
                team. Reach out to your HR administrator to add your work email to the whitelist.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-3 lg:gap-6">
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <div>
                  <p className="font-medium text-slate-900">HR Desk</p>
                  <p className="text-xs text-slate-500">Contact your internal HR admin</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <div>
                  <p className="font-medium text-slate-900">Support Hours</p>
                  <p className="text-xs text-slate-500">Mon – Fri, 9:30 AM – 6:00 PM</p>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" />
                <div>
                  <p className="font-medium text-slate-900">Workspace</p>
                  <p className="text-xs text-slate-500">Cloud HR Operations</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 py-8 text-sm text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-600 text-white">
              <Briefcase className="h-4 w-4" />
            </div>
            <span className="font-semibold text-slate-900">WorkSphere</span>
            <span className="text-slate-300">|</span>
            <span className="text-xs">Employee Management System</span>
          </div>
          <p className="text-xs text-slate-500">
            &copy; {new Date().getFullYear()} WorkSphere. All rights reserved.
          </p>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
