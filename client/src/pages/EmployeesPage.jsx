import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Eye, Pencil, Trash2, Mail, Phone, MapPin, Calendar } from 'lucide-react';
import { departmentService, employeeService } from '../services/hrService';
import { useToast } from '../context/ToastContext';
import { useDebounce } from '../hooks/useDebounce';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import FormInput from '../components/FormInput';
import StatusBadge from '../components/StatusBadge';
import UserAvatar from '../components/UserAvatar';
import { formatDate, getErrorMessage, getTodayInputDate, toInputDate } from '../utils/formatters';

const EMPTY_FORM = {
  employeeId: '',
  fullName: '',
  email: '',
  password: '',
  phone: '',
  department: '',
  designation: '',
  joiningDate: getTodayInputDate(),
  employmentStatus: 'Active',
  address: '',
  dateOfBirth: '',
  emergencyContact: '',
  bio: '',
};

const EmployeesPage = () => {
  const toast = useToast();

  const [employees, setEmployees] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 10, totalPages: 1 });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 350);
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState('desc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [viewingEmployee, setViewingEmployee] = useState(null);
  const [deletingEmployee, setDeletingEmployee] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadDepartments = useCallback(async () => {
    try {
      const list = await departmentService.list();
      setDepartments(list);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load departments.'));
    }
  }, [toast]);

  const loadEmployees = useCallback(async () => {
    setLoading(true);
    try {
      const res = await employeeService.list({
        search: debouncedSearch,
        department: departmentFilter,
        status: statusFilter,
        sortBy,
        order: sortOrder,
        page,
        limit: 10,
      });
      setEmployees(res.data || []);
      setPagination(res.pagination || { total: 0, page: 1, limit: 10, totalPages: 1 });
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load employees.'));
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, departmentFilter, statusFilter, sortBy, sortOrder, page, toast]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, departmentFilter, statusFilter]);

  const handleSort = (key) => {
    if (sortBy === key) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(key);
      setSortOrder('asc');
    }
  };

  const openCreateModal = () => {
    setEditingEmployee(null);
    setForm({
      ...EMPTY_FORM,
      department: departments[0]?._id || '',
    });
    setFormErrors({});
    setFormOpen(true);
  };

  const openEditModal = (emp) => {
    setEditingEmployee(emp);
    setForm({
      employeeId: emp.employeeId || '',
      fullName: emp.fullName || '',
      email: emp.email || '',
      password: '',
      phone: emp.phone || '',
      department: emp.department?._id || '',
      designation: emp.designation || '',
      joiningDate: toInputDate(emp.joiningDate),
      employmentStatus: emp.employmentStatus || 'Active',
      address: emp.address || '',
      dateOfBirth: toInputDate(emp.dateOfBirth),
      emergencyContact: emp.emergencyContact || '',
      bio: emp.bio || '',
    });
    setFormErrors({});
    setFormOpen(true);
  };

  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) {
      setFormErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validateForm = () => {
    const errs = {};
    if (!form.employeeId.trim()) errs.employeeId = 'Employee ID is required.';
    if (!form.fullName.trim()) errs.fullName = 'Full name is required.';
    if (!form.email.trim()) {
      errs.email = 'Email is required.';
    } else if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }
    if (!editingEmployee && form.password.length < 8) {
      errs.password = 'Initial password must be at least 8 characters.';
    }
    if (!form.department) errs.department = 'Please select a department.';
    if (!form.designation.trim()) errs.designation = 'Designation is required.';
    if (!form.joiningDate) errs.joiningDate = 'Joining date is required.';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSaving(true);
    try {
      const payload = {
        employeeId: form.employeeId.trim().toUpperCase(),
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        department: form.department,
        designation: form.designation.trim(),
        joiningDate: form.joiningDate,
        employmentStatus: form.employmentStatus,
        address: form.address.trim(),
        dateOfBirth: form.dateOfBirth || null,
        emergencyContact: form.emergencyContact.trim(),
        bio: form.bio.trim(),
      };

      if (editingEmployee) {
        await employeeService.update(editingEmployee._id, payload);
        toast.success('Employee updated successfully.');
      } else {
        payload.password = form.password;
        await employeeService.create(payload);
        toast.success('Employee created successfully.');
      }
      setFormOpen(false);
      loadEmployees();
      loadDepartments();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingEmployee) return;
    setDeleting(true);
    try {
      await employeeService.remove(deletingEmployee._id);
      toast.success(`${deletingEmployee.fullName} deleted successfully.`);
      setDeletingEmployee(null);
      if (employees.length === 1 && page > 1) {
        setPage((prev) => prev - 1);
      } else {
        loadEmployees();
      }
      loadDepartments();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const columns = [
    {
      key: 'fullName',
      label: 'Employee',
      sortable: true,
      cellClassName: 'max-w-[210px]',
      render: (row) => (
        <div className="flex min-w-0 items-center gap-2.5">
          <UserAvatar name={row.fullName} src={row.avatarUrl} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-slate-900">{row.fullName}</p>
            <p className="truncate text-xs text-slate-500" title={row.email}>{row.email}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'employeeId',
      label: 'ID',
      sortable: true,
      render: (row) => <span className="font-mono text-xs text-slate-600">{row.employeeId}</span>,
    },
    {
      key: 'department',
      label: 'Department',
      cellClassName: 'max-w-[130px] truncate',
      render: (row) => row.department?.name || '—',
    },
    {
      key: 'designation',
      label: 'Designation',
      sortable: true,
      cellClassName: 'max-w-[150px] truncate',
      render: (row) => <span title={row.designation}>{row.designation}</span>,
    },
    {
      key: 'joiningDate',
      label: 'Joined',
      sortable: true,
      render: (row) => formatDate(row.joiningDate),
    },
    {
      key: 'employmentStatus',
      label: 'Status',
      sortable: true,
      render: (row) => <StatusBadge status={row.employmentStatus} />,
    },
    {
      key: 'actions',
      label: 'Actions',
      className: 'text-right',
      cellClassName: 'text-right',
      render: (row) => (
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            onClick={() => setViewingEmployee(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            title="View details"
            aria-label={`View ${row.fullName}`}
          >
            <Eye className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => openEditModal(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-brand-50 hover:text-brand-700"
            title="Edit employee"
            aria-label={`Edit ${row.fullName}`}
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeletingEmployee(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
            title="Delete employee"
            aria-label={`Delete ${row.fullName}`}
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Top Bar */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">Employee Directory</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Manage employee profiles, departments, and account status.
          </p>
        </div>
        <button type="button" onClick={openCreateModal} className="btn-primary">
          <Plus className="h-4 w-4" />
          Add Employee
        </button>
      </div>

      {/* Filters */}
      <div className="card p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, ID, email, or designation..."
              className="block w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
            />
          </div>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter by department"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
          >
            <option value="">All Statuses</option>
            <option value="Active">Active</option>
            <option value="On Leave">On Leave</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <DataTable
        columns={columns}
        data={employees}
        loading={loading}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={handleSort}
        pagination={pagination}
        onPageChange={setPage}
        emptyTitle="No employees found"
        emptyDescription="Try clearing your filters or add your first employee."
        emptyAction={
          <button type="button" onClick={openCreateModal} className="btn-primary">
            <Plus className="h-4 w-4" />
            Add Employee
          </button>
        }
      />

      {/* Create / Edit Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingEmployee ? 'Edit Employee' : 'Add New Employee'}
        subtitle={
          editingEmployee
            ? `Updating ${editingEmployee.fullName} (${editingEmployee.employeeId})`
            : 'Creates an employee record and linked login account.'
        }
        size="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              disabled={saving}
              className="btn-secondary"
            >
              Cancel
            </button>
            <button type="submit" form="employee-form" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editingEmployee ? 'Save Changes' : 'Create Employee'}
            </button>
          </>
        }
      >
        <form id="employee-form" onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInput
            label="Employee ID"
            name="employeeId"
            value={form.employeeId}
            onChange={handleFormChange}
            error={formErrors.employeeId}
            placeholder="WS-1009"
            required
          />
          <FormInput
            label="Full Name"
            name="fullName"
            value={form.fullName}
            onChange={handleFormChange}
            error={formErrors.fullName}
            placeholder="Jane Doe"
            required
          />
          <FormInput
            label="Work Email"
            name="email"
            type="email"
            value={form.email}
            onChange={handleFormChange}
            error={formErrors.email}
            placeholder="jane.doe@company.com"
            required
          />
          {!editingEmployee ? (
            <FormInput
              label="Initial Password"
              name="password"
              type="password"
              value={form.password}
              onChange={handleFormChange}
              error={formErrors.password}
              placeholder="Minimum 8 characters"
              helperText="Employee can change this later from their profile."
              required
            />
          ) : (
            <FormInput
              label="Phone"
              name="phone"
              value={form.phone}
              onChange={handleFormChange}
              placeholder="+91 98765 00000"
            />
          )}
          {!editingEmployee && (
            <FormInput
              label="Phone"
              name="phone"
              value={form.phone}
              onChange={handleFormChange}
              placeholder="+91 98765 00000"
            />
          )}
          <FormInput
            label="Department"
            name="department"
            type="select"
            value={form.department}
            onChange={handleFormChange}
            error={formErrors.department}
            required
          >
            <option value="">Select department</option>
            {departments.map((d) => (
              <option key={d._id} value={d._id}>
                {d.name}
              </option>
            ))}
          </FormInput>
          <FormInput
            label="Designation"
            name="designation"
            value={form.designation}
            onChange={handleFormChange}
            error={formErrors.designation}
            placeholder="Software Engineer"
            required
          />
          <FormInput
            label="Joining Date"
            name="joiningDate"
            type="date"
            value={form.joiningDate}
            onChange={handleFormChange}
            error={formErrors.joiningDate}
            required
          />
          <FormInput
            label="Employment Status"
            name="employmentStatus"
            type="select"
            value={form.employmentStatus}
            onChange={handleFormChange}
          >
            <option value="Active">Active</option>
            <option value="On Leave">On Leave</option>
            <option value="Inactive">Inactive</option>
          </FormInput>
          <FormInput
            label="Date of Birth"
            name="dateOfBirth"
            type="date"
            value={form.dateOfBirth}
            onChange={handleFormChange}
          />
          <FormInput
            label="Emergency Contact"
            name="emergencyContact"
            value={form.emergencyContact}
            onChange={handleFormChange}
            placeholder="Name & phone number"
            className="sm:col-span-2"
          />
          <FormInput
            label="Address"
            name="address"
            value={form.address}
            onChange={handleFormChange}
            placeholder="City, State"
            className="sm:col-span-2"
          />
          <FormInput
            label="Bio / Notes"
            name="bio"
            type="textarea"
            rows={2}
            value={form.bio}
            onChange={handleFormChange}
            placeholder="Brief role summary..."
            className="sm:col-span-2"
          />
        </form>
      </Modal>

      {/* View Employee Modal */}
      <Modal
        isOpen={Boolean(viewingEmployee)}
        onClose={() => setViewingEmployee(null)}
        title="Employee Details"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setViewingEmployee(null)} className="btn-secondary">
              Close
            </button>
            {viewingEmployee && (
              <button
                type="button"
                onClick={() => {
                  const target = viewingEmployee;
                  setViewingEmployee(null);
                  openEditModal(target);
                }}
                className="btn-primary"
              >
                Edit Employee
              </button>
            )}
          </>
        }
      >
        {viewingEmployee && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <UserAvatar name={viewingEmployee.fullName} src={viewingEmployee.avatarUrl} size="lg" />
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{viewingEmployee.fullName}</h3>
                <p className="text-sm text-slate-500">
                  {viewingEmployee.designation} &bull; {viewingEmployee.department?.name || '—'}
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <StatusBadge status={viewingEmployee.employmentStatus} />
                  <span className="font-mono text-xs text-slate-500">
                    {viewingEmployee.employeeId}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 text-sm sm:grid-cols-2">
              <div className="flex items-center gap-2 text-slate-700">
                <Mail className="h-4 w-4 text-slate-400" />
                <span className="truncate">{viewingEmployee.email}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Phone className="h-4 w-4 text-slate-400" />
                <span>{viewingEmployee.phone || 'Not provided'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <Calendar className="h-4 w-4 text-slate-400" />
                <span>Joined {formatDate(viewingEmployee.joiningDate)}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-700">
                <MapPin className="h-4 w-4 text-slate-400" />
                <span>{viewingEmployee.address || 'Not provided'}</span>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <div>
                <span className="font-medium text-slate-700">Date of Birth: </span>
                <span className="text-slate-600">
                  {viewingEmployee.dateOfBirth ? formatDate(viewingEmployee.dateOfBirth) : '—'}
                </span>
              </div>
              <div>
                <span className="font-medium text-slate-700">Emergency Contact: </span>
                <span className="text-slate-600">{viewingEmployee.emergencyContact || '—'}</span>
              </div>
              {viewingEmployee.bio && (
                <div>
                  <span className="font-medium text-slate-700">Notes: </span>
                  <p className="mt-1 text-slate-600">{viewingEmployee.bio}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(deletingEmployee)}
        onClose={() => setDeletingEmployee(null)}
        onConfirm={handleDelete}
        title="Delete Employee"
        message={
          deletingEmployee
            ? `Are you sure you want to permanently delete ${deletingEmployee.fullName} (${deletingEmployee.employeeId})? Their login account, attendance records, and leave history will also be removed.`
            : ''
        }
        confirmLabel="Delete Employee"
        loading={deleting}
      />
    </div>
  );
};

export default EmployeesPage;
