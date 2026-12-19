import { useCallback, useEffect, useState } from 'react';
import { IndianRupee, Download, FileText, History } from 'lucide-react';
import { payrollService } from '../services/hrService';
import { useToast } from '../context/ToastContext';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import LoadingSpinner from '../components/LoadingSpinner';
import { formatDDMMYYYY, getErrorMessage } from '../utils/formatters';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const formatINR = (amount = 0) =>
  `₹${Number(amount || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const MySalaryPage = () => {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await payrollService.getMySalary();
      setData(res);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load your salary details.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDownloadPdf = async (rec) => {
    setDownloadingId(rec._id);
    try {
      const blob = await payrollService.downloadPayslipPdf(rec._id);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `WorkSphere-Payslip-${data?.employee?.employeeId || 'EMP'}-${rec.year}-${String(rec.month).padStart(2, '0')}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      toast.success('Payslip PDF downloaded.');
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to download payslip PDF.'));
    } finally {
      setDownloadingId('');
    }
  };

  if (loading) {
    return <LoadingSpinner label="Loading your salary & payslips..." />;
  }

  const salary = data?.salary;
  const payrolls = data?.payrolls || [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900">
          My Salary &amp; Payslips
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">
          View your configured salary structure, revision history, and download monthly PDF payslips.
        </p>
      </div>

      {!salary ? (
        <div className="card p-8 text-center">
          <IndianRupee className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-2 text-sm font-medium text-slate-800">
            Your salary structure has not been configured by HR yet.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Once HR sets up your compensation details, your breakdown and payslips will appear here.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              title="Basic Salary"
              value={formatINR(salary.basicSalary)}
              icon={IndianRupee}
              accent="slate"
            />
            <StatCard
              title="Gross Monthly Salary"
              value={formatINR(salary.grossSalary)}
              subtitle={`HRA ${formatINR(salary.hra)} + Allow ${formatINR(salary.otherAllowances)} + Bonus ${formatINR(salary.bonus)}`}
              icon={IndianRupee}
              accent="indigo"
            />
            <StatCard
              title="Total Deductions"
              value={formatINR(salary.deductions)}
              icon={IndianRupee}
              accent="amber"
            />
            <StatCard
              title="Net Monthly Salary"
              value={formatINR(salary.netSalary)}
              subtitle={`Effective: ${formatDDMMYYYY(salary.effectiveDate)}`}
              icon={IndianRupee}
              accent="emerald"
            />
          </div>

          {/* Salary Revision History */}
          {salary.revisions?.length > 0 && (
            <div className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
                <History className="h-4 w-4 text-brand-600" />
                <h3 className="text-sm font-semibold text-slate-900">Salary Revision History</h3>
              </div>
              <ul className="divide-y divide-slate-100 text-xs">
                {salary.revisions.map((rev) => (
                  <li key={rev._id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                    <div>
                      <p className="font-semibold text-slate-900">
                        Effective {formatDDMMYYYY(rev.effectiveDate)}
                      </p>
                      <p className="mt-0.5 font-mono text-slate-500">
                        Gross {formatINR(rev.grossSalary)} &minus; Deductions {formatINR(rev.deductions)}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-bold text-emerald-700">
                      Net: {formatINR(rev.netSalary)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {/* Monthly Payslips */}
      <div className="card overflow-hidden">
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
          <FileText className="h-4 w-4 text-brand-600" />
          <h3 className="text-sm font-semibold text-slate-900">Monthly Salary &amp; Payslips</h3>
        </div>
        {payrolls.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No monthly payrolls have been generated for your account yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
              <thead className="bg-slate-50/80 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Pay Period</th>
                  <th className="px-4 py-3">Gross Salary</th>
                  <th className="px-4 py-3">Deductions</th>
                  <th className="px-4 py-3">Net Payable</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Payslip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {payrolls.map((rec) => (
                  <tr key={rec._id}>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      {MONTH_NAMES[(rec.month || 1) - 1]} {rec.year}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700">
                      {formatINR(rec.grossSalary)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-rose-600">
                      - {formatINR(rec.deductions)}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-emerald-700">
                      {formatINR(rec.netPayableSalary)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={rec.status} />
                      {rec.paymentReference && (
                        <p className="mt-0.5 font-mono text-[10px] text-slate-500">
                          Ref: {rec.paymentReference}
                          {rec.paymentDate ? ` (${formatDDMMYYYY(rec.paymentDate)})` : ''}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDownloadPdf(rec)}
                        disabled={downloadingId === rec._id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-700 hover:bg-brand-100 disabled:opacity-60"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingId === rec._id ? 'Downloading...' : 'Download PDF'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default MySalaryPage;
