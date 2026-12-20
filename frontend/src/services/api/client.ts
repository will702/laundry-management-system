import axios from 'axios';

// Production builds are ALWAYS same-origin (Vercel serves /api from the same
// domain) — immune to leaked VITE_BACKEND_URL values. Only local dev talks to
// a separately running backend.
const BASE_URL = import.meta.env.DEV
  ? (import.meta.env.VITE_BACKEND_URL || 'http://localhost:3001')
  : '';

export const apiClient = axios.create({
  baseURL: `${BASE_URL}/api`,
  headers: { 'Content-Type': 'application/json' },
});

// Attach JWT on every request
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 401 → clear token and reload to login if we were logged in
apiClient.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      const token = localStorage.getItem('auth_token');
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_employee');
      localStorage.removeItem('laundry_user_session');
      if (token) {
        window.location.href = '/';
      }
    }
    return Promise.reject(err);
  },
);
