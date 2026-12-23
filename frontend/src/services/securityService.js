/**
 * Security & Audit Log API Service (MAIN_LEADER only on backend).
 */
import { apiClient, getToken } from './api';
import { API_BASE_URL } from '../utils/constants';

export const securityService = {
  getOverview: () => apiClient('/security/overview', { credentials: 'include' }),

  getAuditLogs: (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        query.set(k, String(v).trim());
      }
    });
    return apiClient(`/security/audit-logs?${query.toString()}`, { credentials: 'include' });
  },

  getSessions: () => apiClient('/security/sessions', { credentials: 'include' }),

  getLoginAttempts: (limit = 50) =>
    apiClient(`/security/login-attempts?limit=${limit}`, { credentials: 'include' }),

  exportAuditCsv: async ({ action = '', severity = '' } = {}) => {
    const query = new URLSearchParams();
    if (action) query.set('action', action);
    if (severity) query.set('severity', severity);
    const token = getToken();
    const res = await fetch(`${API_BASE_URL}/security/audit-logs/export?${query.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Unable to export audit logs.');
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `security-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};
