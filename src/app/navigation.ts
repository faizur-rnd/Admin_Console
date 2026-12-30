import type React from 'react';
import {
  LayoutDashboard,
  Briefcase,
  GitBranch,
  Bell,
  Folder,
  Building2,
  Users,
  BarChart3,
  Shield,
  Puzzle,
  CreditCard,
  SlidersHorizontal,
  Settings,
  HelpCircle,
  Component,
  FileSignature,
} from 'lucide-react';
import type { ScreenId, WorkspaceRole } from '../types';

export type NavSectionId = 'workspace' | 'management' | 'platform' | 'account' | 'dev';

export interface NavItemConfig {
  id: string;
  section: NavSectionId;
  label: string;
  icon: React.FC<{ className?: string }>;
  target: ScreenId;
  matchPrefixes: string[];
  matchScreens?: ScreenId[];
  badgeKey?: 'pendingApprovals' | 'unreadNotifs';
  allowedRoles?: WorkspaceRole[];
  platformAdminOnly?: boolean;
  devOnly?: boolean;
}

export interface NavSectionMeta {
  id: NavSectionId;
  label: string;
}

export const NAV_SECTIONS: NavSectionMeta[] = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'management', label: 'Management' },
  { id: 'platform', label: 'Platform' },
  { id: 'account', label: 'Account' },
];

export const NAV_ITEMS: NavItemConfig[] = [
  // Workspace (Daily Work)
  {
    id: 'dash',
    section: 'workspace',
    label: 'Dashboard',
    icon: LayoutDashboard,
    target: 'DASH-01',
    matchPrefixes: [],
    matchScreens: ['DASH-01', 'DASH-02', 'DASH-03', 'DASH-04', 'DASH-09'],
  },
  {
    id: 'hiring',
    section: 'workspace',
    label: 'Hiring',
    icon: Briefcase,
    target: 'HIRE-01',
    matchPrefixes: ['HIRE-'],
    allowedRoles: ['owner', 'admin', 'hr_admin', 'recruiter', 'hiring_manager', 'interviewer'],
  },
  {
    id: 'work',
    section: 'workspace',
    label: 'Workflows & Tasks',
    icon: GitBranch,
    target: 'WORK-01',
    matchPrefixes: ['WORK-'],
    badgeKey: 'pendingApprovals',
  },
  {
    id: 'comm',
    section: 'workspace',
    label: 'Communications',
    icon: Bell,
    target: 'COMM-01',
    matchPrefixes: ['COMM-'],
    badgeKey: 'unreadNotifs',
  },
  {
    id: 'doc',
    section: 'workspace',
    label: 'Documents',
    icon: Folder,
    target: 'DOC-01',
    matchPrefixes: ['DOC-'],
  },
  {
    id: 'letters',
    section: 'workspace',
    label: 'Letters & Certificates',
    icon: FileSignature,
    target: 'LET-01',
    matchPrefixes: ['LET-'],
  },

  // Management (Workspace Admin)
  {
    id: 'org',
    section: 'management',
    label: 'Organization',
    icon: Building2,
    target: 'ORG-01',
    matchPrefixes: ['ORG-'],
    allowedRoles: ['owner', 'admin', 'hr_admin', 'hiring_manager'],
  },
  {
    id: 'iam',
    section: 'management',
    label: 'Users & Access',
    icon: Users,
    target: 'IAM-01',
    matchPrefixes: ['IAM-'],
    allowedRoles: ['owner', 'admin', 'hr_admin'],
  },
  {
    id: 'reports',
    section: 'management',
    label: 'Reports',
    icon: BarChart3,
    target: 'DASH-05',
    matchPrefixes: [],
    matchScreens: ['DASH-05', 'DASH-06', 'DASH-07', 'DASH-08'],
  },
  {
    id: 'sec',
    section: 'management',
    label: 'Audit & Security',
    icon: Shield,
    target: 'SEC-02',
    matchPrefixes: ['SEC-'],
    allowedRoles: ['owner', 'admin', 'hr_admin'],
  },

  // Platform (Shared Services & Ops)
  {
    id: 'plg',
    section: 'platform',
    label: 'Plugin Manager',
    icon: Puzzle,
    target: 'PLG-01',
    matchPrefixes: ['PLG-'],
    allowedRoles: ['owner', 'admin', 'hr_admin'],
  },
  {
    id: 'bill',
    section: 'platform',
    label: 'Billing & Plans',
    icon: CreditCard,
    target: 'BILL-01',
    matchPrefixes: ['BILL-'],
    allowedRoles: ['owner', 'admin'],
  },
  {
    id: 'sys',
    section: 'platform',
    label: 'Platform Administration',
    icon: SlidersHorizontal,
    target: 'SYS-02',
    matchPrefixes: ['SYS-'],
    platformAdminOnly: true,
  },

  // Account (Pinned Bottom)
  {
    id: 'set',
    section: 'account',
    label: 'Personal Settings',
    icon: Settings,
    target: 'SET-01',
    matchPrefixes: ['SET-'],
  },
  {
    id: 'help',
    section: 'account',
    label: 'Support Desk',
    icon: HelpCircle,
    target: 'HELP-01',
    matchPrefixes: ['HELP-'],
  },

  // Developer Only (Hidden unless ?dev=1)
  {
    id: 'ds',
    section: 'dev',
    label: 'Component Showcase',
    icon: Component,
    target: 'DS-01',
    matchPrefixes: ['DS-'],
    devOnly: true,
  },
];

export function isNavItemActive(item: NavItemConfig, screen: ScreenId): boolean {
  if (item.target === screen) return true;
  if (item.matchScreens?.includes(screen)) return true;
  return item.matchPrefixes.some(prefix => screen.startsWith(prefix));
}

export function isDevModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  const searchParams = new URLSearchParams(window.location.search);
  if (searchParams.get('dev') === '1') return true;
  const hashQuery = window.location.hash.split('?')[1];
  if (hashQuery && new URLSearchParams(hashQuery).get('dev') === '1') return true;
  return false;
}

export function canViewNavItem(
  item: NavItemConfig,
  ctx: { isPlatformAdmin: boolean; role: WorkspaceRole; devMode: boolean }
): boolean {
  if (item.devOnly && !ctx.devMode) return false;
  if (item.platformAdminOnly && !ctx.isPlatformAdmin) return false;
  if (ctx.isPlatformAdmin) return true;
  if (item.allowedRoles && !item.allowedRoles.includes(ctx.role)) return false;
  return true;
}

export function formatWorkspaceRole(role: WorkspaceRole): string {
  const labels: Record<WorkspaceRole, string> = {
    owner: 'Owner',
    admin: 'Admin',
    hr_admin: 'HR Admin',
    recruiter: 'Recruiter',
    hiring_manager: 'Hiring Manager',
    interviewer: 'Interviewer',
    member: 'Member',
    viewer: 'Viewer',
  };
  return labels[role] || 'Member';
}
