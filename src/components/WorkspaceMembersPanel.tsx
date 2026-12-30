import React, { useState } from 'react';
import { ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { WorkspaceRole } from '../types';
import { formatWorkspaceRole } from '../app/navigation';
import { Card, InputClass, PrimaryBtn, SelectClass, StatusLabel } from './ui';

const ASSIGNABLE_ROLES: Array<Exclude<WorkspaceRole, 'owner'>> = [
  'admin',
  'hr_admin',
  'recruiter',
  'hiring_manager',
  'interviewer',
  'member',
  'viewer',
];

export const WorkspaceMembersPanel: React.FC = () => {
  const {
    cloudWorkspaceId,
    workspaceMembers,
    currentWorkspaceRole,
    addWorkspaceMember,
    updateWorkspaceMemberRole,
    removeWorkspaceMember,
  } = useApp();
  const { isPlatformAdmin } = useAuth();
  const canManage = isPlatformAdmin || currentWorkspaceRole === 'owner' || currentWorkspaceRole === 'admin';

  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<Exclude<WorkspaceRole, 'owner'>>('recruiter');
  const [busy, setBusy] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid.trim() || !email.trim()) return;
    setBusy(true);
    try {
      await addWorkspaceMember({ uid: uid.trim(), email: email.trim(), displayName: displayName.trim(), role });
      setUid('');
      setEmail('');
      setDisplayName('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5 flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold text-[var(--ph-text-primary)] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[var(--ph-brand)]" />
            Workspace Cloud Members &amp; Roles
          </h2>
          <p className="text-[12.5px] text-[var(--ph-text-secondary)] mt-0.5">
            Enforced directly by Firestore security rules per tenant workspace.
          </p>
        </div>
        <span className="text-[12px] font-medium px-2.5 py-1 rounded-md bg-[var(--ph-surface-secondary)] text-[var(--ph-text-secondary)]">
          Your role: <strong className="text-[var(--ph-text-primary)]">{formatWorkspaceRole(currentWorkspaceRole)}</strong>
        </span>
      </div>

      {!cloudWorkspaceId ? (
        <div className="p-4 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-[13px] text-[var(--ph-text-secondary)]">
          Save your workspace to the cloud first to manage real multi-user workspace membership and server-enforced roles.
        </div>
      ) : (
        <>
          {canManage && (
            <form onSubmit={handleAdd} className="grid grid-cols-1 md:grid-cols-5 gap-2.5 p-3.5 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
              <input
                required
                value={uid}
                onChange={e => setUid(e.target.value)}
                placeholder="Firebase UID"
                className={InputClass}
                aria-label="Member Firebase UID"
              />
              <input
                required
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="user@company.com"
                className={InputClass}
                aria-label="Member Email"
              />
              <input
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                placeholder="Full Name"
                className={InputClass}
                aria-label="Member Full Name"
              />
              <select
                value={role}
                onChange={e => setRole(e.target.value as Exclude<WorkspaceRole, 'owner'>)}
                className={`${SelectClass} w-full py-2`}
                aria-label="Member Role"
              >
                {ASSIGNABLE_ROLES.map(r => (
                  <option key={r} value={r}>{formatWorkspaceRole(r)}</option>
                ))}
              </select>
              <button type="submit" disabled={busy} className={PrimaryBtn}>
                <UserPlus className="w-4 h-4" /> {busy ? 'Saving…' : 'Grant Access'}
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Member</th>
                  <th className="px-4 py-2.5 font-medium">Role</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                  {canManage && <th className="px-4 py-2.5 font-medium text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {workspaceMembers.length === 0 ? (
                  <tr>
                    <td colSpan={canManage ? 4 : 3} className="px-4 py-6 text-center text-[var(--ph-text-muted)]">
                      No cloud member records synced yet. Save workspace to initialize the owner record.
                    </td>
                  </tr>
                ) : (
                  workspaceMembers.map(member => (
                    <tr key={member.uid}>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[var(--ph-text-primary)]">{member.displayName}</div>
                        <div className="text-[12px] text-[var(--ph-text-muted)]">{member.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        {canManage && member.role !== 'owner' ? (
                          <select
                            value={member.role}
                            onChange={e =>
                              void updateWorkspaceMemberRole(
                                member.uid,
                                e.target.value as Exclude<WorkspaceRole, 'owner'>,
                                member.status
                              )
                            }
                            className={`${SelectClass} py-1 text-[12px]`}
                            aria-label={`Change role for ${member.displayName}`}
                          >
                            {ASSIGNABLE_ROLES.map(r => (
                              <option key={r} value={r}>{formatWorkspaceRole(r)}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-medium text-[var(--ph-text-primary)]">{formatWorkspaceRole(member.role)}</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusLabel
                          status={member.status}
                          tone={member.status === 'active' ? 'success' : member.status === 'invited' ? 'info' : 'warning'}
                        />
                      </td>
                      {canManage && (
                        <td className="px-4 py-3 text-right">
                          {member.role !== 'owner' ? (
                            <button
                              type="button"
                              onClick={() => void removeWorkspaceMember(member.uid)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[12px] text-[var(--ph-error)] hover:bg-[var(--ph-error-bg)] transition-colors"
                              aria-label={`Remove ${member.displayName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Remove
                            </button>
                          ) : (
                            <span className="text-[11.5px] text-[var(--ph-text-muted)]">Protected Owner</span>
                          )}
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
};
