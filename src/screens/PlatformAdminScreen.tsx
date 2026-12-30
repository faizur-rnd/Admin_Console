import React, { useState, useMemo } from 'react';
import {
  Server,
  Activity,
  AlertTriangle,
  Database,
  SlidersHorizontal,
  Play,
  RotateCcw,
  X,
  CheckCircle2,
  Copy,
  ShieldAlert,
  Lock,
  Search,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { BackupSnapshot, ConfigHistoryEntry } from '../types';
import { copyToClipboard, formatTimestampNow, generateId } from '../lib/utils';
import {
  Card,
  PrimaryBtn,
  SecondaryBtn,
  DangerBtn,
  StatusLabel,
  SubNavBar,
  Modal,
  InputClass,
  SelectClass,
} from '../components/ui';

export const PlatformAdminScreen: React.FC = () => {
  const { state, screen, navigate, updateState, toast } = useApp();
  const { isPlatformAdmin, displayName } = useAuth();

  const platform = state.modules.platform;
  const jobs = platform.jobs;
  const errors = platform.systemErrors;
  const snapshots = platform.snapshots;
  const savedConfig = platform.systemConfig;
  const configHistory = platform.configHistory;

  const updatePlatform = (updater: (prev: typeof platform) => typeof platform) => {
    updateState(prev => ({
      ...prev,
      modules: {
        ...prev.modules,
        platform: updater(prev.modules.platform),
      },
    }));
  };

  // Role scope switcher gated on real verified Firebase admin claim/bootstrap status
  const [roleScope, setRoleScope] = useState<'platform' | 'org'>(isPlatformAdmin ? 'platform' : 'org');
  const isPlatform = isPlatformAdmin && roleScope === 'platform';

  // SYS-10 Jobs
  const [jobFilter, setJobFilter] = useState('All');

  // SYS-12 Errors
  const [errorSearch, setErrorSearch] = useState('');
  const [errorSeverity, setErrorSeverity] = useState('All');
  const [selectedErrorId, setSelectedErrorId] = useState<string>(errors[0]?.id || 'err-1');

  // SYS-13 Backups
  const [restoreTarget, setRestoreTarget] = useState<BackupSnapshot | null>(null);
  const [restorePhrase, setRestorePhrase] = useState('');

  // SYS-14 Config drafts
  const [maxPayloadMb, setMaxPayloadMb] = useState(savedConfig.maxPayloadMb);
  const [sessionTtl, setSessionTtl] = useState(savedConfig.sessionTtl);
  const [webhookRetries, setWebhookRetries] = useState(savedConfig.webhookRetries);
  const [maintenanceMode, setMaintenanceMode] = useState(savedConfig.maintenanceMode);
  const [saveConfigModal, setSaveConfigModal] = useState(false);
  const [savePhrase, setSavePhrase] = useState('');

  const payloadNum = Number(maxPayloadMb);
  const ttlNum = Number(sessionTtl);
  const retriesNum = Number(webhookRetries);
  const payloadError =
    !maxPayloadMb.trim() || !Number.isInteger(payloadNum) || payloadNum < 1 || payloadNum > 500
      ? 'Enter an integer between 1 and 500 MB.'
      : '';
  const ttlError =
    !sessionTtl.trim() || !Number.isInteger(ttlNum) || ttlNum < 1 || ttlNum > 168
      ? 'Enter an integer between 1 and 168 hours.'
      : '';
  const retriesError =
    !webhookRetries.trim() || !Number.isInteger(retriesNum) || retriesNum < 0 || retriesNum > 10
      ? 'Enter an integer between 0 and 10 retries.'
      : '';
  const configValid = !payloadError && !ttlError && !retriesError;

  const navItems = [
    { id: 'SYS-02', label: 'Tenants', active: screen === 'SYS-02', onClick: () => navigate('SYS-02') },
    { id: 'SYS-10', label: 'Jobs', active: screen === 'SYS-10', onClick: () => navigate('SYS-10') },
    { id: 'SYS-11', label: 'Health', active: screen === 'SYS-11', onClick: () => navigate('SYS-11') },
    { id: 'SYS-12', label: 'Errors', active: screen === 'SYS-12', onClick: () => navigate('SYS-12') },
    { id: 'SYS-13', label: 'Backups', active: screen === 'SYS-13', onClick: () => navigate('SYS-13') },
    { id: 'SYS-14', label: 'Config', active: screen === 'SYS-14', onClick: () => navigate('SYS-14') },
  ];

  const filteredErrors = useMemo(() => {
    const q = errorSearch.trim().toLowerCase();
    return errors.filter(er => {
      const matchS = errorSeverity === 'All' || er.severity === errorSeverity;
      const matchQ = !q || er.message.toLowerCase().includes(q) || er.service.toLowerCase().includes(q) || er.traceId.toLowerCase().includes(q);
      return matchS && matchQ;
    });
  }, [errors, errorSearch, errorSeverity]);

  const scopeHeader = (
    <div className="flex flex-col gap-3">
      <SubNavBar items={navItems} hint="Multi-tenant platform operations" />
      <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[13px]">
          <Lock className={`w-4 h-4 ${isPlatform ? 'text-emerald-600' : 'text-amber-600'}`} />
          <label htmlFor="sys-admin-scope" className="font-medium">Active Admin Scope:</label>
          <select
            id="sys-admin-scope"
            value={isPlatformAdmin ? roleScope : 'org'}
            onChange={e => {
              if (!isPlatformAdmin && e.target.value === 'platform') return;
              setRoleScope(e.target.value as 'platform' | 'org');
            }}
            className={SelectClass}
          >
            <option value="platform" disabled={!isPlatformAdmin}>
              Platform Administrator {isPlatformAdmin ? '(Full)' : '(Requires Platform Admin)'}
            </option>
            <option value="org">Org Administrator (Scoped: {state.orgProfile.tenantId})</option>
          </select>
        </div>
        {!isPlatform && (
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-full">
            <ShieldAlert className="w-3.5 h-3.5" /> Read-only boundary — platform mutations disabled
          </span>
        )}
      </Card>
    </div>
  );

  // SYS-10 Background Jobs
  if (screen === 'SYS-10') {
    const shownJobs = jobs.filter(j => jobFilter === 'All' || j.status === jobFilter);
    return (
      <div className="flex flex-col gap-5">
        {scopeHeader}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Background Jobs</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Monitor asynchronous queues, trigger immediate runs, or retry failed workers.</p>
          </div>
          <select value={jobFilter} onChange={e => setJobFilter(e.target.value)} className={SelectClass}>
            <option>All</option><option>Running</option><option>Completed</option><option>Failed</option><option>Queued</option>
          </select>
        </div>
        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Job Worker</th>
                <th className="px-5 py-3 font-medium">Schedule</th>
                <th className="px-5 py-3 font-medium">Duration</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {shownJobs.map(j => (
                <tr key={j.id} className="hover:bg-[var(--ph-surface-secondary)]">
                  <td className="px-5 py-3.5"><div className="font-mono font-medium">{j.name}</div><div className="text-[11px] text-[var(--ph-text-muted)]">Queue: {j.queue} · Last run {j.lastRun}</div></td>
                  <td className="px-5 py-3.5 text-[var(--ph-text-secondary)]">{j.schedule}</td>
                  <td className="px-5 py-3.5 font-mono text-[12px] tabular-nums">{j.duration}</td>
                  <td className="px-5 py-3.5"><StatusLabel status={j.status} tone={j.status === 'Running' ? 'info' : j.status === 'Queued' ? 'neutral' : undefined} /></td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {j.status === 'Failed' && (
                        <button
                          type="button"
                          disabled={!isPlatform}
                          onClick={() => {
                            updatePlatform(prev => ({
                              ...prev,
                              jobs: prev.jobs.map(x => (x.id === j.id ? { ...x, status: 'Completed', lastRun: formatTimestampNow() } : x)),
                            }));
                            toast(`Retried ${j.name}`, 'success');
                          }}
                          className={`${SecondaryBtn} py-1 px-2.5 text-[12px] disabled:opacity-40`}
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Retry
                        </button>
                      )}
                      {j.status === 'Running' && (
                        <button
                          type="button"
                          disabled={!isPlatform}
                          onClick={() => {
                            updatePlatform(prev => ({
                              ...prev,
                              jobs: prev.jobs.map(x => (x.id === j.id ? { ...x, status: 'Queued' } : x)),
                            }));
                            toast(`Canceled active execution for ${j.name}`, 'warning');
                          }}
                          className={`${SecondaryBtn} py-1 px-2.5 text-[12px] disabled:opacity-40`}
                        >
                          <X className="w-3.5 h-3.5" /> Cancel
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!isPlatform}
                        onClick={() => {
                          updatePlatform(prev => ({
                            ...prev,
                            jobs: prev.jobs.map(x => (x.id === j.id ? { ...x, status: 'Completed', lastRun: formatTimestampNow() } : x)),
                          }));
                          toast(`Triggered immediate run: ${j.name}`, 'info');
                        }}
                        className={`${PrimaryBtn} py-1 px-2.5 text-[12px] disabled:opacity-40`}
                      >
                        <Play className="w-3.5 h-3.5" /> Run Now
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    );
  }

  // SYS-11 System Health
  if (screen === 'SYS-11') {
    const services = [
      { name: 'API Gateway', latency: '42ms', uptime: '99.99%', threshold: '< 150ms', status: 'Nominal', tone: 'success' as const },
      { name: 'PostgreSQL Primary', latency: '11ms', uptime: '99.98%', threshold: '< 50ms', status: 'Nominal', tone: 'success' as const },
      { name: 'Object Storage (S3)', latency: '68ms', uptime: '100.0%', threshold: '< 200ms', status: 'Nominal', tone: 'success' as const },
      { name: 'ERP Sync Worker Pool', latency: '1,240ms', uptime: '98.12%', threshold: '< 400ms', status: 'Degraded', tone: 'warning' as const },
      { name: 'Legacy SOAP Bridge', latency: 'Timeout', uptime: '91.40%', threshold: '< 1,000ms', status: 'Unavailable', tone: 'danger' as const },
    ];
    return (
      <div className="flex flex-col gap-5">
        {scopeHeader}
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">System Health</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Real-time service telemetry, P95 latency, and SLO threshold monitoring.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {services.map(s => (
            <Card key={s.name} className="p-5 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Activity className={`w-4 h-4 ${s.tone === 'success' ? 'text-emerald-600' : s.tone === 'warning' ? 'text-amber-600' : 'text-red-600'}`} />
                  <h2 className="text-[15px] font-semibold">{s.name}</h2>
                </div>
                <StatusLabel status={s.status} tone={s.tone} />
              </div>
              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--ph-border)] text-[13px]">
                <div><div className="text-[11px] uppercase text-[var(--ph-text-muted)]">P95 Latency</div><div className="font-mono font-semibold tabular-nums mt-0.5">{s.latency}</div></div>
                <div><div className="text-[11px] uppercase text-[var(--ph-text-muted)]">30d Uptime</div><div className="font-mono font-semibold tabular-nums mt-0.5">{s.uptime}</div></div>
              </div>
              <div className="text-[12px] text-[var(--ph-text-muted)]">SLO Target: {s.threshold}</div>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  // SYS-12 Error Monitoring
  if (screen === 'SYS-12') {
    const activeErr = filteredErrors.find(e => e.id === selectedErrorId) || filteredErrors[0] || errors[0];
    return (
      <div className="flex flex-col gap-5">
        {scopeHeader}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Error Monitoring</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Inspect unhandled exceptions, correlation trace IDs, and resolution status.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={errorSearch} onChange={e => setErrorSearch(e.target.value)} placeholder="Search trace or service..." className={`${InputClass} pl-8 py-1.5 text-[13px] w-52`} />
            </div>
            <select value={errorSeverity} onChange={e => setErrorSeverity(e.target.value)} className={SelectClass}>
              <option>All</option><option>Critical</option><option>High</option><option>Warning</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-4 items-start">
          <Card className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">Error Event</th>
                  <th className="px-4 py-3 font-medium">Severity</th>
                  <th className="px-4 py-3 font-medium">Count</th>
                  <th className="px-4 py-3 font-medium">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {filteredErrors.map(er => (
                  <tr
                    key={er.id}
                    tabIndex={0}
                    onClick={() => setSelectedErrorId(er.id)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedErrorId(er.id);
                      }
                    }}
                    className={`cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500 ${activeErr.id === er.id ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'hover:bg-[var(--ph-surface-secondary)]'}`}
                  >
                    <td className="px-4 py-3.5"><div className="font-medium">{er.service}</div><div className="text-[12px] text-[var(--ph-text-muted)] truncate max-w-md">{er.message}</div></td>
                    <td className="px-4 py-3.5"><StatusLabel status={er.severity} tone={er.severity === 'Critical' ? 'danger' : er.severity === 'High' ? 'warning' : 'info'} /></td>
                    <td className="px-4 py-3.5 font-mono tabular-nums">{er.count}</td>
                    <td className="px-4 py-3.5"><StatusLabel status={er.resolved ? 'Resolved' : 'Open'} tone={er.resolved ? 'success' : 'danger'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2 border-b border-[var(--ph-border)] pb-3">
              <div>
                <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400">{activeErr.traceId}</div>
                <h2 className="text-[15px] font-semibold">Diagnostic Context</h2>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyToClipboard(activeErr.traceId);
                  toast(ok ? `Copied Trace ID ${activeErr.traceId}` : 'Could not copy Trace ID', ok ? 'info' : 'danger');
                }}
                className={`${SecondaryBtn} py-1 px-2 text-[11px]`}
              >
                <Copy className="w-3 h-3" /> Copy ID
              </button>
            </div>
            <p className="text-[13px]">{activeErr.message}</p>
            <pre className="p-3 rounded-lg bg-slate-950 text-slate-200 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
              {activeErr.stackPreview}
            </pre>
            <button
              type="button"
              disabled={!isPlatform}
              onClick={() => {
                updatePlatform(prev => ({
                  ...prev,
                  systemErrors: prev.systemErrors.map(x => (x.id === activeErr.id ? { ...x, resolved: !x.resolved } : x)),
                }));
                toast(activeErr.resolved ? 'Reopened error incident' : 'Marked incident resolved', 'success');
              }}
              className={`${activeErr.resolved ? SecondaryBtn : PrimaryBtn} disabled:opacity-40`}
            >
              <CheckCircle2 className="w-4 h-4" /> {activeErr.resolved ? 'Reopen Incident' : 'Mark Resolved'}
            </button>
          </Card>
        </div>
      </div>
    );
  }

  // SYS-13 Backup Management
  if (screen === 'SYS-13') {
    return (
      <div className="flex flex-col gap-5">
        {scopeHeader}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Backup Management</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Verify encrypted database snapshots and execute phrase-confirmed restores.</p>
          </div>
          <button
            type="button"
            disabled={!isPlatform}
            onClick={() => {
              const id = generateId('snap-' + new Date().toISOString().slice(0, 10).replace(/-/g, ''));
              updatePlatform(prev => ({
                ...prev,
                snapshots: [
                  { id, region: 'us-east-1', type: 'Manual', size: '48.7 GB', createdAt: formatTimestampNow(), verified: false },
                  ...prev.snapshots,
                ],
              }));
              toast(`Created manual snapshot ${id} (preview)`, 'success');
            }}
            className={`${PrimaryBtn} disabled:opacity-40`}
          >
            <Database className="w-4 h-4" /> Take Snapshot
          </button>
        </div>

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Snapshot ID</th>
                <th className="px-5 py-3 font-medium">Region</th>
                <th className="px-5 py-3 font-medium">Type</th>
                <th className="px-5 py-3 font-medium">Size</th>
                <th className="px-5 py-3 font-medium">Integrity</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {snapshots.map(snap => (
                <tr key={snap.id}>
                  <td className="px-5 py-3.5"><div className="font-mono font-medium">{snap.id}</div><div className="text-[11px] text-[var(--ph-text-muted)]">{snap.createdAt}</div></td>
                  <td className="px-5 py-3.5 font-mono text-[12px]">{snap.region}</td>
                  <td className="px-5 py-3.5">{snap.type}</td>
                  <td className="px-5 py-3.5 font-mono tabular-nums">{snap.size}</td>
                  <td className="px-5 py-3.5"><StatusLabel status={snap.verified ? 'Verified' : 'Unverified'} tone={snap.verified ? 'success' : 'warning'} /></td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {!snap.verified && (
                        <button
                          type="button"
                          disabled={!isPlatform}
                          onClick={() => {
                            updatePlatform(prev => ({
                              ...prev,
                              snapshots: prev.snapshots.map(x => (x.id === snap.id ? { ...x, verified: true } : x)),
                            }));
                            toast(`Checksum verified for ${snap.id}`, 'success');
                          }}
                          className={`${SecondaryBtn} py-1 px-2.5 text-[12px] disabled:opacity-40`}
                        >
                          Verify
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={!isPlatform}
                        onClick={() => { setRestoreTarget(snap); setRestorePhrase(''); }}
                        className={`${DangerBtn} py-1 px-2.5 text-[12px] disabled:opacity-40`}
                      >
                        Restore
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Modal open={!!restoreTarget} onClose={() => setRestoreTarget(null)} title="Confirm Destructive Restore" subtitle={restoreTarget?.id}>
          <div className="flex flex-col gap-4">
            <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-[13px] text-red-800 dark:text-red-300 flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>Restoring <strong>{restoreTarget?.id}</strong> will overwrite active cluster state. Type the snapshot ID exactly to confirm.</span>
            </div>
            <div>
              <label htmlFor="sys-restore-phrase" className="block text-[12px] font-medium mb-1">Type <span className="font-mono">{restoreTarget?.id}</span> to confirm</label>
              <input id="sys-restore-phrase" value={restorePhrase} onChange={e => setRestorePhrase(e.target.value)} className={`${InputClass} font-mono`} placeholder={restoreTarget?.id} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRestoreTarget(null)} className={SecondaryBtn}>Cancel</button>
              <button
                type="button"
                disabled={restorePhrase !== restoreTarget?.id}
                onClick={() => {
                  const id = restoreTarget?.id;
                  setRestoreTarget(null);
                  toast(`Restore job queued from ${id}`, 'warning');
                }}
                className={`${DangerBtn} disabled:opacity-40`}
              >
                Execute Restore
              </button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // SYS-14 System Configuration
  if (screen === 'SYS-14') {
    return (
      <div className="flex flex-col gap-5">
        {scopeHeader}
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">System Configuration</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Global platform parameters enforced across all isolated enterprise tenants.</p>
        </div>

        <Card className="p-6 flex flex-col gap-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="cfg-max-payload" className="block text-[13px] font-medium mb-1">Max API Payload (MB)</label>
              <input
                id="cfg-max-payload"
                type="number"
                min={1}
                max={500}
                disabled={!isPlatform}
                value={maxPayloadMb}
                onChange={e => setMaxPayloadMb(e.target.value)}
                aria-invalid={!!payloadError}
                className={`${InputClass} font-mono disabled:opacity-50 ${payloadError ? 'border-red-500' : ''}`}
              />
              {payloadError && <p className="text-[12px] text-red-600 dark:text-red-400 mt-1">{payloadError}</p>}
            </div>
            <div>
              <label htmlFor="cfg-session-ttl" className="block text-[13px] font-medium mb-1">Global Session TTL (hrs)</label>
              <input
                id="cfg-session-ttl"
                type="number"
                min={1}
                max={168}
                disabled={!isPlatform}
                value={sessionTtl}
                onChange={e => setSessionTtl(e.target.value)}
                aria-invalid={!!ttlError}
                className={`${InputClass} font-mono disabled:opacity-50 ${ttlError ? 'border-red-500' : ''}`}
              />
              {ttlError && <p className="text-[12px] text-red-600 dark:text-red-400 mt-1">{ttlError}</p>}
            </div>
            <div>
              <label htmlFor="cfg-webhook-retries" className="block text-[13px] font-medium mb-1">Webhook Max Retries</label>
              <input
                id="cfg-webhook-retries"
                type="number"
                min={0}
                max={10}
                disabled={!isPlatform}
                value={webhookRetries}
                onChange={e => setWebhookRetries(e.target.value)}
                aria-invalid={!!retriesError}
                className={`${InputClass} font-mono disabled:opacity-50 ${retriesError ? 'border-red-500' : ''}`}
              />
              {retriesError && <p className="text-[12px] text-red-600 dark:text-red-400 mt-1">{retriesError}</p>}
            </div>
          </div>

          <div className="p-4 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] flex items-center justify-between gap-4">
            <div>
              <div className="text-[13px] font-semibold">Global Maintenance Mode</div>
              <div className="text-[12px] text-[var(--ph-text-muted)]">Temporarily switches non-admin traffic to read-only status.</div>
            </div>
            <button
              type="button"
              disabled={!isPlatform}
              aria-pressed={maintenanceMode}
              aria-label="Toggle maintenance mode"
              onClick={() => setMaintenanceMode(m => !m)}
              className={`w-11 h-6 rounded-full transition-colors relative disabled:opacity-40 ${maintenanceMode ? 'bg-red-600' : 'bg-slate-300 dark:bg-slate-700'}`}
            >
              <span className={`block w-4 h-4 rounded-full bg-white absolute top-1 transition-all ${maintenanceMode ? 'left-6' : 'left-1'}`} />
            </button>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={!isPlatform || !configValid}
              onClick={() => { setSavePhrase(''); setSaveConfigModal(true); }}
              className={`${PrimaryBtn} disabled:opacity-40`}
            >
              <SlidersHorizontal className="w-4 h-4" /> Save Global Configuration
            </button>
          </div>
        </Card>

        <Card className="overflow-x-auto">
          <div className="px-5 py-3.5 border-b border-[var(--ph-border)] text-[14px] font-semibold">Configuration History</div>
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
              <tr><th className="px-5 py-2.5 font-medium">Key</th><th className="px-5 py-2.5 font-medium">Value</th><th className="px-5 py-2.5 font-medium">Updated By</th><th className="px-5 py-2.5 font-medium text-right">Timestamp</th></tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {configHistory.map(h => (
                <tr key={h.id}>
                  <td className="px-5 py-3 font-mono text-[12px]">{h.key}</td>
                  <td className="px-5 py-3 font-mono font-semibold">{h.value}</td>
                  <td className="px-5 py-3">{h.actor}</td>
                  <td className="px-5 py-3 text-right font-mono text-[12px] text-[var(--ph-text-muted)]">{h.time}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Modal open={saveConfigModal} onClose={() => setSaveConfigModal(false)} title="Confirm Global Config Save" subtitle="SYS-14 · PRODUCTION IMPACT">
          <div className="flex flex-col gap-4">
            <p className="text-[13px] text-[var(--ph-text-secondary)]">Changes propagate immediately across this workspace configuration. Type <strong className="font-mono">SAVE</strong> to apply.</p>
            <div>
              <label htmlFor="sys-save-phrase" className="sr-only">Confirmation phrase</label>
              <input id="sys-save-phrase" value={savePhrase} onChange={e => setSavePhrase(e.target.value)} placeholder="Type SAVE" className={`${InputClass} font-mono`} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSaveConfigModal(false)} className={SecondaryBtn}>Cancel</button>
              <button
                type="button"
                disabled={savePhrase !== 'SAVE' || !configValid}
                onClick={() => {
                  const now = formatTimestampNow();
                  const entries: ConfigHistoryEntry[] = [];
                  if (maxPayloadMb !== savedConfig.maxPayloadMb) {
                    entries.push({ id: generateId('cfg'), key: 'api.max_payload_mb', value: maxPayloadMb, actor: displayName, time: now });
                  }
                  if (sessionTtl !== savedConfig.sessionTtl) {
                    entries.push({ id: generateId('cfg'), key: 'security.session_ttl_hours', value: sessionTtl, actor: displayName, time: now });
                  }
                  if (webhookRetries !== savedConfig.webhookRetries) {
                    entries.push({ id: generateId('cfg'), key: 'webhooks.max_retries', value: webhookRetries, actor: displayName, time: now });
                  }
                  if (maintenanceMode !== savedConfig.maintenanceMode) {
                    entries.push({ id: generateId('cfg'), key: 'platform.maintenance_mode', value: String(maintenanceMode), actor: displayName, time: now });
                  }
                  if (entries.length === 0) {
                    entries.push({ id: generateId('cfg'), key: 'platform.config_reverified', value: 'unchanged', actor: displayName, time: now });
                  }
                  updatePlatform(prev => ({
                    ...prev,
                    systemConfig: { maxPayloadMb, sessionTtl, webhookRetries, maintenanceMode },
                    configHistory: [...entries, ...prev.configHistory].slice(0, 50),
                  }));
                  setSaveConfigModal(false);
                  toast(`Saved ${entries.length} configuration ${entries.length === 1 ? 'entry' : 'entries'}`, 'success');
                }}
                className={`${PrimaryBtn} disabled:opacity-40`}
              >
                Apply Changes
              </button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // SYS-02 Tenant Directory (Default)
  return (
    <div className="flex flex-col gap-5">
      {scopeHeader}
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">Tenant Directory</h1>
        <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Multi-tenant workspaces provisioned under {state.orgProfile.legalName}.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {state.workspaces.map(ws => (
          <Card key={ws} className="p-5 flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold text-[15px]"><Server className="w-4 h-4 text-blue-600" /> {ws}</span>
                <StatusLabel status="Active" />
              </div>
              <p className="font-mono text-[12px] text-[var(--ph-text-muted)] mt-2">SOC 2 Isolated Tenant</p>
            </div>
            <button
              type="button"
              onClick={() => {
                updateState(prev => ({ ...prev, workspace: ws }));
                toast(`Switched active workspace to ${ws}`, 'success');
              }}
              className={state.workspace === ws ? SecondaryBtn : PrimaryBtn}
            >
              {state.workspace === ws ? 'Current Workspace' : 'Switch Workspace'}
            </button>
          </Card>
        ))}
      </div>
    </div>
  );
};
