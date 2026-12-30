import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Download,
  UserPlus,
  ArrowLeft,
  ShieldCheck,
  Laptop,
  History,
  KeyRound,
  Users,
} from 'lucide-react';
import { useApp, exportToCsv } from '../context/AppContext';
import { generateId, formatTimestampNow } from '../lib/utils';
import type { AppUser, UserStatus } from '../types';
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
  EmptyStateCard,
} from '../components/ui';
import { WorkspaceMembersPanel } from '../components/WorkspaceMembersPanel';

export const IamUsersScreen: React.FC = () => {
  const { state, screen, navigate, updateState, selectedUserId, toast } = useApp();

  // Directory filters
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('All Departments');
  const [roleFilter, setRoleFilter] = useState('All Roles');
  const [statusFilter, setStatusFilter] = useState('All Statuses');
  const [sortBy, setSortBy] = useState<'name' | 'status'>('name');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Drawers & modals
  const [createOpen, setCreateOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [assignRoleOpen, setAssignRoleOpen] = useState(false);
  const [eventFilter, setEventFilter] = useState('All Events');

  // Create user form
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDept, setNewDept] = useState('Procurement & Vendors');
  const [newRole, setNewRole] = useState('Workflow Approver');
  const [newTitle, setNewTitle] = useState('Operations Specialist');

  // Invite form
  const [inviteEmails, setInviteEmails] = useState('alex.rivera@meridian.io\nsophia.kim@meridian.io');
  const [inviteRole, setInviteRole] = useState('Department Head');
  const [inviteDept, setInviteDept] = useState('Finance & Treasury');

  // Edit user state
  const currentUser = state.users.find(u => u.id === selectedUserId) || state.users[0];
  const [editName, setEditName] = useState(currentUser.name);
  const [editTitle, setEditTitle] = useState(currentUser.title);
  const [editPhone, setEditPhone] = useState(currentUser.phone);
  const [editDept, setEditDept] = useState(currentUser.department);
  const [assignRoleChoice, setAssignRoleChoice] = useState('Department Head');

  const navItems = [
    { id: 'IAM-01', label: 'Directory', active: screen === 'IAM-01', onClick: () => navigate('IAM-01') },
    { id: 'IAM-02', label: 'Profile', active: screen === 'IAM-02', onClick: () => navigate('IAM-02') },
    { id: 'IAM-10', label: `Sessions (${currentUser.sessions.length})`, active: screen === 'IAM-10', onClick: () => navigate('IAM-10') },
    { id: 'IAM-11', label: 'Access History', active: screen === 'IAM-11', onClick: () => navigate('IAM-11') },
    { id: 'IAM-06', label: 'Roles', active: false, onClick: () => navigate('IAM-06') },
    { id: 'IAM-08', label: 'Permissions', active: false, onClick: () => navigate('IAM-08') },
    { id: 'IAM-09', label: 'Access Groups', active: false, onClick: () => navigate('IAM-09') },
  ];

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.users
      .filter(u => {
        const matchQ = !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.team.toLowerCase().includes(q);
        const matchDept = deptFilter === 'All Departments' || u.department === deptFilter;
        const matchRole = roleFilter === 'All Roles' || u.roles.includes(roleFilter);
        const matchStatus = statusFilter === 'All Statuses' || u.status === statusFilter;
        return matchQ && matchDept && matchRole && matchStatus;
      })
      .sort((a, b) => (sortBy === 'name' ? a.name.localeCompare(b.name) : a.status.localeCompare(b.status)));
  }, [state.users, search, deptFilter, roleFilter, statusFilter, sortBy]);

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredUsers.length) setSelectedIds([]);
    else setSelectedIds(filteredUsers.map(u => u.id));
  };

  const setUserStatus = (ids: string[], status: UserStatus) => {
    updateState(prev => ({
      ...prev,
      users: prev.users.map(u => (ids.includes(u.id) ? { ...u, status } : u)),
    }));
    setSelectedIds([]);
    toast(`Updated ${ids.length} account${ids.length > 1 ? 's' : ''} to ${status}`, 'success');
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed || !newEmail.includes('@')) return;
    const initials = trimmed
      .split(/\s+/)
      .map(p => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const created: AppUser = {
      id: generateId('USR').toUpperCase(),
      name: trimmed,
      initials,
      email: newEmail.trim(),
      title: newTitle,
      phone: '+1 (212) 555-0140',
      timezone: 'America/New_York (EST)',
      businessUnit: 'North America Commercial',
      department: newDept,
      team: 'General Ops',
      reportsTo: 'Elena Vance (COO)',
      location: 'New York HQ',
      roles: [newRole],
      status: 'Active',
      mfaEnabled: true,
      lastLogin: 'Just created',
      sessions: [],
      accessHistory: [
        { id: generateId('ev'), timestamp: formatTimestampNow(), event: 'Role Update', detail: `Provisioned with ${newRole}`, ipLocation: 'System Admin', outcome: 'Success' },
      ],
    };
    updateState(prev => ({ ...prev, users: [created, ...prev.users] }));
    setNewName('');
    setNewEmail('');
    setCreateOpen(false);
    toast(`Created user account for ${trimmed}`, 'success');
  };

  const handleSendInvites = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = inviteEmails
      .split(/[\n,;]+/)
      .map(s => s.trim())
      .filter(s => s.includes('@'));
    if (lines.length === 0) return;
    const invited: AppUser[] = lines.map(em => {
      const local = em.split('@')[0].replace(/[._-]/g, ' ');
      const cap = local
        .split(' ')
        .map(w => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      return {
        id: generateId('USR-INV').toUpperCase(),
        name: cap,
        initials: cap.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase(),
        email: em,
        title: 'Invited Member',
        phone: '—',
        timezone: 'America/New_York (EST)',
        businessUnit: 'North America Commercial',
        department: inviteDept,
        team: 'Pending Assignment',
        reportsTo: 'Elena Vance (COO)',
        location: 'New York HQ',
        roles: [inviteRole],
        status: 'Invited',
        mfaEnabled: false,
        lastLogin: 'Pending (7d left)',
        sessions: [],
        accessHistory: [],
      };
    });
    updateState(prev => ({ ...prev, users: [...invited, ...prev.users] }));
    setInviteOpen(false);
    toast(`Sent ${invited.length} workspace invitation${invited.length > 1 ? 's' : ''}`, 'success');
  };

  const handleExportDirectory = () => {
    exportToCsv(
      'adm-con-user-directory.csv',
      ['ID', 'Name', 'Email', 'Department', 'Team', 'Roles', 'Status', 'Last Login'],
      filteredUsers.map(u => [u.id, u.name, u.email, u.department, u.team, u.roles.join('; '), u.status, u.lastLogin])
    );
    toast(`Exported ${filteredUsers.length} users (CSV)`, 'success');
  };

  const handleRevokeSession = (sessionId: string) => {
    updateState(prev => ({
      ...prev,
      users: prev.users.map(u =>
        u.id === currentUser.id ? { ...u, sessions: u.sessions.filter(s => s.id !== sessionId) } : u
      ),
    }));
    toast('Device session revoked immediately', 'warning');
  };

  const handleRevokeAllOthers = () => {
    updateState(prev => ({
      ...prev,
      users: prev.users.map(u =>
        u.id === currentUser.id ? { ...u, sessions: u.sessions.filter(s => s.current) } : u
      ),
    }));
    toast('All other active sessions terminated', 'warning');
  };

  // IAM-02 / IAM-10 / IAM-11 User Profile Subviews
  if (screen === 'IAM-02' || screen === 'IAM-10' || screen === 'IAM-11') {
    const filteredHistory = currentUser.accessHistory.filter(
      ev => eventFilter === 'All Events' || ev.event === eventFilter
    );

    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`Identity ID · ${currentUser.id}`} />

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar initials={currentUser.initials} size="lg" variant="navy" />
            <div>
              <button
                type="button"
                onClick={() => navigate('IAM-01')}
                className="inline-flex items-center gap-1 text-[12px] font-medium text-blue-600 dark:text-blue-400 hover:underline mb-0.5"
              >
                <ArrowLeft className="w-3 h-3" /> Back to User Directory
              </button>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-[24px] font-semibold tracking-tight">{currentUser.name}</h1>
                <StatusLabel status={currentUser.status} />
                {currentUser.mfaEnabled && <StatusLabel status="MFA Enabled" tone="info" />}
              </div>
              <p className="text-[13px] text-[var(--ph-text-muted)] mt-0.5">
                {currentUser.title} · {currentUser.email} · {currentUser.id}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                updateState(prev => ({
                  ...prev,
                  users: prev.users.map(u =>
                    u.id === currentUser.id
                      ? {
                          ...u,
                          mfaEnabled: false,
                          accessHistory: [
                            {
                              id: generateId('ev'),
                              timestamp: formatTimestampNow(),
                              event: 'MFA Challenge',
                              detail: 'MFA reset initiated; re-enrollment required',
                              ipLocation: 'System Admin',
                              outcome: 'Success',
                            },
                            ...u.accessHistory,
                          ],
                        }
                      : u
                  ),
                }));
                toast(`MFA cleared for ${currentUser.email}. Re-enrollment required on next sign-in.`, 'warning');
              }}
              className={SecondaryBtn}
            >
              <KeyRound className="w-4 h-4" /> Reset MFA
            </button>
            <button
              type="button"
              onClick={() => {
                setEditName(currentUser.name);
                setEditTitle(currentUser.title);
                setEditPhone(currentUser.phone);
                setEditDept(currentUser.department);
                setEditProfileOpen(true);
              }}
              className={PrimaryBtn}
            >
              Edit Profile
            </button>
          </div>
        </div>

        {/* IAM-02 Overview */}
        {screen === 'IAM-02' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 flex flex-col gap-6">
              <Card className="p-6">
                <h2 className="text-[16px] font-semibold mb-4">Personal Information</h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
                  <div>
                    <dt className="text-[var(--ph-text-muted)]">Full Name</dt>
                    <dd className="font-medium mt-0.5">{currentUser.name}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ph-text-muted)]">Work Email</dt>
                    <dd className="font-medium mt-0.5">{currentUser.email}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ph-text-muted)]">Phone</dt>
                    <dd className="font-mono mt-0.5 tabular-nums">{currentUser.phone}</dd>
                  </div>
                  <div>
                    <dt className="text-[var(--ph-text-muted)]">Timezone</dt>
                    <dd className="font-medium mt-0.5">{currentUser.timezone}</dd>
                  </div>
                </dl>
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-[16px] font-semibold">Assigned Roles &amp; Permissions Summary</h2>
                    <p className="text-[12px] text-[var(--ph-text-muted)]">Effective permissions derived from assigned roles.</p>
                  </div>
                  <button type="button" onClick={() => setAssignRoleOpen(true)} className={`${SecondaryBtn} py-1.5 px-3 text-[12px]`}>
                    Manage Roles
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 mb-4">
                  {currentUser.roles.map(r => (
                    <StatusLabel key={r} status={r} tone="primary" />
                  ))}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead className="border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
                      <tr>
                        <th className="py-2 font-medium">Module</th>
                        <th className="py-2 font-medium">Read</th>
                        <th className="py-2 font-medium">Write</th>
                        <th className="py-2 font-medium">Approve</th>
                        <th className="py-2 font-medium">Admin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--ph-border)]">
                      {[
                        { m: 'Organization & Teams', r: 'Allowed', w: 'Allowed', a: '—', ad: '—' },
                        { m: 'Workflows & Approvals', r: 'Allowed', w: 'Allowed', a: 'Allowed', ad: '—' },
                        { m: 'User Management', r: 'Allowed', w: '—', a: '—', ad: '—' },
                        { m: 'Billing & Platform Admin', r: currentUser.roles.includes('Org Admin') ? 'Allowed' : '—', w: currentUser.roles.includes('Org Admin') ? 'Allowed' : '—', a: '—', ad: currentUser.roles.includes('Org Admin') ? 'Allowed' : '—' },
                      ].map(row => (
                        <tr key={row.m}>
                          <td className="py-2.5 font-medium">{row.m}</td>
                          <td className="py-2.5 text-emerald-700 dark:text-emerald-400">{row.r}</td>
                          <td className="py-2.5 text-emerald-700 dark:text-emerald-400">{row.w}</td>
                          <td className="py-2.5 text-[var(--ph-text-muted)]">{row.a}</td>
                          <td className="py-2.5 text-[var(--ph-text-muted)]">{row.ad}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>

            <div className="lg:col-span-5 flex flex-col gap-6">
              <Card className="p-6">
                <h2 className="text-[16px] font-semibold mb-4">Organization Information</h2>
                <dl className="flex flex-col gap-3 text-[13px]">
                  <div className="flex justify-between gap-4"><dt className="text-[var(--ph-text-muted)]">Business Unit</dt><dd className="font-medium text-right">{currentUser.businessUnit}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-[var(--ph-text-muted)]">Department</dt><dd className="font-medium text-right">{currentUser.department}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-[var(--ph-text-muted)]">Team</dt><dd className="font-medium text-right">{currentUser.team}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-[var(--ph-text-muted)]">Reports To</dt><dd className="font-medium text-right">{currentUser.reportsTo}</dd></div>
                  <div className="flex justify-between gap-4"><dt className="text-[var(--ph-text-muted)]">Location</dt><dd className="font-medium text-right">{currentUser.location}</dd></div>
                </dl>
              </Card>

              <Card className="p-6 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[16px] font-semibold">Active Sessions</h2>
                  <StatusLabel status={`${currentUser.sessions.length} Active`} tone="info" />
                </div>
                <p className="text-[13px] text-[var(--ph-text-muted)]">
                  {currentUser.sessions.length > 0
                    ? `Currently signed in on ${currentUser.sessions.map(s => s.device).join(', ')}.`
                    : 'No active authenticated device sessions.'}
                </p>
                <button type="button" onClick={() => navigate('IAM-10')} className={`${SecondaryBtn} w-full`}>
                  Manage Active Sessions
                </button>
              </Card>

              <Card className="p-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-[16px] font-semibold">Recent Activity</h2>
                  <button type="button" onClick={() => navigate('IAM-11')} className="text-[12px] font-medium text-blue-600 dark:text-blue-400 hover:underline">
                    Full history
                  </button>
                </div>
                <div className="flex flex-col divide-y divide-[var(--ph-border)] text-[13px]">
                  {currentUser.accessHistory.slice(0, 3).map(ev => (
                    <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3">
                      <div>
                        <div className="font-medium">{ev.event}</div>
                        <div className="text-[12px] text-[var(--ph-text-muted)]">{ev.detail}</div>
                      </div>
                      <span className="font-mono text-[11px] text-[var(--ph-text-muted)] shrink-0">{ev.timestamp.split(' ')[1]?.slice(0, 5)}</span>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* IAM-10 Active Device Sessions */}
        {screen === 'IAM-10' && (
          <Card className="overflow-hidden">
            <div className="p-5 border-b border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[18px] font-semibold">Active Device Sessions</h2>
                <p className="text-[13px] text-[var(--ph-text-muted)]">Monitor and revoke authenticated sessions for {currentUser.name}.</p>
              </div>
              {currentUser.sessions.length > 1 && (
                <button type="button" onClick={handleRevokeAllOthers} className={DangerBtn}>
                  Revoke All Other Sessions
                </button>
              )}
            </div>
            {currentUser.sessions.length === 0 ? (
              <div className="p-10 text-center text-[13px] text-[var(--ph-text-muted)]">
                <Laptop className="w-6 h-6 mx-auto mb-2 opacity-60" />
                No active device sessions for this identity.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
                    <tr>
                      <th className="px-5 py-3 font-medium">Device &amp; Client</th>
                      <th className="px-5 py-3 font-medium">IP Address</th>
                      <th className="px-5 py-3 font-medium">Location</th>
                      <th className="px-5 py-3 font-medium">Last Active</th>
                      <th className="px-5 py-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ph-border)]">
                    {currentUser.sessions.map(s => (
                      <tr key={s.id} className="hover:bg-[var(--ph-surface-secondary)]">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{s.device} · {s.client}</span>
                            {s.current && <StatusLabel status="Current Session" />}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[12px]">{s.ip}</td>
                        <td className="px-5 py-3.5 text-[var(--ph-text-secondary)]">{s.location}</td>
                        <td className="px-5 py-3.5 text-[var(--ph-text-secondary)]">{s.lastActive}</td>
                        <td className="px-5 py-3.5 text-right">
                          {s.current ? (
                            <span className="text-[12px] font-medium text-emerald-700 dark:text-emerald-400">Active</span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRevokeSession(s.id)}
                              className="px-3 py-1 rounded-md border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 text-[12px] font-medium hover:bg-red-50 dark:hover:bg-red-950/50"
                            >
                              Revoke
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* IAM-11 Access History */}
        {screen === 'IAM-11' && (
          <Card className="overflow-hidden">
            <div className="p-5 border-b border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[18px] font-semibold">Access History</h2>
                <p className="text-[13px] text-[var(--ph-text-muted)]">Immutable authentication and authorization audit trail.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select value={eventFilter} onChange={e => setEventFilter(e.target.value)} className={SelectClass}>
                  <option>All Events</option>
                  <option>SSO Sign-In</option>
                  <option>MFA Challenge</option>
                  <option>Permission Denied</option>
                  <option>Data Export</option>
                  <option>Role Update</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    exportToCsv(
                      `access-history-${currentUser.id}.csv`,
                      ['Timestamp', 'Event', 'Detail', 'IP & Location', 'Outcome'],
                      filteredHistory.map(ev => [ev.timestamp, ev.event, ev.detail, ev.ipLocation, ev.outcome])
                    );
                    toast('Access log exported (CSV)', 'success');
                  }}
                  className={SecondaryBtn}
                >
                  <Download className="w-3.5 h-3.5" /> Export Log
                </button>
              </div>
            </div>
            {filteredHistory.length === 0 ? (
              <div className="p-10 text-center text-[13px] text-[var(--ph-text-muted)]">
                <History className="w-6 h-6 mx-auto mb-2 opacity-60" />
                No audit events match the selected filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
                    <tr>
                      <th className="px-5 py-3 font-medium">Timestamp</th>
                      <th className="px-5 py-3 font-medium">Event</th>
                      <th className="px-5 py-3 font-medium">Resource / Detail</th>
                      <th className="px-5 py-3 font-medium">IP &amp; Location</th>
                      <th className="px-5 py-3 font-medium">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ph-border)]">
                    {filteredHistory.map(ev => (
                      <tr key={ev.id} className="hover:bg-[var(--ph-surface-secondary)]">
                        <td className="px-5 py-3.5 font-mono text-[12px] tabular-nums whitespace-nowrap">{ev.timestamp}</td>
                        <td className="px-5 py-3.5 font-medium">{ev.event}</td>
                        <td className="px-5 py-3.5 text-[var(--ph-text-secondary)]">{ev.detail}</td>
                        <td className="px-5 py-3.5 font-mono text-[12px] text-[var(--ph-text-muted)]">{ev.ipLocation}</td>
                        <td className="px-5 py-3.5"><StatusLabel status={ev.outcome} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        )}

        {/* Edit Profile Drawer */}
        <Drawer open={editProfileOpen} onClose={() => setEditProfileOpen(false)} title="Edit User Profile" subtitle="IAM-02">
          <form
            onSubmit={e => {
              e.preventDefault();
              updateState(prev => ({
                ...prev,
                users: prev.users.map(u =>
                  u.id === currentUser.id
                    ? { ...u, name: editName, title: editTitle, phone: editPhone, department: editDept }
                    : u
                ),
              }));
              setEditProfileOpen(false);
              toast('User profile saved', 'success');
            }}
            className="flex flex-col gap-4"
          >
            <div>
              <label htmlFor="edit-user-name" className="block text-[13px] font-medium mb-1">Full Name</label>
              <input id="edit-user-name" value={editName} onChange={e => setEditName(e.target.value)} required className={InputClass} />
            </div>
            <div>
              <label htmlFor="edit-user-title" className="block text-[13px] font-medium mb-1">Title</label>
              <input id="edit-user-title" value={editTitle} onChange={e => setEditTitle(e.target.value)} className={InputClass} />
            </div>
            <div>
              <label htmlFor="edit-user-phone" className="block text-[13px] font-medium mb-1">Phone</label>
              <input id="edit-user-phone" value={editPhone} onChange={e => setEditPhone(e.target.value)} className={InputClass} />
            </div>
            <div>
              <label htmlFor="edit-user-dept" className="block text-[13px] font-medium mb-1">Department</label>
              <select id="edit-user-dept" value={editDept} onChange={e => setEditDept(e.target.value)} className={`${SelectClass} w-full py-2`}>
                {state.departments.map(d => (
                  <option key={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-4 border-t border-[var(--ph-border)]">
              <button type="button" onClick={() => setEditProfileOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Save changes</button>
            </div>
          </form>
        </Drawer>

        {/* Assign Roles Modal */}
        <Modal open={assignRoleOpen} onClose={() => setAssignRoleOpen(false)} title={`Assign Roles — ${currentUser.name}`} subtitle="IAM-02">
          <div className="flex flex-col gap-2.5 mb-5">
            {state.roles.map(r => {
              const checked = currentUser.roles.includes(r.name);
              return (
                <label key={r.id} className="p-3 rounded-lg border border-[var(--ph-border)] flex items-center justify-between gap-3 cursor-pointer hover:bg-[var(--ph-surface-secondary)]">
                  <div>
                    <div className="text-[13px] font-medium">{r.name}</div>
                    <div className="text-[12px] text-[var(--ph-text-muted)]">{r.type} role</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      updateState(prev => ({
                        ...prev,
                        users: prev.users.map(u => {
                          if (u.id !== currentUser.id) return u;
                          const nextRoles = checked ? u.roles.filter(x => x !== r.name) : [...u.roles, r.name];
                          return { ...u, roles: nextRoles.length ? nextRoles : ['Standard Member'] };
                        }),
                      }));
                    }}
                    className="w-4 h-4 rounded text-blue-600"
                  />
                </label>
              );
            })}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setAssignRoleOpen(false);
                toast('Role assignments updated', 'success');
              }}
              className={PrimaryBtn}
            >
              Done
            </button>
          </div>
        </Modal>
      </div>
    );
  }

  // IAM-01 User Directory
  const activeCount = state.users.filter(u => u.status === 'Active').length;
  const activeMfaCount = state.users.filter(u => u.status === 'Active' && u.mfaEnabled).length;
  const mfaEnrollmentPct = activeCount > 0 ? ((activeMfaCount / activeCount) * 100).toFixed(1) : '0.0';
  const invitedCount = state.users.filter(u => u.status === 'Invited').length;
  const inactiveCount = state.users.filter(u => u.status === 'Suspended' || u.status === 'Deactivated').length;

  return (
    <div className="flex flex-col gap-6">
      <SubNavBar items={navItems} hint="Select any user row to view profile details" />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">User Directory</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
            Manage enterprise identities, department assignments, roles, and account statuses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={handleExportDirectory} className={SecondaryBtn}>
            <Download className="w-4 h-4" /> Export
          </button>
          <button type="button" onClick={() => setInviteOpen(true)} className={SecondaryBtn}>
            <UserPlus className="w-4 h-4" /> Invite Users
          </button>
          <button type="button" onClick={() => setCreateOpen(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> Create User
          </button>
        </div>
      </div>

      {/* Authoritative Cloud Workspace Membership & Roles (Firestore RBAC) */}
      <WorkspaceMembersPanel />

      {/* 4 Summary KPI Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-5">
          <div className="text-[12px] font-medium text-[var(--ph-text-muted)]">Total Users</div>
          <div className="text-[28px] font-semibold tabular-nums mt-1">{state.users.length}</div>
          <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">Across {state.departments.length} departments</div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] font-medium text-[var(--ph-text-muted)]">Active Accounts</div>
          <div className="text-[28px] font-semibold tabular-nums mt-1 text-emerald-700 dark:text-emerald-400">{activeCount}</div>
          <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">{mfaEnrollmentPct}% MFA enrolled</div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] font-medium text-[var(--ph-text-muted)]">Pending Invites</div>
          <div className="text-[28px] font-semibold tabular-nums mt-1 text-amber-700 dark:text-amber-400">{invitedCount}</div>
          <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">Expiring in 48h</div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] font-medium text-[var(--ph-text-muted)]">Suspended / Deactivated</div>
          <div className="text-[28px] font-semibold tabular-nums mt-1">{inactiveCount}</div>
          <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">Archived &amp; revoked</div>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by name, email, or team..."
            className={`${InputClass} pl-9`}
          />
        </div>
        <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)} className={SelectClass}>
          <option>All Departments</option>
          {state.departments.map(d => (
            <option key={d.id}>{d.name}</option>
          ))}
        </select>
        <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} className={SelectClass}>
          <option>All Roles</option>
          {state.roles.map(r => (
            <option key={r.id}>{r.name}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className={SelectClass}>
          <option>All Statuses</option>
          <option>Active</option>
          <option>Invited</option>
          <option>Suspended</option>
          <option>Deactivated</option>
        </select>
        <select value={sortBy} onChange={e => setSortBy(e.target.value as 'name' | 'status')} className={SelectClass}>
          <option value="name">Sort: Name (A–Z)</option>
          <option value="status">Sort: Status</option>
        </select>
      </Card>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex flex-wrap items-center justify-between gap-3">
          <span className="text-[13px] font-medium text-blue-950 dark:text-blue-200">
            {selectedIds.length} user{selectedIds.length > 1 ? 's' : ''} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select value={assignRoleChoice} onChange={e => setAssignRoleChoice(e.target.value)} className={SelectClass}>
              {state.roles.map(r => (
                <option key={r.id}>{r.name}</option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                updateState(prev => ({
                  ...prev,
                  users: prev.users.map(u =>
                    selectedIds.includes(u.id) && !u.roles.includes(assignRoleChoice)
                      ? { ...u, roles: [...u.roles, assignRoleChoice] }
                      : u
                  ),
                }));
                setSelectedIds([]);
                toast(`Assigned ${assignRoleChoice} to selected users`, 'success');
              }}
              className={`${PrimaryBtn} py-1.5 px-3 text-[12px]`}
            >
              Assign Role
            </button>
            <button type="button" onClick={() => setUserStatus(selectedIds, 'Active')} className={`${SecondaryBtn} py-1.5 px-3 text-[12px]`}>Activate</button>
            <button type="button" onClick={() => setUserStatus(selectedIds, 'Suspended')} className={`${SecondaryBtn} py-1.5 px-3 text-[12px]`}>Suspend</button>
            <button type="button" onClick={() => setSelectedIds([])} className="text-[12px] font-medium text-[var(--ph-text-secondary)] px-2">Clear</button>
          </div>
        </div>
      )}

      {/* User Table */}
      {filteredUsers.length === 0 ? (
        <EmptyStateCard
          icon={<Users className="w-5 h-5" />}
          title="No users match your filters"
          description="Try adjusting your department, role, or search query, or invite new members to this workspace."
          actionLabel="Reset filters"
          onAction={() => {
            setSearch('');
            setDeptFilter('All Departments');
            setRoleFilter('All Roles');
            setStatusFilter('All Statuses');
          }}
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11px] text-[var(--ph-text-muted)] uppercase tracking-wide whitespace-nowrap">
              <tr>
                <th className="px-3 py-2.5 w-9">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === filteredUsers.length && filteredUsers.length > 0}
                    onChange={toggleSelectAll}
                    aria-label="Select all users"
                    className="rounded border-[var(--ph-border-strong)] text-blue-600"
                  />
                </th>
                <th className="px-3 py-2.5 font-medium">User</th>
                <th className="px-3 py-2.5 font-medium">Department &amp; Team</th>
                <th className="px-3 py-2.5 font-medium">Assigned Role</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Last Login</th>
                <th className="px-3 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {filteredUsers.map(u => (
                <tr key={u.id} className="hover:bg-[var(--ph-surface-secondary)] transition-colors">
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(u.id)}
                      onChange={() => toggleSelect(u.id)}
                      aria-label={`Select ${u.name}`}
                      className="rounded border-[var(--ph-border-strong)] text-blue-600"
                    />
                  </td>
                  <td className="px-3 py-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => navigate('IAM-02', { userId: u.id })}
                      className="flex items-center gap-2.5 text-left group min-w-0"
                    >
                      <Avatar initials={u.initials} size="sm" variant={u.roles.includes('Org Admin') ? 'navy' : 'blue'} />
                      <div className="min-w-0">
                        <div className="font-medium text-[var(--ph-text-primary)] group-hover:text-blue-600 dark:group-hover:text-blue-400 flex items-center gap-1 whitespace-nowrap">
                          {u.name}
                          {u.mfaEnabled && <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                        </div>
                        <div className="text-[12px] text-[var(--ph-text-muted)] truncate max-w-[190px]">{u.email}</div>
                      </div>
                    </button>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <div className="text-[var(--ph-text-primary)]">{u.department}</div>
                    <div className="text-[12px] text-[var(--ph-text-muted)]">{u.team}</div>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap">
                    <div className="inline-flex items-center gap-1 flex-nowrap">
                      {u.roles.slice(0, 1).map(r => (
                        <StatusLabel key={r} status={r} tone="primary" />
                      ))}
                      {u.roles.length > 1 && (
                        <span className="text-[11px] font-medium text-[var(--ph-text-muted)] px-1 py-0.5 whitespace-nowrap">+{u.roles.length - 1}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3 whitespace-nowrap"><StatusLabel status={u.status} /></td>
                  <td className="px-3 py-3 text-[var(--ph-text-muted)] text-[12px] font-mono tabular-nums whitespace-nowrap">{u.lastLogin}</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2 text-[12px] font-medium">
                      <button
                        type="button"
                        onClick={() => navigate('IAM-02', { userId: u.id })}
                        className="px-2 py-1 rounded-md border border-[var(--ph-border)] text-[var(--ph-text-secondary)] hover:bg-[var(--ph-surface-secondary)] whitespace-nowrap"
                      >
                        View
                      </button>
                      {u.status === 'Active' ? (
                        <button
                          type="button"
                          onClick={() => setUserStatus([u.id], 'Suspended')}
                          className="px-2 py-1 rounded-md border border-amber-200 dark:border-amber-800/70 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 whitespace-nowrap"
                        >
                          Suspend
                        </button>
                      ) : u.status === 'Invited' ? (
                        <button
                          type="button"
                          onClick={() => toast(`Invitation resent to ${u.email}`, 'info')}
                          className="px-2 py-1 rounded-md border border-[var(--ph-border)] text-[var(--ph-text-secondary)] hover:bg-[var(--ph-surface-secondary)] whitespace-nowrap"
                        >
                          Resend
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setUserStatus([u.id], 'Active')}
                          className="px-2 py-1 rounded-md border border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 whitespace-nowrap"
                        >
                          Reactivate
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-4 py-3 border-t border-[var(--ph-border)] flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
            <span>Showing {filteredUsers.length} of {state.users.length} directory records</span>
            <span className="font-mono">IAM-01</span>
          </div>
        </Card>
      )}

      {/* Create User Drawer */}
      <Drawer open={createOpen} onClose={() => setCreateOpen(false)} title="Create User" subtitle="IAM-03">
        <form onSubmit={handleCreateUser} className="flex flex-col gap-4">
          <div>
            <label htmlFor="create-user-name" className="block text-[13px] font-medium mb-1">Full Name *</label>
            <input id="create-user-name" required value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Jordan Patel" className={InputClass} />
          </div>
          <div>
            <label htmlFor="create-user-email" className="block text-[13px] font-medium mb-1">Work Email *</label>
            <input id="create-user-email" required type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="jordan.patel@meridian.io" className={InputClass} />
          </div>
          <div>
            <label htmlFor="create-user-title" className="block text-[13px] font-medium mb-1">Job Title</label>
            <input id="create-user-title" value={newTitle} onChange={e => setNewTitle(e.target.value)} className={InputClass} />
          </div>
          <div>
            <label htmlFor="create-user-dept" className="block text-[13px] font-medium mb-1">Department</label>
            <select id="create-user-dept" value={newDept} onChange={e => setNewDept(e.target.value)} className={`${SelectClass} w-full py-2`}>
              {state.departments.map(d => (
                <option key={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="create-user-role" className="block text-[13px] font-medium mb-1">Initial Role</label>
            <select id="create-user-role" value={newRole} onChange={e => setNewRole(e.target.value)} className={`${SelectClass} w-full py-2`}>
              {state.roles.map(r => (
                <option key={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t border-[var(--ph-border)]">
            <button type="button" onClick={() => setCreateOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}>Create User</button>
          </div>
        </form>
      </Drawer>

      {/* Invite Users Drawer */}
      <Drawer open={inviteOpen} onClose={() => setInviteOpen(false)} title="Invite Users" subtitle="IAM-04">
        <form onSubmit={handleSendInvites} className="flex flex-col gap-4">
          <div>
            <label htmlFor="invite-user-emails" className="block text-[13px] font-medium mb-1">Email Addresses (one per line)</label>
            <textarea
              id="invite-user-emails"
              rows={4}
              value={inviteEmails}
              onChange={e => setInviteEmails(e.target.value)}
              className={InputClass}
            />
          </div>
          <div>
            <label htmlFor="invite-user-dept" className="block text-[13px] font-medium mb-1">Department</label>
            <select id="invite-user-dept" value={inviteDept} onChange={e => setInviteDept(e.target.value)} className={`${SelectClass} w-full py-2`}>
              {state.departments.map(d => (
                <option key={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="invite-user-role" className="block text-[13px] font-medium mb-1">Assigned Role</label>
            <select id="invite-user-role" value={inviteRole} onChange={e => setInviteRole(e.target.value)} className={`${SelectClass} w-full py-2`}>
              {state.roles.map(r => (
                <option key={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t border-[var(--ph-border)]">
            <button type="button" onClick={() => setInviteOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}>Send Invitations</button>
          </div>
        </form>
      </Drawer>
    </div>
  );
};
