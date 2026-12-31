import axios from 'axios';
import i18n from '../i18n';
import { invalidateQueries, invalidateReference } from './cacheStore';
import { isTierError, emitTierBlocked, emitUsageChanged, consumesQuota } from '../utils/tierErrors';

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const api = axios.create({
  baseURL: API_BASE_URL,
});

// Does this request change data that pages have cached? Every write does, except analytics event
// logging. Loading the Learn page is a GET, but it regenerates recommendations.
const changesData = (config) => {
  if (!config) return false;
  const method = String(config?.method || 'get').toLowerCase();
  const path = String(config?.url || '').split('?')[0];
  if (method === 'get') return path === '/recommendations/learning';
  return path !== '/analytics/events';
};

const invalidateFor = (config) => {
  if (!changesData(config)) return;
  invalidateQueries();
  const path = String(config.url || '');
  if (path === '/auth/profile' || path.startsWith('/admin/')) invalidateReference();
};

api.interceptors.request.use((config) => {
  // Invalidated when the write starts and again when it settles, so a read that overlaps it
  // is never kept.
  invalidateFor(config);
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  config.headers['Accept-Language'] = i18n.language || 'en';
  return config;
});

// Any request the backend refuses for tier reasons (403 upgrade / expired, 429 quota) is announced
// once, app-wide, so the shell can show a proper upgrade prompt instead of each page improvising.
// The rejection itself is untouched - pages keep their existing error handling.
api.interceptors.response.use(
  (response) => {
    invalidateFor(response.config);
    if (consumesQuota(response.config?.method, response.config?.url)) emitUsageChanged();
    return response;
  },
  (error) => {
    invalidateFor(error?.config);
    const data = error?.response?.data;
    if (isTierError(data)) emitTierBlocked(data);
    return Promise.reject(error);
  }
);

export default api;