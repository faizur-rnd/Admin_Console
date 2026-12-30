import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Download,
  LifeBuoy,
  MessageSquare,
  Send,
  Trash2,
  List,
  Columns3,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Activity,
  BookOpen,
} from 'lucide-react';
import { useApp, exportToCsv } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import {
  Card,
  PrimaryBtn,
  SecondaryBtn,
  DangerBtn,
  StatusLabel,
  Drawer,
  Modal,
  InputClass,
  SelectClass,
  EmptyStateCard,
} from '../components/ui';
import { formatIsoDateNow, formatTimestampNow, generateId } from '../lib/utils';

type HelpTab = 'tickets' | 'incidents' | 'playbooks';
type TicketStatus = 'Open' | 'In Progress' | 'Waiting' | 'Resolved';
type TicketPriority = 'Low' | 'Standard' | 'High' | 'Urgent';

interface TicketComment {
  id: string;
  author: string;
  time: string;
  text: string;
  internal?: boolean;
}

interface SupportTicket {
  id: string;
  code: string;
  subject: string;
  category: string;
  priority: TicketPriority;
  status: TicketStatus;
  assignee: string;
  requester: string;
  slaTarget: string;
  updatedAt: string;
  description: string;
  comments: TicketComment[];
}

interface ServiceIncident {
  id: string;
  title: string;
  module: string;
  severity: 'Minor' | 'Major' | 'Critical';
  status: 'Investigating' | 'Identified' | 'Monitoring' | 'Resolved';
  updatedAt: string;
  summary: string;
}

interface TeamPlaybook {
  id: string;
  title: string;
  category: string;
  owner: string;
  updatedAt: string;
  body: string;
}

const TICKET_STATUSES: TicketStatus[] = ['Open', 'In Progress', 'Waiting', 'Resolved'];

const INITIAL_TICKETS: SupportTicket[] = [
  {
    id: 'tkt-1042',
    code: 'SUP-1042',
    subject: 'Provision EU-Frankfurt staging workspace',
    category: 'Workspaces',
    priority: 'High',
    status: 'In Progress',
    assignee: 'Elena Vance',
    requester: 'Claire Dubois',
    slaTarget: '4h remaining',
    updatedAt: 'Dec 28, 2026',
    description: 'Need an isolated staging tenant with EU data residency for quarterly SOC 2 access reviews.',
    comments: [
      { id: 'c1', author: 'Elena Vance', time: '2h ago', text: 'Validating EU region capacity and preparing tenant ID template.' },
    ],
  },
  {
    id: 'tkt-1041',
    code: 'SUP-1041',
    subject: 'Review dual-control archiving permissions for HR Admin',
    category: 'IAM & Access',
    priority: 'Standard',
    status: 'Waiting',
    assignee: 'Marcus Chen',
    requester: 'Priya Nair',
    slaTarget: '1d remaining',
    updatedAt: 'Dec 27, 2026',
    description: 'Confirm whether hr_admin role should have archive approval rights on closed requisitions.',
    comments: [
      { id: 'c2', author: 'Marcus Chen', time: 'Yesterday', text: 'Waiting on Legal & Risk sign-off before updating role matrix.', internal: true },
    ],
  },
  {
    id: 'tkt-1040',
    code: 'SUP-1040',
    subject: 'NetSuite webhook retry timeout investigation',
    category: 'Plugins',
    priority: 'Urgent',
    status: 'Open',
    assignee: 'Kenji Sato',
    requester: 'Sarah Lin',
    slaTarget: '1h remaining',
    updatedAt: 'Dec 29, 2026',
    description: 'Two automated sync events timed out during peak reconciliation window.',
    comments: [],
  },
  {
    id: 'tkt-1039',
    code: 'SUP-1039',
    subject: 'Export formula-safe audit CSV for external auditor',
    category: 'Security',
    priority: 'Low',
    status: 'Resolved',
    assignee: 'Claire Dubois',
    requester: 'David Park',
    slaTarget: 'Met',
    updatedAt: 'Dec 24, 2026',
    description: 'Delivered Q4 audit trail CSV with escaped cells.',
    comments: [],
  },
];

const INITIAL_INCIDENTS: ServiceIncident[] = [
  {
    id: 'inc-1',
    title: 'ERP Webhook Sync Latency',
    module: 'Plugins & Integrations',
    severity: 'Minor',
    status: 'Monitoring',
    updatedAt: 'Dec 29, 2026',
    summary: 'Outbound webhook retries spiked briefly; queue depth returning to nominal levels.',
  },
];

const INITIAL_PLAYBOOKS: TeamPlaybook[] = [
  {
    id: 'pb-1',
    title: 'Escalating Urgent Security Tickets',
    category: 'Security',
    owner: 'Claire Dubois',
    updatedAt: 'Dec 26, 2026',
    body: '1. Verify reporter identity in IAM Users.\n2. Open Audit & Security → Risk & Findings to inspect live anomalies.\n3. Revoke active sessions if compromise is suspected and append a Security Event.',
  },
  {
    id: 'pb-2',
    title: 'Plugin Webhook Failure Recovery',
    category: 'Plugins',
    owner: 'Kenji Sato',
    updatedAt: 'Dec 21, 2026',
    body: '1. Confirm endpoint uses valid HTTPS with no private IP targets.\n2. Check Plugin Manager → Activity for dead-letter payloads.\n3. Re-enable after upstream service recovers.',
  },
];

export const HelpScreen: React.FC = () => {
  const { state, updateState, toast } = useApp();
  const { displayName } = useAuth();

  const storeKey = `admcon:${state.orgProfile.tenantId}:support_v2`;

  const [tickets, setTickets] = useState<SupportTicket[]>(() => {
    try {
      const raw = localStorage.getItem(`${storeKey}:tickets`);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return INITIAL_TICKETS;
  });

  const [incidents, setIncidents] = useState<ServiceIncident[]>(() => {
    try {
      const raw = localStorage.getItem(`${storeKey}:incidents`);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return INITIAL_INCIDENTS;
  });

  const [playbooks, setPlaybooks] = useState<TeamPlaybook[]>(() => {
    try {
      const raw = localStorage.getItem(`${storeKey}:playbooks`);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return INITIAL_PLAYBOOKS;
  });

  useEffect(() => {
    try { localStorage.setItem(`${storeKey}:tickets`, JSON.stringify(tickets)); } catch { /* ignore */ }
  }, [tickets, storeKey]);
  useEffect(() => {
    try { localStorage.setItem(`${storeKey}:incidents`, JSON.stringify(incidents)); } catch { /* ignore */ }
  }, [incidents, storeKey]);
  useEffect(() => {
    try { localStorage.setItem(`${storeKey}:playbooks`, JSON.stringify(playbooks)); } catch { /* ignore */ }
  }, [playbooks, storeKey]);

  const [tab, setTab] = useState<HelpTab>('tickets');
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'All' | TicketPriority>('All');

  // Ticket drawers
  const [createOpen, setCreateOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newCategory, setNewCategory] = useState('IAM & Access');
  const [newPriority, setNewPriority] = useState<TicketPriority>('Standard');
  const [newAssignee, setNewAssignee] = useState(state.users[0]?.name || displayName);
  const [newDesc, setNewDesc] = useState('');

  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyInternal, setReplyInternal] = useState(false);
  const [deleteTicketId, setDeleteTicketId] = useState<string | null>(null);

  // Incident drawer
  const [incOpen, setIncOpen] = useState(false);
  const [incTitle, setIncTitle] = useState('');
  const [incModule, setIncModule] = useState('Workflows & Tasks');
  const [incSeverity, setIncSeverity] = useState<ServiceIncident['severity']>('Minor');
  const [incSummary, setIncSummary] = useState('');

  // Playbook drawer
  const [pbOpen, setPbOpen] = useState(false);
  const [pbTitle, setPbTitle] = useState('');
  const [pbCategory, setPbCategory] = useState('Operations');
  const [pbBody, setPbBody] = useState('');

  const selectedTicket = useMemo(
    () => tickets.find(t => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter(t => {
      const matchPrio = priorityFilter === 'All' || t.priority === priorityFilter;
      const matchQ =
        !q ||
        t.code.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.assignee.toLowerCase().includes(q);
      return matchPrio && matchQ;
    });
  }, [tickets, searchQuery, priorityFilter]);

  const assigneeOptions = useMemo(() => {
    const names = new Set<string>([displayName, ...state.users.map(u => u.name)]);
    return Array.from(names);
  }, [displayName, state.users]);

  const logSupportAudit = (title: string, meta: string) => {
    updateState(prev => ({
      ...prev,
      activities: [
        { id: generateId('ev'), title, meta, category: 'info', actor: displayName, timestamp: formatTimestampNow() },
        ...prev.activities,
      ],
    }));
  };

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubject.trim() || !newDesc.trim()) return;
    const t: SupportTicket = {
      id: generateId('tkt'),
      code: `SUP-${1043 + tickets.length}`,
      subject: newSubject.trim(),
      category: newCategory,
      priority: newPriority,
      status: 'Open',
      assignee: newAssignee,
      requester: displayName,
      slaTarget: newPriority === 'Urgent' ? '2h remaining' : newPriority === 'High' ? '6h remaining' : '2d remaining',
      updatedAt: formatIsoDateNow(),
      description: newDesc.trim(),
      comments: [],
    };
    setTickets(prev => [t, ...prev]);
    logSupportAudit(`Support ticket opened: ${t.code}`, `${t.subject} · ${t.priority}`);
    setNewSubject('');
    setNewDesc('');
    setCreateOpen(false);
    setSelectedTicketId(t.id);
    toast(`Ticket ${t.code} created`, 'success');
  };

  const updateTicket = (id: string, patch: Partial<SupportTicket>) => {
    setTickets(prev =>
      prev.map(t => (t.id === id ? { ...t, ...patch, updatedAt: formatIsoDateNow(), slaTarget: patch.status === 'Resolved' ? 'Met' : t.slaTarget } : t))
    );
  };

  const handleReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    const comment: TicketComment = {
      id: generateId('cm'),
      author: displayName,
      time: formatTimestampNow(),
      text: replyText.trim(),
      internal: replyInternal,
    };
    updateTicket(selectedTicket.id, { comments: [...selectedTicket.comments, comment] });
    setReplyText('');
    toast(replyInternal ? 'Internal note added' : 'Reply posted', 'success');
  };

  const handleDeleteTicket = (id: string) => {
    const target = tickets.find(t => t.id === id);
    setTickets(prev => prev.filter(t => t.id !== id));
    setDeleteTicketId(null);
    if (selectedTicketId === id) setSelectedTicketId(null);
    if (target) toast(`Deleted ${target.code}`, 'info');
  };

  const handleCreateIncident = (e: React.FormEvent) => {
    e.preventDefault();
    if (!incTitle.trim()) return;
    const inc: ServiceIncident = {
      id: generateId('inc'),
      title: incTitle.trim(),
      module: incModule,
      severity: incSeverity,
      status: 'Investigating',
      updatedAt: formatIsoDateNow(),
      summary: incSummary.trim() || 'Team investigating reported service impact.',
    };
    setIncidents(prev => [inc, ...prev]);
    setIncTitle('');
    setIncSummary('');
    setIncOpen(false);
    toast('Incident notice posted', 'success');
  };

  const handleCreatePlaybook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pbTitle.trim() || !pbBody.trim()) return;
    setPlaybooks(prev => [
      { id: generateId('pb'), title: pbTitle.trim(), category: pbCategory, owner: displayName, updatedAt: formatIsoDateNow(), body: pbBody.trim() },
      ...prev,
    ]);
    setPbTitle('');
    setPbBody('');
    setPbOpen(false);
    toast('Team playbook saved', 'success');
  };

  const openCount = tickets.filter(t => t.status === 'Open').length;
  const activeIncidents = incidents.filter(i => i.status !== 'Resolved').length;

  const priorityTone = (p: TicketPriority) =>
    p === 'Urgent' ? 'danger' : p === 'High' ? 'warning' : p === 'Standard' ? 'info' : 'neutral';

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[var(--ph-text-primary)]">
            Support Service Desk
          </h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Triage support tickets, track SLA progress, post incident status updates, and manage team playbooks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportToCsv(
                'adm-con-support-tickets.csv',
                ['Ticket', 'Subject', 'Category', 'Priority', 'Status', 'Assignee', 'Updated'],
                tickets.map(t => [t.code, t.subject, t.category, t.priority, t.status, t.assignee, t.updatedAt])
              );
              toast('Support queue exported (CSV)', 'success');
            }}
            className={SecondaryBtn}
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button type="button" onClick={() => setCreateOpen(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> New Ticket
          </button>
        </div>
      </div>

      {/* Operational KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
            <span>Open Queue</span>
            <LifeBuoy className="w-4 h-4 text-[var(--ph-brand)]" />
          </div>
          <div className="text-[26px] font-semibold tabular-nums mt-1.5">{openCount}</div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">
            {tickets.filter(t => t.priority === 'Urgent' && t.status !== 'Resolved').length} urgent pending
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
            <span>In Progress</span>
            <Activity className="w-4 h-4 text-[var(--ph-info)]" />
          </div>
          <div className="text-[26px] font-semibold tabular-nums mt-1.5">
            {tickets.filter(t => t.status === 'In Progress').length}
          </div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">Actively assigned</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
            <span>Resolved Tickets</span>
            <CheckCircle2 className="w-4 h-4 text-[var(--ph-success)]" />
          </div>
          <div className="text-[26px] font-semibold tabular-nums mt-1.5">
            {tickets.filter(t => t.status === 'Resolved').length}
          </div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">SLA compliant</div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
            <span>Active Incidents</span>
            <AlertTriangle className="w-4 h-4 text-[var(--ph-warning)]" />
          </div>
          <div className="text-[26px] font-semibold tabular-nums mt-1.5">{activeIncidents}</div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">
            {activeIncidents === 0 ? 'All modules operational' : 'Under active monitoring'}
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] w-fit">
        {(
          [
            { id: 'tickets', label: `Ticket Queue (${tickets.length})` },
            { id: 'incidents', label: `Incidents (${activeIncidents})` },
            { id: 'playbooks', label: `Playbooks (${playbooks.length})` },
          ] as const
        ).map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
              tab === t.id ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs' : 'text-[var(--ph-text-secondary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Ticket Queue Tab */}
      {tab === 'tickets' && (
        <div className="flex flex-col gap-4">
          <Card className="p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search tickets, assignees, or categories…"
                className={`${InputClass} pl-9 py-1.5 text-[13px]`}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select aria-label="Filter by priority" value={priorityFilter} onChange={e => setPriorityFilter(e.target.value as typeof priorityFilter)} className={`${SelectClass} py-1.5 text-[12.5px]`}>
                <option value="All">All Priorities</option>
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Standard">Standard</option>
                <option value="Low">Low</option>
              </select>
              <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
                <button type="button" onClick={() => setViewMode('board')} aria-label="Board view" className={`p-1.5 rounded-md ${viewMode === 'board' ? 'bg-[var(--ph-surface)] text-[var(--ph-brand)] shadow-xs' : 'text-[var(--ph-text-muted)]'}`}>
                  <Columns3 className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setViewMode('list')} aria-label="List view" className={`p-1.5 rounded-md ${viewMode === 'list' ? 'bg-[var(--ph-surface)] text-[var(--ph-brand)] shadow-xs' : 'text-[var(--ph-text-muted)]'}`}>
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          </Card>

          {viewMode === 'board' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
              {TICKET_STATUSES.map(status => {
                const items = filteredTickets.filter(t => t.status === status);
                return (
                  <div key={status} className="bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] rounded-xl p-3 flex flex-col gap-3 min-h-[260px]">
                    <div className="flex items-center justify-between px-1">
                      <span className="text-[12.5px] font-semibold text-[var(--ph-text-primary)]">{status}</span>
                      <span className="font-mono text-[11px] text-[var(--ph-text-muted)] tabular-nums">{items.length}</span>
                    </div>
                    {items.length === 0 ? (
                      <div className="text-[12px] text-[var(--ph-text-muted)] text-center py-8">No tickets</div>
                    ) : (
                      items.map(t => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTicketId(t.id)}
                          className="text-left bg-[var(--ph-surface)] border border-[var(--ph-border)] hover:border-[var(--ph-brand)] rounded-lg p-3.5 flex flex-col gap-2 transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] text-[var(--ph-text-muted)]">{t.code}</span>
                            <StatusLabel status={t.priority} tone={priorityTone(t.priority)} />
                          </div>
                          <div className="text-[13px] font-semibold text-[var(--ph-text-primary)] leading-snug">{t.subject}</div>
                          <div className="text-[11.5px] text-[var(--ph-text-muted)] flex items-center justify-between pt-1.5 border-t border-[var(--ph-border)]">
                            <span className="truncate">{t.assignee}</span>
                            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
                              <MessageSquare className="w-3 h-3" /> {t.comments.length}
                            </span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
                  <tr>
                    <th className="px-4 py-3 font-medium">Ticket</th>
                    <th className="px-4 py-3 font-medium">Subject</th>
                    <th className="px-4 py-3 font-medium">Assignee</th>
                    <th className="px-4 py-3 font-medium">Priority</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 font-medium text-right">SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ph-border)]">
                  {filteredTickets.map(t => (
                    <tr key={t.id} onClick={() => setSelectedTicketId(t.id)} className="hover:bg-[var(--ph-surface-secondary)]/70 cursor-pointer">
                      <td className="px-4 py-3 font-mono font-medium whitespace-nowrap">{t.code}</td>
                      <td className="px-4 py-3 font-medium">{t.subject}</td>
                      <td className="px-4 py-3 text-[var(--ph-text-secondary)] whitespace-nowrap">{t.assignee}</td>
                      <td className="px-4 py-3"><StatusLabel status={t.priority} tone={priorityTone(t.priority)} /></td>
                      <td className="px-4 py-3">
                        <StatusLabel status={t.status} tone={t.status === 'Resolved' ? 'success' : t.status === 'In Progress' ? 'info' : 'warning'} />
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[12px] text-[var(--ph-text-muted)] tabular-nums whitespace-nowrap">{t.slaTarget}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {/* Incidents Tab */}
      {tab === 'incidents' && (
        <div className="flex flex-col gap-4">
          <div className="flex justify-end">
            <button type="button" onClick={() => setIncOpen(true)} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> Post Incident
            </button>
          </div>
          {incidents.length === 0 ? (
            <EmptyStateCard icon={<CheckCircle2 className="w-5 h-5" />} title="All systems operational" description="No active incidents have been posted." />
          ) : (
            <Card className="divide-y divide-[var(--ph-border)]">
              {incidents.map(inc => (
                <div key={inc.id} className="p-5 flex flex-wrap items-start justify-between gap-4">
                  <div className="max-w-2xl">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusLabel status={inc.severity} tone={inc.severity === 'Critical' ? 'danger' : inc.severity === 'Major' ? 'warning' : 'info'} />
                      <span className="font-semibold text-[15px]">{inc.title}</span>
                      <span className="text-[12px] text-[var(--ph-text-muted)]">· {inc.module}</span>
                    </div>
                    <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1">{inc.summary}</p>
                    <div className="text-[11.5px] text-[var(--ph-text-muted)] mt-1.5">Updated {inc.updatedAt}</div>
                  </div>
                  <select
                    aria-label={`Incident status for ${inc.title}`}
                    value={inc.status}
                    onChange={e => {
                      const next = e.target.value as ServiceIncident['status'];
                      setIncidents(prev => prev.map(x => (x.id === inc.id ? { ...x, status: next, updatedAt: formatIsoDateNow() } : x)));
                      toast(`Incident marked ${next}`, 'success');
                    }}
                    className={`${SelectClass} py-1.5 text-[12.5px]`}
                  >
                    <option value="Investigating">Investigating</option>
                    <option value="Identified">Identified</option>
                    <option value="Monitoring">Monitoring</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* Playbooks Tab */}
      {tab === 'playbooks' && (
        <div className="flex flex-col gap-4">
          <div className="flex justify-end">
            <button type="button" onClick={() => setPbOpen(true)} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> Add Playbook
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {playbooks.map(pb => (
              <Card key={pb.id} className="p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-[15px] font-semibold">
                      <BookOpen className="w-4 h-4 text-[var(--ph-brand)]" />
                      {pb.title}
                    </div>
                    <div className="text-[11.5px] text-[var(--ph-text-muted)] mt-0.5">
                      {pb.category} · {pb.owner} · {pb.updatedAt}
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete playbook ${pb.title}`}
                    onClick={() => {
                      setPlaybooks(prev => prev.filter(x => x.id !== pb.id));
                      toast('Playbook removed', 'info');
                    }}
                    className="p-1 text-[var(--ph-text-muted)] hover:text-[var(--ph-error)]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-[13px] text-[var(--ph-text-secondary)] leading-relaxed bg-[var(--ph-surface-secondary)] p-3.5 rounded-lg border border-[var(--ph-border)]">
                  {pb.body}
                </pre>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Ticket Detail & Conversation Drawer */}
      <Drawer
        open={Boolean(selectedTicket)}
        onClose={() => setSelectedTicketId(null)}
        title={selectedTicket ? `${selectedTicket.code} · ${selectedTicket.subject}` : 'Ticket'}
        subtitle={selectedTicket ? `Requested by ${selectedTicket.requester} · SLA: ${selectedTicket.slaTarget}` : undefined}
      >
        {selectedTicket && (
          <div className="flex flex-col gap-5 text-[13px]">
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="tk-status" className="block text-[11px] text-[var(--ph-text-muted)] mb-1">Status</label>
                <select id="tk-status" value={selectedTicket.status} onChange={e => updateTicket(selectedTicket.id, { status: e.target.value as TicketStatus })} className={`${SelectClass} w-full py-1.5 text-[12px]`}>
                  {TICKET_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="tk-prio" className="block text-[11px] text-[var(--ph-text-muted)] mb-1">Priority</label>
                <select id="tk-prio" value={selectedTicket.priority} onChange={e => updateTicket(selectedTicket.id, { priority: e.target.value as TicketPriority })} className={`${SelectClass} w-full py-1.5 text-[12px]`}>
                  <option value="Low">Low</option>
                  <option value="Standard">Standard</option>
                  <option value="High">High</option>
                  <option value="Urgent">Urgent</option>
                </select>
              </div>
              <div>
                <label htmlFor="tk-assign" className="block text-[11px] text-[var(--ph-text-muted)] mb-1">Assignee</label>
                <select id="tk-assign" value={selectedTicket.assignee} onChange={e => updateTicket(selectedTicket.id, { assignee: e.target.value })} className={`${SelectClass} w-full py-1.5 text-[12px]`}>
                  {assigneeOptions.map(n => <option key={n} value={n}>{n}</option>)}
                </select>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-[var(--ph-text-primary)] leading-relaxed">
              {selectedTicket.description}
            </div>

            <div className="flex flex-col gap-2.5">
              <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--ph-text-muted)] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Conversation Thread ({selectedTicket.comments.length})
              </div>
              {selectedTicket.comments.length === 0 ? (
                <div className="text-[12.5px] text-[var(--ph-text-muted)] py-3">No replies yet.</div>
              ) : (
                selectedTicket.comments.map(c => (
                  <div
                    key={c.id}
                    className={`p-3 rounded-lg border text-[12.5px] ${
                      c.internal
                        ? 'bg-[var(--ph-warning-bg)] border-[var(--ph-warning)]/30'
                        : 'bg-[var(--ph-surface)] border-[var(--ph-border)]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11.5px] text-[var(--ph-text-muted)] mb-1">
                      <span className="font-semibold text-[var(--ph-text-primary)]">
                        {c.author} {c.internal ? '· Internal Note' : ''}
                      </span>
                      <span>{c.time}</span>
                    </div>
                    <p className="leading-relaxed">{c.text}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleReply} className="flex flex-col gap-2 pt-3 border-t border-[var(--ph-border)]">
              <textarea rows={3} value={replyText} onChange={e => setReplyText(e.target.value)} placeholder="Write a response or internal handoff note…" className={InputClass} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-[12.5px] text-[var(--ph-text-secondary)] cursor-pointer">
                  <input type="checkbox" checked={replyInternal} onChange={e => setReplyInternal(e.target.checked)} className="rounded accent-[var(--ph-brand)]" />
                  Internal note only
                </label>
                <button type="submit" className={PrimaryBtn}><Send className="w-4 h-4" /> Post</button>
              </div>
            </form>

            <div className="flex justify-between items-center pt-3 border-t border-[var(--ph-border)]">
              <button type="button" onClick={() => setDeleteTicketId(selectedTicket.id)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ph-error)] hover:underline">
                <Trash2 className="w-4 h-4" /> Delete ticket
              </button>
              <button type="button" onClick={() => setSelectedTicketId(null)} className={SecondaryBtn}>Close</button>
            </div>
          </div>
        )}
      </Drawer>

      {/* New Ticket Drawer */}
      <Drawer open={createOpen} onClose={() => setCreateOpen(false)} title="Create Support Ticket" subtitle="Service Desk">
        <form onSubmit={handleCreateTicket} className="flex flex-col gap-4 text-[13px]">
          <div>
            <label htmlFor="nt-subj" className="block font-medium mb-1">Subject *</label>
            <input id="nt-subj" required value={newSubject} onChange={e => setNewSubject(e.target.value)} placeholder="Brief summary of the request" className={InputClass} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="nt-cat" className="block font-medium mb-1">Category</label>
              <select id="nt-cat" value={newCategory} onChange={e => setNewCategory(e.target.value)} className={`${SelectClass} w-full py-2`}>
                <option>IAM &amp; Access</option>
                <option>Workspaces</option>
                <option>Workflows</option>
                <option>Plugins</option>
                <option>Billing</option>
                <option>Security</option>
              </select>
            </div>
            <div>
              <label htmlFor="nt-prio" className="block font-medium mb-1">Priority</label>
              <select id="nt-prio" value={newPriority} onChange={e => setNewPriority(e.target.value as TicketPriority)} className={`${SelectClass} w-full py-2`}>
                <option value="Low">Low</option>
                <option value="Standard">Standard</option>
                <option value="High">High</option>
                <option value="Urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="nt-assign" className="block font-medium mb-1">Assign To</label>
            <select id="nt-assign" value={newAssignee} onChange={e => setNewAssignee(e.target.value)} className={`${SelectClass} w-full py-2`}>
              {assigneeOptions.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="nt-desc" className="block font-medium mb-1">Description *</label>
            <textarea id="nt-desc" rows={4} required value={newDesc} onChange={e => setNewDesc(e.target.value)} className={InputClass} />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--ph-border)]">
            <button type="button" onClick={() => setCreateOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}>Create Ticket</button>
          </div>
        </form>
      </Drawer>

      {/* New Incident Modal */}
      <Modal open={incOpen} onClose={() => setIncOpen(false)} title="Post Incident Notice" maxWidth="max-w-md">
        <form onSubmit={handleCreateIncident} className="flex flex-col gap-3.5 text-[13px]">
          <input required value={incTitle} onChange={e => setIncTitle(e.target.value)} placeholder="Incident title" className={InputClass} />
          <div className="grid grid-cols-2 gap-3">
            <select value={incModule} onChange={e => setIncModule(e.target.value)} className={`${SelectClass} py-2`}>
              <option>Workflows &amp; Tasks</option>
              <option>Plugins &amp; Integrations</option>
              <option>Hiring</option>
              <option>IAM &amp; Access</option>
              <option>Billing</option>
            </select>
            <select value={incSeverity} onChange={e => setIncSeverity(e.target.value as ServiceIncident['severity'])} className={`${SelectClass} py-2`}>
              <option value="Minor">Minor</option>
              <option value="Major">Major</option>
              <option value="Critical">Critical</option>
            </select>
          </div>
          <textarea rows={3} value={incSummary} onChange={e => setIncSummary(e.target.value)} placeholder="Summary of impact and mitigation steps" className={InputClass} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setIncOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}>Post Incident</button>
          </div>
        </form>
      </Modal>

      {/* New Playbook Modal */}
      <Modal open={pbOpen} onClose={() => setPbOpen(false)} title="Add Team Playbook" maxWidth="max-w-md">
        <form onSubmit={handleCreatePlaybook} className="flex flex-col gap-3.5 text-[13px]">
          <input required value={pbTitle} onChange={e => setPbTitle(e.target.value)} placeholder="Playbook title" className={InputClass} />
          <select value={pbCategory} onChange={e => setPbCategory(e.target.value)} className={`${SelectClass} py-2`}>
            <option>Operations</option>
            <option>Security</option>
            <option>Plugins</option>
            <option>IAM &amp; Access</option>
          </select>
          <textarea required rows={5} value={pbBody} onChange={e => setPbBody(e.target.value)} placeholder="Step-by-step response checklist…" className={InputClass} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPbOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}>Save Playbook</button>
          </div>
        </form>
      </Modal>

      {/* Delete Ticket Confirm */}
      <Modal open={Boolean(deleteTicketId)} onClose={() => setDeleteTicketId(null)} title="Delete Ticket?" maxWidth="max-w-sm">
        <p className="text-[13px] text-[var(--ph-text-secondary)] mb-5">Removes this ticket and its conversation history from the support queue.</p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteTicketId(null)} className={SecondaryBtn}>Cancel</button>
          <button type="button" onClick={() => deleteTicketId && handleDeleteTicket(deleteTicketId)} className={DangerBtn}>Delete</button>
        </div>
      </Modal>
    </div>
  );
};
