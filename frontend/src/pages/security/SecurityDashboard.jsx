import React, { useState, useEffect, useCallback } from 'react';
import { securityService } from '../../services/securityService';
import { authService } from '../../services/authService';
import { useNotifications } from '../../context/NotificationContext';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { usePageTitle } from '../../utils/usePageTitle';
import {
  ShieldCheck,
  Activity,
  AlertTriangle,
  Download,
  RefreshCw,
  Search,
  LogOut,
  Monitor,
  Lock,
  Eye,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const SEVERITY_STYLES = {
  CRITICAL: 'bg-red-100 text-red-800 border-red-300',
  HIGH: 'bg-orange-100 text-orange-800 border-orange-300',
  MEDIUM: 'bg-amber-100 text-amber-800 border-amber-300',
  LOW: 'bg-blue-50 text-blue-700 border-blue-200',
  INFO: 'bg-gray-100 text-gray-700 border-gray-200',
};

export const SecurityDashboard = () => {
  usePageTitle('Security & Audit Logs');
  const { showToast } = useNotifications();

  const [activeTab, setActiveTab] = useState('audit'); // 'audit' | 'sessions' | 'logins'
  const [overview, setOverview] = useState(null);
  const [logs, setLogs] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [attempts, setAttempts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedLog, setSelectedLog] = useState(null);

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalLogs, setTotalLogs] = useState(0);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ov, auditRes] = await Promise.all([
        securityService.getOverview(),
        securityService.getAuditLogs({
          search,
          action: actionFilter,
          severity: severityFilter,
          module: moduleFilter,
          page,
          page_size: 20,
        }),
      ]);
      setOverview(ov);
      setLogs(auditRes.logs || []);
      setTotalPages(auditRes.total_pages || 1);
      setTotalLogs(auditRes.total || 0);

      if (activeTab === 'sessions') {
        const sessRes = await securityService.getSessions();
        setSessions(sessRes.sessions || []);
      } else if (activeTab === 'logins') {
        const attRes = await securityService.getLoginAttempts(50);
        setAttempts(attRes.attempts || []);
      }
    } catch (err) {
      setError(
        err?.message ||
          'Security API unavailable. Ensure the FastAPI backend is running and you are signed in with a Main Leader JWT.'
      );
    } finally {
      setLoading(false);
    }
  }, [search, actionFilter, severityFilter, moduleFilter, page, activeTab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleExport = async () => {
    try {
      await securityService.exportAuditCsv({ action: actionFilter, severity: severityFilter });
      showToast('Audit log CSV exported', 'success');
    } catch (err) {
      showToast(err.message || 'Export failed', 'error');
    }
  };

  const handleLogoutAll = async () => {
    if (!window.confirm('Sign out your account from ALL active devices and revoke all refresh tokens?')) {
      return;
    }
    try {
      await authService.logoutAllDevices();
      window.location.href = '/login';
    } catch (err) {
      showToast(err.message || 'Failed to revoke sessions', 'error');
    }
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-[#4A4A4A] via-[#3d3d3d] to-[#2e2e2e] rounded-[24px] p-6 text-white shadow-soft-md">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-gold-500/20 border border-gold-400/40 text-gold-300 text-[11px] font-bold uppercase tracking-wider">
            <ShieldCheck className="w-3.5 h-3.5" />
            Main Leader Security Center
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Security &amp; Audit Logs
          </h2>
          <p className="text-xs sm:text-sm text-gray-300">
            Backend-enforced append-only audit trail, session monitoring, and brute-force protection
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" icon={RefreshCw} onClick={loadData}>
            Refresh
          </Button>
          <Button size="sm" variant="primary" icon={Download} onClick={handleExport}>
            Export CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            icon={LogOut}
            onClick={handleLogoutAll}
            className="text-red-300 border-red-400/50 hover:bg-red-500/20"
          >
            Logout All Devices
          </Button>
        </div>
      </div>

      {/* Error banner */}
      {error && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex items-start gap-2.5">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>{error}</div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-l-4 border-l-gold-500">
          <span className="text-[11px] font-bold text-gray-500 uppercase">Total Activities</span>
          <div className="text-2xl sm:text-3xl font-black text-[#4A4A4A] mt-1">
            {overview?.total_activities ?? '—'}
          </div>
        </Card>
        <Card className="border-l-4 border-l-emerald-500">
          <span className="text-[11px] font-bold text-gray-500 uppercase">Successful Logins</span>
          <div className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1">
            {overview?.successful_logins ?? '—'}
          </div>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <span className="text-[11px] font-bold text-gray-500 uppercase">Failed / Lockouts</span>
          <div className="text-2xl sm:text-3xl font-black text-amber-600 mt-1">
            {overview?.failed_logins ?? '—'}
          </div>
        </Card>
        <Card className="border-l-4 border-l-red-500">
          <span className="text-[11px] font-bold text-gray-500 uppercase">High / Critical</span>
          <div className="text-2xl sm:text-3xl font-black text-red-600 mt-1">
            {overview?.suspicious_activities ?? '—'}
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-2xl border border-gray-200 w-fit">
        {[
          { key: 'audit', label: 'Audit Logs', icon: Activity },
          { key: 'sessions', label: `Active Sessions (${overview?.active_sessions ?? 0})`, icon: Monitor },
          { key: 'logins', label: 'Login Attempts', icon: Lock },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                activeTab === t.key
                  ? 'bg-gold-500 text-white shadow-sm'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Audit Logs Tab */}
      {activeTab === 'audit' && (
        <Card className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                placeholder="Search user, action, request ID..."
                className="w-full h-11 pl-9 pr-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-gold-500"
              />
            </div>
            <select
              value={severityFilter}
              onChange={(e) => { setSeverityFilter(e.target.value); setPage(1); }}
              className="w-full h-11 px-3 rounded-xl border border-gray-200 text-sm bg-white focus:outline-none focus:border-gold-500"
            >
              <option value="">All Severities</option>
              {['INFO', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <input
              type="text"
              value={actionFilter}
              onChange={(e) => { setActionFilter(e.target.value); setPage(1); }}
              placeholder="Action (e.g. LOGIN, LOGIN_FAILED)"
              className="w-full h-11 px-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-gold-500"
            />
            <input
              type="text"
              value={moduleFilter}
              onChange={(e) => { setModuleFilter(e.target.value); setPage(1); }}
              placeholder="Module (e.g. auth, student)"
              className="w-full h-11 px-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-gold-500"
            />
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-gray-400 animate-pulse">
              Loading security audit trail...
            </div>
          ) : logs.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-500 bg-gray-50 rounded-2xl border border-dashed">
              No audit log entries match the current filters.
            </div>
          ) : (
            <div className="overflow-x-auto w-full min-w-0">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500 uppercase font-bold">
                    <th className="pb-3">Timestamp (UTC)</th>
                    <th className="pb-3">Action</th>
                    <th className="pb-3">Actor</th>
                    <th className="pb-3">Severity</th>
                    <th className="pb-3">IP</th>
                    <th className="pb-3">Description</th>
                    <th className="pb-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {logs.map((log) => (
                    <tr key={log.id} className="hover:bg-gold-50/40">
                      <td className="py-3 font-mono text-[11px] text-gray-600 whitespace-nowrap">
                        {log.created_at ? log.created_at.replace('T', ' ').slice(0, 19) : '—'}
                      </td>
                      <td className="py-3 font-bold text-[#4A4A4A]">{log.action}</td>
                      <td className="py-3 text-gray-600">{log.actor_email || log.actor_id || 'anonymous'}</td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${SEVERITY_STYLES[log.severity] || SEVERITY_STYLES.INFO}`}>
                          {log.severity || 'INFO'}
                        </span>
                      </td>
                      <td className="py-3 font-mono text-[11px] text-gray-500">{log.ip_address || '—'}</td>
                      <td className="py-3 text-gray-600 max-w-[260px] truncate">{log.description || '—'}</td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gold-100 text-gray-700 hover:text-gold-800 font-semibold"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100 text-xs text-gray-500">
            <span>Showing page {page} of {totalPages} ({totalLogs} total events)</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} icon={ChevronLeft}>
                Prev
              </Button>
              <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} icon={ChevronRight}>
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Sessions Tab */}
      {activeTab === 'sessions' && (
        <Card>
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500 uppercase font-bold">
                  <th className="pb-3">User ID</th>
                  <th className="pb-3">IP Address</th>
                  <th className="pb-3">User Agent</th>
                  <th className="pb-3">Created</th>
                  <th className="pb-3">Expires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-gray-500">
                      No active refresh-token sessions found.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 font-mono text-[11px]">{s.user_id}</td>
                      <td className="py-3 font-mono text-[11px]">{s.ip_address || '—'}</td>
                      <td className="py-3 max-w-[260px] truncate text-gray-600">{s.user_agent || '—'}</td>
                      <td className="py-3 font-mono text-[11px]">{s.created_at?.replace('T', ' ').slice(0, 19)}</td>
                      <td className="py-3 font-mono text-[11px]">{s.expires_at?.replace('T', ' ').slice(0, 19)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Login Attempts Tab */}
      {activeTab === 'logins' && (
        <Card>
          <div className="overflow-x-auto w-full min-w-0">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-gray-200 text-gray-500 uppercase font-bold">
                  <th className="pb-3">Timestamp (UTC)</th>
                  <th className="pb-3">Email</th>
                  <th className="pb-3">Result</th>
                  <th className="pb-3">IP Address</th>
                  <th className="pb-3">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {attempts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-gray-500">
                      No login attempts recorded yet.
                    </td>
                  </tr>
                ) : (
                  attempts.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 font-mono text-[11px]">{a.created_at?.replace('T', ' ').slice(0, 19)}</td>
                      <td className="py-3 font-semibold">{a.email}</td>
                      <td className="py-3">
                        <Badge variant={a.success ? 'success' : 'danger'} size="sm">
                          {a.success ? 'SUCCESS' : 'FAILED'}
                        </Badge>
                      </td>
                      <td className="py-3 font-mono text-[11px]">{a.ip_address || '—'}</td>
                      <td className="py-3 text-gray-500">{a.failure_reason || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Audit Entry Detail Modal (old_data / new_data diff) */}
      <Modal
        isOpen={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title={`Audit Event: ${selectedLog?.action || ''}`}
      >
        {selectedLog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 bg-gray-50 p-3 rounded-xl border">
              <div><span className="text-gray-400 font-semibold block">Actor</span>{selectedLog.actor_email || selectedLog.actor_id || 'anonymous'}</div>
              <div><span className="text-gray-400 font-semibold block">Severity / Status</span>{selectedLog.severity} / {selectedLog.status}</div>
              <div><span className="text-gray-400 font-semibold block">Request ID</span><span className="font-mono">{selectedLog.request_id || '—'}</span></div>
              <div><span className="text-gray-400 font-semibold block">IP Address</span><span className="font-mono">{selectedLog.ip_address || '—'}</span></div>
            </div>
            <div>
              <span className="text-gray-400 font-semibold block mb-1">Description</span>
              <p className="p-2.5 rounded-xl bg-gray-50 border text-gray-700">{selectedLog.description || '—'}</p>
            </div>
            {selectedLog.old_data && (
              <div>
                <span className="text-gray-400 font-semibold block mb-1">Old Values (Redacted)</span>
                <pre className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-[11px] overflow-x-auto">{JSON.stringify(selectedLog.old_data, null, 2)}</pre>
              </div>
            )}
            {selectedLog.new_data && (
              <div>
                <span className="text-gray-400 font-semibold block mb-1">New Values (Redacted)</span>
                <pre className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] overflow-x-auto">{JSON.stringify(selectedLog.new_data, null, 2)}</pre>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
