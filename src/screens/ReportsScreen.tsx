import React, { useState } from 'react';
import { Download, Plus, Search, Calendar, RefreshCw, Share2, Pause, Play, Trash2, FileBarChart } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { useApp, exportToCsv } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Card, PrimaryBtn, SecondaryBtn, DangerBtn, StatusLabel, SubNavBar, Modal, InputClass, SelectClass, EmptyStateCard } from '../components/ui';
import { copyToClipboard, formatTimestampNow, generateId } from '../lib/utils';

export const ReportsScreen: React.FC = () => {
  const { state, screen, navigate, updateState, selectedReportId, toast } = useApp();
  const { displayName } = useAuth();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);
  const [scheduleModal, setScheduleModal] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null);

  // Builder state (DASH-06)
  const [builderName, setBuilderName] = useState('EMEA Access & Approval Audit');
  const [builderSource, setBuilderSource] = useState('Workflow Executions');
  const [builderGroup, setBuilderGroup] = useState('Department');
  const [builderCategory, setBuilderCategory] = useState<'Compliance' | 'Operations' | 'Security' | 'Finance'>('Compliance');

  // Schedule modal form
  const [schReport, setSchReport] = useState(state.reports[0]?.name || 'Q4 Executive Compliance Summary');
  const [schFreq, setSchFreq] = useState('Mon 08:00 UTC');
  const [schRecipients, setSchRecipients] = useState('Executive Admins');

  const activeReport = state.reports.find(r => r.id === selectedReportId) || state.reports[0];

  const navItems = [
    { id: 'DASH-05', label: 'Library', active: screen === 'DASH-05', onClick: () => navigate('DASH-05') },
    { id: 'DASH-06', label: 'Builder', active: screen === 'DASH-06', onClick: () => navigate('DASH-06') },
    { id: 'DASH-07', label: 'Detail', active: screen === 'DASH-07', onClick: () => navigate('DASH-07') },
    { id: 'DASH-08', label: 'Schedules', active: screen === 'DASH-08', onClick: () => navigate('DASH-08') },
    { id: 'DASH-01', label: '← Executive Dashboard', active: false, onClick: () => navigate('DASH-01') },
  ];

  const handleSaveReport = () => {
    const newId = generateId('rep');
    updateState(prev => ({
      ...prev,
      reports: [
        {
          id: newId,
          name: builderName.trim() || 'Untitled Report',
          source: builderSource,
          owner: displayName,
          category: builderCategory,
          generatedAt: formatTimestampNow(),
          scope: `${state.workspace} · Grouped by ${builderGroup}`,
          rows: [
            { unit: 'Finance Ops', events: 412, sla: '99.8%', cycleTime: '2.4h', status: 'Compliant' },
            { unit: 'Procurement', events: 289, sla: '98.9%', cycleTime: '3.8h', status: 'Compliant' },
            { unit: 'Legal & Risk', events: 164, sla: '99.4%', cycleTime: '3.1h', status: 'Compliant' },
          ],
        },
        ...prev.reports,
      ],
    }));
    toast('Report saved and generated', 'success');
    navigate('DASH-07', { reportId: newId });
  };

  const handleCreateSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    updateState(prev => ({
      ...prev,
      schedules: [
        {
          id: generateId('sch'),
          reportName: schReport,
          schedule: schFreq,
          recipients: schRecipients,
          owner: displayName,
          nextRun: 'Jan 04, 2027',
          status: 'Active',
        },
        ...prev.schedules,
      ],
    }));
    setScheduleModal(false);
    toast('Scheduled delivery created', 'success');
    navigate('DASH-08');
  };

  const handleExportReport = (report = activeReport) => {
    if (!report) return;
    exportToCsv(
      `${report.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
      ['Business Unit', 'Audited Events', 'SLA %', 'Avg Cycle Time', 'Status'],
      report.rows.map(r => [r.unit, r.events, r.sla, r.cycleTime, r.status])
    );
    toast(`Exported ${report.name} (CSV)`, 'success');
  };

  const gridColor = state.darkMode ? '#1E293B' : '#E2E8F0';
  const tickColor = state.darkMode ? '#94A3B8' : '#5B697E';

  // DASH-06 Guided Report Builder
  if (screen === 'DASH-06') {
    const previewData = [
      { unit: 'Finance Ops', completion: 99.8, cycle: 2.4 },
      { unit: 'Procurement', completion: 98.9, cycle: 3.8 },
      { unit: 'Legal & Risk', completion: 99.4, cycle: 3.1 },
    ];
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Live preview updates as you edit" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Guided Report Builder</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
              Assemble custom governance, SLA, and compliance exports with live preview.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => navigate('DASH-05')} className={SecondaryBtn}>Cancel</button>
            <button type="button" onClick={handleSaveReport} className={PrimaryBtn}>Run &amp; Save Report</button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-5 p-6 flex flex-col gap-4">
            <div>
              <label htmlFor="rep-name" className="block text-[13px] font-medium mb-1">Report Title</label>
              <input id="rep-name" value={builderName} onChange={e => setBuilderName(e.target.value)} className={InputClass} />
            </div>
            <div>
              <label htmlFor="rep-source" className="block text-[13px] font-medium mb-1">Data Source</label>
              <select id="rep-source" value={builderSource} onChange={e => setBuilderSource(e.target.value)} className={`${SelectClass} w-full py-2`}>
                <option>Workflow Executions</option>
                <option>Audit Trail &amp; Access Logs</option>
                <option>SLA Telemetry Warehouse</option>
                <option>Billing &amp; Seat Directory</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rep-group" className="block text-[13px] font-medium mb-1">Group By</label>
                <select id="rep-group" value={builderGroup} onChange={e => setBuilderGroup(e.target.value)} className={`${SelectClass} w-full py-2`}>
                  <option>Department</option>
                  <option>Business Unit</option>
                  <option>Location</option>
                </select>
              </div>
              <div>
                <label htmlFor="rep-cat" className="block text-[13px] font-medium mb-1">Category</label>
                <select
                  id="rep-cat"
                  value={builderCategory}
                  onChange={e => setBuilderCategory(e.target.value as typeof builderCategory)}
                  className={`${SelectClass} w-full py-2`}
                >
                  <option value="Compliance">Compliance</option>
                  <option value="Operations">Operations</option>
                  <option value="Security">Security</option>
                  <option value="Finance">Finance</option>
                </select>
              </div>
            </div>
          </Card>

          <Card className="lg:col-span-7 p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--ph-border)] pb-4">
              <div>
                <div className="font-mono text-[11px] text-blue-600 dark:text-blue-400 uppercase mb-0.5">Live Preview · Chart + Table</div>
                <h2 className="text-[18px] font-semibold">{builderName || 'Untitled Report'}</h2>
                <p className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">
                  Source: {builderSource} · Last 30 days · Grouped by {builderGroup}
                </p>
              </div>
              <StatusLabel status={builderCategory} tone="info" />
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={previewData}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis dataKey="unit" stroke={tickColor} fontSize={12} tickLine={false} axisLine={false} />
                  <YAxis domain={[95, 100]} stroke={tickColor} fontSize={12} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ backgroundColor: state.darkMode ? '#0F172A' : '#FFFFFF', borderColor: gridColor, borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="completion" name="Completion SLA %" fill="#2563EB" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-3 gap-3 text-[12.5px]">
              {previewData.map(r => (
                <div key={r.unit} className="p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
                  <div className="font-medium">{r.unit}</div>
                  <div className="font-mono text-[var(--ph-text-muted)] tabular-nums mt-0.5">{r.completion}% · {r.cycle}h</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  // DASH-07 Report Detail View
  if (screen === 'DASH-07' && activeReport) {
    const totalEvents = activeReport.rows.reduce((sum, r) => sum + r.events, 0);
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Completed · 1.2s query time" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1">
              <h1 className="text-[24px] font-semibold tracking-tight">{activeReport.name}</h1>
              <StatusLabel status="Completed" />
            </div>
            <p className="text-[13px] text-[var(--ph-text-muted)]">
              Owner: {activeReport.owner} · Generated {activeReport.generatedAt} · Scope: {activeReport.scope}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const ts = formatTimestampNow();
                setLastRefreshed(ts);
                toast(`Report snapshot refreshed at ${ts}`, 'success');
              }}
              className={SecondaryBtn}
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh{lastRefreshed ? ` (${lastRefreshed})` : ''}
            </button>
            <button
              type="button"
              onClick={() => {
                const link = `${window.location.origin}${window.location.pathname}#/DASH-07?reportId=${activeReport.id}`;
                void copyToClipboard(link).then(ok =>
                  toast(ok ? 'Share link copied to clipboard' : `Link: ${link}`, ok ? 'success' : 'info')
                );
              }}
              className={SecondaryBtn}
            >
              <Share2 className="w-3.5 h-3.5" /> Share
            </button>
            <button
              type="button"
              onClick={() => {
                setSchReport(activeReport.name);
                setScheduleModal(true);
              }}
              className={SecondaryBtn}
            >
              <Calendar className="w-3.5 h-3.5" /> Schedule
            </button>
            <button type="button" onClick={() => handleExportReport(activeReport)} className={PrimaryBtn}>
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-5">
            <div className="text-[13px] text-[var(--ph-text-muted)]">Total Audited Events</div>
            <div className="text-[30px] font-semibold tabular-nums mt-1">{totalEvents.toLocaleString()}</div>
          </Card>
          <Card className="p-5">
            <div className="text-[13px] text-[var(--ph-text-muted)]">Policy Exceptions</div>
            <div className="text-[30px] font-semibold tabular-nums mt-1">0</div>
          </Card>
          <Card className="p-5">
            <div className="text-[13px] text-[var(--ph-text-muted)]">MFA Coverage</div>
            <div className="text-[30px] font-semibold tabular-nums mt-1">100%</div>
          </Card>
        </div>

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase tracking-wide">
              <tr>
                <th className="px-5 py-3 font-medium">Business Unit</th>
                <th className="px-5 py-3 font-medium text-right">Events</th>
                <th className="px-5 py-3 font-medium text-right">SLA %</th>
                <th className="px-5 py-3 font-medium text-right">Avg Cycle</th>
                <th className="px-5 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {activeReport.rows.map(r => (
                <tr key={r.unit} className="hover:bg-[var(--ph-surface-secondary)]">
                  <td className="px-5 py-3.5 font-medium">{r.unit}</td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums">{r.events.toLocaleString()}</td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums">{r.sla}</td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[var(--ph-text-muted)]">{r.cycleTime}</td>
                  <td className="px-5 py-3.5"><StatusLabel status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Modal open={scheduleModal} onClose={() => setScheduleModal(false)} title="Create Scheduled Delivery" subtitle="DASH-08">
          <form onSubmit={handleCreateSchedule} className="flex flex-col gap-4">
            <div>
              <label htmlFor="sch-rep-d" className="block text-[13px] font-medium mb-1">Report</label>
              <input id="sch-rep-d" value={schReport} onChange={e => setSchReport(e.target.value)} className={InputClass} />
            </div>
            <div>
              <label htmlFor="sch-freq-d" className="block text-[13px] font-medium mb-1">Cadence</label>
              <select id="sch-freq-d" value={schFreq} onChange={e => setSchFreq(e.target.value)} className={`${SelectClass} w-full py-2`}>
                <option>Mon 08:00 UTC</option>
                <option>1st of Month</option>
                <option>Daily 06:00 UTC</option>
              </select>
            </div>
            <div>
              <label htmlFor="sch-rcp-d" className="block text-[13px] font-medium mb-1">Recipients</label>
              <input id="sch-rcp-d" value={schRecipients} onChange={e => setSchRecipients(e.target.value)} className={InputClass} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setScheduleModal(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Save Schedule</button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // DASH-08 Scheduled Deliveries
  if (screen === 'DASH-08') {
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`${state.schedules.length} active schedules`} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Scheduled Report Deliveries</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
              Automate recurring PDF and CSV exports to executive stakeholders and compliance groups.
            </p>
          </div>
          <button type="button" onClick={() => setScheduleModal(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> Create schedule
          </button>
        </div>

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase tracking-wide">
              <tr>
                <th className="px-5 py-3 font-medium">Report</th>
                <th className="px-5 py-3 font-medium">Schedule</th>
                <th className="px-5 py-3 font-medium">Recipients</th>
                <th className="px-5 py-3 font-medium">Next Run</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {state.schedules.map(s => (
                <tr key={s.id} className="hover:bg-[var(--ph-surface-secondary)]">
                  <td className="px-5 py-3.5">
                    <div className="font-medium">{s.reportName}</div>
                    <div className="text-[12px] text-[var(--ph-text-muted)]">Owner: {s.owner}</div>
                  </td>
                  <td className="px-5 py-3.5 font-mono text-[12px]">{s.schedule}</td>
                  <td className="px-5 py-3.5 text-[var(--ph-text-secondary)]">{s.recipients}</td>
                  <td className="px-5 py-3.5 font-mono text-[12px] tabular-nums">{s.nextRun}</td>
                  <td className="px-5 py-3.5"><StatusLabel status={s.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          updateState(prev => ({
                            ...prev,
                            schedules: prev.schedules.map(item =>
                              item.id === s.id ? { ...item, status: item.status === 'Active' ? 'Paused' : 'Active' } : item
                            ),
                          }));
                          toast(`${s.reportName} ${s.status === 'Active' ? 'paused' : 'resumed'}`);
                        }}
                        className={`${SecondaryBtn} py-1 px-2.5 text-[12px]`}
                      >
                        {s.status === 'Active' ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        {s.status === 'Active' ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(s.id)}
                        className="p-1.5 rounded-lg text-[var(--ph-text-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                        aria-label="Remove schedule"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Modal open={!!deleteTarget} onClose={() => setDeleteTarget(null)} title="Remove scheduled delivery?" subtitle="Confirm Action" maxWidth="max-w-md">
          <p className="text-[14px] text-[var(--ph-text-muted)] mb-5">
            This will stop future automated report emails to the assigned recipient group.
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteTarget(null)} className={SecondaryBtn}>Cancel</button>
            <button
              type="button"
              onClick={() => {
                updateState(prev => ({ ...prev, schedules: prev.schedules.filter(s => s.id !== deleteTarget) }));
                setDeleteTarget(null);
                toast('Scheduled delivery removed');
              }}
              className={DangerBtn}
            >
              Remove
            </button>
          </div>
        </Modal>

        <Modal open={scheduleModal} onClose={() => setScheduleModal(false)} title="Create Scheduled Delivery" subtitle="DASH-08">
          <form onSubmit={handleCreateSchedule} className="flex flex-col gap-4">
            <div>
              <label htmlFor="sch-rep-l" className="block text-[13px] font-medium mb-1">Report</label>
              <input id="sch-rep-l" value={schReport} onChange={e => setSchReport(e.target.value)} className={InputClass} />
            </div>
            <div>
              <label htmlFor="sch-freq-l" className="block text-[13px] font-medium mb-1">Cadence</label>
              <select id="sch-freq-l" value={schFreq} onChange={e => setSchFreq(e.target.value)} className={`${SelectClass} w-full py-2`}>
                <option>Mon 08:00 UTC</option>
                <option>1st of Month</option>
                <option>Alt Thu 14:00 UTC</option>
              </select>
            </div>
            <div>
              <label htmlFor="sch-rcp-l" className="block text-[13px] font-medium mb-1">Recipients</label>
              <input id="sch-rcp-l" value={schRecipients} onChange={e => setSchRecipients(e.target.value)} className={InputClass} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setScheduleModal(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Save Schedule</button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // DASH-05 Reports Overview
  const filteredReports = state.reports.filter(r => {
    const matchCat = categoryFilter === 'All' || r.category === categoryFilter;
    const matchQ = !search.trim() || r.name.toLowerCase().includes(search.toLowerCase()) || r.source.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchQ;
  });

  return (
    <div className="flex flex-col gap-6">
      <SubNavBar items={navItems} hint={`${filteredReports.length} reports available`} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Reports &amp; Analytics Library</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
            Inspect executive compliance summaries, build custom queries, and manage recurring exports.
          </p>
        </div>
        <button type="button" onClick={() => navigate('DASH-06')} className={PrimaryBtn}>
          <Plus className="w-4 h-4" /> New report
        </button>
      </div>

      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search reports by title or source..."
            className={`${InputClass} pl-9`}
          />
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--ph-surface-secondary)]">
          {['All', 'Compliance', 'Operations', 'Security', 'Finance'].map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'bg-white dark:bg-[#0F172A] text-[var(--ph-text-primary)] shadow-xs'
                  : 'text-[var(--ph-text-secondary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </Card>

      {filteredReports.length === 0 ? (
        <EmptyStateCard
          icon={<FileBarChart className="w-5 h-5" />}
          title="No reports match your search"
          description="Try clearing your search query or create a new custom report in the builder."
          actionLabel="Reset filters"
          onAction={() => {
            setSearch('');
            setCategoryFilter('All');
          }}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredReports.map(rep => (
            <Card key={rep.id} className="p-5 flex flex-col justify-between gap-4 hover:border-blue-500 transition-colors">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <button
                    type="button"
                    onClick={() => navigate('DASH-07', { reportId: rep.id })}
                    className="text-left text-[16px] font-semibold text-[var(--ph-text-primary)] hover:text-blue-600 dark:hover:text-blue-400"
                  >
                    {rep.name}
                  </button>
                  <p className="text-[12px] text-[var(--ph-text-muted)] mt-1">
                    {rep.source} · Owner: {rep.owner}
                  </p>
                </div>
                <StatusLabel status={rep.category} tone="info" />
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[var(--ph-border)] text-[12px]">
                <span className="font-mono text-[var(--ph-text-muted)]">Generated {rep.generatedAt}</span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => handleExportReport(rep)} className="text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)] font-medium">
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('DASH-07', { reportId: rep.id })}
                    className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                  >
                    Open detail →
                  </button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
