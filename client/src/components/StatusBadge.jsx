const BADGE_STYLES = {
  Active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Present: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Working: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Completed: 'bg-brand-50 text-brand-700 ring-brand-200',
  'Not Started': 'bg-slate-100 text-slate-600 ring-slate-200',
  Approved: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Used: 'bg-brand-50 text-brand-700 ring-brand-200',
  'On Break': 'bg-orange-50 text-orange-700 ring-orange-200',
  'Checked Out': 'bg-blue-50 text-blue-700 ring-blue-200',
  'On Leave': 'bg-purple-50 text-purple-700 ring-purple-200',
  Holiday: 'bg-slate-100 text-slate-700 ring-slate-300',
  'Worked on Holiday': 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  'HR Marked Present – Holiday': 'bg-amber-50 text-amber-800 ring-amber-300',
  'Not Checked In': 'bg-slate-50 text-slate-500 ring-slate-200',
  'Half Day': 'bg-amber-50 text-amber-700 ring-amber-200',
  Pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  Processed: 'bg-blue-50 text-blue-700 ring-blue-200',
  Paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Inactive: 'bg-slate-100 text-slate-600 ring-slate-200',
  Absent: 'bg-rose-50 text-rose-700 ring-rose-200',
  Rejected: 'bg-rose-50 text-rose-700 ring-rose-200',
  Revoked: 'bg-rose-50 text-rose-700 ring-rose-200',
  admin: 'bg-brand-50 text-brand-700 ring-brand-200',
  employee: 'bg-slate-100 text-slate-700 ring-slate-200',
};

const StatusBadge = ({ status, label }) => {
  const classes = BADGE_STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${classes}`}
    >
      {label || status}
    </span>
  );
};

export default StatusBadge;
