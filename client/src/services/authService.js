import api from './api';

export const authService = {
  async login(credentials) {
    const { data } = await api.post('/auth/login', credentials);
    return data.data;
  },
  async hrLogin(credentials) {
    const { data } = await api.post('/auth/hr/login', credentials);
    return data.data;
  },
  async employeeLogin(credentials) {
    const { data } = await api.post('/auth/employee/login', credentials);
    return data.data;
  },
  async registerEmployee(payload) {
    const { data } = await api.post('/auth/employee/register', payload);
    return data;
  },
  async getMe() {
    const { data } = await api.get('/auth/me');
    return data.data;
  },
  async logout() {
    const { data } = await api.post('/auth/logout');
    return data;
  },
  async changePassword(payload) {
    const { data } = await api.put('/auth/change-password', payload);
    return data;
  },
  async forgotPassword(payload) {
    const { data } = await api.post('/auth/forgot-password', payload);
    return data;
  },
  async verifyResetOtp(payload) {
    const { data } = await api.post('/auth/verify-reset-otp', payload);
    return data;
  },
  async resetPassword(payload) {
    const { data } = await api.post('/auth/reset-password', payload);
    return data;
  },
  async getDevAdminDemoCredentials() {
    const { data } = await api.get('/auth/dev-admin-demo');
    return data.data;
  },
};
