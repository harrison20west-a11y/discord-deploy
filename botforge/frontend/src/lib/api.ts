import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export const api = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 30000,
});

// Inject auth token on every request
api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('bf_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Handle 401 globally
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('bf_token');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ── Auth ──────────────────────────────────────────────────────────────────────
export const authApi = {
  login:    (email: string, password: string) => api.post('/auth/login', { email, password }),
  register: (email: string, username: string, password: string) => api.post('/auth/register', { email, username, password }),
  me:       () => api.get('/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) => api.post('/auth/change-password', { currentPassword, newPassword }),
};

// ── Bots ──────────────────────────────────────────────────────────────────────
export const botsApi = {
  list:    () => api.get('/bots'),
  get:     (id: string) => api.get(`/bots/${id}`),
  create:  (data: any) => api.post('/bots', data),
  update:  (id: string, data: any) => api.patch(`/bots/${id}`, data),
  delete:  (id: string) => api.delete(`/bots/${id}`),
  start:   (id: string) => api.post(`/bots/${id}/start`),
  stop:    (id: string) => api.post(`/bots/${id}/stop`),
  restart: (id: string) => api.post(`/bots/${id}/restart`),
  setToken:(id: string, token: string) => api.put(`/bots/${id}/token`, { token }),
  deploy:  (id: string, file: File) => {
    const fd = new FormData();
    fd.append('archive', file);
    return api.post(`/bots/${id}/deploy`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
};

// ── Env Vars ──────────────────────────────────────────────────────────────────
export const envApi = {
  list:   (botId: string) => api.get(`/env/${botId}`),
  save:   (botId: string, vars: any[]) => api.put(`/env/${botId}`, { vars }),
  delete: (botId: string, key: string) => api.delete(`/env/${botId}/${key}`),
};

// ── Logs ──────────────────────────────────────────────────────────────────────
export const logsApi = {
  get:         (botId: string, since?: string) => api.get(`/logs/${botId}`, { params: { since } }),
  getDeployLog:(botId: string, deployId: string) => api.get(`/logs/${botId}/deployment/${deployId}`),
  streamUrl:   (botId: string, token: string) =>
    `${API_URL}/api/logs/${botId}/stream?token=${token}`,
};

// ── Metrics ───────────────────────────────────────────────────────────────────
export const metricsApi = {
  get:    (botId: string, range?: string) => api.get(`/metrics/${botId}`, { params: { range } }),
  uptime: (botId: string) => api.get(`/metrics/${botId}/uptime`),
};

// ── Deployments ───────────────────────────────────────────────────────────────
export const deploymentsApi = {
  list:   (botId: string) => api.get(`/deployments/${botId}`),
  cancel: (botId: string, deployId: string) => api.post(`/deployments/${botId}/${deployId}/cancel`),
};

// ── Billing ───────────────────────────────────────────────────────────────────
export const billingApi = {
  plans:        () => api.get('/billing/plans'),
  checkout:     (tier: string) => api.post('/billing/checkout', { tier }),
  portal:       () => api.post('/billing/portal'),
  invoices:     () => api.get('/billing/invoices'),
  subscription: () => api.get('/billing/subscription'),
};

// ── Owner API ─────────────────────────────────────────────────────────────────
export const ownerApi = {
  stats:         () => api.get('/owner/stats'),
  users:         (params?: any) => api.get('/owner/users', { params }),
  allBots:       (params?: any) => api.get('/owner/bots', { params }),
  suspendUser:   (id: string, reason: string) => api.post(`/owner/users/${id}/suspend`, { reason }),
  unsuspendUser: (id: string) => api.post(`/owner/users/${id}/unsuspend`),
  setUserTier:   (id: string, tier: string) => api.patch(`/owner/users/${id}/tier`, { tier }),
  impersonate:   (id: string, reason: string) => api.post(`/owner/users/${id}/impersonate`, { reason }),
  forceStopBot:  (id: string) => api.post(`/owner/bots/${id}/force-stop`),
  settings:      () => api.get('/owner/settings'),
  updateSetting: (key: string, value: any) => api.patch(`/owner/settings/${key}`, { value }),
  activity:      (params?: any) => api.get('/owner/activity', { params }),
  revenue:       () => api.get('/owner/revenue'),
};
