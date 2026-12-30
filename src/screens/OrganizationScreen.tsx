import React, { useState } from 'react';
import {
  Plus,
  Building2,
  MapPin,
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  Download,
  Users,
  Trash2,
} from 'lucide-react';
import { useApp, exportToCsv } from '../context/AppContext';
import { generateId } from '../lib/utils';
import {
  Card,
  PrimaryBtn,
  SecondaryBtn,
  StatusLabel,
  Avatar,
  SubNavBar,
  Drawer,
  InputClass,
  SelectClass,
} from '../components/ui';

export const OrganizationScreen: React.FC = () => {
  const { state, screen, navigate, updateState, selectedDeptId, selectedTeamId, toast } = useApp();
  const [buStatusFilter, setBuStatusFilter] = useState<'All' | 'Active' | 'Archived'>('All');
  const [deptBuFilter, setDeptBuFilter] = useState('All Business Units');
  const [expandedBu, setExpandedBu] = useState<Record<string, boolean>>({ 'bu-na': true, 'bu-emea': true });

  // Drawers
  const [buDrawer, setBuDrawer] = useState(false);
  const [buName, setBuName] = useState('');
  const [buCode, setBuCode] = useState('');
  const [buLead, setBuLead] = useState('Elena Vance');

  const [deptDrawer, setDeptDrawer] = useState(false);
  const [dName, setDName] = useState('');
  const [dCode, setDCode] = useState('');
  const [dBu, setDBu] = useState('North America Commercial');
  const [dHead, setDHead] = useState('Marcus Chen');

  const [memberDrawer, setMemberDrawer] = useState(false);
  const [memName, setMemName] = useState('');
  const [memEmail, setMemEmail] = useState('');
  const [memRole, setMemRole] = useState('Analyst');

  const [locDrawer, setLocDrawer] = useState(false);
  const [locName, setLocName] = useState('');
  const [locCode, setLocCode] = useState('');
  const [locType, setLocType] = useState<'Primary HQ' | 'Regional Hub' | 'Branch Office'>('Branch Office');
  const [locAddress, setLocAddress] = useState('');
  const [locTimezone, setLocTimezone] = useState('UTC+00:00');
  const [locCapacity, setLocCapacity] = useState('120');

  // Local profile edit state
  const [profile, setProfile] = useState(state.orgProfile);
  const totalActiveMembers = state.businessUnits
    .filter(b => b.status === 'Active')
    .reduce((sum, b) => sum + b.membersCount, 0);

  const activeDept = state.departments.find(d => d.id === selectedDeptId) || state.departments[0];
  const activeTeam = state.teams.find(t => t.id === selectedTeamId) || state.teams[0];

  const navItems = [
    { id: 'ORG-01', label: 'Overview', active: screen === 'ORG-01', onClick: () => navigate('ORG-01') },
    { id: 'ORG-02', label: 'Profile', active: screen === 'ORG-02', onClick: () => navigate('ORG-02') },
    { id: 'ORG-03', label: 'Business Units', active: screen === 'ORG-03', onClick: () => navigate('ORG-03') },
    { id: 'ORG-04', label: 'Departments', active: screen === 'ORG-04' || screen === 'ORG-05', onClick: () => navigate('ORG-04') },
    { id: 'ORG-06', label: 'Locations', active: screen === 'ORG-06', onClick: () => navigate('ORG-06') },
    { id: 'ORG-07', label: 'Teams', active: screen === 'ORG-07' || screen === 'ORG-08', onClick: () => navigate('ORG-07') },
    { id: 'ORG-09', label: 'Hierarchy', active: screen === 'ORG-09', onClick: () => navigate('ORG-09') },
    { id: 'ORG-10', label: 'Settings', active: screen === 'ORG-10', onClick: () => navigate('ORG-10') },
  ];

  // ORG-02 Profile
  if (screen === 'ORG-02') {
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`Tenant ID: ${state.orgProfile.tenantId}`} />
        <Card className="p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <span className="w-12 h-12 rounded-xl bg-[#172554] dark:bg-blue-600 text-white flex items-center justify-center font-semibold text-[16px]">MG</span>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-[22px] font-semibold">{state.orgProfile.legalName}</h1>
                <StatusLabel status="Verified Enterprise" tone="success" />
              </div>
              <p className="text-[13px] text-[var(--ph-text-muted)] mt-0.5 font-mono">
                {state.orgProfile.tenantId} · Domain: {state.orgProfile.domain}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              updateState(prev => ({ ...prev, orgProfile: profile }));
              toast('Organization profile saved', 'success');
            }}
            className={PrimaryBtn}
          >
            Save profile
          </button>
        </Card>

        <Card className="p-6">
          <h2 className="text-[16px] font-semibold mb-4">Corporate Identity &amp; Registration</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium mb-1">Legal Name *</label>
              <input value={profile.legalName} onChange={e => setProfile({ ...profile, legalName: e.target.value })} className={InputClass} />
            </div>
            <div>
              <label className="block text-[13px] font-medium mb-1">Primary Domain *</label>
              <input value={profile.domain} onChange={e => setProfile({ ...profile, domain: e.target.value })} className={InputClass} />
            </div>
            <div>
              <label className="block text-[13px] font-medium mb-1">Industry Classification</label>
              <select value={profile.industry} onChange={e => setProfile({ ...profile, industry: e.target.value })} className={`${SelectClass} w-full py-2`}>
                <option>Enterprise Financial &amp; Supply Chain Technology</option>
                <option>Global Manufacturing &amp; Logistics</option>
                <option>Professional Services</option>
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-medium mb-1">Primary Headquarters</label>
              <select value={profile.headquarters} onChange={e => setProfile({ ...profile, headquarters: e.target.value })} className={`${SelectClass} w-full py-2`}>
                <option>New York HQ (350 Hudson St, NY)</option>
                <option>London Hub (22 Bishopsgate, UK)</option>
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-medium mb-1">Default Reporting Timezone</label>
              <select value={profile.timezone} onChange={e => setProfile({ ...profile, timezone: e.target.value })} className={`${SelectClass} w-full py-2`}>
                <option>UTC-05:00 · America/New_York</option>
                <option>UTC+00:00 · Europe/London</option>
                <option>UTC+08:00 · Asia/Singapore</option>
              </select>
            </div>
            <div>
              <label className="block text-[13px] font-medium mb-1">Tax / Registration ID</label>
              <input value={profile.taxId} onChange={e => setProfile({ ...profile, taxId: e.target.value })} className={`${InputClass} font-mono`} />
            </div>
          </div>
        </Card>
      </div>
    );
  }

  // ORG-03 Business Units
  if (screen === 'ORG-03') {
    const visibleUnits = state.businessUnits.filter(b => buStatusFilter === 'All' || b.status === buStatusFilter);
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`Showing ${visibleUnits.length} business units`} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Business Units</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Top-level operational divisions governing departments and regional budgets.</p>
          </div>
          <div className="flex items-center gap-2.5">
            <select value={buStatusFilter} onChange={e => setBuStatusFilter(e.target.value as typeof buStatusFilter)} className={SelectClass}>
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Archived">Archived</option>
            </select>
            <button type="button" onClick={() => setBuDrawer(true)} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> Add Business Unit
            </button>
          </div>
        </div>

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Business Unit</th>
                <th className="px-5 py-3 font-medium">Code</th>
                <th className="px-5 py-3 font-medium">Executive Lead</th>
                <th className="px-5 py-3 font-medium text-right">Depts</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {visibleUnits.map(b => (
                <tr key={b.id} className="hover:bg-[var(--ph-surface-secondary)]">
                  <td className="px-5 py-3.5 font-medium">{b.name}</td>
                  <td className="px-5 py-3.5 font-mono text-[12px] text-[var(--ph-text-muted)]">{b.code}</td>
                  <td className="px-5 py-3.5">{b.lead}</td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums">{b.departmentsCount}</td>
                  <td className="px-5 py-3.5"><StatusLabel status={b.status} /></td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-3 text-[12px] font-medium">
                      <button type="button" onClick={() => navigate('ORG-04')} className="text-blue-600 dark:text-blue-400 hover:underline">
                        Departments
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          updateState(prev => ({
                            ...prev,
                            businessUnits: prev.businessUnits.map(item =>
                              item.id === b.id ? { ...item, status: item.status === 'Active' ? 'Archived' : 'Active' } : item
                            ),
                          }));
                          toast(`${b.name} ${b.status === 'Active' ? 'archived' : 'restored'}`);
                        }}
                        className="text-[var(--ph-text-secondary)] hover:underline"
                      >
                        {b.status === 'Active' ? 'Archive' : 'Restore'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Drawer open={buDrawer} onClose={() => setBuDrawer(false)} title="Add Business Unit" subtitle="ORG-03">
          <form
            onSubmit={e => {
              e.preventDefault();
              if (!buName.trim()) return;
              updateState(prev => ({
                ...prev,
                businessUnits: [
                  {
                    id: generateId('bu'),
                    name: buName.trim(),
                    code: buCode.trim() || 'BU-NEW',
                    lead: buLead,
                    departmentsCount: 0,
                    membersCount: 0,
                    status: 'Active',
                  },
                  ...prev.businessUnits,
                ],
              }));
              setBuName('');
              setBuCode('');
              setBuDrawer(false);
              toast('Business unit added', 'success');
            }}
            className="flex flex-col gap-4"
          >
            <div><label htmlFor="bu-name" className="block text-[13px] font-medium mb-1">Unit Name *</label><input id="bu-name" required value={buName} onChange={e => setBuName(e.target.value)} className={InputClass} /></div>
            <div><label htmlFor="bu-code" className="block text-[13px] font-medium mb-1">Code</label><input id="bu-code" value={buCode} onChange={e => setBuCode(e.target.value)} placeholder="BU-NORDICS" className={InputClass} /></div>
            <div><label htmlFor="bu-lead" className="block text-[13px] font-medium mb-1">Executive Lead</label><input id="bu-lead" value={buLead} onChange={e => setBuLead(e.target.value)} className={InputClass} /></div>
            <div className="flex justify-end gap-2 pt-4 border-t border-[var(--ph-border)]">
              <button type="button" onClick={() => setBuDrawer(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Create Business Unit</button>
            </div>
          </form>
        </Drawer>
      </div>
    );
  }

  // ORG-05 Department Detail
  if (screen === 'ORG-05') {
    const deptTeams = state.teams.filter(t => t.department === activeDept.name);
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={activeDept.code} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <button type="button" onClick={() => navigate('ORG-04')} className="inline-flex items-center gap-1 text-[12px] font-medium text-blue-600 dark:text-blue-400 hover:underline mb-1">
              <ArrowLeft className="w-3 h-3" /> Back to Departments
            </button>
            <div className="flex items-center gap-2.5">
              <h1 className="text-[24px] font-semibold tracking-tight">{activeDept.name}</h1>
              <StatusLabel status={activeDept.status} />
            </div>
            <p className="text-[13px] text-[var(--ph-text-muted)] mt-1">
              Business Unit: {activeDept.businessUnit} · Head: {activeDept.head} · Primary Location: {activeDept.location}
            </p>
          </div>
          <button type="button" onClick={() => navigate('ORG-07')} className={PrimaryBtn}>Manage Teams</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Assigned Teams</div><div className="text-[28px] font-semibold tabular-nums mt-1">{activeDept.teamsCount}</div></Card>
          <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Total Members</div><div className="text-[28px] font-semibold tabular-nums mt-1">{activeDept.membersCount}</div></Card>
          <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Cost Center</div><div className="text-[24px] font-mono font-semibold mt-1.5">{activeDept.costCenter}</div></Card>
        </div>

        <Card className="overflow-x-auto">
          <div className="p-5 border-b border-[var(--ph-border)]">
            <h2 className="text-[16px] font-semibold">Assigned Teams</h2>
          </div>
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Team</th>
                <th className="px-5 py-3 font-medium">Lead</th>
                <th className="px-5 py-3 font-medium">Location</th>
                <th className="px-5 py-3 font-medium text-right">Members</th>
                <th className="px-5 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {deptTeams.map(t => (
                <tr key={t.id} className="hover:bg-[var(--ph-surface-secondary)]">
                  <td className="px-5 py-3.5 font-medium">{t.name}</td>
                  <td className="px-5 py-3.5">{t.lead}</td>
                  <td className="px-5 py-3.5 text-[var(--ph-text-muted)]">{t.location}</td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums">{t.members.length}</td>
                  <td className="px-5 py-3.5 text-right">
                    <button type="button" onClick={() => navigate('ORG-08', { teamId: t.id })} className="text-blue-600 dark:text-blue-400 font-medium hover:underline">
                      View Team
                    </button>
                  </td>
                </tr>
              ))}
              {deptTeams.length === 0 && (
                <tr><td colSpan={5} className="px-5 py-6 text-center text-[var(--ph-text-muted)]">No teams directly listed in this department yet.</td></tr>
              )}
            </tbody>
          </table>
        </Card>
      </div>
    );
  }

  // ORG-04 Departments
  if (screen === 'ORG-04') {
    const visibleDepts = state.departments.filter(d => deptBuFilter === 'All Business Units' || d.businessUnit === deptBuFilter);
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`Showing ${visibleDepts.length} departments`} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Departments</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Functional departments assigned to Business Units and primary office locations.</p>
          </div>
          <div className="flex items-center gap-2.5">
            <select value={deptBuFilter} onChange={e => setDeptBuFilter(e.target.value)} className={SelectClass}>
              <option>All Business Units</option>
              {state.businessUnits.filter(b => b.status === 'Active').map(b => (
                <option key={b.id}>{b.name}</option>
              ))}
            </select>
            <button type="button" onClick={() => setDeptDrawer(true)} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> Create Department
            </button>
          </div>
        </div>

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Department</th>
                <th className="px-5 py-3 font-medium">Business Unit</th>
                <th className="px-5 py-3 font-medium">Head</th>
                <th className="px-5 py-3 font-medium text-right">Teams</th>
                <th className="px-5 py-3 font-medium text-right">Members</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {visibleDepts.map(d => (
                <tr key={d.id} className="hover:bg-[var(--ph-surface-secondary)]">
                  <td className="px-5 py-3.5">
                    <button type="button" onClick={() => navigate('ORG-05', { deptId: d.id })} className="font-semibold text-blue-700 dark:text-blue-400 hover:underline">
                      {d.name}
                    </button>
                    <div className="font-mono text-[11px] text-[var(--ph-text-muted)]">{d.code}</div>
                  </td>
                  <td className="px-5 py-3.5 text-[var(--ph-text-secondary)]">{d.businessUnit}</td>
                  <td className="px-5 py-3.5">{d.head}</td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums">{d.teamsCount}</td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums">{d.membersCount}</td>
                  <td className="px-5 py-3.5"><StatusLabel status={d.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    <button type="button" onClick={() => navigate('ORG-05', { deptId: d.id })} className="text-blue-600 dark:text-blue-400 font-medium hover:underline">
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Drawer open={deptDrawer} onClose={() => setDeptDrawer(false)} title="Create Department" subtitle="ORG-04">
          <form
            onSubmit={e => {
              e.preventDefault();
              if (!dName.trim()) return;
              updateState(prev => ({
                ...prev,
                departments: [
                  {
                    id: generateId('dpt'),
                    name: dName.trim(),
                    code: dCode.trim() || 'DPT-NEW',
                    businessUnit: dBu,
                    head: dHead,
                    location: 'New York HQ',
                    teamsCount: 0,
                    membersCount: 1,
                    costCenter: 'CC-8100',
                    status: 'Active',
                  },
                  ...prev.departments,
                ],
              }));
              setDName('');
              setDCode('');
              setDeptDrawer(false);
              toast('Department created', 'success');
            }}
            className="flex flex-col gap-4"
          >
            <div><label htmlFor="dept-name" className="block text-[13px] font-medium mb-1">Department Name *</label><input id="dept-name" required value={dName} onChange={e => setDName(e.target.value)} className={InputClass} /></div>
            <div><label htmlFor="dept-code" className="block text-[13px] font-medium mb-1">Code</label><input id="dept-code" value={dCode} onChange={e => setDCode(e.target.value)} placeholder="DPT-REV" className={InputClass} /></div>
            <div>
              <label htmlFor="dept-bu" className="block text-[13px] font-medium mb-1">Business Unit</label>
              <select id="dept-bu" value={dBu} onChange={e => setDBu(e.target.value)} className={`${SelectClass} w-full py-2`}>
                {state.businessUnits.filter(b => b.status === 'Active').map(b => <option key={b.id}>{b.name}</option>)}
              </select>
            </div>
            <div><label htmlFor="dept-head" className="block text-[13px] font-medium mb-1">Department Head</label><input id="dept-head" value={dHead} onChange={e => setDHead(e.target.value)} className={InputClass} /></div>
            <div className="flex justify-end gap-2 pt-4 border-t border-[var(--ph-border)]">
              <button type="button" onClick={() => setDeptDrawer(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Create Department</button>
            </div>
          </form>
        </Drawer>
      </div>
    );
  }

  // ORG-06 Locations
  if (screen === 'ORG-06') {
    const handleAddLocation = (e: React.FormEvent) => {
      e.preventDefault();
      if (!locName.trim()) return;
      const cap = Math.max(1, parseInt(locCapacity, 10) || 100);
      updateState(prev => ({
        ...prev,
        locations: [
          ...prev.locations,
          {
            id: generateId('loc'),
            name: locName.trim(),
            code: locCode.trim().toUpperCase() || `LOC-${locName.trim().slice(0, 3).toUpperCase()}`,
            type: locType,
            address: locAddress.trim() || 'Address pending confirmation',
            timezone: locTimezone,
            teamsCount: 0,
            usedSeats: 0,
            capacitySeats: cap,
          },
        ],
      }));
      setLocName('');
      setLocCode('');
      setLocAddress('');
      setLocCapacity('120');
      setLocDrawer(false);
      toast(`Added location "${locName.trim()}"`, 'success');
    };

    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`${state.locations.length} global hubs`} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Locations</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Physical offices, regional hubs, and seat capacity allocations.</p>
          </div>
          <button type="button" onClick={() => setLocDrawer(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> Add Location
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {state.locations.map(loc => {
            const pct = Math.round((loc.usedSeats / Math.max(1, loc.capacitySeats)) * 100);
            return (
              <Card key={loc.id} className="p-5 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-[16px] font-semibold flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      {loc.name}
                    </h2>
                    <StatusLabel status={loc.type} />
                  </div>
                  <p className="text-[13px] text-[var(--ph-text-muted)] mt-2">{loc.address}</p>
                  <p className="font-mono text-[11px] text-[var(--ph-text-muted)] mt-1">
                    {loc.code} · {loc.timezone} · {loc.teamsCount} Teams
                  </p>
                </div>
                <div className="pt-3 border-t border-[var(--ph-border)]">
                  <div className="flex items-center justify-between text-[12px] mb-1.5">
                    <span className="text-[var(--ph-text-muted)]">Seat capacity</span>
                    <span className="font-mono font-medium tabular-nums">
                      {loc.usedSeats} / {loc.capacitySeats} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--ph-surface-secondary)] overflow-hidden">
                    <div className={`h-full rounded-full ${pct > 85 ? 'bg-amber-500' : 'bg-blue-600'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>

        <Drawer open={locDrawer} onClose={() => setLocDrawer(false)} title="Add Location" subtitle="ORG-06">
          <form onSubmit={handleAddLocation} className="flex flex-col gap-4">
            <div>
              <label htmlFor="loc-name" className="block text-[13px] font-medium mb-1">Location Name *</label>
              <input id="loc-name" required value={locName} onChange={e => setLocName(e.target.value)} placeholder="Dublin Hub" className={InputClass} />
            </div>
            <div>
              <label htmlFor="loc-code" className="block text-[13px] font-medium mb-1">Code</label>
              <input id="loc-code" value={locCode} onChange={e => setLocCode(e.target.value)} placeholder="LOC-DUB" className={InputClass} />
            </div>
            <div>
              <label htmlFor="loc-type" className="block text-[13px] font-medium mb-1">Location Type</label>
              <select id="loc-type" value={locType} onChange={e => setLocType(e.target.value as typeof locType)} className={`${SelectClass} w-full py-2`}>
                <option value="Primary HQ">Primary HQ</option>
                <option value="Regional Hub">Regional Hub</option>
                <option value="Branch Office">Branch Office</option>
              </select>
            </div>
            <div>
              <label htmlFor="loc-addr" className="block text-[13px] font-medium mb-1">Address</label>
              <input id="loc-addr" value={locAddress} onChange={e => setLocAddress(e.target.value)} placeholder="Grand Canal Dock, Dublin" className={InputClass} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="loc-tz" className="block text-[13px] font-medium mb-1">Timezone</label>
                <select id="loc-tz" value={locTimezone} onChange={e => setLocTimezone(e.target.value)} className={`${SelectClass} w-full py-2`}>
                  <option>UTC-05:00</option>
                  <option>UTC+00:00</option>
                  <option>UTC+01:00</option>
                  <option>UTC+08:00</option>
                  <option>UTC+09:00</option>
                </select>
              </div>
              <div>
                <label htmlFor="loc-cap" className="block text-[13px] font-medium mb-1">Seat Capacity</label>
                <input id="loc-cap" type="number" min={1} max={10000} value={locCapacity} onChange={e => setLocCapacity(e.target.value)} className={InputClass} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4 border-t border-[var(--ph-border)]">
              <button type="button" onClick={() => setLocDrawer(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Create Location</button>
            </div>
          </form>
        </Drawer>
      </div>
    );
  }

  // ORG-08 Team Detail
  if (screen === 'ORG-08') {
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={activeTeam.code} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <button type="button" onClick={() => navigate('ORG-07')} className="inline-flex items-center gap-1 text-[12px] font-medium text-blue-600 dark:text-blue-400 hover:underline mb-1">
              <ArrowLeft className="w-3 h-3" /> Back to Teams
            </button>
            <div className="flex items-center gap-2.5">
              <h1 className="text-[24px] font-semibold tracking-tight">{activeTeam.name}</h1>
              <StatusLabel status={activeTeam.status} />
            </div>
            <p className="text-[13px] text-[var(--ph-text-muted)] mt-1">
              Department: {activeTeam.department} · Lead: {activeTeam.lead} · Location: {activeTeam.location}
            </p>
          </div>
          <button type="button" onClick={() => setMemberDrawer(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> Add Member
          </button>
        </div>

        <Card className="overflow-x-auto">
          <div className="p-5 border-b border-[var(--ph-border)] flex items-center justify-between">
            <h2 className="text-[16px] font-semibold">Team Roster ({activeTeam.members.length})</h2>
            <button type="button" onClick={() => navigate('IAM-01')} className="text-[13px] font-medium text-blue-600 dark:text-blue-400 hover:underline">
              Open User Directory
            </button>
          </div>
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Member</th>
                <th className="px-5 py-3 font-medium">Email</th>
                <th className="px-5 py-3 font-medium">Team Role</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {activeTeam.members.map(m => (
                <tr key={m.id} className="hover:bg-[var(--ph-surface-secondary)]">
                  <td className="px-5 py-3.5 font-medium">{m.name}</td>
                  <td className="px-5 py-3.5 text-[var(--ph-text-muted)]">{m.email}</td>
                  <td className="px-5 py-3.5">{m.role}</td>
                  <td className="px-5 py-3.5"><StatusLabel status={m.status} /></td>
                  <td className="px-5 py-3.5 text-right">
                    {m.role === 'Team Lead' ? (
                      <span className="text-[12px] text-[var(--ph-text-muted)]">Primary Lead</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          updateState(prev => ({
                            ...prev,
                            teams: prev.teams.map(t =>
                              t.id === activeTeam.id ? { ...t, members: t.members.filter(x => x.id !== m.id) } : t
                            ),
                          }));
                          toast(`Removed ${m.name} from ${activeTeam.name}`);
                        }}
                        className="text-red-600 dark:text-red-400 hover:underline inline-flex items-center gap-1 text-[12px]"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Drawer open={memberDrawer} onClose={() => setMemberDrawer(false)} title={`Add Member — ${activeTeam.name}`} subtitle="ORG-08">
          <form
            onSubmit={e => {
              e.preventDefault();
              if (!memName.trim() || !memEmail.includes('@')) return;
              updateState(prev => ({
                ...prev,
                teams: prev.teams.map(t =>
                  t.id === activeTeam.id
                    ? {
                        ...t,
                        members: [
                          ...t.members,
                          { id: generateId('m'), name: memName.trim(), email: memEmail.trim(), role: memRole, status: 'Active' },
                        ],
                      }
                    : t
                ),
              }));
              setMemName('');
              setMemEmail('');
              setMemberDrawer(false);
              toast(`Added ${memName} to ${activeTeam.name}`, 'success');
            }}
            className="flex flex-col gap-4"
          >
            <div><label htmlFor="mem-name" className="block text-[13px] font-medium mb-1">Full Name *</label><input id="mem-name" required value={memName} onChange={e => setMemName(e.target.value)} className={InputClass} /></div>
            <div><label htmlFor="mem-email" className="block text-[13px] font-medium mb-1">Work Email *</label><input id="mem-email" required type="email" value={memEmail} onChange={e => setMemEmail(e.target.value)} className={InputClass} /></div>
            <div><label htmlFor="mem-role" className="block text-[13px] font-medium mb-1">Team Role</label><input id="mem-role" value={memRole} onChange={e => setMemRole(e.target.value)} className={InputClass} /></div>
            <div className="flex justify-end gap-2 pt-4 border-t border-[var(--ph-border)]">
              <button type="button" onClick={() => setMemberDrawer(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Add to Team</button>
            </div>
          </form>
        </Drawer>
      </div>
    );
  }

  // ORG-07 Teams
  if (screen === 'ORG-07') {
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`${state.teams.length} active squads`} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Teams</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Operational squads with assigned leads, locations, and member rosters.</p>
          </div>
          <button type="button" onClick={() => navigate('ORG-08', { teamId: state.teams[0].id })} className={PrimaryBtn}>
            <Users className="w-4 h-4" /> Inspect Team Roster
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {state.teams.map(t => (
            <Card key={t.id} className="p-5 flex flex-col justify-between gap-4 hover:border-blue-500 transition-colors">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="text-[16px] font-semibold">{t.name}</h2>
                    <div className="font-mono text-[11px] text-[var(--ph-text-muted)]">{t.code}</div>
                  </div>
                  <StatusLabel status={t.status} />
                </div>
                <p className="text-[13px] text-[var(--ph-text-muted)] mt-2">{t.department} · {t.location}</p>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[var(--ph-border)] text-[12px]">
                <span className="text-[var(--ph-text-secondary)]">Lead: <strong>{t.lead}</strong> · {t.members.length} members</span>
                <button type="button" onClick={() => navigate('ORG-08', { teamId: t.id })} className="text-blue-600 dark:text-blue-400 font-medium hover:underline">
                  View Team
                </button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  // ORG-09 Organization Hierarchy
  if (screen === 'ORG-09') {
    const activeUnits = state.businessUnits.filter(b => b.status === 'Active');
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Expand business units to view child departments" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Organization Hierarchy</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Reporting structure and entity relationships across Business Units, Departments, and Teams.</p>
          </div>
          <button type="button" onClick={() => navigate('ORG-04')} className={SecondaryBtn}>Manage Departments</button>
        </div>

        <Card className="p-6 flex flex-col gap-4">
          <div className="p-4 rounded-xl bg-[#172554] text-white flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center font-semibold">MG</span>
              <div>
                <div className="text-[16px] font-semibold">{state.orgProfile.legalName}</div>
                <div className="text-[12px] text-blue-200">{activeUnits.length} Business Units · {state.departments.length} Depts · {totalActiveMembers} Members</div>
              </div>
            </div>
            <StatusLabel status="Root Tenant" tone="info" />
          </div>

          <div className="pl-4 md:pl-8 flex flex-col gap-3 border-l border-[var(--ph-border)] ml-5">
            {activeUnits.map(bu => {
              const depts = state.departments.filter(d => d.businessUnit === bu.name);
              const open = !!expandedBu[bu.id];
              return (
                <div key={bu.id} className="border border-[var(--ph-border)] rounded-xl bg-[var(--ph-surface-secondary)]/50">
                  <button
                    type="button"
                    onClick={() => setExpandedBu(prev => ({ ...prev, [bu.id]: !prev[bu.id] }))}
                    className="w-full p-4 flex items-center justify-between gap-4 text-left"
                  >
                    <div className="flex items-center gap-3">
                      {open ? <ChevronDown className="w-4 h-4 text-[var(--ph-text-muted)]" /> : <ChevronRight className="w-4 h-4 text-[var(--ph-text-muted)]" />}
                      <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <div>
                        <div className="font-semibold text-[14px]">{bu.name} <span className="font-mono text-[11px] text-[var(--ph-text-muted)] ml-1">{bu.code}</span></div>
                        <div className="text-[12px] text-[var(--ph-text-muted)]">Lead: {bu.lead} · {bu.membersCount} members</div>
                      </div>
                    </div>
                    <span className="text-[12px] text-[var(--ph-text-muted)] tabular-nums">{depts.length} Depts</span>
                  </button>
                  {open && depts.length > 0 && (
                    <div className="px-4 pb-4 pl-11 flex flex-col gap-2">
                      {depts.map(d => (
                        <div key={d.id} className="p-3 rounded-lg bg-white dark:bg-[#0F172A] border border-[var(--ph-border)] flex items-center justify-between gap-3">
                          <div>
                            <div className="text-[13px] font-medium">{d.name}</div>
                            <div className="text-[12px] text-[var(--ph-text-muted)]">Head: {d.head} · {d.teamsCount} Teams · {d.membersCount} Members</div>
                          </div>
                          <button type="button" onClick={() => navigate('ORG-05', { deptId: d.id })} className="text-[12px] font-medium text-blue-600 dark:text-blue-400 hover:underline">
                            Inspect
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    );
  }

  // ORG-10 Settings
  if (screen === 'ORG-10') {
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Tenant Governance Controls" />
        <h1 className="text-[24px] font-semibold tracking-tight">Organization Settings</h1>
        <Card className="p-6 flex flex-col gap-5">
          <h2 className="text-[16px] font-semibold">Governance &amp; Approval Rules</h2>
          {[
            {
              key: 'enforceMfa' as const,
              title: 'Enforce organization-wide MFA',
              desc: 'Require TOTP or hardware security keys for all active users.',
            },
            {
              key: 'dualControlArchiving' as const,
              title: 'Dual-control archiving',
              desc: 'Require two Org Admins to approve archiving of business units or departments.',
            },
            {
              key: 'autoApprovals' as const,
              title: 'Automated workflow routing',
              desc: 'Automatically escalate pending requests older than 24 hours to the department head.',
            },
          ].map(rule => (
            <label key={rule.key} className="p-4 rounded-xl border border-[var(--ph-border)] flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-[14px] font-medium">{rule.title}</div>
                <div className="text-[13px] text-[var(--ph-text-muted)]">{rule.desc}</div>
              </div>
              <input
                type="checkbox"
                checked={state.orgProfile[rule.key]}
                onChange={e => {
                  const val = e.target.checked;
                  updateState(prev => ({ ...prev, orgProfile: { ...prev.orgProfile, [rule.key]: val } }));
                  toast('Governance setting updated', 'success');
                }}
                className="w-4 h-4 rounded text-blue-600"
              />
            </label>
          ))}

          <div className="pt-4 border-t border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-[15px] font-semibold">Directory Export &amp; Cache</h3>
              <p className="text-[13px] text-[var(--ph-text-muted)]">Download full organization structure as CSV snapshot.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                exportToCsv(
                  'meridian-organization-structure.csv',
                  ['Department', 'Code', 'Business Unit', 'Head', 'Members', 'Cost Center'],
                  state.departments.map(d => [d.name, d.code, d.businessUnit, d.head, d.membersCount, d.costCenter])
                );
                toast('Organization directory exported (CSV)', 'success');
              }}
              className={SecondaryBtn}
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </div>
        </Card>
      </div>
    );
  }

  // ORG-01 Organization Overview (Default)
  return (
    <div className="flex flex-col gap-6">
      <SubNavBar items={navItems} hint={state.orgProfile.legalName} />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Organization Overview</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
            Structural overview of business units, departments, teams, and global office capacity.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button type="button" onClick={() => navigate('ORG-09')} className={SecondaryBtn}>View Hierarchy</button>
          <button type="button" onClick={() => navigate('ORG-02')} className={PrimaryBtn}>Edit Profile</button>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Business Units</div><div className="text-[28px] font-semibold tabular-nums mt-1">{state.businessUnits.filter(b => b.status === 'Active').length}</div><div className="text-[12px] text-[var(--ph-text-muted)]">Active divisions</div></Card>
        <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Departments</div><div className="text-[28px] font-semibold tabular-nums mt-1">{state.departments.length}</div><div className="text-[12px] text-[var(--ph-text-muted)]">100% lead assigned</div></Card>
        <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Active Teams</div><div className="text-[28px] font-semibold tabular-nums mt-1">{state.teams.length}</div><div className="text-[12px] text-[var(--ph-text-muted)]">Across {state.locations.length} hubs</div></Card>
        <Card className="p-5"><div className="text-[12px] text-[var(--ph-text-muted)]">Total Members</div><div className="text-[28px] font-semibold tabular-nums mt-1">{totalActiveMembers}</div><div className="text-[12px] text-[var(--ph-text-muted)]">Active division seats</div></Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-7 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[18px] font-semibold">Business Unit Footprint</h2>
            <button type="button" onClick={() => navigate('ORG-03')} className="text-[13px] font-medium text-blue-600 dark:text-blue-400 hover:underline">
              All units
            </button>
          </div>
          <div className="flex flex-col gap-4">
            {state.businessUnits.filter(b => b.status === 'Active').map(bu => {
              const pct = Math.round((bu.membersCount / 220) * 100);
              return (
                <div key={bu.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="font-medium">{bu.name} <span className="text-[var(--ph-text-muted)] font-mono text-[11px]">{bu.code}</span></span>
                    <span className="font-mono text-[12px] text-[var(--ph-text-muted)] tabular-nums">{bu.membersCount} members · {bu.departmentsCount} depts</span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--ph-surface-secondary)] overflow-hidden">
                    <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.min(pct, 100)}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card className="lg:col-span-5 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-[18px] font-semibold">Recent Changes</h2>
            <button type="button" onClick={() => navigate('SEC-02')} className="text-[13px] font-medium text-blue-600 dark:text-blue-400 hover:underline">
              Audit log
            </button>
          </div>
          <div className="flex flex-col divide-y divide-[var(--ph-border)] text-[13px]">
            <div className="py-3">
              <div className="font-medium">Team created: Treasury Ops</div>
              <div className="text-[12px] text-[var(--ph-text-muted)]">Added under Finance &amp; Treasury by David Park · 2h ago</div>
            </div>
            <div className="py-3">
              <div className="font-medium">Location capacity updated</div>
              <div className="text-[12px] text-[var(--ph-text-muted)]">London Hub expanded from 260 to 310 seats · Yesterday</div>
            </div>
            <div className="py-3">
              <div className="font-medium">Unit archived: LATAM Pilot</div>
              <div className="text-[12px] text-[var(--ph-text-muted)]">Dual-approval completed by Elena Vance &amp; Marcus Chen · Dec 24</div>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
};
