import React, { useState } from 'react';
import { Plus, Shield, Trash2, ArrowLeft } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { generateId } from '../lib/utils';
import type { ModulePermission, PermissionAction, RoleDefinition } from '../types';
import {
  Card,
  PrimaryBtn,
  SecondaryBtn,
  DangerBtn,
  StatusLabel,
  SubNavBar,
  Drawer,
  Modal,
  InputClass,
  SelectClass,
} from '../components/ui';

const ACTIONS: Array<{ key: PermissionAction; label: string }> = [
  { key: 'view', label: 'View' },
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
  { key: 'approve', label: 'Approve' },
  { key: 'export', label: 'Export' },
  { key: 'admin', label: 'Admin' },
];

export const IamRbacScreen: React.FC = () => {
  const { state, screen, navigate, updateState, selectedRoleId, setSelectedRoleId, toast } = useApp();
  const [roleTypeFilter, setRoleTypeFilter] = useState<'All' | 'System' | 'Custom'>('All');
  const [createRoleOpen, setCreateRoleOpen] = useState(false);
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<RoleDefinition | null>(null);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRoleInherit, setNewRoleInherit] = useState('Standard Member');

  // Permission matrix draft-staged state
  const [draftPermissions, setDraftPermissions] = useState<ModulePermission[] | null>(null);
  const [confirmMatrixOpen, setConfirmMatrixOpen] = useState(false);
  const [pendingRoleSwitch, setPendingRoleSwitch] = useState<string | null>(null);
  const dirty = draftPermissions !== null;

  // Access group inspector & drawer
  const [selectedGroupId, setSelectedGroupId] = useState(state.accessGroups[0]?.id || '');
  const [groupDrawerOpen, setGroupDrawerOpen] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [groupDept, setGroupDept] = useState('Procurement & Vendors');
  const [groupRoles, setGroupRoles] = useState<string[]>(['Department Head', 'Workflow Approver']);

  const activeRole = state.roles.find(r => r.id === selectedRoleId) || state.roles[0];
  const activeGroup = state.accessGroups.find(g => g.id === selectedGroupId) || state.accessGroups[0];
  const matrixPermissions = draftPermissions ?? activeRole.permissions;

  const navItems = [
    { id: 'IAM-01', label: 'Directory', active: false, onClick: () => navigate('IAM-01') },
    { id: 'IAM-06', label: 'Roles', active: screen === 'IAM-06', onClick: () => navigate('IAM-06') },
    { id: 'IAM-07', label: 'Role Detail', active: screen === 'IAM-07', onClick: () => navigate('IAM-07') },
    { id: 'IAM-08', label: 'Permissions', active: screen === 'IAM-08', onClick: () => navigate('IAM-08') },
    { id: 'IAM-09', label: 'Access Groups', active: screen === 'IAM-09', onClick: () => navigate('IAM-09') },
  ];

  const handleTogglePerm = (moduleId: string, action: PermissionAction) => {
    const base = draftPermissions ?? activeRole.permissions.map(m => ({ ...m, inherited: { ...m.inherited }, direct: { ...m.direct } }));
    const next = base.map(m =>
      m.moduleId === moduleId ? { ...m, direct: { ...m.direct, [action]: !m.direct[action] } } : m
    );
    setDraftPermissions(next);
  };

  const handleApplyMatrix = () => {
    if (!draftPermissions) {
      setConfirmMatrixOpen(false);
      return;
    }
    const committed = draftPermissions.map(m => ({ ...m, inherited: { ...m.inherited }, direct: { ...m.direct } }));
    updateState(prev => ({
      ...prev,
      roles: prev.roles.map(r => (r.id === activeRole.id ? { ...r, permissions: committed } : r)),
    }));
    setDraftPermissions(null);
    setConfirmMatrixOpen(false);
    toast(`Permission matrix saved for ${activeRole.name}`, 'success');
  };

  const handleDiscardMatrix = () => {
    setDraftPermissions(null);
    toast('Discarded unsaved permission changes', 'info');
  };

  const handleRoleSelectChange = (nextId: string) => {
    if (dirty && nextId !== activeRole.id) {
      setPendingRoleSwitch(nextId);
      return;
    }
    setSelectedRoleId(nextId);
    setDraftPermissions(null);
  };

  const handleCreateRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    const id = generateId('role');
    const parentRole = newRoleInherit === 'None' ? undefined : state.roles.find(r => r.name === newRoleInherit);
    const clonedPermissions: ModulePermission[] = activeRole.permissions.map(templateMod => {
      const parentMod = parentRole?.permissions.find(pm => pm.moduleId === templateMod.moduleId);
      const emptyDirect: Record<PermissionAction, boolean> = {
        view: false,
        create: false,
        edit: false,
        delete: false,
        approve: false,
        export: false,
        admin: false,
      };
      const inherited: Partial<Record<PermissionAction, boolean>> = {};
      if (parentMod) {
        ACTIONS.forEach(a => {
          if (parentMod.direct[a.key] || (parentRole?.inheritsFrom && parentMod.inherited[a.key])) {
            inherited[a.key] = true;
          }
        });
      }
      return {
        moduleId: templateMod.moduleId,
        moduleName: templateMod.moduleName,
        description: templateMod.description,
        inherited,
        direct: emptyDirect,
      };
    });
    const created: RoleDefinition = {
      id,
      name: newRoleName.trim(),
      description: newRoleDesc.trim() || 'Custom enterprise permission definition.',
      type: 'Custom',
      inheritsFrom: newRoleInherit === 'None' ? null : newRoleInherit,
      assignedUsersCount: 0,
      permissions: clonedPermissions,
    };
    updateState(prev => ({ ...prev, roles: [...prev.roles, created] }));
    setSelectedRoleId(id);
    setDraftPermissions(null);
    setNewRoleName('');
    setNewRoleDesc('');
    setCreateRoleOpen(false);
    toast(`Created custom role "${created.name}"`, 'success');
  };

  const handleSaveGroup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) return;
    const id = generateId('grp');
    updateState(prev => ({
      ...prev,
      accessGroups: [
        {
          id,
          name: groupName.trim(),
          description: 'Custom bundled policy group',
          department: groupDept,
          roles: groupRoles.length ? groupRoles : ['Department Head'],
          membersCount: 0,
          capabilities: [
            'Inherited permissions union from bundled roles',
            'Scoped access across ' + groupDept,
          ],
        },
        ...prev.accessGroups,
      ],
    }));
    setSelectedGroupId(id);
    setGroupName('');
    setGroupDrawerOpen(false);
    toast('Access group created', 'success');
  };

  // IAM-08 Permission Matrix
  if (screen === 'IAM-08') {
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Direct vs. inherited permissions" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Permission Matrix</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
              Configure granular module permissions with clear inheritance tracking.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            {dirty && (
              <button type="button" onClick={handleDiscardMatrix} className={SecondaryBtn}>
                Discard Changes
              </button>
            )}
            <button type="button" onClick={() => navigate('IAM-09')} className={SecondaryBtn}>
              Access Groups
            </button>
            <button
              type="button"
              onClick={() => setConfirmMatrixOpen(true)}
              disabled={!dirty}
              className={`${PrimaryBtn} disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              Save Permissions
            </button>
          </div>
        </div>

        <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <label htmlFor="matrix-role" className="block text-[12px] font-medium text-[var(--ph-text-muted)] mb-1">
                Configuring Role
              </label>
              <select
                id="matrix-role"
                value={activeRole.id}
                onChange={e => handleRoleSelectChange(e.target.value)}
                className={SelectClass}
              >
                {state.roles.map(r => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.assignedUsersCount} users)
                  </option>
                ))}
              </select>
            </div>
            <div className="px-3.5 py-2 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-[13px]">
              <span className="text-[var(--ph-text-muted)] text-[11px] uppercase font-medium block">Inheritance</span>
              {activeRole.inheritsFrom ? (
                <span>Inherits base view &amp; export from <strong>{activeRole.inheritsFrom}</strong></span>
              ) : (
                <span>Root system role (no parent inheritance)</span>
              )}
            </div>
          </div>
          {dirty && <StatusLabel status="Unsaved permission changes" tone="warning" />}
        </Card>

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3.5 font-medium">Module</th>
                {ACTIONS.map(a => (
                  <th key={a.key} className="px-3 py-3.5 font-medium text-center">{a.label}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {matrixPermissions.map(mod => (
                <tr key={mod.moduleId} className="hover:bg-[var(--ph-surface-secondary)]">
                  <td className="px-5 py-4">
                    <div className="font-medium text-[var(--ph-text-primary)]">{mod.moduleName}</div>
                    <div className="text-[12px] text-[var(--ph-text-muted)]">{mod.description}</div>
                  </td>
                  {ACTIONS.map(a => {
                    const isInherited = !!mod.inherited[a.key] && !!activeRole.inheritsFrom;
                    const checked = isInherited || !!mod.direct[a.key];
                    return (
                      <td key={a.key} className="px-3 py-4 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isInherited}
                          onChange={() => handleTogglePerm(mod.moduleId, a.key)}
                          aria-label={`${a.label} ${mod.moduleName}`}
                          title={isInherited ? `Inherited from ${activeRole.inheritsFrom}` : `${a.label} ${mod.moduleName}`}
                          className="w-4 h-4 rounded border-[var(--ph-border-strong)] text-blue-600 focus:ring-blue-600 disabled:opacity-50"
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Modal open={confirmMatrixOpen} onClose={() => setConfirmMatrixOpen(false)} title="Confirm Permission Changes" subtitle="IAM-08" maxWidth="max-w-md">
          <div className="flex items-start gap-3 text-[14px] text-[var(--ph-text-secondary)] mb-5">
            <Shield className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <p>
              Updating permissions for <strong>{activeRole.name}</strong> will immediately affect{' '}
              <span className="tabular-nums font-medium">{activeRole.assignedUsersCount}</span> assigned users and linked access groups.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setConfirmMatrixOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button
              type="button"
              onClick={handleApplyMatrix}
              className={PrimaryBtn}
            >
              Confirm &amp; Apply
            </button>
          </div>
        </Modal>

        <Modal open={!!pendingRoleSwitch} onClose={() => setPendingRoleSwitch(null)} title="Unsaved Permission Changes" subtitle="IAM-08" maxWidth="max-w-md">
          <p className="text-[14px] text-[var(--ph-text-secondary)] mb-5">
            You have unsaved changes for <strong>{activeRole.name}</strong>. Discard them and switch roles?
          </p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPendingRoleSwitch(null)} className={SecondaryBtn}>Keep Editing</button>
            <button
              type="button"
              onClick={() => {
                if (pendingRoleSwitch) setSelectedRoleId(pendingRoleSwitch);
                setDraftPermissions(null);
                setPendingRoleSwitch(null);
              }}
              className={DangerBtn}
            >
              Discard &amp; Switch
            </button>
          </div>
        </Modal>
      </div>
    );
  }

  // IAM-09 Access Groups
  if (screen === 'IAM-09') {
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`${state.accessGroups.length} bundled policy groups`} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Access Groups</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
              Bundle multiple roles into reusable policy groups for teams and departments.
            </p>
          </div>
          <button type="button" onClick={() => setGroupDrawerOpen(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> New Group
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <Card className="lg:col-span-2 overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">Group Name</th>
                  <th className="px-5 py-3 font-medium">Bundled Roles</th>
                  <th className="px-5 py-3 font-medium text-right">Members</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {state.accessGroups.map(g => (
                  <tr
                    key={g.id}
                    tabIndex={0}
                    onClick={() => setSelectedGroupId(g.id)}
                    onKeyDown={e => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedGroupId(g.id);
                      }
                    }}
                    className={`cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500 ${
                      g.id === activeGroup?.id
                        ? 'bg-blue-50/70 dark:bg-blue-950/40'
                        : 'hover:bg-[var(--ph-surface-secondary)]'
                    }`}
                  >
                    <td className="px-5 py-4">
                      <div className="font-semibold text-blue-700 dark:text-blue-400">{g.name}</div>
                      <div className="text-[12px] text-[var(--ph-text-muted)]">{g.description}</div>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex flex-wrap gap-1.5">
                        {g.roles.map(r => (
                          <StatusLabel key={r} status={r} tone="primary" />
                        ))}
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right font-mono tabular-nums">{g.membersCount}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {activeGroup && (
            <Card className="p-6 flex flex-col gap-4">
              <div className="font-mono text-[11px] font-medium text-blue-600 dark:text-blue-400 uppercase">Relationship Inspector</div>
              <h2 className="text-[18px] font-semibold">{activeGroup.name}</h2>
              <p className="text-[13px] text-[var(--ph-text-muted)]">
                Members inherit the union of all permissions from the bundled roles below.
              </p>
              <div className="p-3.5 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-[13px] flex flex-col gap-1.5">
                <div><strong>Department:</strong> {activeGroup.department}</div>
                <div><strong>Members:</strong> <span className="tabular-nums">{activeGroup.membersCount}</span></div>
                <div><strong>Bundled Roles:</strong> {activeGroup.roles.join(', ')}</div>
              </div>
              <div className="pt-3 border-t border-[var(--ph-border)] flex flex-col gap-1.5">
                <div className="text-[11px] font-semibold text-[var(--ph-text-muted)] uppercase tracking-wide mb-1">Effective Capabilities</div>
                {activeGroup.capabilities.map(c => (
                  <div key={c} className="text-[13px] text-emerald-700 dark:text-emerald-400">• {c}</div>
                ))}
              </div>
            </Card>
          )}
        </div>

        <Drawer open={groupDrawerOpen} onClose={() => setGroupDrawerOpen(false)} title="Create Access Group" subtitle="IAM-09">
          <form onSubmit={handleSaveGroup} className="flex flex-col gap-4">
            <div>
              <label htmlFor="grp-name" className="block text-[13px] font-medium mb-1">Group Name *</label>
              <input id="grp-name" required value={groupName} onChange={e => setGroupName(e.target.value)} placeholder="e.g. EMEA Finance Approvers" className={InputClass} />
            </div>
            <div>
              <label htmlFor="grp-dept" className="block text-[13px] font-medium mb-1">Department</label>
              <select id="grp-dept" value={groupDept} onChange={e => setGroupDept(e.target.value)} className={`${SelectClass} w-full py-2`}>
                {state.departments.map(d => (
                  <option key={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <span className="block text-[13px] font-medium mb-1.5">Bundle Roles</span>
              <div className="flex flex-col gap-2 border border-[var(--ph-border)] rounded-lg p-3">
                {state.roles.map(r => (
                  <label key={r.id} className="flex items-center gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={groupRoles.includes(r.name)}
                      onChange={() =>
                        setGroupRoles(prev => (prev.includes(r.name) ? prev.filter(x => x !== r.name) : [...prev, r.name]))
                      }
                      className="rounded border-[var(--ph-border-strong)] text-blue-600"
                    />
                    {r.name}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-4 border-t border-[var(--ph-border)]">
              <button type="button" onClick={() => setGroupDrawerOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Save Access Group</button>
            </div>
          </form>
        </Drawer>
      </div>
    );
  }

  // IAM-07 Role Detail
  if (screen === 'IAM-07') {
    const linkedGroups = state.accessGroups.filter(g => g.roles.includes(activeRole.name));
    const assignedMembers = state.users.filter(u => u.roles.includes(activeRole.name));
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint={`${activeRole.type} Role`} />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => navigate('IAM-06')}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-blue-600 dark:text-blue-400 hover:underline mb-1"
            >
              <ArrowLeft className="w-3 h-3" /> Back to Roles Directory
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[24px] font-semibold tracking-tight">{activeRole.name}</h1>
              <StatusLabel status={activeRole.type} />
              <span className="text-[13px] text-[var(--ph-text-muted)] tabular-nums">{activeRole.assignedUsersCount} assigned users</span>
            </div>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">{activeRole.description}</p>
          </div>
          <div className="flex items-center gap-2.5">
            <button type="button" onClick={() => navigate('IAM-08', { roleId: activeRole.id })} className={PrimaryBtn}>
              Configure Matrix (IAM-08)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-7 p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-[16px] font-semibold">Permission Summary</h2>
                <p className="text-[12px] text-[var(--ph-text-muted)]">Distinguishes direct grants from parent inheritance.</p>
              </div>
              {activeRole.inheritsFrom && (
                <span className="text-[12px] text-[var(--ph-text-muted)]">Inherits: <strong>{activeRole.inheritsFrom}</strong></span>
              )}
            </div>
            <div className="flex flex-col divide-y divide-[var(--ph-border)] text-[13px]">
              {activeRole.permissions.map(m => {
                const granted = ACTIONS.filter(a => m.direct[a.key] || (activeRole.inheritsFrom && m.inherited[a.key])).map(a => a.label);
                return (
                  <div key={m.moduleId} className="py-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{m.moduleName}</span>
                    <span className="text-[var(--ph-text-muted)] text-[12px]">
                      {granted.length ? granted.join(', ') : 'No access'}
                    </span>
                  </div>
                );
              })}
            </div>
          </Card>

          <div className="lg:col-span-5 flex flex-col gap-6">
            <Card className="p-6">
              <h2 className="text-[16px] font-semibold mb-3">Linked Access Groups ({linkedGroups.length})</h2>
              {linkedGroups.length === 0 ? (
                <p className="text-[13px] text-[var(--ph-text-muted)]">Not bundled in any access group.</p>
              ) : (
                <div className="flex flex-col gap-2.5">
                  {linkedGroups.map(g => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setSelectedGroupId(g.id);
                        navigate('IAM-09');
                      }}
                      className="p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-left hover:border-blue-500 transition-colors"
                    >
                      <div className="text-[13px] font-medium">{g.name}</div>
                      <div className="text-[12px] text-[var(--ph-text-muted)] tabular-nums">{g.membersCount} members</div>
                    </button>
                  ))}
                </div>
              )}
            </Card>

            <Card className="p-6">
              <h2 className="text-[16px] font-semibold mb-3">Assigned Users</h2>
              <div className="flex flex-col divide-y divide-[var(--ph-border)] text-[13px]">
                {assignedMembers.map(u => (
                  <div key={u.id} className="py-2.5 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => navigate('IAM-02', { userId: u.id })}
                      className="text-left hover:text-blue-600 dark:hover:text-blue-400"
                    >
                      <div className="font-medium">{u.name}</div>
                      <div className="text-[12px] text-[var(--ph-text-muted)]">{u.department}</div>
                    </button>
                    <StatusLabel status={u.status} />
                  </div>
                ))}
                {assignedMembers.length === 0 && (
                  <p className="text-[13px] text-[var(--ph-text-muted)] py-2">No directory users assigned yet.</p>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // IAM-06 Roles Listing
  const visibleRoles = state.roles.filter(r => roleTypeFilter === 'All' || r.type === roleTypeFilter);
  const totalRoleAssignments = state.users.reduce((sum, u) => sum + u.roles.length, 0);
  const privilegedAdminsCount = state.users.filter(u =>
    u.roles.some(role => role === 'Org Admin' || role === 'Super Admin' || role === 'Security Auditor')
  ).length;
  return (
    <div className="flex flex-col gap-6">
      <SubNavBar items={navItems} hint="Define roles, configure permissions, and assign users" />
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Roles Directory</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
            Manage system and custom role-based access definitions across {state.orgProfile.legalName}.
          </p>
        </div>
        <button type="button" onClick={() => setCreateRoleOpen(true)} className={PrimaryBtn}>
          <Plus className="w-4 h-4" /> Create Custom Role
        </button>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-5">
          <div className="text-[12px] text-[var(--ph-text-muted)]">Total Roles</div>
          <div className="text-[28px] font-semibold tabular-nums mt-1">{state.roles.length}</div>
          <div className="text-[12px] text-[var(--ph-text-muted)]">
            {state.roles.filter(r => r.type === 'System').length} System · {state.roles.filter(r => r.type === 'Custom').length} Custom
          </div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] text-[var(--ph-text-muted)]">Role Assignments</div>
          <div className="text-[28px] font-semibold tabular-nums mt-1">{totalRoleAssignments}</div>
          <div className="text-[12px] text-[var(--ph-text-muted)]">Direct assignments in directory</div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] text-[var(--ph-text-muted)]">Access Groups</div>
          <div className="text-[28px] font-semibold tabular-nums mt-1">{state.accessGroups.length}</div>
          <div className="text-[12px] text-[var(--ph-text-muted)]">Bundled role policies</div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] text-[var(--ph-text-muted)]">Privileged Admins</div>
          <div className="text-[28px] font-semibold tabular-nums mt-1">{privilegedAdminsCount}</div>
          <div className="text-[12px] text-emerald-700 dark:text-emerald-400">MFA enforced</div>
        </Card>
      </div>

      <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--ph-surface-secondary)] w-fit">
        {(['All', 'System', 'Custom'] as const).map(t => (
          <button
            key={t}
            type="button"
            onClick={() => setRoleTypeFilter(t)}
            className={`px-3 py-1.5 rounded-md text-[12px] font-medium transition-colors ${
              roleTypeFilter === t ? 'bg-white dark:bg-[#0F172A] text-[var(--ph-text-primary)] shadow-xs' : 'text-[var(--ph-text-secondary)]'
            }`}
          >
            {t === 'All' ? 'All Role Types' : `${t} Roles`}
          </button>
        ))}
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-[13px]">
          <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
            <tr>
              <th className="px-5 py-3 font-medium">Role &amp; Description</th>
              <th className="px-5 py-3 font-medium">Type</th>
              <th className="px-5 py-3 font-medium">Inherits From</th>
              <th className="px-5 py-3 font-medium text-right">Assigned Users</th>
              <th className="px-5 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ph-border)]">
            {visibleRoles.map(r => (
              <tr key={r.id} className="hover:bg-[var(--ph-surface-secondary)]">
                <td className="px-5 py-4">
                  <button
                    type="button"
                    onClick={() => navigate('IAM-07', { roleId: r.id })}
                    className="font-semibold text-blue-700 dark:text-blue-400 hover:underline text-left"
                  >
                    {r.name}
                  </button>
                  <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5 max-w-md">{r.description}</div>
                </td>
                <td className="px-5 py-4"><StatusLabel status={r.type} /></td>
                <td className="px-5 py-4 text-[var(--ph-text-secondary)]">{r.inheritsFrom || '—'}</td>
                <td className="px-5 py-4 text-right font-mono tabular-nums">{r.assignedUsersCount}</td>
                <td className="px-5 py-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-2 text-[12px] font-medium">
                    <button type="button" onClick={() => navigate('IAM-08', { roleId: r.id })} className="text-blue-600 dark:text-blue-400 hover:underline">
                      Matrix
                    </button>
                    <button type="button" onClick={() => navigate('IAM-07', { roleId: r.id })} className="text-[var(--ph-text-secondary)] hover:underline">
                      Detail
                    </button>
                    {r.type === 'Custom' && (
                      <button
                        type="button"
                        onClick={() => setDeleteRoleTarget(r)}
                        aria-label={`Delete ${r.name}`}
                        className="text-red-600 dark:text-red-400 hover:opacity-80"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Drawer open={createRoleOpen} onClose={() => setCreateRoleOpen(false)} title="Create Custom Role" subtitle="IAM-06">
        <form onSubmit={handleCreateRole} className="flex flex-col gap-4">
          <div>
            <label htmlFor="new-role-name" className="block text-[13px] font-medium mb-1">Role Name *</label>
            <input id="new-role-name" required value={newRoleName} onChange={e => setNewRoleName(e.target.value)} placeholder="e.g. Regional Compliance Lead" className={InputClass} />
          </div>
          <div>
            <label htmlFor="new-role-desc" className="block text-[13px] font-medium mb-1">Description</label>
            <textarea id="new-role-desc" rows={3} value={newRoleDesc} onChange={e => setNewRoleDesc(e.target.value)} className={InputClass} />
          </div>
          <div>
            <label htmlFor="new-role-inherit" className="block text-[13px] font-medium mb-1">Inherits Base Permissions From</label>
            <select id="new-role-inherit" value={newRoleInherit} onChange={e => setNewRoleInherit(e.target.value)} className={`${SelectClass} w-full py-2`}>
              <option>Standard Member</option>
              <option>Read-Only Analyst</option>
              <option>Workflow Approver</option>
              <option>None</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-4 border-t border-[var(--ph-border)]">
            <button type="button" onClick={() => setCreateRoleOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}>Create Role</button>
          </div>
        </form>
      </Drawer>

      <Modal open={!!deleteRoleTarget} onClose={() => setDeleteRoleTarget(null)} title="Delete Custom Role" subtitle="IAM-06" maxWidth="max-w-md">
        <p className="text-[14px] text-[var(--ph-text-secondary)] mb-5">
          Remove custom role <strong>{deleteRoleTarget?.name}</strong>? References will be cleaned from all assigned users and access groups.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteRoleTarget(null)} className={SecondaryBtn}>Cancel</button>
          <button
            type="button"
            onClick={() => {
              if (!deleteRoleTarget) return;
              const removedName = deleteRoleTarget.name;
              const removedId = deleteRoleTarget.id;
              updateState(prev => ({
                ...prev,
                roles: prev.roles.filter(r => r.id !== removedId),
                users: prev.users.map(u => {
                  if (!u.roles.includes(removedName)) return u;
                  const nextRoles = u.roles.filter(rn => rn !== removedName);
                  return { ...u, roles: nextRoles.length ? nextRoles : ['Standard Member'] };
                }),
                accessGroups: prev.accessGroups.map(g =>
                  g.roles.includes(removedName)
                    ? { ...g, roles: g.roles.filter(rn => rn !== removedName) }
                    : g
                ),
              }));
              if (selectedRoleId === removedId) {
                const fallback = state.roles.find(r => r.id !== removedId);
                if (fallback) setSelectedRoleId(fallback.id);
              }
              setDeleteRoleTarget(null);
              toast(`Deleted "${removedName}" and cleaned linked references`, 'success');
            }}
            className={DangerBtn}
          >
            Delete Role
          </button>
        </div>
      </Modal>
    </div>
  );
};
