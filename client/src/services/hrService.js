import api from './api';

export const dashboardService = {
  async getAdminDashboard() {
    const { data } = await api.get('/dashboard/admin');
    return data.data;
  },
  async getLiveMonitoring(params = {}) {
    const { data } = await api.get('/dashboard/admin/live-monitoring', { params });
    return data.data;
  },
  async exportLiveMonitoringCsv(params = {}) {
    const response = await api.get('/dashboard/admin/live-monitoring/export', {
      params,
      responseType: 'blob',
    });
    return response;
  },
  async getEmployeeDashboard() {
    const { data } = await api.get('/dashboard/employee');
    return data.data;
  },
};

export const employeeService = {
  async list(params = {}) {
    const { data } = await api.get('/employees', { params });
    return data;
  },
  async getById(id) {
    const { data } = await api.get(`/employees/${id}`);
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/employees', payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/employees/${id}`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await api.delete(`/employees/${id}`);
    return data;
  },
};

export const departmentService = {
  async list() {
    const { data } = await api.get('/departments');
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/departments', payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/departments/${id}`, payload);
    return data;
  },
  async remove(id, reassignTo = '') {
    const config = reassignTo ? { params: { reassignTo } } : {};
    const { data } = await api.delete(`/departments/${id}`, config);
    return data;
  },
  async getEmployees(id) {
    const { data } = await api.get(`/departments/${id}/employees`);
    return data.data;
  },
};

export const attendanceService = {
  async getToday() {
    const { data } = await api.get('/attendance/today');
    return data.data;
  },
  async checkIn() {
    const { data } = await api.post('/attendance/check-in');
    return data;
  },
  async startBreak() {
    const { data } = await api.post('/attendance/break');
    return data;
  },
  async resumeWork() {
    const { data } = await api.post('/attendance/resume');
    return data;
  },
  async checkOut() {
    const { data } = await api.post('/attendance/check-out');
    return data;
  },
  async getById(id) {
    const { data } = await api.get(`/attendance/${id}`);
    return data.data;
  },
  async list(params = {}) {
    const { data } = await api.get('/attendance', { params });
    return data;
  },
  async getMy(params = {}) {
    const { data } = await api.get('/attendance/my', { params });
    return {
      ...data.data,
      pagination: data.pagination || data.data?.pagination || null,
    };
  },
  async getSummary(params = {}) {
    const { data } = await api.get('/attendance/summary', { params });
    return data.data;
  },
  async getCalendar(params = {}) {
    const { data } = await api.get('/attendance/calendar', { params });
    return data.data;
  },
  async mark(payload) {
    const { data } = await api.post('/attendance', payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/attendance/${id}`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await api.delete(`/attendance/${id}`);
    return data;
  },
};

export const leaveService = {
  async list(params = {}) {
    const { data } = await api.get('/leaves', { params });
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/leaves', payload);
    return data;
  },
  async review(id, payload) {
    const { data } = await api.patch(`/leaves/${id}/review`, payload);
    return data;
  },
  async remove(id) {
    const { data } = await api.delete(`/leaves/${id}`);
    return data;
  },
};

export const profileService = {
  async get() {
    const { data } = await api.get('/profile');
    return data.data;
  },
  async update(payload) {
    const { data } = await api.put('/profile', payload);
    return data;
  },
  async uploadAvatar(file, onUploadProgress = null) {
    const formData = new FormData();
    formData.append('avatar', file);
    const { data } = await api.post('/profile/avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
    return data;
  },
  async removeAvatar() {
    const { data } = await api.delete('/profile/avatar');
    return data;
  },
};

export const invitationService = {
  async list(params = {}) {
    const { data } = await api.get('/invitations', { params });
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/invitations', payload);
    return data;
  },
  async revoke(id) {
    const { data } = await api.patch(`/invitations/${id}/revoke`);
    return data;
  },
  async remove(id) {
    const { data } = await api.delete(`/invitations/${id}`);
    return data;
  },
};

export const holidayService = {
  async list(params = {}) {
    const { data } = await api.get('/holidays', { params });
    return data.data;
  },
  async getSchedule() {
    const { data } = await api.get('/holidays/schedule');
    return data.data;
  },
  async updateSchedule(payload) {
    const { data } = await api.put('/holidays/schedule', payload);
    return data;
  },
  async create(payload) {
    const { data } = await api.post('/holidays', payload);
    return data;
  },
  async update(id, payload) {
    const { data } = await api.put(`/holidays/${id}`, payload);
    return data;
  },
  async togglePublish(id, isPublished) {
    const { data } = await api.patch(`/holidays/${id}/publish`, { isPublished });
    return data;
  },
  async remove(id) {
    const { data } = await api.delete(`/holidays/${id}`);
    return data;
  },
};

export const accountService = {
  async list(params = {}) {
    const { data } = await api.get('/accounts', { params });
    return data.data;
  },
  async toggleStatus(userId, isActive) {
    const { data } = await api.patch(`/accounts/${userId}/status`, { isActive });
    return data;
  },
};

export const payrollService = {
  async listSalaries(params = {}) {
    const { data } = await api.get('/payroll/salaries', { params });
    return data.data;
  },
  async getEmployeeSalary(employeeId) {
    const { data } = await api.get(`/payroll/salaries/${employeeId}`);
    return data.data;
  },
  async upsertSalary(employeeId, payload) {
    const { data } = await api.put(`/payroll/salaries/${employeeId}`, payload);
    return data;
  },
  async listRecords(params = {}) {
    const { data } = await api.get('/payroll/records', { params });
    return data.data;
  },
  async generate(payload) {
    const { data } = await api.post('/payroll/generate', payload);
    return data;
  },
  async updateStatus(id, payload) {
    const { data } = await api.patch(`/payroll/records/${id}/status`, payload);
    return data;
  },
  async getReports(params = {}) {
    const { data } = await api.get('/payroll/reports', { params });
    return data.data;
  },
  async exportCsv(params = {}) {
    const response = await api.get('/payroll/reports/export', {
      params,
      responseType: 'blob',
    });
    return response.data;
  },
  async getMySalary() {
    const { data } = await api.get('/payroll/my');
    return data.data;
  },
  async downloadPayslipPdf(recordId) {
    const response = await api.get(`/payroll/records/${recordId}/payslip`, {
      responseType: 'blob',
    });
    return response.data;
  },
};

export const demoAdminService = {
  async getStatus() {
    const { data } = await api.get('/accounts/demo-admin');
    return data.data;
  },
  async create(payload) {
    const { data } = await api.post('/accounts/demo-admin', payload);
    return data;
  },
  async remove() {
    const { data } = await api.delete('/accounts/demo-admin');
    return data;
  },
};
