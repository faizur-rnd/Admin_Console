import React, { useState, useMemo } from 'react';
import {
  Plus,
  Check,
  X,
  AlertTriangle,
  Clock,
  GitBranch,
  FileText,
  Calendar as CalendarIcon,
  LayoutGrid,
  Table2,
  List,
  GanttChart,
  Search,
  RotateCcw,
  UserPlus,
  Send,
  ChevronLeft,
  ChevronRight,
  Zap,
  ShieldCheck,
  Database,
  CheckCircle2,
  Download,
  History,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { TaskItem, WorkflowDef } from '../types';
import { copyToClipboard, downloadTextFile, formatTimestampNow, generateId } from '../lib/utils';
import { hydrateWorkflow, inferNodeType } from '../lib/workflowEngine';
import { WorkflowBuilder } from '../components/WorkflowBuilder';
import {
  Card,
  PrimaryBtn,
  SecondaryBtn,
  DangerBtn,
  StatusLabel,
  Avatar,
  SubNavBar,
  Drawer,
  Modal,
  InputClass,
  SelectClass,
} from '../components/ui';

function parseDueDateIndex(due: string): number {
  const normalized = due.trim().toLowerCase();
  const base = Date.UTC(2026, 11, 27); // Dec 27, 2026
  const end = Date.UTC(2027, 0, 8); // Jan 08, 2027
  const span = end - base;
  if (normalized === 'today') return (Date.UTC(2026, 11, 29) - base) / span;
  const m = normalized.match(/^(dec|jan)\s+(\d{1,2})/);
  if (!m) return 0.5;
  const month = m[1] === 'dec' ? 11 : 0;
  const year = m[1] === 'dec' ? 2026 : 2027;
  const day = Math.min(31, Math.max(1, Number(m[2])));
  const ts = Date.UTC(year, month, day);
  return Math.max(0.05, Math.min(0.95, (ts - base) / span));
}

function formatTaskDue(due: string): string {
  const trimmed = due.trim();
  if (/20\d{2}/.test(trimmed) || trimmed.toLowerCase() === 'today') return trimmed;
  if (/^jan/i.test(trimmed)) return `${trimmed}, 2027`;
  if (/^dec/i.test(trimmed)) return `${trimmed}, 2026`;
  return trimmed;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const WorkflowsScreen: React.FC = () => {
  const {
    state,
    screen,
    navigate,
    updateState,
    selectedWorkflowId,
    setSelectedWorkflowId,
    selectedApprovalId,
    setSelectedApprovalId,
    selectedTaskId,
    setSelectedTaskId,
    approveItem,
    rejectItem,
    toast,
  } = useApp();
  const { displayName } = useAuth();

  const wfSlice = state.modules.workflows;
  const workflows = wfSlice.workflows;
  const nodes = wfSlice.workflowNodes;
  const tasks = wfSlice.tasks;
  const runs = wfSlice.automationRuns;

  const updateWfSlice = (updater: (prev: typeof wfSlice) => typeof wfSlice) => {
    updateState(prev => ({
      ...prev,
      modules: {
        ...prev.modules,
        workflows: updater(prev.modules.workflows),
      },
    }));
  };

  // Approvals state
  const [approvalFilter, setApprovalFilter] = useState<'All' | 'Pending' | 'In review' | 'Approved' | 'Rejected'>('Pending');
  const [decisionModal, setDecisionModal] = useState<{ open: boolean; action: 'approve' | 'reject' }>({ open: false, action: 'approve' });
  const [decisionNote, setDecisionNote] = useState('');

  // Tasks & Board state
  const [taskViewMode, setTaskViewMode] = useState<'kanban' | 'table'>('kanban');
  const [boardTab, setBoardTab] = useState<'kanban' | 'table' | 'list' | 'timeline'>('kanban');
  const [taskSearch, setTaskSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('All Priorities');
  const [createTaskOpen, setCreateTaskOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskItem['priority']>('High');
  const [newTaskAssignee, setNewTaskAssignee] = useState('Marcus Chen');
  const [newTaskDue, setNewTaskDue] = useState('Jan 08');

  // Create workflow modal
  const [createWfOpen, setCreateWfOpen] = useState(false);
  const [newWfName, setNewWfName] = useState('');
  const [newWfTrigger, setNewWfTrigger] = useState('Webhook · API Event');

  // Automation history state
  const [selectedRunId, setSelectedRunId] = useState<string>(runs[1]?.id || runs[0]?.id || 'RUN-99411');

  // Calendar state
  const [calYear, setCalYear] = useState<number>(2026);
  const [calMonth, setCalMonth] = useState<number>(11); // December 2026
  const [selectedDay, setSelectedDay] = useState<number>(29);

  const navItems = [
    { id: 'WORK-01', label: 'Workflows', active: screen === 'WORK-01' || screen === 'WORK-03', onClick: () => navigate('WORK-01') },
    { id: 'WORK-02', label: 'Builder', active: screen === 'WORK-02', onClick: () => navigate('WORK-02') },
    { id: 'WORK-04', label: `Approvals (${state.approvals.filter(a => a.status === 'Pending' || a.status === 'In review').length})`, active: screen === 'WORK-04' || screen === 'WORK-05', onClick: () => navigate('WORK-04') },
    { id: 'WORK-06', label: 'Tasks', active: screen === 'WORK-06' || screen === 'WORK-07' || screen === 'WORK-08', onClick: () => navigate('WORK-06') },
    { id: 'WORK-06B', label: 'Ops Board', active: screen === 'WORK-06B', onClick: () => navigate('WORK-06B') },
    { id: 'WORK-09', label: 'Calendar', active: screen === 'WORK-09', onClick: () => navigate('WORK-09') },
    { id: 'WORK-10', label: 'Run History', active: screen === 'WORK-10', onClick: () => navigate('WORK-10') },
  ];

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    return tasks.filter(t => {
      const matchQ = !q || t.title.toLowerCase().includes(q) || t.code.toLowerCase().includes(q) || t.assignee.toLowerCase().includes(q);
      const matchP = priorityFilter === 'All Priorities' || t.priority === priorityFilter;
      return matchQ && matchP;
    });
  }, [tasks, taskSearch, priorityFilter]);

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    const initials = newTaskAssignee.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();
    const created: TaskItem = {
      id: generateId('tsk'),
      code: generateId('TASK').toUpperCase().slice(0, 10),
      title: newTaskTitle.trim(),
      status: 'Backlog',
      priority: newTaskPriority,
      assignee: newTaskAssignee,
      initials,
      due: newTaskDue || 'Jan 12',
      workflowRef: 'Manual Ops Task',
      description: 'Created from ADM CON workspace task manager.',
      comments: [],
    };
    updateWfSlice(prev => ({ ...prev, tasks: [created, ...prev.tasks] }));
    setNewTaskTitle('');
    setCreateTaskOpen(false);
    if (screen === 'WORK-08') navigate('WORK-06');
    toast(`Created ${created.code}`, 'success');
  };

  const handleRetryRun = (runId: string) => {
    updateWfSlice(prev => ({
      ...prev,
      automationRuns: prev.automationRuns.map(r =>
        r.id === runId ? { ...r, status: 'Completed', duration: '3.1s', errorMessage: undefined } : r
      ),
    }));
    toast(`Retried ${runId} — succeeded`, 'success');
  };

  const selectedApproval = state.approvals.find(a => a.id === selectedApprovalId) || state.approvals[0];
  const activeTask = tasks.find(t => t.id === selectedTaskId) || tasks[0];

  // WORK-02 Commercial Workflow Builder
  if (screen === 'WORK-02') {
    return (
      <WorkflowBuilder
        navItems={navItems}
        workflows={workflows}
        legacyNodes={nodes}
        selectedWorkflowId={selectedWorkflowId}
        onSelectWorkflow={id => {
          setSelectedWorkflowId(id);
          navigate('WORK-02', { workflowId: id });
        }}
        onSaveWorkflow={(updated, alsoSyncLegacy) => {
          updateWfSlice(prev => ({
            ...prev,
            workflows: prev.workflows.map(w => (w.id === updated.id ? updated : w)),
            workflowNodes: alsoSyncLegacy ?? prev.workflowNodes,
          }));
        }}
        onCreateWorkflow={created => {
          updateWfSlice(prev => ({
            ...prev,
            workflows: [created, ...prev.workflows],
          }));
          setSelectedWorkflowId(created.id);
          navigate('WORK-02', { workflowId: created.id });
        }}
        onLogRun={run => {
          updateWfSlice(prev => ({
            ...prev,
            automationRuns: [run, ...prev.automationRuns],
          }));
        }}
        onOpenRunHistory={() => navigate('WORK-10')}
        onToast={toast}
        currentUserName={displayName}
      />
    );
  }

  // WORK-03 Workflow Detail
  if (screen === 'WORK-03') {
    const wf = workflows.find(w => w.id === selectedWorkflowId) || workflows[0];
    const hydrated = hydrateWorkflow(wf, wf.id === workflows[0]?.id ? nodes : undefined);
    const wfFailedRuns = runs.filter(r => r.workflow === wf.name && r.status === 'Failed');
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Workflow details and execution diagnostics" />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <button type="button" onClick={() => navigate('WORK-01')} className="text-[12px] font-medium text-[var(--ph-brand)] hover:underline mb-1">
              ← Back to Workflows
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[24px] font-semibold tracking-tight">{wf.name}</h1>
              <StatusLabel status={wf.status} />
            </div>
            <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1">
              {wf.trigger} · {hydrated.version} · Owner: {wf.owner} · Last run {wf.lastRun}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedWorkflowId(wf.id);
                navigate('WORK-02', { workflowId: wf.id });
              }}
              className={SecondaryBtn}
            >
              <GitBranch className="w-4 h-4" /> Edit in Builder
            </button>
            <button
              type="button"
              disabled={wfFailedRuns.length === 0}
              onClick={() => {
                updateWfSlice(prev => ({
                  ...prev,
                  automationRuns: prev.automationRuns.map(r =>
                    r.status === 'Failed' && r.workflow === wf.name
                      ? { ...r, status: 'Completed', errorMessage: undefined }
                      : r
                  ),
                }));
                toast(`Queued retry for failed "${wf.name}" runs`, 'success');
              }}
              className={PrimaryBtn}
            >
              <RotateCcw className="w-4 h-4" /> Retry Failed Runs
            </button>
          </div>
        </div>

        {wfFailedRuns.length > 0 && (
          <div className="p-4 rounded-xl bg-[var(--ph-error-bg)] border border-[var(--ph-error)]/30 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[var(--ph-error)] shrink-0 mt-0.5" />
              <div>
                <div className="text-[14px] font-semibold text-[var(--ph-error)]">
                  {wfFailedRuns.length} failed execution{wfFailedRuns.length > 1 ? 's' : ''} detected
                </div>
                <div className="text-[13px] text-[var(--ph-error)]/90 mt-0.5">
                  {wfFailedRuns[0].errorMessage || 'Upstream execution error occurred. Idempotent retry is safe.'}
                </div>
              </div>
            </div>
            <button type="button" onClick={() => navigate('WORK-10')} className={SecondaryBtn}>
              Inspect Run Trace
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-5">
            <div className="text-[12px] text-[var(--ph-text-muted)]">Executions (30d)</div>
            <div className="text-[28px] font-semibold tabular-nums mt-1">{wf.runs30d}</div>
            <div className="text-[12px] text-[var(--ph-text-secondary)] mt-0.5">{wf.trigger}</div>
          </Card>
          <Card className="p-5">
            <div className="text-[12px] text-[var(--ph-text-muted)]">Success Rate</div>
            <div className="text-[28px] font-semibold tabular-nums mt-1">{wf.successRate}</div>
            <div className="text-[12px] text-[var(--ph-text-secondary)] mt-0.5">Target SLA: 99.0%</div>
          </Card>
          <Card className="p-5">
            <div className="text-[12px] text-[var(--ph-text-muted)]">Pipeline Structure</div>
            <div className="text-[28px] font-semibold tabular-nums mt-1">{hydrated.nodes.length} nodes</div>
            <div className="text-[12px] text-[var(--ph-text-secondary)] mt-0.5">{hydrated.edges.length} connections · {hydrated.version}</div>
          </Card>
        </div>

        <Card className="p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[15px] font-semibold">Pipeline Stage Preview</h2>
            <button
              type="button"
              onClick={() => {
                setSelectedWorkflowId(wf.id);
                navigate('WORK-02', { workflowId: wf.id });
              }}
              className="text-[12px] font-medium text-[var(--ph-brand)] hover:underline"
            >
              Open interactive canvas →
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {hydrated.nodes.map((node, idx) => {
              const nt = inferNodeType(node);
              const Icon =
                nt === 'sync' ? Database : nt === 'approval' ? ShieldCheck : nt === 'condition' ? GitBranch : nt === 'trigger' ? Zap : CheckCircle2;
              const disabled = node.enabled === false;
              return (
                <div
                  key={node.id}
                  className="p-4 rounded-xl border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)]/50"
                >
                  <div className="flex items-center justify-between mb-2">
                    <Icon className="w-4 h-4 text-[var(--ph-brand)]" />
                    <StatusLabel
                      status={disabled ? 'Paused' : wfFailedRuns.length > 0 && nt === 'action' ? 'Attention' : 'Nominal'}
                      tone={disabled ? 'neutral' : wfFailedRuns.length > 0 && nt === 'action' ? 'warning' : 'success'}
                    />
                  </div>
                  <div className="text-[13px] font-semibold">
                    {String(idx + 1).padStart(2, '0')} · {node.title}
                  </div>
                  <div className="text-[12px] text-[var(--ph-text-secondary)] mt-0.5 truncate">{node.subtitle}</div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    );
  }

  // WORK-04 & WORK-05 Split Approval Inbox & Request Detail
  if (screen === 'WORK-04' || screen === 'WORK-05') {
    const queue = state.approvals.filter(a => approvalFilter === 'All' || a.status === approvalFilter);
    const activeItem = selectedApproval || queue[0];
    const isActionable = activeItem && (activeItem.status === 'Pending' || activeItem.status === 'In review');

    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Review pending approvals and record decisions" />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Approval Inbox</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Review dual-control requests, inspect evidence packages, and record decisions.</p>
          </div>
          <select
            value={approvalFilter}
            onChange={e => setApprovalFilter(e.target.value as typeof approvalFilter)}
            className={SelectClass}
          >
            <option value="All">All Statuses</option>
            <option value="Pending">Pending</option>
            <option value="In review">In review</option>
            <option value="Approved">Approved</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-4 items-start">
          {/* Left Queue */}
          <Card className="divide-y divide-[var(--ph-border)] max-h-[640px] overflow-y-auto">
            {queue.length === 0 ? (
              <div className="p-8 text-center text-[13px] text-[var(--ph-text-muted)]">No requests match this filter.</div>
            ) : (
              queue.map(item => {
                const active = activeItem?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedApprovalId(item.id)}
                    className={`w-full text-left p-4 transition-colors ${
                      active ? 'bg-blue-50/70 dark:bg-blue-950/40' : 'hover:bg-[var(--ph-surface-secondary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-mono text-[11px] font-medium text-blue-600 dark:text-blue-400">{item.code}</span>
                      <StatusLabel status={item.status} />
                    </div>
                    <div className="text-[14px] font-semibold text-[var(--ph-text-primary)] leading-snug">{item.title}</div>
                    <div className="text-[12px] text-[var(--ph-text-muted)] mt-1 flex items-center justify-between">
                      <span>{item.requester} · {item.department}</span>
                      <span className="font-mono tabular-nums">{item.amount ?? item.slaRemaining}</span>
                    </div>
                  </button>
                );
              })
            )}
          </Card>

          {/* Right Detail */}
          {activeItem ? (
            <Card className="p-6 flex flex-col gap-6">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--ph-border)] pb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-[12px] text-blue-600 dark:text-blue-400">{activeItem.code}</span>
                    <StatusLabel status={activeItem.status} />
                    {activeItem.urgent && <StatusLabel status="Urgent SLA" tone="danger" />}
                  </div>
                  <h2 className="text-[20px] font-semibold">{activeItem.title}</h2>
                  <p className="text-[13px] text-[var(--ph-text-muted)] mt-0.5">
                    Submitted by {activeItem.requester} ({activeItem.department}) · {activeItem.date}
                  </p>
                </div>
                {isActionable && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => { setDecisionNote(''); setDecisionModal({ open: true, action: 'reject' }); }}
                      className={DangerBtn}
                    >
                      <X className="w-4 h-4" /> Reject
                    </button>
                    <button
                      type="button"
                      onClick={() => { setDecisionNote(''); setDecisionModal({ open: true, action: 'approve' }); }}
                      className={PrimaryBtn}
                    >
                      <Check className="w-4 h-4" /> Approve
                    </button>
                  </div>
                )}
              </div>

              {/* 3-Stage Stepper */}
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--ph-text-muted)] mb-3">Approval Stages</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { label: '1. Department Lead', actor: 'Marcus Chen', state: 'Completed' },
                    { label: '2. Security & Finance', actor: 'Elena Vance', state: activeItem.status === 'Approved' ? 'Completed' : activeItem.status === 'Rejected' ? 'Blocked' : 'Current' },
                    { label: '3. Audit Archive', actor: 'Automation Engine', state: activeItem.status === 'Approved' ? 'Completed' : 'Waiting' },
                  ].map(st => (
                    <div key={st.label} className={`p-3 rounded-lg border ${st.state === 'Current' ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30' : 'border-[var(--ph-border)]'}`}>
                      <div className="text-[12px] font-semibold">{st.label}</div>
                      <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">{st.actor}</div>
                      <div className="mt-2">
                        <StatusLabel
                          status={st.state}
                          tone={st.state === 'Completed' ? 'success' : st.state === 'Current' ? 'info' : st.state === 'Blocked' ? 'danger' : 'neutral'}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Request Details */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-[13px]">
                <div><div className="text-[11px] uppercase text-[var(--ph-text-muted)]">Department</div><div className="font-medium mt-0.5">{activeItem.department}</div></div>
                <div><div className="text-[11px] uppercase text-[var(--ph-text-muted)]">Value / Scope</div><div className="font-medium tabular-nums mt-0.5">{activeItem.amount ?? 'Policy Gate'}</div></div>
                <div><div className="text-[11px] uppercase text-[var(--ph-text-muted)]">SLA Timer</div><div className="font-mono text-[12px] mt-0.5">{activeItem.slaRemaining}</div></div>
                <div><div className="text-[11px] uppercase text-[var(--ph-text-muted)]">Classification</div><div className="font-medium mt-0.5">Confidential</div></div>
              </div>

              {/* Supporting Docs */}
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--ph-text-muted)] mb-2">Supporting Documents</div>
                <div className="flex flex-wrap gap-2">
                  {['Vendor_Risk_Summary_Q4.pdf', 'Budget_Impact_CC4210.xlsx'].map(doc => (
                    <button
                      key={doc}
                      type="button"
                      onClick={() => {
                        downloadTextFile(
                          `${doc}.txt`,
                          `Approval Package Attachment: ${doc}\nRequest: ${activeItem.code} — ${activeItem.title}\nRequester: ${activeItem.requester}\nDepartment: ${activeItem.department}\nStatus: ${activeItem.status}\n`
                        );
                        toast(`Downloaded ${doc} summary`, 'success');
                      }}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-[var(--ph-border)] hover:bg-[var(--ph-surface-secondary)] text-[12.5px] font-medium"
                    >
                      <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      {doc}
                      <Download className="w-3.5 h-3.5 text-[var(--ph-text-muted)]" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Approval History */}
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[var(--ph-text-muted)] mb-2">Approval History</div>
                <div className="flex flex-col gap-2 text-[13px]">
                  {(activeItem.status === 'Approved' || activeItem.status === 'Rejected') && (
                    <div className="p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span>
                          <strong>{activeItem.decidedBy || displayName}</strong> marked request{' '}
                          <strong>{activeItem.status}</strong>
                        </span>
                        <StatusLabel status={activeItem.status} />
                      </div>
                      {activeItem.decisionNote && (
                        <p className="text-[12.5px] text-[var(--ph-text-secondary)]">
                          Audit note: {activeItem.decisionNote}
                        </p>
                      )}
                    </div>
                  )}
                  <div className="flex items-center justify-between py-2 border-b border-[var(--ph-border)]">
                    <span><strong>Marcus Chen</strong> endorsed Stage 1 review</span>
                    <span className="text-[12px] text-[var(--ph-text-muted)] font-mono">{activeItem.date}</span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span><strong>Automation Engine</strong> verified SOC 2 checklist attachments</span>
                    <span className="text-[12px] text-[var(--ph-text-muted)] font-mono">Automated</span>
                  </div>
                </div>
              </div>
            </Card>
          ) : null}
        </div>

        {/* Approve / Reject Modal with Audit Comment */}
        <Modal
          open={decisionModal.open}
          onClose={() => setDecisionModal({ ...decisionModal, open: false })}
          title={decisionModal.action === 'approve' ? `Approve ${activeItem?.code}` : `Reject ${activeItem?.code}`}
          subtitle="DUAL-CONTROL AUDIT RECORD"
        >
          <div className="flex flex-col gap-4">
            <p className="text-[13px] text-[var(--ph-text-secondary)]">
              {decisionModal.action === 'approve'
                ? 'Your approval will be immutably logged and advance this request to Audit Archive.'
                : 'Provide a concise rationale so the requester can remediate and resubmit.'}
            </p>
            <div>
              <label htmlFor="wf-decision-note" className="block text-[13px] font-medium mb-1">Decision Comment (Audit Note)</label>
              <textarea
                id="wf-decision-note"
                rows={3}
                value={decisionNote}
                onChange={e => setDecisionNote(e.target.value)}
                placeholder={decisionModal.action === 'approve' ? 'Verified against Q4 budget envelope...' : 'Missing updated vendor SOC 2 bridge letter...'}
                className={InputClass}
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDecisionModal({ ...decisionModal, open: false })} className={SecondaryBtn}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (activeItem) {
                    const note = decisionNote.trim() || undefined;
                    if (decisionModal.action === 'approve') approveItem(activeItem.id, note);
                    else rejectItem(activeItem.id, note);
                  }
                  setDecisionModal({ ...decisionModal, open: false });
                  setDecisionNote('');
                }}
                className={decisionModal.action === 'approve' ? PrimaryBtn : DangerBtn}
              >
                Confirm {decisionModal.action === 'approve' ? 'Approval' : 'Rejection'}
              </button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // WORK-06B Project Task Board
  if (screen === 'WORK-06B') {
    const cols: TaskItem['status'][] = ['Backlog', 'In Progress', 'In Review', 'Completed'];
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Track operational work items across stages" />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Meridian Operations Board</h1>
            <p className="text-[13px] text-[var(--ph-text-muted)] mt-0.5">Cross-functional governance tasks across Finance, Procurement, and Legal.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex -space-x-2">
              {['EV', 'MC', 'SL', 'KS'].map(i => (
                <span key={i} className="ring-2 ring-white dark:ring-[#0B1120] rounded-full">
                  <Avatar initials={i} size="sm" variant={i === 'EV' ? 'navy' : 'blue'} />
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={async () => {
                const ok = await copyToClipboard(`${window.location.origin}${window.location.pathname}#/WORK-06B`);
                toast(ok ? 'Board invite link copied to clipboard' : 'Could not copy link', ok ? 'info' : 'danger');
              }}
              className={SecondaryBtn}
            >
              <UserPlus className="w-4 h-4" /> Invite
            </button>
            <button type="button" onClick={() => setCreateTaskOpen(true)} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> New Task
            </button>
          </div>
        </div>

        <Card className="p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--ph-surface-secondary)]">
            {[
              { id: 'kanban', label: 'Kanban', icon: LayoutGrid },
              { id: 'table', label: 'Table', icon: Table2 },
              { id: 'list', label: 'List', icon: List },
              { id: 'timeline', label: 'Timeline', icon: GanttChart },
            ].map(tab => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBoardTab(tab.id as typeof boardTab)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap ${
                    boardTab === tab.id ? 'bg-white dark:bg-[#0F172A] text-[var(--ph-text-primary)] shadow-xs' : 'text-[var(--ph-text-secondary)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" /> {tab.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={taskSearch} onChange={e => setTaskSearch(e.target.value)} placeholder="Search board..." className={`${InputClass} pl-8 py-1.5 text-[13px] w-48`} />
            </div>
            <select value={priorityFilter} onChange={e => setPriorityFilter(e.target.value)} className={SelectClass}>
              <option>All Priorities</option>
              <option>Critical</option>
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </select>
          </div>
        </Card>

        {boardTab === 'kanban' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {cols.map(col => {
              const items = filteredTasks.filter(t => t.status === col);
              return (
                <div key={col} className="rounded-xl bg-[var(--ph-surface-secondary)]/80 border border-[var(--ph-border)] p-3 flex flex-col gap-3">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-[13px] font-semibold">{col}</span>
                    <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-white text-[var(--ph-text-secondary)] tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  {items.map(t => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => { setSelectedTaskId(t.id); navigate('WORK-07'); }}
                      className="text-left p-3.5 rounded-lg bg-white dark:bg-[#0F172A] border border-[var(--ph-border)] hover:border-blue-400 transition-colors flex flex-col gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] text-[var(--ph-text-muted)]">{t.code}</span>
                        <StatusLabel
                          status={t.priority}
                          tone={t.priority === 'Critical' ? 'danger' : t.priority === 'High' ? 'warning' : t.priority === 'Medium' ? 'info' : 'neutral'}
                        />
                      </div>
                      <div className="text-[13px] font-medium leading-snug">{t.title}</div>
                      <div className="flex items-center justify-between pt-1">
                        <div className="flex items-center gap-1.5">
                          <Avatar initials={t.initials} size="sm" />
                          <span className="text-[11px] text-[var(--ph-text-muted)]">{t.assignee.split(' ')[0]}</span>
                        </div>
                        <span className="font-mono text-[11px] text-[var(--ph-text-muted)]">{t.due}</span>
                      </div>
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        {boardTab === 'table' && (
          <Card className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">Task</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Assignee</th>
                  <th className="px-4 py-3 font-medium text-right">Due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {filteredTasks.map(t => (
                  <tr
                    key={t.id}
                    tabIndex={0}
                    onClick={() => { setSelectedTaskId(t.id); navigate('WORK-07', { taskId: t.id }); }}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTaskId(t.id);
                        navigate('WORK-07', { taskId: t.id });
                      }
                    }}
                    className="cursor-pointer hover:bg-[var(--ph-surface-secondary)] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                  >
                    <td className="px-4 py-3"><div className="font-medium">{t.title}</div><div className="font-mono text-[11px] text-[var(--ph-text-muted)]">{t.code} · {t.workflowRef}</div></td>
                    <td className="px-4 py-3"><StatusLabel status={t.status} tone="info" /></td>
                    <td className="px-4 py-3"><StatusLabel status={t.priority} tone={t.priority === 'Critical' ? 'danger' : t.priority === 'High' ? 'warning' : 'neutral'} /></td>
                    <td className="px-4 py-3">{t.assignee}</td>
                    <td className="px-4 py-3 text-right font-mono text-[12px]">{t.due}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {boardTab === 'list' && (
          <Card className="divide-y divide-[var(--ph-border)]">
            {filteredTasks.map(t => (
              <div key={t.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar initials={t.initials} size="sm" />
                  <div>
                    <div className="text-[14px] font-medium">{t.title}</div>
                    <div className="text-[12px] text-[var(--ph-text-muted)]">{t.code} · {t.workflowRef}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <StatusLabel status={t.priority} tone={t.priority === 'Critical' ? 'danger' : t.priority === 'High' ? 'warning' : 'neutral'} />
                  <span className="font-mono text-[12px] text-[var(--ph-text-muted)]">{t.due}</span>
                  <button type="button" onClick={() => { setSelectedTaskId(t.id); navigate('WORK-07', { taskId: t.id }); }} className={SecondaryBtn}>Open</button>
                </div>
              </div>
            ))}
          </Card>
        )}

        {boardTab === 'timeline' && (
          <Card className="p-5 flex flex-col gap-3">
            <div className="grid grid-cols-[200px_1fr] text-[11px] font-mono text-[var(--ph-text-muted)] pb-2 border-b border-[var(--ph-border)]">
              <span>Task Item</span>
              <div className="grid grid-cols-5">
                <span>Dec 27</span><span>Dec 29</span><span>Dec 31</span><span>Jan 04</span><span>Jan 08</span>
              </div>
            </div>
            {filteredTasks.map(t => {
              const dueRatio = parseDueDateIndex(t.due);
              const widthPct = Math.max(16, Math.min(34, 24));
              const leftPct = Math.max(0, Math.min(100 - widthPct, dueRatio * 100 - widthPct * 0.7));
              return (
                <div key={t.id} className="grid grid-cols-[200px_1fr] items-center gap-2 text-[12.5px]">
                  <span className="truncate font-medium">{t.code} · {t.assignee.split(' ')[0]}</span>
                  <div className="h-7 rounded-md bg-[var(--ph-surface-secondary)] relative overflow-hidden">
                    <div
                      title={`Due ${formatTaskDue(t.due)}`}
                      className={`absolute top-1 bottom-1 rounded ${t.priority === 'Critical' ? 'bg-red-500' : t.priority === 'High' ? 'bg-amber-500' : 'bg-blue-600'}`}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </Card>
        )}

        <Drawer open={createTaskOpen} onClose={() => setCreateTaskOpen(false)} title="Create Task" subtitle="WORK-08">
          <form onSubmit={handleCreateTask} className="flex flex-col gap-4">
            <div><label htmlFor="board-task-title" className="block text-[13px] font-medium mb-1">Task Title *</label><input id="board-task-title" required value={newTaskTitle} onChange={e => setNewTaskTitle(e.target.value)} placeholder="e.g., Audit EMEA renewal contracts" className={InputClass} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label htmlFor="board-task-prio" className="block text-[13px] font-medium mb-1">Priority</label><select id="board-task-prio" value={newTaskPriority} onChange={e => setNewTaskPriority(e.target.value as TaskItem['priority'])} className={`${SelectClass} w-full`}><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select></div>
              <div><label htmlFor="board-task-due" className="block text-[13px] font-medium mb-1">Due Date</label><input id="board-task-due" value={newTaskDue} onChange={e => setNewTaskDue(e.target.value)} className={InputClass} /></div>
            </div>
            <div><label htmlFor="board-task-assignee" className="block text-[13px] font-medium mb-1">Assignee</label><select id="board-task-assignee" value={newTaskAssignee} onChange={e => setNewTaskAssignee(e.target.value)} className={`${SelectClass} w-full`}>{state.users.map(u => <option key={u.id}>{u.name}</option>)}</select></div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateTaskOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Create Task</button>
            </div>
          </form>
        </Drawer>
      </div>
    );
  }

  // WORK-07 Task Detail
  if (screen === 'WORK-07') {
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint={activeTask.code} />

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_320px] gap-5 items-start">
          <Card className="p-6 flex flex-col gap-5">
            <div>
              <button type="button" onClick={() => navigate('WORK-06')} className="text-[12px] font-medium text-blue-600 dark:text-blue-400 hover:underline mb-2">
                ← Back to Tasks
              </button>
              <div className="flex items-center gap-2 mb-1">
                <span className="font-mono text-[12px] text-[var(--ph-text-muted)]">{activeTask.code}</span>
                <StatusLabel status={activeTask.priority} tone={activeTask.priority === 'Critical' ? 'danger' : activeTask.priority === 'High' ? 'warning' : 'info'} />
              </div>
              <h1 className="text-[22px] font-semibold">{activeTask.title}</h1>
              <p className="text-[14px] text-[var(--ph-text-secondary)] mt-2">{activeTask.description}</p>
            </div>

            <div className="border-t border-[var(--ph-border)] pt-5">
              <h2 className="text-[14px] font-semibold mb-3">Comments ({activeTask.comments.length})</h2>
              <div className="flex flex-col gap-3 mb-4">
                {activeTask.comments.length === 0 ? (
                  <p className="text-[13px] text-[var(--ph-text-muted)]">No comments yet. Add an operational update below.</p>
                ) : (
                  activeTask.comments.map(c => (
                    <div key={c.id} className="p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
                      <div className="flex items-center justify-between text-[12px] mb-1">
                        <span className="font-semibold">{c.author}</span>
                        <span className="text-[var(--ph-text-muted)] font-mono">{c.time}</span>
                      </div>
                      <p className="text-[13px] text-[var(--ph-text-secondary)]">{c.text}</p>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={e => {
                  e.preventDefault();
                  if (!commentDraft.trim()) return;
                  updateWfSlice(prev => ({
                    ...prev,
                    tasks: prev.tasks.map(t =>
                      t.id === activeTask.id
                        ? {
                            ...t,
                            comments: [
                              ...t.comments,
                              { id: generateId('c'), author: displayName, time: formatTimestampNow(), text: commentDraft.trim() },
                            ],
                          }
                        : t
                    ),
                  }));
                  setCommentDraft('');
                  toast('Comment posted', 'success');
                }}
                className="flex gap-2"
              >
                <input value={commentDraft} onChange={e => setCommentDraft(e.target.value)} placeholder="Write a comment or @mention..." className={InputClass} />
                <button type="submit" className={PrimaryBtn}><Send className="w-4 h-4" /> Post</button>
              </form>
            </div>
          </Card>

          <Card className="p-5 flex flex-col gap-4">
            <h2 className="text-[14px] font-semibold border-b border-[var(--ph-border)] pb-2">Properties</h2>
            <div>
              <label htmlFor="wf-task-status" className="block text-[12px] font-medium text-[var(--ph-text-muted)] mb-1">Status</label>
              <select
                id="wf-task-status"
                value={activeTask.status}
                onChange={e => {
                  const next = e.target.value as TaskItem['status'];
                  updateWfSlice(prev => ({
                    ...prev,
                    tasks: prev.tasks.map(t => (t.id === activeTask.id ? { ...t, status: next } : t)),
                  }));
                  toast(`Status moved to ${next}`, 'success');
                }}
                className={`${SelectClass} w-full`}
              >
                <option>Backlog</option><option>In Progress</option><option>In Review</option><option>Completed</option>
              </select>
            </div>
            <div>
              <label htmlFor="wf-task-assignee" className="block text-[12px] font-medium text-[var(--ph-text-muted)] mb-1">Assignee</label>
              <select
                id="wf-task-assignee"
                value={activeTask.assignee}
                onChange={e => {
                  const next = e.target.value;
                  const initials = next.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase();
                  updateWfSlice(prev => ({
                    ...prev,
                    tasks: prev.tasks.map(t => (t.id === activeTask.id ? { ...t, assignee: next, initials } : t)),
                  }));
                  toast(`Reassigned to ${next}`, 'info');
                }}
                className={`${SelectClass} w-full`}
              >
                {state.users.map(u => <option key={u.id}>{u.name}</option>)}
              </select>
            </div>
            <div>
              <div className="text-[12px] font-medium text-[var(--ph-text-muted)] mb-1">Linked Workflow</div>
              <div className="font-mono text-[12px] text-blue-600 dark:text-blue-400">{activeTask.workflowRef}</div>
            </div>
            <div>
              <div className="text-[12px] font-medium text-[var(--ph-text-muted)] mb-1">Due Date</div>
              <div className="font-mono text-[13px]">{formatTaskDue(activeTask.due)}</div>
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // WORK-06 & WORK-08 Tasks Listing
  if (screen === 'WORK-06' || screen === 'WORK-08') {
    const cols: TaskItem['status'][] = ['Backlog', 'In Progress', 'In Review', 'Completed'];
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Manage and assign operational tasks" />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Task Listing</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Track operational action items generated from workflows and audits.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--ph-surface-secondary)]">
              <button type="button" onClick={() => setTaskViewMode('kanban')} className={`px-3 py-1 rounded-md text-[12px] font-medium ${taskViewMode === 'kanban' ? 'bg-white dark:bg-[#0F172A] shadow-xs' : 'text-[var(--ph-text-muted)]'}`}>Kanban</button>
              <button type="button" onClick={() => setTaskViewMode('table')} className={`px-3 py-1 rounded-md text-[12px] font-medium ${taskViewMode === 'table' ? 'bg-white dark:bg-[#0F172A] shadow-xs' : 'text-[var(--ph-text-muted)]'}`}>Table</button>
            </div>
            <button type="button" onClick={() => setCreateTaskOpen(true)} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> Create Task
            </button>
          </div>
        </div>

        {taskViewMode === 'kanban' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {cols.map(col => (
              <div key={col} className="rounded-xl bg-[var(--ph-surface-secondary)]/80 border border-[var(--ph-border)] p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between px-1 text-[13px] font-semibold">
                  <span>{col}</span>
                  <span className="font-mono text-[11px] text-[var(--ph-text-muted)]">{tasks.filter(t => t.status === col).length}</span>
                </div>
                {tasks.filter(t => t.status === col).map(t => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => { setSelectedTaskId(t.id); navigate('WORK-07'); }}
                    className="text-left p-3.5 rounded-lg bg-white dark:bg-[#0F172A] border border-[var(--ph-border)] hover:border-blue-400 transition-colors"
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-mono text-[11px] text-[var(--ph-text-muted)]">{t.code}</span>
                      <StatusLabel status={t.priority} tone={t.priority === 'Critical' ? 'danger' : t.priority === 'High' ? 'warning' : 'neutral'} />
                    </div>
                    <div className="text-[13px] font-medium leading-snug">{t.title}</div>
                    <div className="text-[11px] text-[var(--ph-text-muted)] mt-2 flex justify-between"><span>{t.assignee}</span><span className="font-mono">{t.due}</span></div>
                  </button>
                ))}
              </div>
            ))}
          </div>
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
                <tr><th className="px-4 py-3 font-medium">Task</th><th className="px-4 py-3 font-medium">Status</th><th className="px-4 py-3 font-medium">Priority</th><th className="px-4 py-3 font-medium">Assignee</th><th className="px-4 py-3 font-medium text-right">Due</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {tasks.map(t => (
                  <tr
                    key={t.id}
                    tabIndex={0}
                    onClick={() => { setSelectedTaskId(t.id); navigate('WORK-07', { taskId: t.id }); }}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedTaskId(t.id);
                        navigate('WORK-07', { taskId: t.id });
                      }
                    }}
                    className="cursor-pointer hover:bg-[var(--ph-surface-secondary)] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                  >
                    <td className="px-4 py-3 font-medium">{t.title}</td>
                    <td className="px-4 py-3"><StatusLabel status={t.status} tone="info" /></td>
                    <td className="px-4 py-3"><StatusLabel status={t.priority} tone={t.priority === 'Critical' ? 'danger' : t.priority === 'High' ? 'warning' : 'neutral'} /></td>
                    <td className="px-4 py-3">{t.assignee}</td>
                    <td className="px-4 py-3 text-right font-mono text-[12px]">{t.due}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        <Drawer open={createTaskOpen || screen === 'WORK-08'} onClose={() => { setCreateTaskOpen(false); if (screen === 'WORK-08') navigate('WORK-06'); }} title="Create Task" subtitle="WORK-08">
          <form onSubmit={handleCreateTask} className="flex flex-col gap-4">
            <div><label htmlFor="list-task-title" className="block text-[13px] font-medium mb-1">Task Title *</label><input id="list-task-title" required value={newTaskTitle} onChange={e => setNewTaskTitle(e.target.value)} placeholder="e.g., Complete quarterly SSO access audit" className={InputClass} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label htmlFor="list-task-prio" className="block text-[13px] font-medium mb-1">Priority</label><select id="list-task-prio" value={newTaskPriority} onChange={e => setNewTaskPriority(e.target.value as TaskItem['priority'])} className={`${SelectClass} w-full`}><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select></div>
              <div><label htmlFor="list-task-due" className="block text-[13px] font-medium mb-1">Due Date</label><input id="list-task-due" value={newTaskDue} onChange={e => setNewTaskDue(e.target.value)} className={InputClass} /></div>
            </div>
            <div><label htmlFor="list-task-assignee" className="block text-[13px] font-medium mb-1">Assignee</label><select id="list-task-assignee" value={newTaskAssignee} onChange={e => setNewTaskAssignee(e.target.value)} className={`${SelectClass} w-full`}>{state.users.map(u => <option key={u.id}>{u.name}</option>)}</select></div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setCreateTaskOpen(false); if (screen === 'WORK-08') navigate('WORK-06'); }} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Create Task</button>
            </div>
          </form>
        </Drawer>
      </div>
    );
  }

  // WORK-09 Operational Calendar
  if (screen === 'WORK-09') {
    const firstWeekday = new Date(calYear, calMonth, 1).getDay(); // 0=Sun..6=Sat (Dec 1, 2026 => 2 Tue)
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const monthKey = `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
    const eventsByMonth: Record<string, Record<number, Array<{ title: string; type: 'approval' | 'task' | 'milestone' }>>> = {
      '2026-11': {
        12: [{ title: 'Q4 Budget Lock', type: 'milestone' }],
        20: [{ title: 'IAM Recert Check', type: 'task' }],
      },
      '2026-12': {
        4: [{ title: 'PO Approval Cut-off', type: 'approval' }],
        10: [{ title: 'SSO Cert Rotation', type: 'milestone' }],
        15: [{ title: 'APAC SLA Review', type: 'task' }],
        22: [{ title: 'Board Audit Export', type: 'milestone' }],
        29: [{ title: 'REQ-4092 SLA Due', type: 'approval' }, { title: 'SOC 2 Check', type: 'task' }],
        31: [{ title: 'Q4 Ledger Freeze', type: 'milestone' }],
      },
      '2027-01': {
        4: [{ title: 'APAC SLA Target', type: 'task' }],
        6: [{ title: 'HMAC Rotation Test', type: 'task' }],
        15: [{ title: 'Legacy Cert Expiry', type: 'milestone' }],
      },
    };
    const eventsByDay = eventsByMonth[monthKey] || {};
    const stepMonth = (delta: number) => {
      const next = new Date(calYear, calMonth + delta, 1);
      setCalYear(next.getFullYear());
      setCalMonth(next.getMonth());
      setSelectedDay(1);
    };
    const monthLabel = `${MONTH_NAMES[calMonth]} ${calYear}`;
    const shortMonth = MONTH_NAMES[calMonth].slice(0, 3);
    const clampedSelected = Math.min(selectedDay, daysInMonth);
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Upcoming deadlines and operational milestones" />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Operational Calendar</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">{monthLabel} · Approvals, compliance tasks, and scheduled milestones.</p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => stepMonth(-1)} className={`${SecondaryBtn} px-2.5`} aria-label="Previous month"><ChevronLeft className="w-4 h-4" /></button>
            <span className="text-[14px] font-semibold px-2 min-w-[130px] text-center">{monthLabel}</span>
            <button type="button" onClick={() => stepMonth(1)} className={`${SecondaryBtn} px-2.5`} aria-label="Next month"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>

        <Card className="p-5">
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase text-[var(--ph-text-muted)] pb-2">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <div key={d}>{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: firstWeekday }, (_, i) => (
              <div key={`blank-${i}`} aria-hidden="true" className="min-h-[82px]" />
            ))}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map(day => {
              const evs = eventsByDay[day] || [];
              const selected = clampedSelected === day;
              const isTodayDec29 = calYear === 2026 && calMonth === 11 && day === 29;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`min-h-[82px] p-2 rounded-lg border text-left flex flex-col gap-1 transition-colors ${
                    selected ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30' : 'border-[var(--ph-border)] hover:bg-[var(--ph-surface-secondary)]'
                  }`}
                >
                  <span className={`font-mono text-[12px] font-medium ${isTodayDec29 ? 'text-blue-600 dark:text-blue-400 font-bold' : ''}`}>{day}</span>
                  {evs.map(e => (
                    <span
                      key={e.title}
                      className={`text-[10.5px] font-medium px-1.5 py-0.5 rounded truncate ${
                        e.type === 'approval' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300' :
                        e.type === 'milestone' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300' :
                        'bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300'
                      }`}
                    >
                      {e.title}
                    </span>
                  ))}
                </button>
              );
            })}
          </div>
          <div className="mt-4 pt-4 border-t border-[var(--ph-border)] flex items-center justify-between text-[13px]">
            <span className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-blue-600" /> Selected: <strong>{shortMonth} {clampedSelected}, {calYear}</strong> — {(eventsByDay[clampedSelected] || []).length} scheduled item(s)
            </span>
            <button type="button" onClick={() => navigate('WORK-04')} className="text-blue-600 dark:text-blue-400 font-medium hover:underline">Open Approvals →</button>
          </div>
        </Card>
      </div>
    );
  }

  // WORK-10 Automation History
  if (screen === 'WORK-10') {
    const activeRun = runs.find(r => r.id === selectedRunId) || runs[0];
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="History of completed and failed automation runs" />

        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Automation History</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Inspect execution logs, latency metrics, and retry failed workflow batches.</p>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-4 items-start">
          <Card className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">Run ID</th>
                  <th className="px-4 py-3 font-medium">Workflow</th>
                  <th className="px-4 py-3 font-medium">Started</th>
                  <th className="px-4 py-3 font-medium">Duration</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {runs.map(r => (
                  <tr
                    key={r.id}
                    tabIndex={0}
                    onClick={() => setSelectedRunId(r.id)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedRunId(r.id);
                      }
                    }}
                    className={`cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500 ${selectedRunId === r.id ? 'bg-blue-50/70 dark:bg-blue-950/30' : 'hover:bg-[var(--ph-surface-secondary)]'}`}
                  >
                    <td className="px-4 py-3 font-mono font-medium text-blue-600 dark:text-blue-400">{r.id}</td>
                    <td className="px-4 py-3"><div className="font-medium">{r.workflow}</div><div className="text-[11px] text-[var(--ph-text-muted)]">{r.trigger}</div></td>
                    <td className="px-4 py-3 text-[12px] text-[var(--ph-text-muted)]">{r.startedAt}</td>
                    <td className="px-4 py-3 font-mono text-[12px] tabular-nums">{r.duration}</td>
                    <td className="px-4 py-3"><StatusLabel status={r.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <Card className="p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[var(--ph-border)] pb-3">
              <div>
                <div className="font-mono text-[11px] text-[var(--ph-text-muted)]">{activeRun.id}</div>
                <h2 className="text-[15px] font-semibold">Execution Detail</h2>
              </div>
              <StatusLabel status={activeRun.status} />
            </div>
            <div className="text-[13px] space-y-2">
              <div className="flex justify-between"><span className="text-[var(--ph-text-muted)]">Workflow</span><span className="font-medium text-right">{activeRun.workflow}</span></div>
              <div className="flex justify-between"><span className="text-[var(--ph-text-muted)]">Duration</span><span className="font-mono tabular-nums">{activeRun.duration}</span></div>
              <div className="flex justify-between"><span className="text-[var(--ph-text-muted)]">Trigger</span><span>{activeRun.trigger}</span></div>
            </div>
            {activeRun.errorMessage && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-[12.5px] text-red-800 dark:text-red-300">
                {activeRun.errorMessage}
              </div>
            )}
            {activeRun.status === 'Failed' && (
              <button type="button" onClick={() => handleRetryRun(activeRun.id)} className={PrimaryBtn}>
                <RotateCcw className="w-4 h-4" /> Retry Execution
              </button>
            )}
          </Card>
        </div>
      </div>
    );
  }

  // WORK-01 Workflow Overview (Default)
  const activeWfCount = workflows.filter(w => w.status === 'Active').length;
  const totalRuns30d = workflows.reduce((sum, w) => sum + w.runs30d, 0);
  const ratedWfs = workflows.map(w => parseFloat(w.successRate)).filter(n => Number.isFinite(n));
  const avgSuccessRate = ratedWfs.length > 0 ? (ratedWfs.reduce((a, b) => a + b, 0) / ratedWfs.length).toFixed(1) + '%' : '—';
  const failedRunsCount = runs.filter(r => r.status === 'Failed').length;

  return (
    <div className="flex flex-col gap-6">
      <SubNavBar items={navItems} hint="Manage active workflows and approval rules" />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Workflows Overview</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Manage enterprise automation pipelines, approval routing, and SLA execution health.</p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate('WORK-10')} className={SecondaryBtn}>
            <History className="w-4 h-4" /> Run History
          </button>
          <button type="button" onClick={() => setCreateWfOpen(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> Create Workflow
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Active Workflows</div><div className="text-[28px] font-semibold tabular-nums mt-1">{activeWfCount}</div><div className="text-[12px] text-emerald-700 dark:text-emerald-400 mt-0.5">{workflows.length} total configured</div></Card>
        <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Total Executions (30d)</div><div className="text-[28px] font-semibold tabular-nums mt-1">{totalRuns30d.toLocaleString()}</div><div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">Across {state.businessUnits.length} business units</div></Card>
        <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Avg Success Rate</div><div className="text-[28px] font-semibold tabular-nums mt-1 text-emerald-700 dark:text-emerald-400">{avgSuccessRate}</div><div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">SLA target: 98.5%</div></Card>
        <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Failed Runs (Queue)</div><div className="text-[28px] font-semibold tabular-nums mt-1 text-red-600 dark:text-red-400">{failedRunsCount}</div><div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">{failedRunsCount > 0 ? 'Requires retry review' : 'All queues healthy'}</div></Card>
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
            <tr>
              <th className="px-5 py-3 font-medium">Workflow</th>
              <th className="px-5 py-3 font-medium">Owner</th>
              <th className="px-5 py-3 font-medium">Runs (30d)</th>
              <th className="px-5 py-3 font-medium">Success</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ph-border)]">
            {workflows.map(wf => (
              <tr key={wf.id} className="hover:bg-[var(--ph-surface-secondary)]">
                <td className="px-5 py-3.5">
                  <div className="font-medium">{wf.name}</div>
                  <div className="text-[12px] text-[var(--ph-text-muted)]">{wf.trigger} · <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {wf.lastRun}</span></div>
                </td>
                <td className="px-5 py-3.5 text-[var(--ph-text-secondary)]">{wf.owner}</td>
                <td className="px-5 py-3.5 font-mono tabular-nums">{wf.runs30d}</td>
                <td className="px-5 py-3.5 font-mono tabular-nums">{wf.successRate}</td>
                <td className="px-5 py-3.5"><StatusLabel status={wf.status} /></td>
                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWorkflowId(wf.id);
                      navigate('WORK-03', { workflowId: wf.id });
                    }}
                    className="text-[12px] font-medium text-[var(--ph-text-secondary)] hover:underline mr-3"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedWorkflowId(wf.id);
                      navigate('WORK-02', { workflowId: wf.id });
                    }}
                    className="text-[12px] font-medium text-[var(--ph-brand)] hover:underline"
                  >
                    Builder
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={createWfOpen} onClose={() => setCreateWfOpen(false)} title="Create Workflow" subtitle="WORK-01">
        <form
          onSubmit={e => {
            e.preventDefault();
            if (!newWfName.trim()) return;
            const wfId = generateId('wf');
            const created: WorkflowDef = {
              id: wfId,
              name: newWfName.trim(),
              trigger: newWfTrigger,
              owner: displayName,
              runs30d: 0,
              successRate: '—',
              status: 'Draft',
              lastRun: 'Never',
              version: 'v1.0',
              updatedAt: formatTimestampNow(),
              hasUnpublishedChanges: true,
            };
            updateWfSlice(prev => ({ ...prev, workflows: [created, ...prev.workflows] }));
            setSelectedWorkflowId(created.id);
            setNewWfName('');
            setCreateWfOpen(false);
            navigate('WORK-02', { workflowId: created.id });
            toast('Draft workflow created — opened in builder', 'success');
          }}
          className="flex flex-col gap-4"
        >
          <div><label htmlFor="wf-create-name" className="block text-[13px] font-medium mb-1">Workflow Name *</label><input id="wf-create-name" required value={newWfName} onChange={e => setNewWfName(e.target.value)} placeholder="e.g., EMEA Contract Legal Review" className={InputClass} /></div>
          <div><label htmlFor="wf-create-trigger" className="block text-[13px] font-medium mb-1">Trigger Source</label><select id="wf-create-trigger" value={newWfTrigger} onChange={e => setNewWfTrigger(e.target.value)} className={`${SelectClass} w-full`}><option>Webhook · API Event</option><option>Schedule · Daily 08:00 UTC</option><option>Event · Approval Requested</option><option>Manual Trigger</option></select></div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateWfOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}>Create &amp; Continue</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
