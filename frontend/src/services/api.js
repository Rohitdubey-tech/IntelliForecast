import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_URL || '';

const api = axios.create({
  baseURL: API_BASE,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('if_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const authAPI = {
  login: (data) => api.post('/api/auth/login', data),
  signup: (data) => api.post('/api/auth/signup', data),
  me: () => api.get('/api/auth/me'),
};

export const dashboardAPI = {
  getSummary: (periodDays = 30) => api.get('/api/dashboard/summary', { params: { period_days: periodDays } }),
};

export const dataAPI = {
  upload: (file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/api/data/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  getSummary: () => api.get('/api/data/summary'),
  getPreview: (limit = 50, offset = 0) => api.get(`/api/data/preview?limit=${limit}&offset=${offset}`),
  clean: (payload) => api.post('/api/data/clean', payload),
  samplePath: '/api/data/sample',
  sampleUrl: `${API_BASE}/api/data/sample`,
};

export const edaAPI = {
  getInsights: (days) => api.get('/api/eda', { params: days ? { days } : {} }),
};

export const modelsAPI = {
  train: (tune = true) => api.post('/api/models/train', { tune_hyperparams: tune }),
  list: () => api.get('/api/models'),
  performance: () => api.get('/api/models/performance'),
  evaluation: (modelKey) => api.get('/api/models/evaluation', { params: modelKey ? { model_key: modelKey } : {} }),
};

export const forecastAPI = {
  generate: (payload) => api.post('/api/forecast', payload),
  history: () => api.get('/api/forecast/history'),
  exportPath: ({ product_id = 'ALL', store_id = 'ALL', category = 'ALL', horizon_days = 30 }) =>
    `/api/forecast/export?product_id=${encodeURIComponent(product_id)}&store_id=${encodeURIComponent(store_id)}&category=${encodeURIComponent(category)}&horizon_days=${horizon_days}`,
  exportUrl: (params) => `${API_BASE}${forecastAPI.exportPath(params)}`,
};

export const inventoryAPI = {
  optimize: (payload) => api.post('/api/inventory/optimize', payload),
  alerts: () => api.get('/api/inventory/alerts'),
};

export const scenarioAPI = {
  simulate: (payload) => api.post('/api/scenarios/simulate', payload),
};

export const explainabilityAPI = {
  getForProduct: (productId = 'ALL') => api.get(`/api/explainability/${encodeURIComponent(productId)}`),
};

export const reportsAPI = {
  exportPath: (format = 'pdf') => `/api/reports/export?format=${format}`,
  exportUrl: (format = 'pdf') => `${API_BASE}/api/reports/export?format=${format}`,
};

export default api;
