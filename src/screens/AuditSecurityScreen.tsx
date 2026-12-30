import React, { useMemo, useState } from 'react';
import {
  Download,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Search,
  Lock,
  Activity,
  Clock,
  UserCheck,
  Plus,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  KeyRound,
  LogOut,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useApp, exportToCsv } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { ActivityEvent } from '../types';
import {
  Card,
  PrimaryBtn,
  SecondaryBtn,
  StatusLabel,
  Drawer,
  InputClass,
  SelectClass,
  EmptyStateCard,
} from '../components/ui';
import { formatTimestampNow, generateId } from '../lib/utils';

type SecurityTab = 'audit' | 'findings' | 'policies';
type UnifiedAuditSource = 'Workspace' | 'IAM Access' | 'Plugins' | 'Hiring';
type UnifiedOutcome = 'Success' | 'Warning' | 'Blocked' | 'Info';

interface UnifiedAuditEntry {
  id: string;
  title: string;
  detail: string;
  actor: string;
  source: UnifiedAuditSource;
  category: string;
  outcome: UnifiedOutcome;
  timestamp: string;
}

interface SecurityFinding {
  id: string;
  severity: 'High' | 'Medium' | 'Low';
  title: string;
  detail: string;
  actionLabel: string;
  onRemediate: () => void;
}

export const AuditSecurityScreen: React.FC = () => {
  const { state, updateState, navigate, toast } = useApp();
  const { displayName } = useAuth();

  const [tab, setTab] = useState<SecurityTab>('audit');
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'All' | UnifiedAuditSource>('All');
  const [outcomeFilter, setOutcomeFilter] = useState<'All' | UnifiedOutcome>('All');
  const [selectedEvent, setSelectedEvent] = useState<UnifiedAuditEntry | null>(null);

  // Log security event drawer
  const [logOpen, setLogOpen] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDetail, setEventDetail] = useState('');
  const [eventCategory, setEventCategory] = useState<ActivityEvent['category']>('security');

  const logAuditEvent = (title: string, meta: string, category: ActivityEvent['category'] = 'security') => {
    updateState(prev => ({
      ...prev,
      activities: [
        {
          id: generateId('ev'),
          title,
          meta,
          category,
          actor: displayName,
          timestamp: formatTimestampNow(),
        },
        ...prev.activities,
      ],
    }));
  };

  const unifiedEvents = useMemo<UnifiedAuditEntry[]>(() => {
    const workspaceEntries: UnifiedAuditEntry[] = state.activities.map(a => ({
      id: `ws-${a.id}`,
      title: a.title,
      detail: a.meta,
      actor: a.actor,
      source: 'Workspace',
      category: a.category,
      outcome: a.category === 'warning' ? 'Warning' : a.category === 'success' ? 'Success' : 'Info',
      timestamp: a.timestamp,
    }));

    const iamEntries: UnifiedAuditEntry[] = state.users.flatMap(u =>
      u.accessHistory.slice(0, 3).map(ev => ({
        id: `iam-${u.id}-${ev.id}`,
        title: `${ev.event} — ${u.name}`,
        detail: `${ev.detail} (${ev.ipLocation})`,
        actor: u.name,
        source: 'IAM Access' as const,
        category: ev.event,
        outcome:
          ev.outcome === 'Blocked'
            ? ('Blocked' as const)
            : ev.outcome === 'Verified' || ev.outcome === 'Success'
            ? ('Success' as const)
            : ('Info' as const),
        timestamp: ev.timestamp,
      }))
    );

    const pluginEntries: UnifiedAuditEntry[] = state.modules.plugins.pluginAudit.map(p => ({
      id: `plg-${p.id}`,
      title: `${p.plugin}: ${p.action}`,
      detail: `Shared Plugin Manager event (${p.outcome})`,
      actor: p.actor,
      source: 'Plugins',
      category: 'Integration',
      outcome: p.outcome === 'Blocked' ? 'Blocked' : p.outcome === 'Warning' ? 'Warning' : 'Success',
      timestamp: p.time,
    }));

    const hiringEntries: UnifiedAuditEntry[] = state.modules.hiring.activityLogs.slice(0, 12).map(h => ({
      id: `hire-${h.id}`,
      title: h.action,
      detail: h.detail,
      actor: h.actor,
      source: 'Hiring',
      category: h.category,
      outcome: h.category === 'privacy' ? 'Warning' : 'Info',
      timestamp: h.timestamp,
    }));

    return [...workspaceEntries, ...iamEntries, ...pluginEntries, ...hiringEntries];
  }, [state.activities, state.users, state.modules.plugins.pluginAudit, state.modules.hiring.activityLogs]);

  // Live security findings computed from actual workspace state with 1-click remediation
  const findings = useMemo<SecurityFinding[]>(() => {
    const list: SecurityFinding[] = [];

    if (!state.orgProfile.enforceMfa) {
      list.push({
        id: 'pol-mfa',
        severity: 'High',
        title: 'Organization MFA enforcement is disabled',
        detail: 'Administrator and privileged accounts are not required to complete MFA at sign-in.',
        actionLabel: 'Enable MFA Policy',
        onRemediate: () => {
          updateState(prev => ({
            ...prev,
            orgProfile: { ...prev.orgProfile, enforceMfa: true },
          }));
          logAuditEvent('Organization MFA enforcement enabled', `Remediated from Security Findings by ${displayName}`, 'success');
          toast('Organization MFA policy enabled', 'success');
        },
      });
    }

    if (!state.orgProfile.dualControlArchiving) {
      list.push({
        id: 'pol-dual',
        severity: 'Medium',
        title: 'Dual-control archiving disabled',
        detail: 'Single-operator archival actions lack secondary review sign-off.',
        actionLabel: 'Enable Dual Control',
        onRemediate: () => {
          updateState(prev => ({
            ...prev,
            orgProfile: { ...prev.orgProfile, dualControlArchiving: true },
          }));
          logAuditEvent('Dual-control archiving enabled', `Remediated by ${displayName}`, 'success');
          toast('Dual-control archiving enabled', 'success');
        },
      });
    }

    state.users.forEach(u => {
      if (u.status === 'Active' && !u.mfaEnabled) {
        list.push({
          id: `usr-mfa-${u.id}`,
          severity: 'High',
          title: `Active user missing MFA: ${u.name}`,
          detail: `${u.email} (${u.department}) has no active MFA enrollment.`,
          actionLabel: 'Mark MFA Enrolled',
          onRemediate: () => {
            updateState(prev => ({
              ...prev,
              users: prev.users.map(user => (user.id === u.id ? { ...user, mfaEnabled: true } : user)),
            }));
            logAuditEvent(`MFA enabled for ${u.name}`, `Remediated by ${displayName}`, 'success');
            toast(`Enabled MFA for ${u.name}`, 'success');
          },
        });
      }
      if (u.status === 'Suspended' && u.sessions.length > 0) {
        list.push({
          id: `usr-sess-${u.id}`,
          severity: 'High',
          title: `Suspended account holds ${u.sessions.length} active session(s)`,
          detail: `${u.name} (${u.email}) is suspended but still retains live session tokens.`,
          actionLabel: 'Revoke Sessions',
          onRemediate: () => {
            updateState(prev => ({
              ...prev,
              users: prev.users.map(user => (user.id === u.id ? { ...user, sessions: [] } : user)),
            }));
            logAuditEvent(`Revoked all sessions for ${u.name}`, `Suspended account cleanup by ${displayName}`, 'security');
            toast(`Revoked ${u.sessions.length} session(s) for ${u.name}`, 'success');
          },
        });
      }
    });

    const urgentApprovals = state.approvals.filter(a => a.urgent && (a.status === 'Pending' || a.status === 'In review'));
    if (urgentApprovals.length > 0) {
      list.push({
        id: 'app-urgent',
        severity: 'Medium',
        title: `${urgentApprovals.length} urgent approval(s) awaiting decision`,
        detail: urgentApprovals.map(a => `${a.code} (${a.slaRemaining})`).join(', '),
        actionLabel: 'Open Approval Inbox',
        onRemediate: () => navigate('WORK-04'),
      });
    }

    const failingPlugins = state.modules.plugins.plugins.filter(p => p.installed && (p.health === 'Failing' || p.health === 'Degraded'));
    failingPlugins.forEach(p => {
      list.push({
        id: `plg-${p.id}`,
        severity: p.health === 'Failing' ? 'High' : 'Low',
        title: `Plugin health ${p.health}: ${p.name}`,
        detail: `Extension ${p.name} reported ${p.health?.toLowerCase()} execution health.`,
        actionLabel: 'Inspect Plugin',
        onRemediate: () => navigate('PLG-02'),
      });
    });

    return list;
  }, [state.orgProfile, state.users, state.approvals, state.modules.plugins.plugins, displayName, navigate]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return unifiedEvents.filter(ev => {
      const matchSource = sourceFilter === 'All' || ev.source === sourceFilter;
      const matchOutcome = outcomeFilter === 'All' || ev.outcome === outcomeFilter;
      const matchQ =
        !q ||
        ev.title.toLowerCase().includes(q) ||
        ev.detail.toLowerCase().includes(q) ||
        ev.actor.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q);
      return matchSource && matchOutcome && matchQ;
    });
  }, [unifiedEvents, searchQuery, sourceFilter, outcomeFilter]);

  const sourceChartData = useMemo(() => {
    const counts: Record<UnifiedAuditSource, { source: string; success: number; warning: number; blocked: number }> = {
      Workspace: { source: 'Workspace', success: 0, warning: 0, blocked: 0 },
      'IAM Access': { source: 'IAM Access', success: 0, warning: 0, blocked: 0 },
      Plugins: { source: 'Plugins', success: 0, warning: 0, blocked: 0 },
      Hiring: { source: 'Hiring', success: 0, warning: 0, blocked: 0 },
    };
    unifiedEvents.forEach(ev => {
      if (ev.outcome === 'Blocked') counts[ev.source].blocked += 1;
      else if (ev.outcome === 'Warning') counts[ev.source].warning += 1;
      else counts[ev.source].success += 1;
    });
    return Object.values(counts);
  }, [unifiedEvents]);

  const blockedCount = unifiedEvents.filter(e => e.outcome === 'Blocked').length;
  const mfaEnrolledPct =
    state.users.length > 0
      ? Math.round((state.users.filter(u => u.mfaEnabled).length / state.users.length) * 100)
      : 0;

  const handleLogEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventTitle.trim()) return;
    logAuditEvent(
      eventTitle.trim(),
      eventDetail.trim() || `Logged manually via Security Operations by ${displayName}`,
      eventCategory
    );
    setEventTitle('');
    setEventDetail('');
    setLogOpen(false);
    toast('Security event appended to audit trail', 'success');
  };

  const togglePolicy = (field: 'enforceMfa' | 'dualControlArchiving' | 'autoApprovals', label: string) => {
    const nextValue = !state.orgProfile[field];
    updateState(prev => ({
      ...prev,
      orgProfile: { ...prev.orgProfile, [field]: nextValue },
    }));
    logAuditEvent(`${label} ${nextValue ? 'enabled' : 'disabled'}`, `Policy updated by ${displayName}`, nextValue ? 'success' : 'warning');
    toast(`${label} ${nextValue ? 'enabled' : 'disabled'}`, 'success');
  };

  const gridColor = state.darkMode ? '#263B40' : '#DCE6E2';
  const tickColor = state.darkMode ? '#899D98' : '#5F706D';

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[var(--ph-text-primary)]">
            Audit &amp; Security
          </h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Monitor immutable audit logs, remediate live risk findings, and enforce workspace security policies.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportToCsv(
                'adm-con-audit-trail.csv',
                ['Event', 'Source', 'Actor', 'Category', 'Outcome', 'Timestamp', 'Details'],
                filteredEvents.map(e => [e.title, e.source, e.actor, e.category, e.outcome, e.timestamp, e.detail])
              );
              toast(`Exported ${filteredEvents.length} audit events`, 'success');
            }}
            className={SecondaryBtn}
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button type="button" onClick={() => setLogOpen(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> Log Security Event
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
            <span>Audited Events</span>
            <Activity className="w-4 h-4 text-[var(--ph-brand)]" />
          </div>
          <div className="text-[26px] font-semibold tabular-nums mt-1.5">{unifiedEvents.length}</div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">Append-only cross-module feed</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
            <span>Open Risk Findings</span>
            <AlertTriangle className="w-4 h-4 text-[var(--ph-warning)]" />
          </div>
          <div className="text-[26px] font-semibold tabular-nums mt-1.5">{findings.length}</div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">
            {findings.filter(f => f.severity === 'High').length} high severity
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
            <span>Blocked Actions</span>
            <ShieldAlert className="w-4 h-4 text-[var(--ph-error)]" />
          </div>
          <div className="text-[26px] font-semibold tabular-nums mt-1.5">{blockedCount}</div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">Denied access &amp; policy blocks</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
            <span>MFA Coverage</span>
            <UserCheck className="w-4 h-4 text-[var(--ph-success)]" />
          </div>
          <div className="text-[26px] font-semibold tabular-nums mt-1.5">{mfaEnrolledPct}%</div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">
            {state.orgProfile.enforceMfa ? 'Org enforcement ON' : 'Org enforcement OFF'}
          </div>
        </Card>
      </div>

      {/* Sub Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] w-fit">
        {(
          [
            { id: 'audit', label: `Audit Trail (${unifiedEvents.length})` },
            { id: 'findings', label: `Risk & Findings (${findings.length})` },
            { id: 'policies', label: 'Policies & Controls' },
          ] as const
        ).map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
              tab === t.id ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs' : 'text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Audit Trail Tab */}
      {tab === 'audit' && (
        <>
          <Card className="p-6 flex flex-col gap-4">
            <div>
              <h2 className="text-[16px] font-semibold">Events by Source &amp; Outcome</h2>
              <p className="text-[12.5px] text-[var(--ph-text-muted)]">
                Real-time breakdown across workspace, IAM, plugin, and hiring subsystems
              </p>
            </div>
            <div className="h-[200px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sourceChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="source" stroke={tickColor} fontSize={12} />
                  <YAxis stroke={tickColor} fontSize={12} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: 'var(--ph-surface-elevated)', border: '1px solid var(--ph-border)', borderRadius: 10, fontSize: 12 }} />
                  <Bar dataKey="success" name="Verified / Info" stackId="a" fill="#167C78" />
                  <Bar dataKey="warning" name="Warning" stackId="a" fill="#E3AD4F" />
                  <Bar dataKey="blocked" name="Blocked" stackId="a" fill="#C13F45" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Filter by event, actor, category, or detail…"
                className={`${InputClass} pl-9 py-1.5 text-[13px]`}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Filter by source" value={sourceFilter} onChange={e => setSourceFilter(e.target.value as typeof sourceFilter)} className={`${SelectClass} py-1.5 text-[12.5px]`}>
                <option value="All">All Sources</option>
                <option value="Workspace">Workspace</option>
                <option value="IAM Access">IAM Access</option>
                <option value="Plugins">Plugins</option>
                <option value="Hiring">Hiring</option>
              </select>
              <select aria-label="Filter by outcome" value={outcomeFilter} onChange={e => setOutcomeFilter(e.target.value as typeof outcomeFilter)} className={`${SelectClass} py-1.5 text-[12.5px]`}>
                <option value="All">All Outcomes</option>
                <option value="Success">Success</option>
                <option value="Info">Info</option>
                <option value="Warning">Warning</option>
                <option value="Blocked">Blocked</option>
              </select>
            </div>
          </Card>

          {filteredEvents.length === 0 ? (
            <EmptyStateCard
              icon={<Shield className="w-5 h-5" />}
              title="No matching audit events"
              description="Broaden your filters or log a new security review event."
              actionLabel="Reset Filters"
              onAction={() => { setSearchQuery(''); setSourceFilter('All'); setOutcomeFilter('All'); }}
            />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
                  <tr>
                    <th className="px-5 py-3 font-medium">Event</th>
                    <th className="px-5 py-3 font-medium">Source</th>
                    <th className="px-5 py-3 font-medium">Actor</th>
                    <th className="px-5 py-3 font-medium">Outcome</th>
                    <th className="px-5 py-3 font-medium text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ph-border)]">
                  {filteredEvents.map(ev => (
                    <tr key={ev.id} onClick={() => setSelectedEvent(ev)} className="hover:bg-[var(--ph-surface-secondary)]/70 cursor-pointer">
                      <td className="px-5 py-3.5 max-w-md">
                        <div className="font-medium truncate">{ev.title}</div>
                        <div className="text-[12px] text-[var(--ph-text-muted)] truncate mt-0.5">{ev.detail}</div>
                      </td>
                      <td className="px-5 py-3.5 text-[var(--ph-text-secondary)] whitespace-nowrap">{ev.source}</td>
                      <td className="px-5 py-3.5 text-[var(--ph-text-secondary)] whitespace-nowrap">{ev.actor}</td>
                      <td className="px-5 py-3.5">
                        <StatusLabel status={ev.outcome} tone={ev.outcome === 'Success' ? 'success' : ev.outcome === 'Warning' ? 'warning' : ev.outcome === 'Blocked' ? 'danger' : 'info'} />
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-[12px] text-[var(--ph-text-muted)] whitespace-nowrap tabular-nums">{ev.timestamp}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </>
      )}

      {/* Risk & Findings Tab */}
      {tab === 'findings' && (
        <div className="flex flex-col gap-4">
          {findings.length === 0 ? (
            <EmptyStateCard
              icon={<CheckCircle2 className="w-5 h-5 text-[var(--ph-success)]" />}
              title="All checks passing"
              description="No open security posture gaps, unverified active accounts, or failing integrations were detected in your workspace."
            />
          ) : (
            <Card className="divide-y divide-[var(--ph-border)]">
              {findings.map(f => (
                <div key={f.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 max-w-2xl">
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <StatusLabel
                        status={`${f.severity} Risk`}
                        tone={f.severity === 'High' ? 'danger' : f.severity === 'Medium' ? 'warning' : 'info'}
                      />
                      <span className="font-semibold text-[14.5px] text-[var(--ph-text-primary)]">{f.title}</span>
                    </div>
                    <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1">{f.detail}</p>
                  </div>
                  <button type="button" onClick={f.onRemediate} className={SecondaryBtn}>
                    {f.actionLabel === 'Revoke Sessions' ? (
                      <LogOut className="w-4 h-4" />
                    ) : f.actionLabel.includes('MFA') ? (
                      <KeyRound className="w-4 h-4" />
                    ) : (
                      <ArrowRight className="w-4 h-4" />
                    )}
                    {f.actionLabel}
                  </button>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* Policies & Controls Tab */}
      {tab === 'policies' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className="p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[var(--ph-brand)]" />
              <h2 className="text-[16px] font-semibold">Live Enforcement Policies</h2>
            </div>
            <div className="flex flex-col divide-y divide-[var(--ph-border)] text-[13.5px]">
              {(
                [
                  {
                    field: 'enforceMfa' as const,
                    label: 'Enforce MFA Policy',
                    desc: 'Require multi-factor authentication on privileged tenant accounts.',
                  },
                  {
                    field: 'dualControlArchiving' as const,
                    label: 'Dual-Control Archiving',
                    desc: 'Require secondary reviewer confirmation before archiving key records.',
                  },
                  {
                    field: 'autoApprovals' as const,
                    label: 'Automated Approval Chains',
                    desc: 'Route low-risk procurement and access requests through preset SLA chains.',
                  },
                ]
              ).map(pol => {
                const enabled = state.orgProfile[pol.field];
                return (
                  <div key={pol.field} className="py-4 flex items-center justify-between gap-4">
                    <div>
                      <div className="font-medium text-[var(--ph-text-primary)]">{pol.label}</div>
                      <div className="text-[12.5px] text-[var(--ph-text-secondary)] mt-0.5">{pol.desc}</div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={enabled}
                      aria-label={pol.label}
                      onClick={() => togglePolicy(pol.field, pol.label)}
                      className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${
                        enabled ? 'bg-[var(--ph-brand)]' : 'bg-[var(--ph-border-strong)]'
                      }`}
                    >
                      <span className={`block w-4 h-4 rounded-full bg-white absolute top-1 transition-all ${enabled ? 'left-6' : 'left-1'}`} />
                    </button>
                  </div>
                );
              })}

              <div className="py-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="font-medium text-[var(--ph-text-primary)]">Session Timeout Window</div>
                  <div className="text-[12.5px] text-[var(--ph-text-secondary)] mt-0.5">
                    Idle console sessions expire automatically after this duration.
                  </div>
                </div>
                <select
                  aria-label="Session timeout hours"
                  value={state.orgProfile.sessionTimeoutHours}
                  onChange={e => {
                    const hrs = Number(e.target.value);
                    updateState(prev => ({
                      ...prev,
                      orgProfile: { ...prev.orgProfile, sessionTimeoutHours: hrs },
                    }));
                    logAuditEvent(`Session timeout changed to ${hrs}h`, `Updated by ${displayName}`, 'security');
                    toast(`Session timeout set to ${hrs} hours`, 'success');
                  }}
                  className={`${SelectClass} py-1.5 text-[12.5px]`}
                >
                  <option value={1}>1 hour</option>
                  <option value={4}>4 hours</option>
                  <option value={8}>8 hours</option>
                  <option value={24}>24 hours</option>
                  <option value={72}>72 hours</option>
                </select>
              </div>
            </div>
          </Card>

          <Card className="p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--ph-brand)]" />
              <h2 className="text-[16px] font-semibold">Control Readiness Snapshot</h2>
            </div>
            <div className="divide-y divide-[var(--ph-border)] text-[13px]">
              {[
                { control: 'CC6.1 · MFA Enforcement', ok: state.orgProfile.enforceMfa },
                { control: 'CC6.3 · Dual-Control Approvals', ok: state.orgProfile.dualControlArchiving },
                { control: 'CC7.2 · Immutable Audit Logging', ok: true },
                { control: 'CC6.6 · Zero Suspended Active Sessions', ok: !state.users.some(u => u.status === 'Suspended' && u.sessions.length > 0) },
                { control: 'CC8.1 · Plugin Webhook HTTPS Validation', ok: !state.modules.plugins.plugins.some(p => p.installed && p.health === 'Failing') },
              ].map(row => (
                <div key={row.control} className="py-3 flex items-center justify-between gap-2">
                  <span className="font-medium text-[var(--ph-text-primary)]">{row.control}</span>
                  <StatusLabel status={row.ok ? 'Compliant' : 'Attention'} tone={row.ok ? 'success' : 'warning'} />
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* Event Inspector Drawer */}
      <Drawer
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title="Audit Event Inspector"
        subtitle={selectedEvent ? `${selectedEvent.source} · ${selectedEvent.id}` : undefined}
      >
        {selectedEvent && (
          <div className="flex flex-col gap-5 text-[13px]">
            <div className="pb-4 border-b border-[var(--ph-border)]">
              <div className="text-[16px] font-semibold">{selectedEvent.title}</div>
              <p className="text-[var(--ph-text-secondary)] mt-1">{selectedEvent.detail}</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <span className="text-[11.5px] text-[var(--ph-text-muted)] block">Outcome</span>
                <div className="mt-1">
                  <StatusLabel status={selectedEvent.outcome} tone={selectedEvent.outcome === 'Success' ? 'success' : selectedEvent.outcome === 'Warning' ? 'warning' : selectedEvent.outcome === 'Blocked' ? 'danger' : 'info'} />
                </div>
              </div>
              <div>
                <span className="text-[11.5px] text-[var(--ph-text-muted)] block">Timestamp</span>
                <span className="font-mono text-[12.5px] mt-1 inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[var(--ph-text-muted)]" /> {selectedEvent.timestamp}
                </span>
              </div>
              <div>
                <span className="text-[11.5px] text-[var(--ph-text-muted)] block">Actor</span>
                <span className="font-medium mt-1 block">{selectedEvent.actor}</span>
              </div>
              <div>
                <span className="text-[11.5px] text-[var(--ph-text-muted)] block">Category</span>
                <span className="font-medium mt-1 block capitalize">{selectedEvent.category}</span>
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Log Security Event Drawer */}
      <Drawer open={logOpen} onClose={() => setLogOpen(false)} title="Log Security Event" subtitle="Append-Only Audit Trail">
        <form onSubmit={handleLogEvent} className="flex flex-col gap-4 text-[13px]">
          <div>
            <label htmlFor="sec-ev-title" className="block font-medium mb-1">Event Title *</label>
            <input id="sec-ev-title" required value={eventTitle} onChange={e => setEventTitle(e.target.value)} placeholder="Quarterly access review signed off" className={InputClass} />
          </div>
          <div>
            <label htmlFor="sec-ev-cat" className="block font-medium mb-1">Category</label>
            <select id="sec-ev-cat" value={eventCategory} onChange={e => setEventCategory(e.target.value as ActivityEvent['category'])} className={`${SelectClass} w-full py-2`}>
              <option value="security">Security</option>
              <option value="success">Success</option>
              <option value="warning">Warning</option>
              <option value="info">Info</option>
              <option value="workflow">Workflow</option>
            </select>
          </div>
          <div>
            <label htmlFor="sec-ev-detail" className="block font-medium mb-1">Details / Evidence Reference</label>
            <textarea id="sec-ev-detail" rows={4} value={eventDetail} onChange={e => setEventDetail(e.target.value)} placeholder="Reviewed privileged roles and revoked inactive accounts." className={InputClass} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--ph-border)]">
            <button type="button" onClick={() => setLogOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}>Append Event</button>
          </div>
        </form>
      </Drawer>
    </div>
  );
};
