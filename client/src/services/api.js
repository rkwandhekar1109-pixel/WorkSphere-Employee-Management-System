import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

// Attach JWT Bearer token to every outgoing request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('worksphere_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Notify app if token expires or becomes invalid
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url = error?.config?.url || '';
    const isAuthCredentialCheck =
      url.includes('/auth/login') ||
      url.includes('/auth/hr/login') ||
      url.includes('/auth/employee/login') ||
      url.includes('/auth/employee/register') ||
      url.includes('/auth/forgot-password') ||
      url.includes('/auth/verify-reset-otp') ||
      url.includes('/auth/reset-password') ||
      url.includes('/auth/change-password');
    if (status === 401 && !isAuthCredentialCheck) {
      localStorage.removeItem('worksphere_token');
      window.dispatchEvent(new Event('worksphere:unauthorized'));
    }
    return Promise.reject(error);
  }
);

export default api;
