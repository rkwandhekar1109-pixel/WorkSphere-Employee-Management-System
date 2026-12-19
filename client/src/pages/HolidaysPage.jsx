import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Eye, EyeOff, Clock, CalendarDays, Info } from 'lucide-react';
import { holidayService } from '../services/hrService';
import { useToast } from '../context/ToastContext';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import FormInput from '../components/FormInput';
import StatCard from '../components/StatCard';
import LoadingSpinner from '../components/LoadingSpinner';
import { getErrorMessage } from '../utils/formatters';

const YEAR_OPTIONS = [2025, 2026, 2027, 2028, 2029, 2030];
const HOLIDAY_TYPES = [
  'Full Day Holiday',
  'Half Day Holiday',
  'Optional Holiday',
  'Special Working Day',
];
const CATEGORIES = [
  'National Holiday',
  'Official Public Holiday',
  'Company Holiday',
  'Optional Festival',
  'Special Working Day',
];
const DAY_LABELS = [
  { num: 1, label: 'Mon' },
  { num: 2, label: 'Tue' },
  { num: 3, label: 'Wed' },
  { num: 4, label: 'Thu' },
  { num: 5, label: 'Fri' },
  { num: 6, label: 'Sat' },
  { num: 0, label: 'Sun' },
];

const EMPTY_HOLIDAY = {
  date: '2027-01-01',
  nameEn: '',
  nameMr: '',
  type: 'Full Day Holiday',
  category: 'Company Holiday',
  description: '',
  isPublished: true,
  isProvisional: true,
  halfDayOpenTime: '',
  halfDayCloseTime: '',
};

const HolidaysPage = () => {
  const toast = useToast();

  const [tab, setTab] = useState('holidays'); // 'holidays' | 'schedule'
  const [year, setYear] = useState(2027);
  const [typeFilter, setTypeFilter] = useState('');

  const [holidays, setHolidays] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    fullDayWeekdayHolidays: 0,
    optionalHolidays: 0,
    weekendOverlapCount: 0,
  });
  const [loadingHolidays, setLoadingHolidays] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_HOLIDAY);
  const [savingHoliday, setSavingHoliday] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [schedule, setSchedule] = useState(null);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const loadHolidays = useCallback(async () => {
    setLoadingHolidays(true);
    try {
      const data = await holidayService.list({ year, type: typeFilter });
      setHolidays(data.items || []);
      setSummary(data.summary || { total: 0, fullDayWeekdayHolidays: 0, optionalHolidays: 0, weekendOverlapCount: 0 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load holidays.'));
    } finally {
      setLoadingHolidays(false);
    }
  }, [year, typeFilter, toast]);

  const loadSchedule = useCallback(async () => {
    setLoadingSchedule(true);
    try {
      const data = await holidayService.getSchedule();
      setSchedule(data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load office schedule.'));
    } finally {
      setLoadingSchedule(false);
    }
  }, [toast]);

  useEffect(() => {
    loadHolidays();
  }, [loadHolidays]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  const openAdd = () => {
    setEditing(null);
    setForm({ ...EMPTY_HOLIDAY, date: `${year}-01-01` });
    setFormOpen(true);
  };

  const openEdit = (h) => {
    setEditing(h);
    setForm({
      date: h.dateKey || h.date.slice(0, 10),
      nameEn: h.nameEn || '',
      nameMr: h.nameMr || '',
      type: h.type || 'Full Day Holiday',
      category: h.category || 'Company Holiday',
      description: h.description || '',
      isPublished: Boolean(h.isPublished),
      isProvisional: Boolean(h.isProvisional),
      halfDayOpenTime: h.halfDayOpenTime || '',
      halfDayCloseTime: h.halfDayCloseTime || '',
    });
    setFormOpen(true);
  };

  const handleSaveHoliday = async (e) => {
    e.preventDefault();
    if (!form.nameEn.trim() || !form.date) {
      toast.error('Please enter both holiday date and English name.');
      return;
    }
    setSavingHoliday(true);
    try {
      if (editing) {
        await holidayService.update(editing._id, form);
        toast.success('Holiday updated successfully.');
      } else {
        await holidayService.create(form);
        toast.success('Holiday added successfully.');
      }
      setFormOpen(false);
      loadHolidays();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingHoliday(false);
    }
  };

  const handleTogglePublish = async (h) => {
    try {
      const res = await holidayService.togglePublish(h._id, !h.isPublished);
      toast.success(res.message);
      loadHolidays();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDeleteHoliday = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await holidayService.remove(deleteTarget._id);
      toast.success('Holiday deleted.');
      setDeleteTarget(null);
      loadHolidays();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const toggleWorkingDay = (dayNum) => {
    setSchedule((prev) => {
      if (!prev) return prev;
      const exists = prev.workingDays.includes(dayNum);
      if (exists && prev.workingDays.length === 1) return prev;
      const nextDays = exists
        ? prev.workingDays.filter((d) => d !== dayNum)
        : [...prev.workingDays, dayNum].sort((a, b) => a - b);
      return { ...prev, workingDays: nextDays };
    });
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (!schedule) return;
    setSavingSchedule(true);
    try {
      await holidayService.updateSchedule({
        workingDays: schedule.workingDays,
        openTime: schedule.openTime,
        closeTime: schedule.closeTime,
        halfDayOpenTime: schedule.halfDayOpenTime,
        halfDayCloseTime: schedule.halfDayCloseTime,
        lateGraceMinutes: Number(schedule.lateGraceMinutes),
        earlyDepartureGraceMinutes: Number(schedule.earlyDepartureGraceMinutes),
        halfDayThresholdMinutes: Number(schedule.halfDayThresholdMinutes),
        fullDayThresholdMinutes: Number(schedule.fullDayThresholdMinutes),
        overtimeAfterMinutes: Number(schedule.overtimeAfterMinutes),
      });
      toast.success('Office schedule and attendance rules saved.');
      loadSchedule();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingSchedule(false);
    }
  };

  const columns = [
    {
      key: 'displayDate',
      label: 'Date (IST)',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-slate-900">{row.displayDate}</p>
          {row.isHolidayOnWeekend && (
            <span className="text-[10px] font-medium text-violet-700">Weekend Overlap</span>
          )}
        </div>
      ),
    },
    {
      key: 'nameEn',
      label: 'Festival / Holiday',
      cellClassName: 'max-w-[230px]',
      render: (row) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-slate-900">{row.nameEn}</p>
          {row.nameMr && <p className="truncate text-xs text-slate-500">{row.nameMr}</p>}
        </div>
      ),
    },
    {
      key: 'type',
      label: 'Type',
      render: (row) => (
        <div>
          <span className="text-xs font-medium text-slate-800">{row.type}</span>
          <p className="text-[11px] text-slate-400">{row.category}</p>
        </div>
      ),
    },
    {
      key: 'flags',
      label: 'Status',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${
              row.isPublished
                ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                : 'bg-slate-100 text-slate-600 ring-slate-200'
            }`}
          >
            {row.isPublished ? 'Published' : 'Draft'}
          </span>
          {row.isProvisional && (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
              Provisional
            </span>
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
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleTogglePublish(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            title={row.isPublished ? 'Unpublish' : 'Publish to employees'}
          >
            {row.isPublished ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => openEdit(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-brand-50 hover:text-brand-700"
            title="Edit holiday"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
            title="Delete holiday"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">
            Holiday Management &amp; Office Rules
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Configure Maharashtra festival holidays, special working days, and attendance rules.
          </p>
        </div>
        {tab === 'holidays' && (
          <button type="button" onClick={openAdd} className="btn-primary">
            <Plus className="h-4 w-4" />
            Add Holiday
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
        <button
          type="button"
          onClick={() => setTab('holidays')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'holidays' ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          Holiday Calendar
        </button>
        <button
          type="button"
          onClick={() => setTab('schedule')}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            tab === 'schedule' ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Clock className="h-4 w-4" />
          Office Schedule &amp; Rules
        </button>
      </div>

      {tab === 'holidays' ? (
        <>
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Lunar and moon-sighting festival dates are marked <strong>Provisional</strong> until
              confirmed against the official Maharashtra Government holiday notification. You can
              edit or publish/unpublish any entry at any time.
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard title="Total Entries" value={summary.total} accent="indigo" />
            <StatCard
              title="Weekday Full Holidays"
              value={summary.fullDayWeekdayHolidays}
              subtitle="Excludes Sat/Sun overlaps"
              accent="emerald"
            />
            <StatCard title="Optional Festivals" value={summary.optionalHolidays} accent="amber" />
            <StatCard
              title="Weekend Overlaps"
              value={summary.weekendOverlapCount}
              subtitle="Not double-counted"
              accent="slate"
            />
          </div>

          <div className="card p-4">
            <div className="flex flex-wrap gap-3">
              <select
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                aria-label="Holiday year"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800"
              >
                {YEAR_OPTIONS.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter by holiday type"
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"
              >
                <option value="">All Types</option>
                {HOLIDAY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <DataTable
            columns={columns}
            data={holidays}
            loading={loadingHolidays}
            emptyTitle={`No holidays configured for ${year}`}
            emptyDescription="Add national, official Maharashtra, optional festival, or company holidays."
            emptyAction={
              <button type="button" onClick={openAdd} className="btn-primary">
                <Plus className="h-4 w-4" />
                Add Holiday
              </button>
            }
          />
        </>
      ) : loadingSchedule || !schedule ? (
        <div className="card">
          <LoadingSpinner label="Loading office schedule..." />
        </div>
      ) : (
        <form onSubmit={handleSaveSchedule} className="card space-y-6 p-6">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Working Days &amp; Timings ({schedule.timezone})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Unselected days are treated automatically as compulsory Weekly Off (no absent penalty).
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {DAY_LABELS.map((d) => {
                const active = schedule.workingDays.includes(d.num);
                return (
                  <button
                    key={d.num}
                    type="button"
                    onClick={() => toggleWorkingDay(d.num)}
                    className={`rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormInput
              label="Office Opening Time"
              name="openTime"
              type="time"
              value={schedule.openTime}
              onChange={(e) => setSchedule((p) => ({ ...p, openTime: e.target.value }))}
              required
            />
            <FormInput
              label="Office Closing Time"
              name="closeTime"
              type="time"
              value={schedule.closeTime}
              onChange={(e) => setSchedule((p) => ({ ...p, closeTime: e.target.value }))}
              required
            />
            <FormInput
              label="Half-Day Opening"
              name="halfDayOpenTime"
              type="time"
              value={schedule.halfDayOpenTime}
              onChange={(e) => setSchedule((p) => ({ ...p, halfDayOpenTime: e.target.value }))}
              required
            />
            <FormInput
              label="Half-Day Closing"
              name="halfDayCloseTime"
              type="time"
              value={schedule.halfDayCloseTime}
              onChange={(e) => setSchedule((p) => ({ ...p, halfDayCloseTime: e.target.value }))}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <FormInput
              label="Late Arrival Grace (minutes)"
              name="lateGraceMinutes"
              type="number"
              min={0}
              max={180}
              value={schedule.lateGraceMinutes}
              onChange={(e) => setSchedule((p) => ({ ...p, lateGraceMinutes: e.target.value }))}
              helperText="Minutes allowed after opening before marking Late."
              required
            />
            <FormInput
              label="Early Departure Grace (minutes)"
              name="earlyDepartureGraceMinutes"
              type="number"
              min={0}
              max={180}
              value={schedule.earlyDepartureGraceMinutes}
              onChange={(e) =>
                setSchedule((p) => ({ ...p, earlyDepartureGraceMinutes: e.target.value }))
              }
              required
            />
            <FormInput
              label="Overtime Starts After (net min)"
              name="overtimeAfterMinutes"
              type="number"
              min={60}
              max={960}
              value={schedule.overtimeAfterMinutes}
              onChange={(e) => setSchedule((p) => ({ ...p, overtimeAfterMinutes: e.target.value }))}
              helperText="Default 540 min (9h net work)."
              required
            />
            <FormInput
              label="Half-Day Net Threshold (minutes)"
              name="halfDayThresholdMinutes"
              type="number"
              min={30}
              max={720}
              value={schedule.halfDayThresholdMinutes}
              onChange={(e) =>
                setSchedule((p) => ({ ...p, halfDayThresholdMinutes: e.target.value }))
              }
              helperText="Below this net time is classified Absent (default 240 = 4h)."
              required
            />
            <FormInput
              label="Full-Day Net Threshold (minutes)"
              name="fullDayThresholdMinutes"
              type="number"
              min={60}
              max={960}
              value={schedule.fullDayThresholdMinutes}
              onChange={(e) =>
                setSchedule((p) => ({ ...p, fullDayThresholdMinutes: e.target.value }))
              }
              helperText="Below this is Half Day; at or above is Present (default 450 = 7h 30m)."
              required
            />
          </div>

          <div className="flex justify-end border-t border-slate-100 pt-4">
            <button type="submit" disabled={savingSchedule} className="btn-primary">
              {savingSchedule ? 'Saving...' : 'Save Office Rules'}
            </button>
          </div>
        </form>
      )}

      {/* Add / Edit Holiday Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => !savingHoliday && setFormOpen(false)}
        title={editing ? 'Edit Holiday' : 'Add Holiday / Special Working Day'}
        size="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              disabled={savingHoliday}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" form="holiday-form" disabled={savingHoliday} className="btn-primary">
              {savingHoliday ? 'Saving...' : editing ? 'Save Changes' : 'Add Holiday'}
            </button>
          </>
        }
      >
        <form id="holiday-form" onSubmit={handleSaveHoliday} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInput
            label="Date"
            name="date"
            type="date"
            value={form.date}
            onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
            required
          />
          <FormInput
            label="Type"
            name="type"
            type="select"
            value={form.type}
            onChange={(e) => setForm((p) => ({ ...p, type: e.target.value }))}
            required
          >
            {HOLIDAY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </FormInput>
          <FormInput
            label="Festival / Holiday Name (English)"
            name="nameEn"
            value={form.nameEn}
            onChange={(e) => setForm((p) => ({ ...p, nameEn: e.target.value }))}
            placeholder="Gudi Padwa"
            required
          />
          <FormInput
            label="Festival Name (Marathi)"
            name="nameMr"
            value={form.nameMr}
            onChange={(e) => setForm((p) => ({ ...p, nameMr: e.target.value }))}
            placeholder="गुढी पाडवा"
          />
          <FormInput
            label="Category"
            name="category"
            type="select"
            value={form.category}
            onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
            className="sm:col-span-2"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </FormInput>

          {(form.type === 'Half Day Holiday' || form.type === 'Special Working Day') && (
            <>
              <FormInput
                label="Custom Opening Time (Optional)"
                name="halfDayOpenTime"
                type="time"
                value={form.halfDayOpenTime}
                onChange={(e) => setForm((p) => ({ ...p, halfDayOpenTime: e.target.value }))}
              />
              <FormInput
                label="Custom Closing Time (Optional)"
                name="halfDayCloseTime"
                type="time"
                value={form.halfDayCloseTime}
                onChange={(e) => setForm((p) => ({ ...p, halfDayCloseTime: e.target.value }))}
              />
            </>
          )}

          <FormInput
            label="Description"
            name="description"
            type="textarea"
            rows={2}
            value={form.description}
            onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
            placeholder="Notes or reference to Maharashtra Govt notification..."
            className="sm:col-span-2"
          />

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => setForm((p) => ({ ...p, isPublished: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-brand-600"
            />
            Publish to employees
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.isProvisional}
              onChange={(e) => setForm((p) => ({ ...p, isProvisional: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-amber-600"
            />
            Mark date as provisional
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteHoliday}
        title="Delete Holiday"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.nameEn}" (${deleteTarget.displayDate}) from the holiday calendar?`
            : ''
        }
        confirmLabel="Delete Holiday"
        loading={deleting}
      />
    </div>
  );
};

export default HolidaysPage;
