import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  IndianRupee,
  Users,
  CheckCircle2,
  Clock,
  Download,
  Plus,
  History,
  Pencil,
  FileText,
  Search,
} from 'lucide-react';
import { departmentService, payrollService } from '../services/hrService';
import { useToast } from '../context/ToastContext';
import StatCard from '../components/StatCard';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import FormInput from '../components/FormInput';
import StatusBadge from '../components/StatusBadge';
import UserAvatar from '../components/UserAvatar';
import { formatDDMMYYYY, getErrorMessage, getTodayInputDate } from '../utils/formatters';

const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

const formatINR = (amount = 0) =>
  `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const PayrollPage = () => {
  const toast = useToast();
  const now = new Date();

  const [activeTab, setActiveTab] = useState('salaries'); // 'salaries' | 'payroll' | 'reports'
  const [departments, setDepartments] = useState([]);

  // Salaries state
  const [salaryItems, setSalaryItems] = useState([]);
  const [salarySummary, setSalarySummary] = useState({
    totalEmployees: 0,
    configuredCount: 0,
    unconfiguredCount: 0,
    totalMonthlyGross: 0,
    totalMonthlyNet: 0,
  });
  const [salaryLoading, setSalaryLoading] = useState(true);
  const [salarySearch, setSalarySearch] = useState('');
  const [salaryDept, setSalaryDept] = useState('');

  // Salary form modal
  const [editingSalaryEmp, setEditingSalaryEmp] = useState(null);
  const [salaryForm, setSalaryForm] = useState({
    basicSalary: '',
    hra: '0',
    otherAllowances: '0',
    bonus: '0',
    deductions: '0',
    effectiveDate: getTodayInputDate(),
    remarks: '',
  });
  const [savingSalary, setSavingSalary] = useState(false);

  // Revision history modal
  const [historyTarget, setHistoryTarget] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Monthly Payroll state
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [payrollDept, setPayrollDept] = useState('');
  const [payrollStatus, setPayrollStatus] = useState('');
  const [payrollSearch, setPayrollSearch] = useState('');
  const [payrollItems, setPayrollItems] = useState([]);
  const [payrollSummary, setPayrollSummary] = useState({
    count: 0,
    totalGross: 0,
    totalDeductions: 0,
    totalNetPayable: 0,
    pendingCount: 0,
    processedCount: 0,
    paidCount: 0,
  });
  const [payrollLoading, setPayrollLoading] = useState(false);

  // Generate modal
  const [genOpen, setGenOpen] = useState(false);
  const [genForm, setGenForm] = useState({
    mode: 'all',
    employeeId: '',
    month: now.getMonth() + 1,
    year: now.getFullYear(),
    remarks: '',
  });
  const [generating, setGenerating] = useState(false);

  // Status update modal
  const [statusTarget, setStatusTarget] = useState(null);
  const [statusForm, setStatusForm] = useState({
    status: 'Processed',
    paymentDate: getTodayInputDate(),
    paymentReference: '',
    remarks: '',
  });
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Reports state
  const [reports, setReports] = useState(null);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    departmentService
      .list()
      .then((list) => setDepartments(list || []))
      .catch(() => {});
  }, []);

  const loadSalaries = useCallback(async () => {
    setSalaryLoading(true);
    try {
      const data = await payrollService.listSalaries({
        search: salarySearch,
        department: salaryDept,
      });
      setSalaryItems(data.items || []);
      setSalarySummary(data.summary || {});
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load employee salaries.'));
    } finally {
      setSalaryLoading(false);
    }
  }, [salarySearch, salaryDept, toast]);

  const loadPayrolls = useCallback(async () => {
    setPayrollLoading(true);
    try {
      const data = await payrollService.listRecords({
        month,
        year,
        department: payrollDept,
        status: payrollStatus,
        search: payrollSearch,
      });
      setPayrollItems(data.items || []);
      setPayrollSummary(data.summary || {});
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load payroll records.'));
    } finally {
      setPayrollLoading(false);
    }
  }, [month, year, payrollDept, payrollStatus, payrollSearch, toast]);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const data = await payrollService.getReports({
        month,
        year,
        department: payrollDept,
      });
      setReports(data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load payroll reports.'));
    } finally {
      setReportsLoading(false);
    }
  }, [month, year, payrollDept, toast]);

  useEffect(() => {
    const t = setTimeout(() => loadSalaries(), 250);
    return () => clearTimeout(t);
  }, [loadSalaries]);

  useEffect(() => {
    if (activeTab === 'payroll') {
      const t = setTimeout(() => loadPayrolls(), 200);
      return () => clearTimeout(t);
    }
    if (activeTab === 'reports') {
      loadReports();
    }
    return undefined;
  }, [activeTab, loadPayrolls, loadReports]);

  const liveTotals = useMemo(() => {
    const basic = Number(salaryForm.basicSalary) || 0;
    const hra = Number(salaryForm.hra) || 0;
    const other = Number(salaryForm.otherAllowances) || 0;
    const bonus = Number(salaryForm.bonus) || 0;
    const deductions = Number(salaryForm.deductions) || 0;
    const gross = Math.max(0, basic + hra + other + bonus);
    const net = gross - deductions;
    return { gross, net };
  }, [salaryForm]);

  const openSalaryModal = (row) => {
    setEditingSalaryEmp(row.employee);
    if (row.salary) {
      setSalaryForm({
        basicSalary: String(row.salary.basicSalary ?? 0),
        hra: String(row.salary.hra ?? 0),
        otherAllowances: String(row.salary.otherAllowances ?? 0),
        bonus: String(row.salary.bonus ?? 0),
        deductions: String(row.salary.deductions ?? 0),
        effectiveDate: row.salary.effectiveDate
          ? String(row.salary.effectiveDate).slice(0, 10)
          : getTodayInputDate(),
        remarks: row.salary.remarks || '',
      });
    } else {
      setSalaryForm({
        basicSalary: '',
        hra: '0',
        otherAllowances: '0',
        bonus: '0',
        deductions: '0',
        effectiveDate: getTodayInputDate(),
        remarks: '',
      });
    }
  };

  const handleSaveSalary = async (e) => {
    e.preventDefault();
    if (!editingSalaryEmp) return;
    if (salaryForm.basicSalary === '' || Number(salaryForm.basicSalary) < 0) {
      toast.error('Please enter a valid non-negative basic salary.');
      return;
    }
    if (liveTotals.net < 0) {
      toast.error('Total deductions cannot exceed gross salary.');
      return;
    }
    setSavingSalary(true);
    try {
      const res = await payrollService.upsertSalary(editingSalaryEmp._id, {
        basicSalary: Number(salaryForm.basicSalary),
        hra: Number(salaryForm.hra || 0),
        otherAllowances: Number(salaryForm.otherAllowances || 0),
        bonus: Number(salaryForm.bonus || 0),
        deductions: Number(salaryForm.deductions || 0),
        effectiveDate: salaryForm.effectiveDate,
        remarks: salaryForm.remarks.trim(),
      });
      toast.success(res.message || 'Salary saved.');
      setEditingSalaryEmp(null);
      loadSalaries();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingSalary(false);
    }
  };

  const openHistoryModal = async (emp) => {
    setHistoryTarget(emp);
    setHistoryLoading(true);
    try {
      const data = await payrollService.getEmployeeSalary(emp._id);
      setHistoryData(data.salary);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load salary revision history.'));
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleGeneratePayroll = async (e) => {
    e.preventDefault();
    if (genForm.mode === 'single' && !genForm.employeeId) {
      toast.error('Please select an employee.');
      return;
    }
    setGenerating(true);
    try {
      const res = await payrollService.generate({
        mode: genForm.mode,
        employeeId: genForm.mode === 'single' ? genForm.employeeId : undefined,
        month: Number(genForm.month),
        year: Number(genForm.year),
        remarks: genForm.remarks.trim(),
      });
      toast.success(res.message || 'Payroll generated.');
      setMonth(Number(genForm.month));
      setYear(Number(genForm.year));
      setGenOpen(false);
      setActiveTab('payroll');
      loadPayrolls();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const openStatusModal = (rec) => {
    setStatusTarget(rec);
    setStatusForm({
      status: rec.status === 'Pending' ? 'Processed' : 'Paid',
      paymentDate: rec.paymentDate ? String(rec.paymentDate).slice(0, 10) : getTodayInputDate(),
      paymentReference: rec.paymentReference || '',
      remarks: rec.remarks || '',
    });
  };

  const handleUpdateStatus = async (e) => {
    e.preventDefault();
    if (!statusTarget) return;
    if (statusForm.status === 'Paid' && !statusForm.paymentReference.trim()) {
      toast.error('Payment reference is required when marking payroll as Paid.');
      return;
    }
    setUpdatingStatus(true);
    try {
      const res = await payrollService.updateStatus(statusTarget._id, {
        status: statusForm.status,
        paymentDate: statusForm.status === 'Paid' ? statusForm.paymentDate : null,
        paymentReference: statusForm.paymentReference.trim(),
        remarks: statusForm.remarks.trim(),
      });
      toast.success(res.message || 'Payroll status updated.');
      setStatusTarget(null);
      loadPayrolls();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleDownloadPdf = async (rec) => {
    try {
      const blob = await payrollService.downloadPayslipPdf(rec._id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `WorkSphere-Payslip-${rec.employee?.employeeId || 'EMP'}-${rec.year}-${String(rec.month).padStart(2, '0')}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Unable to download payslip PDF.'));
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await payrollService.exportCsv({
        month,
        year,
        department: payrollDept,
        status: payrollStatus,
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `worksphere-payroll-${year}-${month}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Payroll report exported (CSV).');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to export payroll CSV.'));
    } finally {
      setExporting(false);
    }
  };

  const salaryColumns = [
    {
      key: 'employee',
      label: 'Employee',
      render: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar name={row.employee.fullName} src={row.employee.avatarUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{row.employee.fullName}</p>
            <p className="truncate text-xs text-slate-500">
              {row.employee.employeeId} &bull; {row.employee.designation}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'department',
      label: 'Department',
      render: (row) => (
        <span className="text-sm text-slate-600">{row.employee.department?.name || '—'}</span>
      ),
    },
    {
      key: 'basic',
      label: 'Basic / Gross',
      render: (row) =>
        row.salary ? (
          <div className="text-xs">
            <p className="font-mono font-medium text-slate-800">{formatINR(row.salary.basicSalary)}</p>
            <p className="font-mono text-slate-400">Gross: {formatINR(row.salary.grossSalary)}</p>
          </div>
        ) : (
          <span className="text-xs text-slate-400">Not configured</span>
        ),
    },
    {
      key: 'deductions',
      label: 'Deductions',
      render: (row) =>
        row.salary ? (
          <span className="font-mono text-xs text-rose-600">{formatINR(row.salary.deductions)}</span>
        ) : (
          '—'
        ),
    },
    {
      key: 'netSalary',
      label: 'Monthly Net',
      render: (row) =>
        row.salary ? (
          <span className="font-mono text-sm font-semibold text-emerald-700">
            {formatINR(row.salary.netSalary)}
          </span>
        ) : (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
            Pending Setup
          </span>
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          {row.salary && (
            <button
              type="button"
              onClick={() => openHistoryModal(row.employee)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              title="View revision history"
            >
              <History className="h-3.5 w-3.5" />
              Revisions
            </button>
          )}
          <button
            type="button"
            onClick={() => openSalaryModal(row)}
            className="inline-flex items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-xs font-medium text-brand-700 hover:bg-brand-100"
          >
            <Pencil className="h-3.5 w-3.5" />
            {row.salary ? 'Edit Salary' : 'Add Salary'}
          </button>
        </div>
      ),
    },
  ];

  const payrollColumns = [
    {
      key: 'employee',
      label: 'Employee',
      render: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar name={row.employee?.fullName} src={row.employee?.avatarUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{row.employee?.fullName || '—'}</p>
            <p className="truncate text-xs text-slate-500">
              {row.employee?.employeeId} &bull; {row.department?.name || '—'}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: 'period',
      label: 'Period',
      render: (row) => (
        <span className="text-xs font-medium text-slate-700">
          {MONTHS[(row.month || 1) - 1]?.label} {row.year}
        </span>
      ),
    },
    {
      key: 'gross',
      label: 'Gross / Ded.',
      render: (row) => (
        <div className="font-mono text-xs">
          <p className="text-slate-800">{formatINR(row.grossSalary)}</p>
          <p className="text-rose-600">- {formatINR(row.deductions)}</p>
        </div>
      ),
    },
    {
      key: 'net',
      label: 'Net Payable',
      render: (row) => (
        <span className="font-mono text-sm font-semibold text-emerald-700">
          {formatINR(row.netPayableSalary)}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => (
        <div className="space-y-0.5">
          <StatusBadge status={row.status} />
          {row.paymentReference && (
            <p className="font-mono text-[10px] text-slate-500">
              Ref: {row.paymentReference}
              {row.paymentDate ? ` (${formatDDMMYYYY(row.paymentDate)})` : ''}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (row) => (
        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => openStatusModal(row)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-700"
          >
            Update Status
          </button>
          <button
            type="button"
            onClick={() => handleDownloadPdf(row)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            title="Download PDF Payslip"
          >
            <FileText className="h-3.5 w-3.5 text-brand-600" />
            PDF
          </button>
        </div>
      ),
    },
  ];

  const configuredEmployees = salaryItems.filter((i) => i.salary).map((i) => i.employee);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Salary &amp; Payroll Management
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Configure employee salary structures, generate monthly payroll, record payments, and
            export expense reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setGenForm({
                mode: 'all',
                employeeId: configuredEmployees[0]?._id || '',
                month,
                year,
                remarks: '',
              });
              setGenOpen(true);
            }}
            className="btn-primary"
          >
            <Plus className="h-4 w-4" />
            Generate Payroll
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { key: 'salaries', label: 'Employee Salaries' },
          { key: 'payroll', label: 'Monthly Payroll' },
          { key: 'reports', label: 'Reports & Export' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === tab.key
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: EMPLOYEE SALARIES */}
      {activeTab === 'salaries' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              title="Configured Employees"
              value={`${salarySummary.configuredCount || 0} / ${salarySummary.totalEmployees || 0}`}
              icon={Users}
              accent="indigo"
            />
            <StatCard
              title="Pending Salary Setup"
              value={salarySummary.unconfiguredCount || 0}
              icon={Clock}
              accent={salarySummary.unconfiguredCount > 0 ? 'amber' : 'emerald'}
            />
            <StatCard
              title="Monthly Gross Total"
              value={formatINR(salarySummary.totalMonthlyGross)}
              icon={IndianRupee}
              accent="slate"
            />
            <StatCard
              title="Monthly Net Total"
              value={formatINR(salarySummary.totalMonthlyNet)}
              icon={CheckCircle2}
              accent="emerald"
            />
          </div>

          <div className="card p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="relative sm:col-span-2">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={salarySearch}
                  onChange={(e) => setSalarySearch(e.target.value)}
                  placeholder="Search by name, employee ID, or designation..."
                  className="block w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
                />
              </div>
              <select
                value={salaryDept}
                onChange={(e) => setSalaryDept(e.target.value)}
                aria-label="Filter salaries by department"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DataTable
            columns={salaryColumns}
            data={salaryItems}
            loading={salaryLoading}
            keyExtractor={(row) => row.employee._id}
            emptyTitle="No employees found"
            emptyDescription="Add employees first or adjust your search filter."
          />
        </div>
      )}

      {/* TAB 2: MONTHLY PAYROLL */}
      {activeTab === 'payroll' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              title="Payrolls Generated"
              value={payrollSummary.count || 0}
              subtitle={`${payrollSummary.paidCount || 0} Paid • ${payrollSummary.pendingCount || 0} Pending`}
              icon={Users}
              accent="indigo"
            />
            <StatCard
              title="Total Gross"
              value={formatINR(payrollSummary.totalGross)}
              icon={IndianRupee}
              accent="slate"
            />
            <StatCard
              title="Total Deductions"
              value={formatINR(payrollSummary.totalDeductions)}
              icon={Clock}
              accent="amber"
            />
            <StatCard
              title="Net Payable"
              value={formatINR(payrollSummary.totalNetPayable)}
              icon={CheckCircle2}
              accent="emerald"
            />
          </div>

          <div className="card p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                aria-label="Payroll month"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={2000}
                max={2100}
                value={year}
                onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())}
                aria-label="Payroll year"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              />
              <select
                value={payrollDept}
                onChange={(e) => setPayrollDept(e.target.value)}
                aria-label="Filter payroll by department"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
              <select
                value={payrollStatus}
                onChange={(e) => setPayrollStatus(e.target.value)}
                aria-label="Filter payroll by status"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Processed">Processed</option>
                <option value="Paid">Paid</option>
              </select>
              <input
                type="text"
                value={payrollSearch}
                onChange={(e) => setPayrollSearch(e.target.value)}
                placeholder="Search name, ID, ref..."
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              />
            </div>
          </div>

          <DataTable
            columns={payrollColumns}
            data={payrollItems}
            loading={payrollLoading}
            keyExtractor={(row) => row._id}
            emptyTitle="No payroll records for this period"
            emptyDescription="Click 'Generate Payroll' to create monthly payroll entries from configured employee salaries."
          />
        </div>
      )}

      {/* TAB 3: REPORTS & EXPORT */}
      {activeTab === 'reports' && (
        <div className="space-y-5">
          <div className="card flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={month}
                onChange={(e) => setMonth(Number(e.target.value))}
                aria-label="Report month"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">All Months</option>
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={2000}
                max={2100}
                value={year}
                onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())}
                aria-label="Report year"
                className="w-28 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              />
              <select
                value={payrollDept}
                onChange={(e) => setPayrollDept(e.target.value)}
                aria-label="Report department"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={exporting}
              className="btn-primary"
            >
              <Download className="h-4 w-4" />
              {exporting ? 'Exporting...' : 'Export CSV (Excel)'}
            </button>
          </div>

          {reportsLoading ? (
            <div className="card p-8 text-center text-sm text-slate-500">Loading payroll reports...</div>
          ) : reports ? (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="card overflow-hidden">
                <div className="border-b border-slate-100 px-5 py-3.5">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Department-Wise Salary Expense
                  </h3>
                  <p className="text-xs text-slate-500">
                    Total Net Expense: <strong>{formatINR(reports.totals.totalNetPayable)}</strong>
                  </p>
                </div>
                {reports.departmentExpense.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">No payroll data yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {reports.departmentExpense.map((d) => (
                      <li key={d.departmentId} className="flex items-center justify-between px-5 py-3">
                        <div>
                          <p className="font-medium text-slate-900">{d.departmentName}</p>
                          <p className="text-xs text-slate-500">{d.employeePayrolls} payroll(s)</p>
                        </div>
                        <span className="font-mono font-semibold text-emerald-700">
                          {formatINR(d.totalNetPayable)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="card overflow-hidden">
                <div className="border-b border-slate-100 px-5 py-3.5">
                  <h3 className="text-sm font-semibold text-slate-900">Monthly Payroll Summary</h3>
                  <p className="text-xs text-slate-500">
                    {reports.totals.recordsCount} total payroll record(s)
                  </p>
                </div>
                {reports.monthlySummary.length === 0 ? (
                  <p className="p-6 text-center text-xs text-slate-400">No monthly summaries yet.</p>
                ) : (
                  <ul className="divide-y divide-slate-100 text-sm">
                    {reports.monthlySummary.map((m) => (
                      <li key={m.periodKey} className="flex items-center justify-between px-5 py-3">
                        <div>
                          <p className="font-medium text-slate-900">{m.label}</p>
                          <p className="text-xs text-slate-500">
                            {m.count} employee(s) &bull; {m.paidCount} paid
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-slate-900">
                          {formatINR(m.totalNetPayable)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Modal: Configure / Edit Salary Structure */}
      <Modal
        isOpen={Boolean(editingSalaryEmp)}
        onClose={() => !savingSalary && setEditingSalaryEmp(null)}
        title="Configure Salary Structure"
        subtitle={
          editingSalaryEmp
            ? `${editingSalaryEmp.fullName} (${editingSalaryEmp.employeeId})`
            : ''
        }
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditingSalaryEmp(null)}
              disabled={savingSalary}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" form="salary-form" disabled={savingSalary} className="btn-primary">
              {savingSalary ? 'Saving...' : 'Save Salary Structure'}
            </button>
          </>
        }
      >
        <form id="salary-form" onSubmit={handleSaveSalary} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormInput
              label="Basic Salary (₹)"
              name="basicSalary"
              type="number"
              min="0"
              step="0.01"
              value={salaryForm.basicSalary}
              onChange={(e) => setSalaryForm((p) => ({ ...p, basicSalary: e.target.value }))}
              required
            />
            <FormInput
              label="HRA (₹)"
              name="hra"
              type="number"
              min="0"
              step="0.01"
              value={salaryForm.hra}
              onChange={(e) => setSalaryForm((p) => ({ ...p, hra: e.target.value }))}
            />
            <FormInput
              label="Other Allowances (₹)"
              name="otherAllowances"
              type="number"
              min="0"
              step="0.01"
              value={salaryForm.otherAllowances}
              onChange={(e) => setSalaryForm((p) => ({ ...p, otherAllowances: e.target.value }))}
            />
            <FormInput
              label="Bonus / Incentives (₹)"
              name="bonus"
              type="number"
              min="0"
              step="0.01"
              value={salaryForm.bonus}
              onChange={(e) => setSalaryForm((p) => ({ ...p, bonus: e.target.value }))}
            />
            <FormInput
              label="Deductions (₹)"
              name="deductions"
              type="number"
              min="0"
              step="0.01"
              value={salaryForm.deductions}
              onChange={(e) => setSalaryForm((p) => ({ ...p, deductions: e.target.value }))}
            />
            <FormInput
              label="Effective Date"
              name="effectiveDate"
              type="date"
              value={salaryForm.effectiveDate}
              onChange={(e) => setSalaryForm((p) => ({ ...p, effectiveDate: e.target.value }))}
              required
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs">
            <div>
              <p className="text-indigo-700">Auto-Calculated Gross</p>
              <p className="font-mono text-sm font-semibold text-indigo-950">
                {formatINR(liveTotals.gross)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-emerald-700">Auto-Calculated Net Salary</p>
              <p
                className={`font-mono text-base font-bold ${
                  liveTotals.net < 0 ? 'text-rose-600' : 'text-emerald-700'
                }`}
              >
                {formatINR(liveTotals.net)}
              </p>
            </div>
          </div>

          <FormInput
            label="Revision Remarks"
            name="remarks"
            type="textarea"
            rows={2}
            value={salaryForm.remarks}
            onChange={(e) => setSalaryForm((p) => ({ ...p, remarks: e.target.value }))}
            placeholder="e.g., Initial salary setup or Annual appraisal increment"
          />
        </form>
      </Modal>

      {/* Modal: Salary Revision History */}
      <Modal
        isOpen={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        title="Salary Revision History"
        subtitle={historyTarget ? `${historyTarget.fullName} (${historyTarget.employeeId})` : ''}
        size="md"
        footer={
          <button type="button" onClick={() => setHistoryTarget(null)} className="btn-secondary">
            Close
          </button>
        }
      >
        {historyLoading ? (
          <p className="py-6 text-center text-sm text-slate-500">Loading revision history...</p>
        ) : !historyData?.revisions?.length ? (
          <p className="py-6 text-center text-sm text-slate-500">No revisions recorded yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {historyData.revisions.map((rev) => (
              <li key={rev._id} className="py-3">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-900">
                    Effective: {formatDDMMYYYY(rev.effectiveDate)}
                  </span>
                  <span className="font-mono text-sm font-bold text-emerald-700">
                    Net: {formatINR(rev.netSalary)}
                  </span>
                </div>
                <p className="mt-1 font-mono text-slate-600">
                  Basic {formatINR(rev.basicSalary)} + HRA {formatINR(rev.hra)} + Allow{' '}
                  {formatINR(rev.otherAllowances)} + Bonus {formatINR(rev.bonus)} &minus; Ded{' '}
                  {formatINR(rev.deductions)}
                </p>
                <p className="mt-1 text-slate-400">
                  Updated by {rev.updatedByName || 'Admin'} on {formatDDMMYYYY(rev.revisedAt)}
                  {rev.remarks ? ` • ${rev.remarks}` : ''}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      {/* Modal: Generate Monthly Payroll */}
      <Modal
        isOpen={genOpen}
        onClose={() => !generating && setGenOpen(false)}
        title="Generate Monthly Payroll"
        subtitle="Duplicates for the same employee and month are automatically prevented."
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setGenOpen(false)}
              disabled={generating}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" form="gen-payroll-form" disabled={generating} className="btn-primary">
              {generating ? 'Generating...' : 'Generate'}
            </button>
          </>
        }
      >
        <form id="gen-payroll-form" onSubmit={handleGeneratePayroll} className="space-y-4">
          <FormInput
            label="Generation Scope"
            name="mode"
            type="select"
            value={genForm.mode}
            onChange={(e) => setGenForm((p) => ({ ...p, mode: e.target.value }))}
          >
            <option value="all">All Active Employees (with configured salary)</option>
            <option value="single">Single Employee</option>
          </FormInput>

          {genForm.mode === 'single' && (
            <FormInput
              label="Employee"
              name="employeeId"
              type="select"
              value={genForm.employeeId}
              onChange={(e) => setGenForm((p) => ({ ...p, employeeId: e.target.value }))}
              required
            >
              <option value="">Select employee</option>
              {configuredEmployees.map((emp) => (
                <option key={emp._id} value={emp._id}>
                  {emp.fullName} ({emp.employeeId})
                </option>
              ))}
            </FormInput>
          )}

          <div className="grid grid-cols-2 gap-3">
            <FormInput
              label="Month"
              name="month"
              type="select"
              value={genForm.month}
              onChange={(e) => setGenForm((p) => ({ ...p, month: Number(e.target.value) }))}
            >
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </FormInput>
            <FormInput
              label="Year"
              name="year"
              type="number"
              min="2000"
              max="2100"
              value={genForm.year}
              onChange={(e) => setGenForm((p) => ({ ...p, year: Number(e.target.value) }))}
              required
            />
          </div>

          <FormInput
            label="Remarks (Optional)"
            name="remarks"
            value={genForm.remarks}
            onChange={(e) => setGenForm((p) => ({ ...p, remarks: e.target.value }))}
            placeholder="e.g., Monthly salary run"
          />
        </form>
      </Modal>

      {/* Modal: Update Payroll Status & Record Payment */}
      <Modal
        isOpen={Boolean(statusTarget)}
        onClose={() => !updatingStatus && setStatusTarget(null)}
        title="Update Payroll Status"
        subtitle={
          statusTarget
            ? `${statusTarget.employee?.fullName} • ${MONTHS[(statusTarget.month || 1) - 1]?.label} ${statusTarget.year}`
            : ''
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setStatusTarget(null)}
              disabled={updatingStatus}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" form="payroll-status-form" disabled={updatingStatus} className="btn-primary">
              {updatingStatus ? 'Updating...' : 'Save Status'}
            </button>
          </>
        }
      >
        <form id="payroll-status-form" onSubmit={handleUpdateStatus} className="space-y-4">
          <FormInput
            label="Payroll Status"
            name="status"
            type="select"
            value={statusForm.status}
            onChange={(e) => setStatusForm((p) => ({ ...p, status: e.target.value }))}
          >
            <option value="Pending">Pending</option>
            <option value="Processed">Processed</option>
            <option value="Paid">Paid</option>
          </FormInput>

          {statusForm.status === 'Paid' && (
            <>
              <FormInput
                label="Payment Date"
                name="paymentDate"
                type="date"
                value={statusForm.paymentDate}
                onChange={(e) => setStatusForm((p) => ({ ...p, paymentDate: e.target.value }))}
                required
              />
              <FormInput
                label="Payment Reference / UTR"
                name="paymentReference"
                value={statusForm.paymentReference}
                onChange={(e) => setStatusForm((p) => ({ ...p, paymentReference: e.target.value }))}
                placeholder="e.g., UTR-9876543210"
                required
              />
            </>
          )}

          <FormInput
            label="Remarks (Optional)"
            name="remarks"
            value={statusForm.remarks}
            onChange={(e) => setStatusForm((p) => ({ ...p, remarks: e.target.value }))}
          />
        </form>
      </Modal>
    </div>
  );
};

export default PayrollPage;
