import { useCallback, useEffect, useState } from 'react';
import { Plus, Building2, Users, Pencil, Trash2 } from 'lucide-react';
import { departmentService } from '../services/hrService';
import { useToast } from '../context/ToastContext';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';
import FormInput from '../components/FormInput';
import LoadingSpinner from '../components/LoadingSpinner';
import EmptyState from '../components/EmptyState';
import UserAvatar from '../components/UserAvatar';
import StatusBadge from '../components/StatusBadge';
import { getErrorMessage } from '../utils/formatters';

const EMPTY_FORM = { name: '', code: '', description: '' };

const DepartmentsPage = () => {
  const toast = useToast();

  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingDept, setEditingDept] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [deletingDept, setDeletingDept] = useState(null);
  const [reassignTo, setReassignTo] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [deptMembersModal, setDeptMembersModal] = useState(null);
  const [deptMembersLoading, setDeptMembersLoading] = useState(false);

  const openDepartmentMembers = async (dept) => {
    setDeptMembersModal({ department: dept, employees: [] });
    setDeptMembersLoading(true);
    try {
      const data = await departmentService.getEmployees(dept._id);
      setDeptMembersModal(data);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load department employees.'));
      setDeptMembersModal(null);
    } finally {
      setDeptMembersLoading(false);
    }
  };

  const loadDepartments = useCallback(async () => {
    setLoading(true);
    try {
      const list = await departmentService.list();
      setDepartments(list);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load departments.'));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadDepartments();
  }, [loadDepartments]);

  const openCreateModal = () => {
    setEditingDept(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFormOpen(true);
  };

  const openEditModal = (dept) => {
    setEditingDept(dept);
    setForm({
      name: dept.name || '',
      code: dept.code || '',
      description: dept.description || '',
    });
    setFormError('');
    setFormOpen(true);
  };

  const openDeleteModal = (dept) => {
    setDeletingDept(dept);
    const fallback = departments.find((d) => d._id !== dept._id);
    setReassignTo(dept.employeeCount > 0 && fallback ? fallback._id : '');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setFormError('Department name is required.');
      return;
    }

    setSaving(true);
    setFormError('');
    try {
      if (editingDept) {
        await departmentService.update(editingDept._id, {
          name: form.name.trim(),
          code: form.code.trim().toUpperCase(),
          description: form.description.trim(),
        });
        toast.success('Department updated successfully.');
      } else {
        await departmentService.create({
          name: form.name.trim(),
          code: form.code.trim().toUpperCase(),
          description: form.description.trim(),
        });
        toast.success('Department created successfully.');
      }
      setFormOpen(false);
      loadDepartments();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingDept) return;
    if (deletingDept.employeeCount > 0 && !reassignTo) {
      toast.error('Please select another department to reassign employees before deleting.');
      return;
    }

    setDeleting(true);
    try {
      await departmentService.remove(
        deletingDept._id,
        deletingDept.employeeCount > 0 ? reassignTo : ''
      );
      toast.success(
        deletingDept.employeeCount > 0
          ? `Deleted "${deletingDept.name}" and reassigned ${deletingDept.employeeCount} employee(s).`
          : `Deleted "${deletingDept.name}" successfully.`
      );
      setDeletingDept(null);
      loadDepartments();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const otherDepartments = deletingDept
    ? departments.filter((d) => d._id !== deletingDept._id)
    : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900">Departments</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Organize teams and track headcount across departments.
          </p>
        </div>
        <button type="button" onClick={openCreateModal} className="btn-primary">
          <Plus className="h-4 w-4" />
          Add Department
        </button>
      </div>

      {loading ? (
        <div className="card">
          <LoadingSpinner label="Loading departments..." />
        </div>
      ) : departments.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No departments yet"
          description="Create your first department to start organizing employees."
          action={
            <button type="button" onClick={openCreateModal} className="btn-primary">
              <Plus className="h-4 w-4" />
              Add Department
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {departments.map((dept) => (
            <div key={dept._id} className="card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-semibold text-slate-900">{dept.name}</h3>
                      {dept.code && (
                        <span className="font-mono text-xs font-medium text-slate-400">
                          {dept.code}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(dept)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-brand-50 hover:text-brand-700"
                      title="Edit department"
                      aria-label={`Edit ${dept.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDeleteModal(dept)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                      title="Delete department"
                      aria-label={`Delete ${dept.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  {dept.description || 'No description provided for this department.'}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-sm">
                <button
                  type="button"
                  onClick={() => openDepartmentMembers(dept)}
                  className="inline-flex items-center gap-1.5 font-medium text-brand-600 hover:text-brand-700"
                >
                  <Users className="h-4 w-4" />
                  {dept.employeeCount} {dept.employeeCount === 1 ? 'employee' : 'employees'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => !saving && setFormOpen(false)}
        title={editingDept ? 'Edit Department' : 'Create Department'}
        size="sm"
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
            <button type="submit" form="dept-form" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : editingDept ? 'Save Changes' : 'Create Department'}
            </button>
          </>
        }
      >
        <form id="dept-form" onSubmit={handleSubmit} className="space-y-4">
          <FormInput
            label="Department Name"
            name="name"
            value={form.name}
            onChange={(e) => {
              setForm((prev) => ({ ...prev, name: e.target.value }));
              if (formError) setFormError('');
            }}
            error={formError}
            placeholder="Engineering"
            required
          />
          <FormInput
            label="Short Code"
            name="code"
            value={form.code}
            onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))}
            placeholder="ENG"
            maxLength={12}
            helperText="Optional uppercase identifier (max 12 characters)."
          />
          <FormInput
            label="Description"
            name="description"
            type="textarea"
            rows={3}
            value={form.description}
            onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
            placeholder="Responsibilities and focus area..."
          />
        </form>
      </Modal>

      {/* Department Employees Modal (with Profile Pictures) */}
      <Modal
        isOpen={Boolean(deptMembersModal)}
        onClose={() => setDeptMembersModal(null)}
        title={deptMembersModal ? `${deptMembersModal.department.name} Team` : 'Department Team'}
        subtitle={
          deptMembersModal
            ? `${deptMembersModal.employees.length} employee(s) assigned`
            : ''
        }
        size="md"
        footer={
          <button type="button" onClick={() => setDeptMembersModal(null)} className="btn-secondary">
            Close
          </button>
        }
      >
        {deptMembersLoading ? (
          <LoadingSpinner label="Loading team members..." />
        ) : deptMembersModal?.employees?.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No employees are currently assigned to this department.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {deptMembersModal?.employees?.map((emp) => (
              <li key={emp._id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <UserAvatar name={emp.fullName} src={emp.avatarUrl} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">{emp.fullName}</p>
                    <p className="truncate text-xs text-slate-500">
                      {emp.employeeId} &bull; {emp.designation} &bull; {emp.email}
                    </p>
                  </div>
                </div>
                <StatusBadge status={emp.employmentStatus} />
              </li>
            ))}
          </ul>
        )}
      </Modal>

      {/* Delete Confirmation with Safe Reassignment */}
      <ConfirmDialog
        isOpen={Boolean(deletingDept)}
        onClose={() => setDeletingDept(null)}
        onConfirm={handleDelete}
        title="Delete Department"
        message={
          deletingDept?.employeeCount > 0
            ? `"${deletingDept.name}" currently has ${deletingDept.employeeCount} assigned employee(s). To delete it safely, reassign those employees to another department.`
            : `Are you sure you want to delete "${deletingDept?.name}"?`
        }
        confirmLabel={
          deletingDept?.employeeCount > 0 ? 'Reassign & Delete' : 'Delete Department'
        }
        confirmDisabled={
          Boolean(deletingDept?.employeeCount > 0 && (otherDepartments.length === 0 || !reassignTo))
        }
        loading={deleting}
      >
        {deletingDept?.employeeCount > 0 && (
          <div>
            {otherDepartments.length === 0 ? (
              <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                No other department exists. Create another department first before deleting this one.
              </p>
            ) : (
              <FormInput
                label="Reassign Employees To"
                name="reassignTo"
                type="select"
                value={reassignTo}
                onChange={(e) => setReassignTo(e.target.value)}
                required
              >
                <option value="">Select target department</option>
                {otherDepartments.map((d) => (
                  <option key={d._id} value={d._id}>
                    {d.name}
                  </option>
                ))}
              </FormInput>
            )}
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
};

export default DepartmentsPage;
