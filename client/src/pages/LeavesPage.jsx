import { useCallback, useEffect, useState } from 'react';
import { Plus, Check, X, Trash2 } from 'lucide-react';
import { leaveService } from '../services/hrService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import FormInput from '../components/FormInput';
import StatusBadge from '../components/StatusBadge';
import { formatDate, getErrorMessage, getTodayInputDate } from '../utils/formatters';

const LEAVE_TYPES = ['Casual', 'Sick', 'Annual', 'Emergency', 'Unpaid'];

const LeavesPage = () => {
  const { isAdmin, user } = useAuth();
  const toast = useToast();

  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const [applyOpen, setApplyOpen] = useState(false);
  const [applyForm, setApplyForm] = useState({
    leaveType: 'Casual',
    startDate: getTodayInputDate(),
    endDate: getTodayInputDate(),
    reason: '',
  });
  const [applying, setApplying] = useState(false);

  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewDecision, setReviewDecision] = useState('Approved');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadLeaves = useCallback(async () => {
    setLoading(true);
    try {
      const res = await leaveService.list({
        status: statusFilter,
        leaveType: typeFilter,
        page,
        limit: 15,
      });
      setRequests(res.data || []);
      setPagination(res.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load leave requests.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, page, toast]);

  useEffect(() => {
    loadLeaves();
  }, [loadLeaves]);

  const handleApplySubmit = async (e) => {
    e.preventDefault();
    if (applyForm.endDate < applyForm.startDate) {
      toast.error('End date cannot be earlier than start date.');
      return;
    }
    if (applyForm.reason.trim().length < 5) {
      toast.error('Please provide a reason of at least 5 characters.');
      return;
    }

    setApplying(true);
    try {
      await leaveService.create(applyForm);
      toast.success('Leave request submitted successfully.');
      setApplyOpen(false);
      setApplyForm({
        leaveType: 'Casual',
        startDate: getTodayInputDate(),
        endDate: getTodayInputDate(),
        reason: '',
      });
      loadLeaves();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setApplying(false);
    }
  };

  const openReviewModal = (leave, decision) => {
    setReviewTarget(leave);
    setReviewDecision(decision);
    setReviewComment('');
  };

  const handleReviewSubmit = async (e) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setReviewing(true);
    try {
      await leaveService.review(reviewTarget._id, {
        status: reviewDecision,
        reviewComment: reviewComment.trim(),
      });
      toast.success(`Leave request ${reviewDecision.toLowerCase()}.`);
      setReviewTarget(null);
      loadLeaves();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setReviewing(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await leaveService.remove(deleteTarget._id);
      toast.success('Leave request removed.');
      setDeleteTarget(null);
      if (requests.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        loadLeaves();
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    ...(isAdmin
      ? [
          {
            key: 'employee',
            label: 'Employee',
            cellClassName: 'max-w-[180px]',
            render: (row) => (
              <div className="min-w-0">
                <p className="truncate font-medium text-slate-900">{row.employee?.fullName || '—'}</p>
                <p className="truncate text-xs text-slate-500">
                  {row.employee?.employeeId} &bull; {row.employee?.department?.name || '—'}
                </p>
              </div>
            ),
          },
        ]
      : []),
    {
      key: 'leaveType',
      label: 'Type',
      render: (row) => <span className="font-medium text-slate-800">{row.leaveType}</span>,
    },
    {
      key: 'dates',
      label: 'Duration',
      render: (row) => (
        <div>
          <p className="text-slate-900">
            {formatDate(row.startDate)} – {formatDate(row.endDate)}
          </p>
          <p className="text-xs text-slate-500">
            {row.totalDays} day{row.totalDays > 1 ? 's' : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'reason',
      label: 'Reason',
      cellClassName: 'max-w-[160px] truncate text-slate-600',
      render: (row) => (
        <span title={row.reason} className="block truncate">
          {row.reason}
        </span>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'reviewer',
      label: 'Reviewed By',
      cellClassName: 'max-w-[130px]',
      render: (row) =>
        row.reviewedBy ? (
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-slate-700">{row.reviewedBy.name}</p>
            {row.reviewComment && (
              <p className="truncate text-xs text-slate-500" title={row.reviewComment}>
                {row.reviewComment}
              </p>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-400">Pending</span>
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          {isAdmin && row.status === 'Pending' && (
            <>
              <button
                type="button"
                onClick={() => openReviewModal(row, 'Approved')}
                className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                title="Approve leave"
              >
                <Check className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => openReviewModal(row, 'Rejected')}
                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                title="Reject leave"
              >
                <X className="h-4 w-4" />
              </button>
            </>
          )}
          {(isAdmin || row.status === 'Pending') && (
            <button
              type="button"
              onClick={() => setDeleteTarget(row)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
              title={isAdmin ? 'Delete request' : 'Cancel request'}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  const canApplyLeave = Boolean(user?.employee);

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            {isAdmin ? 'Leave Requests' : 'My Leave Requests'}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {isAdmin
              ? 'Review, approve, or reject employee leave applications.'
              : 'Submit new leave requests and track approval status.'}
          </p>
        </div>
        {canApplyLeave && (
          <button type="button" onClick={() => setApplyOpen(true)} className="btn-primary">
            <Plus className="h-4 w-4" />
            Apply for Leave
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="flex flex-wrap gap-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          >
            <option value="">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          >
            <option value="">All Leave Types</option>
            {LEAVE_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
      </div>

      <DataTable
        columns={columns}
        data={requests}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
        emptyTitle="No leave requests found"
        emptyDescription={
          isAdmin
            ? 'No employee leave applications match your current filter.'
            : 'Submit a leave request whenever you need time off.'
        }
      />

      {/* Apply Leave Modal */}
      <Modal
        isOpen={applyOpen}
        onClose={() => !applying && setApplyOpen(false)}
        title="Apply for Leave"
        subtitle="Your request will be sent to an administrator for review."
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setApplyOpen(false)}
              disabled={applying}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" form="apply-leave-form" disabled={applying} className="btn-primary">
              {applying ? 'Submitting...' : 'Submit Request'}
            </button>
          </>
        }
      >
        <form id="apply-leave-form" onSubmit={handleApplySubmit} className="space-y-4">
          <FormInput
            label="Leave Type"
            name="leaveType"
            type="select"
            value={applyForm.leaveType}
            onChange={(e) => setApplyForm((p) => ({ ...p, leaveType: e.target.value }))}
            required
          >
            {LEAVE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </FormInput>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormInput
              label="Start Date"
              name="startDate"
              type="date"
              value={applyForm.startDate}
              onChange={(e) => setApplyForm((p) => ({ ...p, startDate: e.target.value }))}
              required
            />
            <FormInput
              label="End Date"
              name="endDate"
              type="date"
              value={applyForm.endDate}
              min={applyForm.startDate}
              onChange={(e) => setApplyForm((p) => ({ ...p, endDate: e.target.value }))}
              required
            />
          </div>
          <FormInput
            label="Reason"
            name="reason"
            type="textarea"
            rows={3}
            value={applyForm.reason}
            onChange={(e) => setApplyForm((p) => ({ ...p, reason: e.target.value }))}
            placeholder="Briefly explain the reason for your leave..."
            required
          />
        </form>
      </Modal>

      {/* Admin Review Modal */}
      <Modal
        isOpen={Boolean(reviewTarget)}
        onClose={() => !reviewing && setReviewTarget(null)}
        title={`${reviewDecision === 'Approved' ? 'Approve' : 'Reject'} Leave Request`}
        subtitle={
          reviewTarget
            ? `${reviewTarget.employee?.fullName || ''} • ${reviewTarget.leaveType} (${reviewTarget.totalDays} day(s))`
            : ''
        }
        size="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setReviewTarget(null)}
              disabled={reviewing}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="review-leave-form"
              disabled={reviewing}
              className={reviewDecision === 'Approved' ? 'btn-primary' : 'btn-danger'}
            >
              {reviewing
                ? 'Saving...'
                : reviewDecision === 'Approved'
                ? 'Approve Request'
                : 'Reject Request'}
            </button>
          </>
        }
      >
        <form id="review-leave-form" onSubmit={handleReviewSubmit} className="space-y-4">
          {reviewTarget && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              <p className="font-medium text-slate-800">
                {formatDate(reviewTarget.startDate)} – {formatDate(reviewTarget.endDate)}
              </p>
              <p className="mt-1">{reviewTarget.reason}</p>
            </div>
          )}
          <FormInput
            label="Review Comment (Optional)"
            name="reviewComment"
            type="textarea"
            rows={3}
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="Add a note for the employee..."
          />
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title={isAdmin ? 'Delete Leave Request' : 'Cancel Leave Request'}
        message="Are you sure you want to remove this leave request?"
        confirmLabel={isAdmin ? 'Delete' : 'Cancel Request'}
        loading={deleting}
      />
    </div>
  );
};

export default LeavesPage;
