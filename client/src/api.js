import axios from 'axios';
import { io } from 'socket.io-client';

export const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
export const api = axios.create({ baseURL: API_BASE + '/api', timeout: 20000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ab_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const money = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

export const todayKey = () => {
  // YYYY-MM-DD in Indian Standard Time
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
};

export const prettyDate = (key) => {
  if (!key) return '';
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
};

export const prettyTime = (time) => {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 || 12;
  return `${hh}:${String(m).padStart(2, '0')} ${ampm}`;
};

export const prettyDateTime = (iso) => {
  if (!iso) return '';
  return new Date(iso).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

export function newSocket() {
  return io(API_BASE || window.location.origin, { transports: ['websocket', 'polling'] });
}

export function getApiError(error, fallback = 'Something went wrong. Please try again.') {
  return error?.response?.data?.message || error?.message || fallback;
}
