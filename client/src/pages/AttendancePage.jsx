import { useCallback, useEffect, useState } from 'react';
import { Plus, Eye, Pencil, Trash2, CalendarCheck, Clock, XCircle } from 'lucide-react';
import { attendanceService, departmentService, employeeService } from '../services/hrService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import AttendanceTracker from '../components/AttendanceTracker';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import FormInput from '../components/FormInput';
import StatCard from '../components/StatCard';
import StatusBadge from '../components/StatusBadge';
import UserAvatar from '../components/UserAvatar';
import {
  formatDate,
  formatDurationHMS,
  formatDurationShort,
  formatISTTime,
  getErrorMessage,
  getTodayInputDate,
} from '../utils/formatters';

const EMPTY_FORM = {
  employee: '',
  date: getTodayInputDate(),
  status: 'Present',
  checkInTime: '09:30',
  checkOutTime: '18:00',
  notes: '',
};

const AttendancePage = () => {
  const { isAdmin } = useAuth();
  const toast = useToast();

  const [records, setRecords] = useState([]);
  const [summary, setSummary] = useState({ total: 0, present: 0, absent: 0, halfDay: 0 });
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 15, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);

  const [filters, setFilters] = useState({
    employee: '',
    department: '',
    status: '',
    startDate: '',
    endDate: '',
  });
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [deletingRecord, setDeletingRecord] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [viewingRecord, setViewingRecord] = useState(null);

  const loadMetadata = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const [empRes, deptList] = await Promise.all([
        employeeService.list({ limit: 100, sortBy: 'fullName', order: 'asc' }),
        departmentService.list(),
      ]);
      setEmployees(empRes.data || []);
      setDepartments(deptList || []);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load filter options.'));
    }
  }, [isAdmin, toast]);

  const loadAttendance = useCallback(async () => {
    setLoading(true);
    try {
      if (isAdmin) {
        const res = await attendanceService.list({ ...filters, page, limit: 15 });
        setRecords(res.data || []);
        setPagination(res.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
      } else {
        const res = await attendanceService.getMy({
          status: filters.status,
          startDate: filters.startDate,
          endDate: filters.endDate,
          page,
          limit: 15,
        });
        setRecords(res.records || []);
        setSummary(res.summary || { total: 0, present: 0, absent: 0, halfDay: 0 });
        setPagination(res.pagination || { total: 0, page: 1, limit: 15, totalPages: 1 });
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load attendance records.'));
    } finally {
      setLoading(false);
    }
  }, [isAdmin, filters, page, toast]);

  useEffect(() => {
    loadMetadata();
  }, [loadMetadata]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  const handleFilterChange = (e) => {
    setFilters((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setPage(1);
  };

  const resetFilters = () => {
    setFilters({ employee: '', department: '', status: '', startDate: '', endDate: '' });
    setPage(1);
  };

  const openMarkModal = () => {
    setEditingRecord(null);
    setForm({
      ...EMPTY_FORM,
      employee: employees[0]?._id || '',
    });
    setFormOpen(true);
  };

  const openEditModal = (rec) => {
    setEditingRecord(rec);
    setForm({
      employee: rec.employee?._id || '',
      date: rec.date ? rec.date.slice(0, 10) : getTodayInputDate(),
      status: rec.status || 'Present',
      checkInTime: rec.checkInTime || '',
      checkOutTime: rec.checkOutTime || '',
      notes: rec.notes || '',
    });
    setFormOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!editingRecord && (!form.employee || !form.date)) {
      toast.error('Please select an employee and date.');
      return;
    }

    setSaving(true);
    try {
      if (editingRecord) {
        await attendanceService.update(editingRecord._id, {
          status: form.status,
          checkInTime: form.status === 'Absent' ? '' : form.checkInTime,
          checkOutTime: form.status === 'Absent' ? '' : form.checkOutTime,
          notes: form.notes,
        });
        toast.success('Attendance updated successfully.');
      } else {
        await attendanceService.mark({
          ...form,
          checkInTime: form.status === 'Absent' ? '' : form.checkInTime,
          checkOutTime: form.status === 'Absent' ? '' : form.checkOutTime,
        });
        toast.success('Attendance marked successfully.');
      }
      setFormOpen(false);
      loadAttendance();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingRecord) return;
    setDeleting(true);
    try {
      await attendanceService.remove(deletingRecord._id);
      toast.success('Attendance record deleted.');
      setDeletingRecord(null);
      if (isAdmin && records.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        loadAttendance();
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
            cellClassName: 'max-w-[190px]',
            render: (row) => (
              <div className="flex min-w-0 items-center gap-2.5">
                <UserAvatar
                  name={row.employee?.fullName}
                  src={row.employee?.avatarUrl}
                  size="sm"
                />
                <div className="min-w-0">
                  <p className="truncate font-medium text-slate-900">{row.employee?.fullName || '—'}</p>
                  <p className="truncate text-xs text-slate-500">
                    {row.employee?.employeeId} &bull; {row.employee?.department?.name || '—'}
                  </p>
                </div>
              </div>
            ),
          },
        ]
      : []),
    {
      key: 'date',
      label: 'Date',
      render: (row) => <span className="font-medium text-slate-900">{formatDate(row.date)}</span>,
    },
    {
      key: 'status',
      label: 'Status',
      render: (row) => <StatusBadge status={row.displayStatus || row.status} />,
    },
    {
      key: 'timings',
      label: 'In / Out (IST)',
      render: (row) => {
        const inLabel = row.checkInAt ? formatISTTime(row.checkInAt) : row.checkInTime || '';
        const outLabel = row.checkOutAt ? formatISTTime(row.checkOutAt) : row.checkOutTime || '';
        return inLabel || outLabel ? (
          <div>
            <span className="font-mono text-xs text-slate-700">
              {inLabel || 'Not Recorded'} / {outLabel || (row.checkInAt ? 'Active' : 'Not Recorded')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {row.isLate && (
                <span className="text-[10px] font-medium text-rose-700">
                  Late {row.lateByMinutes}m
                </span>
              )}
              {row.isEarlyDeparture && (
                <span className="text-[10px] font-medium text-amber-700">
                  Early -{row.earlyByMinutes}m
                </span>
              )}
              {row.overtimeMinutes > 0 && (
                <span className="text-[10px] font-medium text-indigo-700">
                  +{row.overtimeMinutes}m OT
                </span>
              )}
            </div>
          </div>
        ) : (
          <span className="text-xs text-slate-400">Not Recorded</span>
        );
      },
    },
    {
      key: 'breaks',
      label: 'Breaks',
      render: (row) =>
        row.breaks && row.breaks.length > 0 ? (
          <span className="text-xs font-medium text-amber-700">
            {row.breaks.length} ({formatDurationShort(row.totalBreakSeconds)})
          </span>
        ) : (
          <span className="text-xs text-slate-400">0</span>
        ),
    },
    {
      key: 'grossHours',
      label: 'Gross Hrs',
      render: (row) =>
        row.hasWorkingHours || row.checkInAt ? (
          <span className="font-mono text-xs text-slate-700">
            {formatDurationShort(row.totalDurationSeconds || 0)}
          </span>
        ) : (
          <span className="text-xs text-slate-400">Not Recorded</span>
        ),
    },
    {
      key: 'netHours',
      label: 'Net Hrs',
      render: (row) =>
        row.hasWorkingHours || row.checkInAt ? (
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-xs font-semibold text-emerald-700">
              {formatDurationShort(row.netWorkingSeconds)}
            </span>
            {(row.sessionState === 'Working' || row.sessionState === 'On Break') && (
              <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                Live
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs text-slate-400">Not Recorded</span>
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      cellClassName: 'text-right whitespace-nowrap',
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setViewingRecord(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            title="View session & break history"
            aria-label="View attendance details"
          >
            <Eye className="h-4 w-4" />
          </button>
          {isAdmin && (
            <>
              <button
                type="button"
                onClick={() => openEditModal(row)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-brand-50 hover:text-brand-700"
                title="Edit record"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setDeletingRecord(row)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                title="Delete record"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            {isAdmin ? 'Attendance Management' : 'My Attendance'}
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {isAdmin
              ? 'Record daily attendance and filter employee logs.'
              : 'Review your recorded attendance history.'}
          </p>
        </div>
        {isAdmin && (
          <button type="button" onClick={openMarkModal} className="btn-primary">
            <Plus className="h-4 w-4" />
            Mark Attendance
          </button>
        )}
      </div>

      {/* Live Check In / Break / Resume / Check Out Tracker for Employees */}
      {!isAdmin && <AttendanceTracker onUpdated={() => loadAttendance()} />}

      {/* Summary Cards for Employees */}
      {!isAdmin && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard title="Present Days" value={summary.present} icon={CalendarCheck} accent="emerald" />
          <StatCard title="Half Days" value={summary.halfDay} icon={Clock} accent="amber" />
          <StatCard title="Absent Days" value={summary.absent} icon={XCircle} accent="rose" />
        </div>
      )}

      {/* Filters */}
      <div className="card p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {isAdmin && (
            <>
              <select
                name="employee"
                value={filters.employee}
                onChange={handleFilterChange}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                <option value="">All Employees</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.fullName} ({e.employeeId})
                  </option>
                ))}
              </select>
              <select
                name="department"
                value={filters.department}
                onChange={handleFilterChange}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
              >
                <option value="">All Departments</option>
                {departments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </>
          )}
          <select
            name="status"
            value={filters.status}
            onChange={handleFilterChange}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          >
            <option value="">All Statuses</option>
            <option value="Present">Present</option>
            <option value="Half Day">Half Day</option>
            <option value="Absent">Absent</option>
          </select>
          <input
            type="date"
            name="startDate"
            value={filters.startDate}
            onChange={handleFilterChange}
            aria-label="Start date"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          />
          <div className="flex gap-2">
            <input
              type="date"
              name="endDate"
              value={filters.endDate}
              onChange={handleFilterChange}
              aria-label="End date"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
            <button type="button" onClick={resetFilters} className="btn-secondary shrink-0 px-3">
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={records}
        loading={loading}
        pagination={pagination}
        onPageChange={setPage}
        emptyTitle="No attendance records found"
        emptyDescription="Adjust the filters or mark daily attendance."
      />

      {/* Mark / Edit Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingRecord ? 'Update Attendance' : 'Mark Attendance'}
        subtitle={
          editingRecord
            ? `${editingRecord.employee?.fullName || 'Employee'} • ${formatDate(editingRecord.date)}`
            : 'Duplicate entries for the same employee and date are automatically prevented.'
        }
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" form="attendance-form" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editingRecord ? 'Save Changes' : 'Save Attendance'}
            </button>
          </>
        }
      >
        <form id="attendance-form" onSubmit={handleSubmit} className="space-y-4">
          {!editingRecord && (
            <>
              <FormInput
                label="Employee"
                name="employee"
                type="select"
                value={form.employee}
                onChange={(e) => setForm((prev) => ({ ...prev, employee: e.target.value }))}
                required
              >
                <option value="">Select employee</option>
                {employees.map((e) => (
                  <option key={e._id} value={e._id}>
                    {e.fullName} ({e.employeeId})
                  </option>
                ))}
              </FormInput>
              <FormInput
                label="Date"
                name="date"
                type="date"
                value={form.date}
                onChange={(e) => setForm((prev) => ({ ...prev, date: e.target.value }))}
                required
              />
            </>
          )}
          <FormInput
            label="Status"
            name="status"
            type="select"
            value={form.status}
            onChange={(e) => {
              const nextStatus = e.target.value;
              setForm((prev) => ({
                ...prev,
                status: nextStatus,
                checkInTime: nextStatus === 'Absent' ? '' : prev.checkInTime || '09:30',
                checkOutTime: nextStatus === 'Absent' ? '' : prev.checkOutTime || '18:00',
              }));
            }}
            required
          >
            <option value="Present">Present</option>
            <option value="Half Day">Half Day</option>
            <option value="Absent">Absent</option>
          </FormInput>
          <div className="grid grid-cols-2 gap-3">
            <FormInput
              label="Check-in Time"
              name="checkInTime"
              type="time"
              value={form.checkInTime}
              onChange={(e) => setForm((prev) => ({ ...prev, checkInTime: e.target.value }))}
              disabled={form.status === 'Absent'}
            />
            <FormInput
              label="Check-out Time"
              name="checkOutTime"
              type="time"
              value={form.checkOutTime}
              onChange={(e) => setForm((prev) => ({ ...prev, checkOutTime: e.target.value }))}
              disabled={form.status === 'Absent'}
            />
          </div>
          <FormInput
            label="Notes"
            name="notes"
            type="textarea"
            rows={2}
            value={form.notes}
            onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
            placeholder="Optional remarks..."
          />
        </form>
      </Modal>

      {/* View Full Session & Break History Modal */}
      <Modal
        isOpen={Boolean(viewingRecord)}
        onClose={() => setViewingRecord(null)}
        title="Attendance Details & Break History"
        subtitle={
          viewingRecord
            ? `${viewingRecord.employee?.fullName ? `${viewingRecord.employee.fullName} • ` : ''}${formatDate(viewingRecord.date)}`
            : ''
        }
        size="md"
        footer={
          <button type="button" onClick={() => setViewingRecord(null)} className="btn-secondary">
            Close
          </button>
        }
      >
        {viewingRecord && (
          <div className="space-y-4">
            {viewingRecord.employee && (
              <div className="flex items-center gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3">
                <UserAvatar
                  name={viewingRecord.employee.fullName}
                  src={viewingRecord.employee.avatarUrl}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {viewingRecord.employee.fullName}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {viewingRecord.employee.employeeId} &bull;{' '}
                    {viewingRecord.employee.department?.name || '—'}
                    {viewingRecord.employee.email ? ` • ${viewingRecord.employee.email}` : ''}
                  </p>
                </div>
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={viewingRecord.displayStatus || viewingRecord.status} />
              {viewingRecord.sessionState && viewingRecord.sessionState !== 'Not Started' && (
                <StatusBadge
                  status={viewingRecord.sessionState}
                  label={
                    viewingRecord.sessionState === 'Completed'
                      ? 'Checked Out'
                      : viewingRecord.sessionState
                  }
                />
              )}
              {viewingRecord.isLate && (
                <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200">
                  Late by {viewingRecord.lateByMinutes}m
                </span>
              )}
              {viewingRecord.isEarlyDeparture && (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-amber-200">
                  Early Out by {viewingRecord.earlyByMinutes}m
                </span>
              )}
              {viewingRecord.overtimeMinutes > 0 && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-200">
                  Overtime: {viewingRecord.overtimeMinutes}m
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Check In (IST)</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-900">
                  {viewingRecord.checkInAt
                    ? formatISTTime(viewingRecord.checkInAt, true)
                    : viewingRecord.checkInTime || 'Not Recorded'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Check Out (IST)</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-900">
                  {viewingRecord.checkOutAt
                    ? formatISTTime(viewingRecord.checkOutAt, true)
                    : viewingRecord.checkOutTime || 'Not Recorded'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Total Break</p>
                <p className="mt-0.5 font-mono font-semibold text-amber-700">
                  {formatDurationShort(viewingRecord.totalBreakSeconds || 0)}
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <p className="text-xs text-slate-500">Gross Duration</p>
                <p className="mt-0.5 font-mono font-semibold text-slate-800">
                  {viewingRecord.hasWorkingHours || viewingRecord.checkInAt
                    ? formatDurationShort(viewingRecord.totalDurationSeconds || 0)
                    : 'Not Recorded'}
                </p>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 sm:col-span-2">
                <p className="text-xs text-slate-500">Net Working Hours (Gross − Breaks)</p>
                <p className="mt-0.5 font-mono font-semibold text-emerald-700">
                  {viewingRecord.hasWorkingHours || viewingRecord.checkInAt
                    ? `${formatDurationShort(viewingRecord.netWorkingSeconds || 0)} (${formatDurationHMS(viewingRecord.netWorkingSeconds || 0)})`
                    : 'Not Recorded'}
                </p>
              </div>
            </div>

            {viewingRecord.breaks && viewingRecord.breaks.length > 0 ? (
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Breaks ({viewingRecord.breaks.length})
                </div>
                <ul className="divide-y divide-slate-100 text-xs">
                  {viewingRecord.breaks.map((b, idx) => (
                    <li
                      key={b._id || idx}
                      className="flex items-center justify-between px-4 py-2.5"
                    >
                      <span className="font-mono text-slate-700">
                        #{idx + 1}: {formatISTTime(b.startTime, true)} &rarr;{' '}
                        {b.endTime ? formatISTTime(b.endTime, true) : 'In progress'}
                      </span>
                      <span className="font-mono font-medium text-amber-700">
                        {formatDurationShort(b.durationSeconds || 0)} ({formatDurationHMS(b.durationSeconds || 0)})
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="text-xs text-slate-500">No breaks recorded for this day.</p>
            )}

            {viewingRecord.notes && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                <span className="font-semibold text-slate-700">Notes: </span>
                {viewingRecord.notes}
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingRecord)}
        onClose={() => setDeletingRecord(null)}
        onConfirm={handleDelete}
        title="Delete Attendance Record"
        message="Are you sure you want to remove this attendance record?"
        confirmLabel="Delete"
        loading={deleting}
      />
    </div>
  );
};

export default AttendancePage;
