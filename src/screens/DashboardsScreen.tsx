import React, { useState } from 'react';
import {
  Users,
  Building2,
  Clock,
  GitBranch,
  Download,
  Plus,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Bell,
  RefreshCw,
  Filter,
  ArrowLeft,
} from 'lucide-react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useApp, exportToCsv } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { CHART_SERIES, OPS_DAILY_SERIES } from '../data/seed';
import type { DateRange, KpiKey } from '../types';
import { Card, PrimaryBtn, SecondaryBtn, StatusLabel, SubNavBar, EmptyStateCard, SelectClass } from '../components/ui';
import { formatTimestampNow } from '../lib/utils';

export const DashboardsScreen: React.FC = () => {
  const { state, screen, navigate, updateState, selectedKpi, approveItem, toast } = useApp();
  const { displayName } = useAuth();
  const [viewState, setViewState] = useState<'default' | 'loading' | 'empty' | 'error'>('default');
  const [retrying, setRetrying] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<string>(() => formatTimestampNow());

  const firstName = displayName.split(' ')[0] || displayName;
  const activeDeptFilter = state.filterDept !== 'All Departments' ? state.filterDept : null;
  const activeUnitFilter = state.filterUnit !== 'Global (All)' ? state.filterUnit : null;

  const filteredApprovals = state.approvals.filter(a => {
    if (activeDeptFilter) {
      const deptKey = activeDeptFilter.split(' ')[0].toLowerCase();
      return a.department.toLowerCase().includes(deptKey);
    }
    return true;
  });

  const pendingApprovals = filteredApprovals.filter(a => a.status === 'Pending' || a.status === 'In review');
  const urgentCount = pendingApprovals.filter(a => a.urgent).length;
  const activeWorkflowsCount = state.modules.workflows.workflows.filter(w => w.status === 'Active').length;
  const failedRunsCount = retrying
    ? 0
    : state.modules.workflows.automationRuns.filter(r => r.status === 'Failed').length;
  const mfaEnrolledPct =
    state.users.length > 0
      ? `${Math.round((state.users.filter(u => u.mfaEnabled).length / state.users.length) * 100)}%`
      : '0%';

  const KPI_DETAILS: Record<KpiKey, { title: string; value: string; delta: string; subtitle: string; sla: string }> = {
    users: {
      title: 'Total Provisioned Users',
      value: String(state.users.length),
      delta: `${state.users.filter(u => u.status === 'Active').length} active`,
      subtitle: `Licensed directory accounts across ${state.businessUnits.filter(b => b.status === 'Active').length} active business units`,
      sla: `${mfaEnrolledPct} MFA Enrolled`,
    },
    teams: {
      title: 'Active Teams',
      value: String(state.teams.length),
      delta: `${state.departments.length} depts`,
      subtitle: `Operational squads across ${state.departments.length} departments`,
      sla: '100% Lead Coverage',
    },
    approvals: {
      title: 'Pending Approvals',
      value: String(pendingApprovals.length),
      delta: `${urgentCount} urgent`,
      subtitle: 'Workflow & policy sign-offs awaiting executive review',
      sla: 'Avg cycle: 3.2h',
    },
    workflows: {
      title: 'Active Workflows',
      value: String(activeWorkflowsCount),
      delta: `${state.modules.workflows.workflows.length} total`,
      subtitle: 'Automated enterprise orchestration pipelines',
      sla: '99.4% Automation SLA',
    },
    sla: { title: 'Workflow SLA Compliance', value: '99.4%', delta: '+0.6%', subtitle: 'Completed within target SLA window over 30 days', sla: 'Target: 99.0%' },
    cycle: { title: 'Avg Approval Cycle Time', value: '3.2h', delta: '-18%', subtitle: 'Median time from submission to final sign-off', sla: 'Best unit: Treasury (1.2h)' },
    failed: {
      title: 'Failed Automations (24h)',
      value: String(failedRunsCount),
      delta: failedRunsCount === 0 ? 'Recovered' : 'Retry queued',
      subtitle: failedRunsCount === 0 ? 'All recent automation runs succeeded' : 'Upstream NetSuite ERP Sync returned errors',
      sla: 'Auto-recovery enabled',
    },
    throughput: { title: 'API Throughput (24h)', value: '48.2k', delta: 'Nominal', subtitle: 'Verified REST & webhook calls across tenants', sla: 'Error rate: 0.02%' },
  };

  const chartData = CHART_SERIES[state.dateRange];
  const gridColor = state.darkMode ? '#1E293B' : '#E2E8F0';
  const tickColor = state.darkMode ? '#94A3B8' : '#5B697E';

  const setRange = (range: DateRange) => {
    updateState(prev => ({ ...prev, dateRange: range }));
    toast(`Date range updated to ${range === 'ytd' ? 'Year to date' : range}`);
  };

  const navItems = [
    { id: 'DASH-01', label: 'Executive', active: screen === 'DASH-01', onClick: () => navigate('DASH-01') },
    { id: 'DASH-02', label: 'Operational', active: screen === 'DASH-02', onClick: () => navigate('DASH-02') },
    { id: 'DASH-03', label: 'Personal', active: screen === 'DASH-03', onClick: () => navigate('DASH-03') },
    { id: 'DASH-05', label: 'Reports', active: false, onClick: () => navigate('DASH-05') },
    { id: 'BILL-01', label: 'Revenue & Billing', active: false, onClick: () => navigate('BILL-01') },
    { id: 'DASH-09', label: 'Filters', active: screen === 'DASH-09', onClick: () => navigate('DASH-09') },
  ];

  const handleExportBrief = () => {
    exportToCsv(
      `adm-con-executive-brief-${state.dateRange}.csv`,
      ['Period', 'Executions', 'Approvals', 'Workflow Runs', 'Exceptions'],
      chartData.map(d => [d.label, d.executions, d.approvals, d.runs, d.exceptions])
    );
    toast(`Executive brief exported (CSV · ${state.dateRange} scope)`, 'success');
  };

  const DateRangeSelector = () => (
    <div role="tablist" aria-label="Dashboard date range" className="inline-flex items-center p-1 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] gap-1">
      {([
        { id: '30d', label: '30 days' },
        { id: '90d', label: '90 days' },
        { id: 'ytd', label: 'Year to date' },
      ] as const).map(tab => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={state.dateRange === tab.id}
          onClick={() => setRange(tab.id)}
          className={`px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
            state.dateRange === tab.id
              ? 'bg-white dark:bg-[#0F172A] text-[var(--ph-text-primary)] shadow-xs border border-[var(--ph-border)]'
              : 'text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );

  // DASH-04 KPI Detail
  if (screen === 'DASH-04') {
    const info = KPI_DETAILS[selectedKpi] || KPI_DETAILS.users;
    const displayVal = selectedKpi === 'approvals' ? String(pendingApprovals.length) : info.value;
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Metric detail breakdown" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => navigate('DASH-01')}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-blue-600 dark:text-blue-400 hover:underline w-fit mb-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Executive Dashboard
            </button>
            <h1 className="text-[24px] font-semibold tracking-tight">{info.title} — {displayVal}</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)]">{info.subtitle}</p>
          </div>
          <div className="flex items-center gap-3">
            <DateRangeSelector />
            <button type="button" onClick={handleExportBrief} className={SecondaryBtn}>
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="p-5">
            <div className="text-[13px] text-[var(--ph-text-muted)]">Current Value</div>
            <div className="text-[32px] font-semibold tabular-nums mt-1">{displayVal}</div>
            <div className="text-[12px] text-emerald-700 dark:text-emerald-400 font-medium mt-1">{info.delta} vs prior period</div>
          </Card>
          <Card className="p-5">
            <div className="text-[13px] text-[var(--ph-text-muted)]">Benchmark / SLA</div>
            <div className="text-[22px] font-semibold mt-2">{info.sla}</div>
            <div className="text-[12px] text-[var(--ph-text-muted)] mt-1">Scope: {state.workspace}</div>
          </Card>
          <Card className="p-5">
            <div className="text-[13px] text-[var(--ph-text-muted)]">Active Filter</div>
            <div className="text-[18px] font-semibold mt-2">{state.filterDept}</div>
            <div className="text-[12px] text-[var(--ph-text-muted)] mt-1">{state.filterUnit}</div>
          </Card>
        </div>

        <Card className="p-6">
          <h2 className="text-[18px] font-semibold mb-1">Historical trend ({state.dateRange})</h2>
          <p className="text-[13px] text-[var(--ph-text-muted)] mb-6">Period-over-period progression across business units</p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" stroke={tickColor} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke={tickColor} fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: state.darkMode ? '#0F172A' : '#FFFFFF',
                    borderColor: gridColor,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Line type="monotone" dataKey="executions" name="Primary Volume" stroke="#2563EB" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="approvals" name="Approvals" stroke={state.darkMode ? '#93C5FD' : '#172554'} strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    );
  }

  // DASH-09 Filter Analytics Scope
  if (screen === 'DASH-09') {
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Cross-dashboard filter scope" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Filter Analytics Scope</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
              Configure persistent scope parameters applied across Executive, Operational, and KPI drill-down views.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              updateState(prev => ({ ...prev, dateRange: '30d', filterDept: 'All Departments', filterUnit: 'Global (All)' }));
              setViewState('default');
              toast('Filters reset to global defaults');
            }}
            className={SecondaryBtn}
          >
            Reset filters
          </button>
        </div>

        <Card className="p-6 grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label htmlFor="flt-range" className="block text-[13px] font-medium mb-1.5">Date Window</label>
            <select id="flt-range" value={state.dateRange} onChange={e => setRange(e.target.value as DateRange)} className={`${SelectClass} w-full py-2.5`}>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 90 days</option>
              <option value="ytd">Year to date</option>
            </select>
          </div>
          <div>
            <label htmlFor="flt-dept" className="block text-[13px] font-medium mb-1.5">Department</label>
            <select
              id="flt-dept"
              value={state.filterDept}
              onChange={e => updateState(prev => ({ ...prev, filterDept: e.target.value }))}
              className={`${SelectClass} w-full py-2.5`}
            >
              <option>All Departments</option>
              {state.departments.map(d => (
                <option key={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="flt-unit" className="block text-[13px] font-medium mb-1.5">Business Unit</label>
            <select
              id="flt-unit"
              value={state.filterUnit}
              onChange={e => updateState(prev => ({ ...prev, filterUnit: e.target.value }))}
              className={`${SelectClass} w-full py-2.5`}
            >
              <option>Global (All)</option>
              {state.businessUnits.map(b => (
                <option key={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
        </Card>

        <Card className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-[var(--ph-text-muted)] mr-1">Preview view state:</span>
            {(['default', 'loading', 'empty', 'error'] as const).map(s => (
              <button
                key={s}
                type="button"
                onClick={() => setViewState(s)}
                className={`px-3 py-1 rounded-md text-[12px] font-medium capitalize transition-colors ${
                  viewState === s
                    ? 'bg-slate-900 text-white dark:bg-[var(--ph-surface-secondary)] dark:text-[var(--ph-text-primary)]'
                    : 'bg-[var(--ph-surface-secondary)] text-[var(--ph-text-secondary)]'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              toast('Analytics scope applied across dashboards', 'success');
              navigate('DASH-02');
            }}
            className={PrimaryBtn}
          >
            <Filter className="w-4 h-4" /> Apply &amp; view dashboard
          </button>
        </Card>

        {viewState === 'loading' && (
          <Card className="p-6 space-y-3 animate-pulse">
            <div className="h-5 w-48 bg-[var(--ph-surface-secondary)] rounded" />
            <div className="h-32 w-full bg-[var(--ph-surface-secondary)] rounded-lg" />
          </Card>
        )}
        {viewState === 'empty' && (
          <EmptyStateCard
            icon={<Filter className="w-5 h-5" />}
            title="No analytics data for selected filters"
            description="Broaden the date range or reset department filters to restore metrics."
            actionLabel="Reset filters"
            onAction={() => setViewState('default')}
          />
        )}
        {viewState === 'error' && (
          <EmptyStateCard
            icon={<AlertTriangle className="w-5 h-5 text-red-600" />}
            title="Unable to load telemetry stream"
            description="Analytics warehouse timed out after 5,000ms. Cached snapshot unavailable."
            actionLabel="Retry connection"
            onAction={() => {
              setViewState('default');
              toast('Telemetry stream reconnected', 'success');
            }}
          />
        )}
      </div>
    );
  }

  // DASH-02 Operational Dashboard
  if (screen === 'DASH-02') {
    const apr2041 = state.approvals.find(a => a.id === 'ap-4' || a.code === 'APR-2041');
    const opsKpis: Array<{ key: KpiKey; label: string; value: string; note: string; status: string }> = [
      { key: 'sla', label: 'Workflow SLA Compliance', value: '99.4%', note: '+0.6%', status: 'Nominal' },
      { key: 'cycle', label: 'Avg Approval Cycle', value: '3.2h', note: '-18%', status: 'Nominal' },
      {
        key: 'failed',
        label: 'Failed Automations (24h)',
        value: String(failedRunsCount),
        note: failedRunsCount === 0 ? 'Recovered' : 'Retry queued',
        status: failedRunsCount === 0 ? 'Nominal' : 'Attention',
      },
      { key: 'throughput', label: 'API Throughput', value: '48.2k', note: 'Normal', status: 'Nominal' },
    ];
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`Scope: ${state.filterDept} · Updated ${lastRefreshed}`} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Operational Dashboard</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
              Live SLA adherence, automation throughput, and exception queue across {activeUnitFilter || state.workspace}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={() => navigate('DASH-06')} className={SecondaryBtn}>
              Build SLA report
            </button>
            <button
              type="button"
              onClick={() => {
                const ts = formatTimestampNow();
                setLastRefreshed(ts);
                toast(`Telemetry refreshed at ${ts}`, 'success');
              }}
              className={PrimaryBtn}
            >
              <RefreshCw className="w-4 h-4" /> Refresh telemetry
            </button>
          </div>
        </div>

        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {opsKpis.map(k => (
            <button
              key={k.key}
              type="button"
              onClick={() => navigate('DASH-04', { kpi: k.key })}
              className="text-left bg-white dark:bg-[#0F172A] border border-[var(--ph-border)] hover:border-blue-500 rounded-xl p-5 flex flex-col justify-between gap-3 transition-colors"
            >
              <div className="text-[13px] font-medium text-[var(--ph-text-secondary)]">{k.label}</div>
              <div className="flex items-end justify-between gap-2">
                <span className="text-[32px] font-semibold tabular-nums leading-none">{k.value}</span>
                <StatusLabel status={k.note} tone={k.status === 'Attention' ? 'warning' : 'success'} />
              </div>
              <div className="text-[12px] font-medium text-blue-600 dark:text-blue-400 flex items-center justify-between pt-2 border-t border-[var(--ph-border)]">
                <span>View KPI detail</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </button>
          ))}
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-7 p-6">
            <h2 className="text-[18px] font-semibold">Operational Run Volume vs. Exceptions</h2>
            <p className="text-[13px] text-[var(--ph-text-muted)] mb-5">Daily workflow executions compared against SLA exceptions</p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={OPS_DAILY_SERIES}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="day" stroke={tickColor} fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis stroke={tickColor} fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: state.darkMode ? '#0F172A' : '#FFFFFF',
                      borderColor: gridColor,
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="runs" name="Runs" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="exceptions" name="Exceptions" fill="#DC2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="lg:col-span-5 p-6 flex flex-col gap-4">
            <h2 className="text-[18px] font-semibold">Department SLA Performance</h2>
            <div className="flex flex-col divide-y divide-[var(--ph-border)]">
              {[
                { name: 'Finance Ops', meta: '412 completed · 99.8% on time', status: 'Nominal' },
                { name: 'Procurement', meta: '289 completed · 98.9% on time', status: '2 Escalated' },
                { name: 'Legal & Risk', meta: '164 completed · 99.4% on time', status: 'Nominal' },
              ].map(d => (
                <div key={d.name} className="py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[14px] font-medium">{d.name}</div>
                    <div className="text-[12px] text-[var(--ph-text-muted)]">{d.meta}</div>
                  </div>
                  <StatusLabel status={d.status} />
                </div>
              ))}
            </div>
          </Card>
        </section>

        <Card className="overflow-hidden">
          <div className="p-5 border-b border-[var(--ph-border)] flex items-center justify-between">
            <h2 className="text-[16px] font-semibold">Pending Approvals &amp; Exceptions</h2>
            <span className="text-[12px] font-medium text-[var(--ph-text-muted)]">Actionable queue</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase tracking-wide">
                <tr>
                  <th className="px-5 py-3 font-medium">Item</th>
                  <th className="px-5 py-3 font-medium">Department</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Next Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {apr2041 && (
                  <tr className="hover:bg-[var(--ph-surface-secondary)]">
                    <td className="px-5 py-3.5">
                      <div className="font-medium">
                        {apr2041.code} · {apr2041.title} {apr2041.amount ? `(${apr2041.amount})` : ''}
                      </div>
                      <div className="font-mono text-[12px] text-[var(--ph-text-muted)]">SLA: {apr2041.slaRemaining}</div>
                    </td>
                    <td className="px-5 py-3.5 text-[var(--ph-text-secondary)]">{apr2041.department}</td>
                    <td className="px-5 py-3.5"><StatusLabel status={apr2041.status} /></td>
                    <td className="px-5 py-3.5 text-right">
                      {apr2041.status === 'Pending' || apr2041.status === 'In review' ? (
                        <button type="button" onClick={() => approveItem(apr2041.id)} className={`${PrimaryBtn} py-1.5 px-3 text-[12px]`}>
                          Approve
                        </button>
                      ) : (
                        <span className="inline-flex px-3 py-1 rounded-md bg-[var(--ph-surface-secondary)] text-[var(--ph-text-muted)] text-[12px] font-medium">
                          {apr2041.status}
                        </span>
                      )}
                    </td>
                  </tr>
                )}
                <tr className="hover:bg-[var(--ph-surface-secondary)]">
                  <td className="px-5 py-3.5">
                    <div className="font-medium">RUN-8812 · NetSuite ERP Sync</div>
                    <div className="font-mono text-[12px] text-[var(--ph-text-muted)]">Step 4 timeout · 14m ago</div>
                  </td>
                  <td className="px-5 py-3.5 text-[var(--ph-text-secondary)]">Procurement</td>
                  <td className="px-5 py-3.5"><StatusLabel status={retrying ? 'Completed' : 'Failed'} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      disabled={retrying}
                      onClick={() => {
                        setRetrying(true);
                        toast('NetSuite ERP Sync retried and recovered', 'success');
                      }}
                      className={`${retrying ? SecondaryBtn : PrimaryBtn} py-1.5 px-3 text-[12px]`}
                    >
                      {retrying ? 'Recovered' : 'Retry step'}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  // DASH-03 Personal Dashboard
  if (screen === 'DASH-03') {
    const myQueue = filteredApprovals.slice(0, 4);
    const completedTasksCount = state.modules.workflows.tasks.filter(t => t.status === 'Completed').length;
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`${displayName} · Personal Queue`} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Personal Dashboard · {displayName}</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
              Your assigned tasks, pending sign-offs, and personal activity across {state.workspace}.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={handleExportBrief} className={SecondaryBtn}>
              <Download className="w-4 h-4" /> Export my summary
            </button>
            <button type="button" onClick={() => navigate('DASH-06')} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> New report
            </button>
          </div>
        </div>

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-5">
            <div className="text-[13px] text-[var(--ph-text-muted)]">Pending Approvals</div>
            <div className="text-[32px] font-semibold tabular-nums mt-1">{pendingApprovals.length}</div>
            <div className="text-[12px] text-amber-700 dark:text-amber-400 mt-1">{urgentCount} urgent</div>
          </Card>
          <Card className="p-5">
            <div className="text-[13px] text-[var(--ph-text-muted)]">Open Tasks</div>
            <div className="text-[32px] font-semibold tabular-nums mt-1">
              {state.modules.workflows.tasks.filter(t => t.status !== 'Completed').length}
            </div>
            <div className="text-[12px] text-[var(--ph-text-muted)] mt-1">Tracked in board</div>
          </Card>
          <Card className="p-5">
            <div className="text-[13px] text-[var(--ph-text-muted)]">Completed Tasks</div>
            <div className="text-[32px] font-semibold tabular-nums mt-1">{completedTasksCount}</div>
            <div className="text-[12px] text-emerald-700 dark:text-emerald-400 mt-1">Verified done</div>
          </Card>
        </section>

        <Card className="divide-y divide-[var(--ph-border)]">
          <div className="p-5 flex items-center justify-between">
            <h2 className="text-[18px] font-semibold">My Priority Queue</h2>
            <button type="button" onClick={() => navigate('WORK-04')} className="text-[13px] font-medium text-blue-600 dark:text-blue-400 hover:underline">
              Open approval inbox
            </button>
          </div>
          {myQueue.map(item => (
            <div key={item.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-[14px] font-medium">{item.title} ({item.code})</div>
                <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">
                  {item.slaRemaining} · {item.department} · Requested by {item.requester}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <StatusLabel status={item.status} />
                {(item.status === 'Pending' || item.status === 'In review') && (
                  <button type="button" onClick={() => approveItem(item.id)} className={`${PrimaryBtn} py-1.5 px-3 text-[12px]`}>
                    Approve
                  </button>
                )}
              </div>
            </div>
          ))}
        </Card>
      </div>
    );
  }

  // DASH-01 Executive Dashboard (Default)
  const deptActivity = [
    { name: 'Finance & Treasury', pct: 34, color: 'bg-blue-600' },
    { name: 'Procurement & Vendors', pct: 26, color: 'bg-[#172554] dark:bg-blue-400' },
    { name: 'People Operations', pct: 21, color: 'bg-slate-600 dark:bg-slate-400' },
    { name: 'Legal & Compliance', pct: 19, color: 'bg-slate-400 dark:bg-slate-600' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <SubNavBar items={navItems} hint="Select any metric card to inspect details" />

      {/* Greeting & Quick Actions */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-[12px] font-medium text-[var(--ph-text-muted)] uppercase tracking-wider">
            {state.orgProfile.legalName} · Q4 Operations
          </p>
          <h1 className="text-[28px] lg:text-[32px] font-semibold tracking-tight text-[var(--ph-text-primary)] leading-tight text-balance">
            Welcome back, {firstName}
          </h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] text-pretty">
            Operations across {activeUnitFilter || `${state.businessUnits.filter(b => b.status === 'Active').length} active business units`}
            {activeDeptFilter ? ` (${activeDeptFilter})` : ''} with {pendingApprovals.length} approvals awaiting review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <DateRangeSelector />
          <button type="button" onClick={handleExportBrief} className={SecondaryBtn}>
            <Download className="w-4 h-4" />
            Export brief
          </button>
          <button type="button" onClick={() => navigate('IAM-01')} className={PrimaryBtn}>
            <Plus className="w-4 h-4" />
            Invite member
          </button>
        </div>
      </section>

      {/* 4 Executive KPI Cards */}
      <section aria-label="Key performance indicators" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        {[
          { key: 'users' as KpiKey, title: 'Total users', sub: 'Directory accounts', value: String(state.users.length), delta: `${state.users.filter(u => u.status === 'Active').length} active`, tone: 'success' as const, icon: Users },
          { key: 'teams' as KpiKey, title: 'Active teams', sub: `Across ${state.departments.length} departments`, value: String(state.teams.length), delta: `${state.locations.length} hubs`, tone: 'success' as const, icon: Building2 },
          { key: 'approvals' as KpiKey, title: 'Pending approvals', sub: 'Awaiting executive sign-off', value: String(pendingApprovals.length), delta: `${urgentCount} urgent`, tone: 'warning' as const, icon: Clock },
          { key: 'workflows' as KpiKey, title: 'Active workflows', sub: '99.4% automation SLA', value: String(activeWorkflowsCount), delta: `${state.modules.workflows.workflows.length} total`, tone: 'neutral' as const, icon: GitBranch },
        ].map(kpi => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => navigate('DASH-04', { kpi: kpi.key })}
              className="text-left bg-white dark:bg-[#0F172A] border border-[var(--ph-border)] hover:border-blue-500 rounded-xl p-5 flex flex-col justify-between gap-4 h-full transition-colors group"
            >
              <div className="flex items-start justify-between gap-3 w-full">
                <div>
                  <h2 className="text-[14px] font-semibold text-[var(--ph-text-primary)]">{kpi.title}</h2>
                  <p className="text-[12px] text-[var(--ph-text-muted)]">{kpi.sub}</p>
                </div>
                <Icon className="w-5 h-5 text-[var(--ph-text-muted)] shrink-0" />
              </div>
              <div className="flex items-center justify-between gap-3 w-full">
                <span className="text-[34px] leading-none font-semibold tracking-tight tabular-nums text-[var(--ph-text-primary)]">
                  {kpi.value}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[12px] font-medium whitespace-nowrap ${
                    kpi.tone === 'success'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : kpi.tone === 'warning'
                      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-[var(--ph-surface-secondary)] text-[var(--ph-text-secondary)]'
                  }`}
                >
                  {kpi.tone === 'warning' ? <AlertTriangle className="w-3 h-3" /> : kpi.delta.startsWith('-') ? <TrendingDown className="w-3 h-3" /> : <TrendingUp className="w-3 h-3" />}
                  {kpi.delta}
                </span>
              </div>
              <div className="text-[12px] font-medium text-blue-600 dark:text-blue-400 flex items-center justify-between pt-3 border-t border-[var(--ph-border)] w-full">
                <span>Inspect KPI detail</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <Card className="lg:col-span-7 p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[18px] font-semibold">Business activity trends</h2>
              <p className="text-[13px] text-[var(--ph-text-muted)]">Completed workflow executions vs. policy approvals</p>
            </div>
            <div className="flex items-center gap-4 text-[12px] font-medium text-[var(--ph-text-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                Executions
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#172554] dark:bg-blue-300" />
                Approvals
              </span>
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis dataKey="label" stroke={tickColor} fontSize={12} tickLine={false} axisLine={false} />
                <YAxis stroke={tickColor} fontSize={12} tickLine={false} axisLine={false} width={38} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: state.darkMode ? '#0F172A' : '#FFFFFF',
                    borderColor: gridColor,
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Line type="monotone" dataKey="executions" name="Executions" stroke="#2563EB" strokeWidth={2.5} dot={{ r: 3.5 }} activeDot={{ r: 5 }} />
                <Line type="monotone" dataKey="approvals" name="Approvals" stroke={state.darkMode ? '#93C5FD' : '#172554'} strokeWidth={2} strokeDasharray="4 4" dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-5 p-6 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-[18px] font-semibold">Department activity</h2>
            <p className="text-[13px] text-[var(--ph-text-muted)]">Share of active workflows by business unit</p>
          </div>
          <div className="flex flex-col gap-4">
            {deptActivity.map(d => (
              <div key={d.name} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="font-medium text-[var(--ph-text-primary)]">{d.name}</span>
                  <span className="font-mono text-[12px] text-[var(--ph-text-muted)] tabular-nums">{d.pct}%</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--ph-surface-secondary)] overflow-hidden">
                  <div className={`h-full rounded-full ${d.color}`} style={{ width: `${d.pct}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </section>

      {/* Bottom Row: Pending Approvals + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold">Pending approvals</h2>
            <button type="button" onClick={() => navigate('WORK-04')} className="text-[13px] font-medium text-blue-600 dark:text-blue-400 hover:underline">
              View approval inbox
            </button>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-3 font-medium">Request</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {filteredApprovals.slice(0, 4).map(row => (
                  <tr key={row.id} className="hover:bg-[var(--ph-surface-secondary)] transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-[var(--ph-text-primary)]">{row.title}</div>
                      <div className="font-mono text-[12px] text-[var(--ph-text-muted)]">
                        {row.code} · {row.requester}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--ph-text-secondary)]">{row.department}</td>
                    <td className="px-4 py-3.5">
                      <StatusLabel status={row.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      {row.status === 'Pending' || row.status === 'In review' ? (
                        <button
                          type="button"
                          onClick={() => approveItem(row.id)}
                          className={`${PrimaryBtn} py-1.5 px-3 text-[12px]`}
                        >
                          Approve
                        </button>
                      ) : (
                        <span className="inline-flex px-3 py-1 rounded-md bg-[var(--ph-surface-secondary)] text-[var(--ph-text-muted)] text-[12px] font-medium">
                          {row.status}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[18px] font-semibold">Recent activity &amp; alerts</h2>
            <button type="button" onClick={() => navigate('SEC-02')} className="text-[13px] font-medium text-blue-600 dark:text-blue-400 hover:underline">
              Audit log
            </button>
          </div>
          <Card className="divide-y divide-[var(--ph-border)]">
            {state.activities.slice(0, 4).map(ev => {
              const Icon =
                ev.category === 'success'
                  ? CheckCircle2
                  : ev.category === 'workflow'
                  ? GitBranch
                  : ev.category === 'warning'
                  ? AlertTriangle
                  : Bell;
              const color =
                ev.category === 'success'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : ev.category === 'warning'
                  ? 'text-amber-600 dark:text-amber-400'
                  : ev.category === 'info'
                  ? 'text-sky-600 dark:text-sky-400'
                  : 'text-[var(--ph-text-secondary)]';
              return (
                <div key={ev.id} className="p-4 flex items-start gap-3">
                  <Icon className={`w-[18px] h-[18px] mt-0.5 shrink-0 ${color}`} />
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-[var(--ph-text-primary)] leading-snug">{ev.title}</p>
                    <p className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">{ev.meta}</p>
                  </div>
                </div>
              );
            })}
          </Card>
        </div>
      </section>
    </div>
  );
};
