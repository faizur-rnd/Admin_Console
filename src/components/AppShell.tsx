import React, { useState, useEffect, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Menu,
  X,
  Search,
  Sun,
  Moon,
  Monitor,
  LogOut,
  Sparkles,
  Cloud,
  CloudUpload,
  Bell,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { useTheme, type ThemePreference } from '../context/ThemeContext';
import { SCREEN_META } from '../data/seed';
import type { ScreenId } from '../types';
import {
  NAV_ITEMS,
  NAV_SECTIONS,
  canViewNavItem,
  formatWorkspaceRole,
  isDevModeEnabled,
  isNavItemActive,
} from '../app/navigation';
import { Avatar } from './ui';

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; icon: React.FC<{ className?: string }> }> = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
];

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    state,
    screen,
    navigate,
    updateState,
    toast,
    cloudWorkspaceId,
    cloudSyncState,
    availableWorkspaces,
    currentWorkspaceRole,
    switchWorkspace,
    initializeCloudWorkspace,
  } = useApp();
  const { displayName, displayEmail, displayInitials, isPlatformAdmin, signOut } = useAuth();
  const { preference, setPreference } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openPopover, setOpenPopover] = useState<'notif' | 'profile' | 'search' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchPrevFocusRef = useRef<HTMLElement | null>(null);
  const searchDialogRef = useRef<HTMLDivElement>(null);

  const devMode = isDevModeEnabled();
  const pendingApprovals = state.approvals.filter(a => a.status === 'Pending' || a.status === 'In review').length;
  const unreadNotifs = state.notifications.filter(n => n.unread).length;
  const meta = SCREEN_META[screen] || { module: 'ADM CON', page: screen };
  const effectiveRoleLabel = isPlatformAdmin ? 'Platform Admin' : formatWorkspaceRole(currentWorkspaceRole);

  const visibleNavItems = NAV_ITEMS.filter(item =>
    canViewNavItem(item, { isPlatformAdmin, role: currentWorkspaceRole, devMode })
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpenPopover(prev => (prev === 'search' ? null : 'search'));
      }
      if (e.key === 'Escape') {
        setOpenPopover(null);
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    if (openPopover === 'search') {
      searchPrevFocusRef.current = document.activeElement as HTMLElement | null;
      const timer = window.setTimeout(() => searchInputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
    if (searchPrevFocusRef.current && typeof searchPrevFocusRef.current.focus === 'function') {
      searchPrevFocusRef.current.focus();
      searchPrevFocusRef.current = null;
    }
  }, [openPopover]);

  const handleNav = (target: ScreenId) => {
    navigate(target);
    setMobileOpen(false);
    setOpenPopover(null);
  };

  const getBadgeCount = (badgeKey?: 'pendingApprovals' | 'unreadNotifs'): number => {
    if (badgeKey === 'pendingApprovals') return pendingApprovals;
    if (badgeKey === 'unreadNotifs') return unreadNotifs;
    return 0;
  };

  // Global command search index (respects role visibility & hides dev-only screens in prod)
  const q = searchQuery.trim().toLowerCase();
  const screenResults = Object.entries(SCREEN_META)
    .filter(([id, m]) => {
      if (id === 'DS-01' && !devMode) return false;
      if (id.startsWith('SYS-') && !isPlatformAdmin) return false;
      if (id === 'AUTH-01') return false;
      return (
        !q ||
        m.page.toLowerCase().includes(q) ||
        m.module.toLowerCase().includes(q) ||
        (devMode && id.toLowerCase().includes(q))
      );
    })
    .slice(0, 7);

  const userResults = q
    ? state.users
        .filter(
          u =>
            u.name.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.department.toLowerCase().includes(q)
        )
        .slice(0, 4)
    : [];

  const mainSections = NAV_SECTIONS.filter(s => s.id !== 'account');
  const accountItems = visibleNavItems.filter(i => i.section === 'account');
  const devItems = visibleNavItems.filter(i => i.section === 'dev');

  return (
    <div className="min-h-screen flex bg-[var(--ph-bg)] text-[var(--ph-text-primary)]">
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#101C21]/55 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Persistent Grouped Sidebar (Single-Level Destinations — Tabs Live Inside Modules) */}
      <aside
        className={`fixed lg:sticky lg:top-0 inset-y-0 left-0 z-40 h-screen bg-[var(--ph-surface)] border-r border-[var(--ph-border)] flex flex-col justify-between transition-all duration-200 shrink-0 ${
          mobileOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'lg:w-[72px]' : 'lg:w-60'}`}
      >
        <div className="flex flex-col min-h-0 flex-1">
          {/* Brand Header */}
          <div className="h-16 px-3.5 flex items-center justify-between border-b border-[var(--ph-border)] shrink-0">
            <button
              type="button"
              onClick={() => handleNav('DASH-01')}
              className="flex items-center gap-2.5 min-w-0 text-left"
            >
              <span className="w-8 h-8 rounded-lg bg-[#172C35] dark:bg-[#54B9A5] text-[#F7F9F8] dark:text-[#101C21] flex items-center justify-center text-[12.5px] font-bold tracking-tight shrink-0">
                AC
              </span>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="text-[14.5px] font-semibold tracking-tight text-[var(--ph-text-primary)] leading-tight truncate font-[var(--font-display)]">
                    ADM CON
                  </div>
                  <div className="text-[11px] text-[var(--ph-text-muted)] leading-tight truncate">
                    Enterprise Console
                  </div>
                </div>
              )}
            </button>
            <button
              type="button"
              onClick={() => setCollapsed(c => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-7 h-7 rounded-md border border-[var(--ph-border)] text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)] hover:bg-[var(--ph-surface-secondary)] transition-colors shrink-0"
            >
              {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="lg:hidden inline-flex items-center justify-center w-8 h-8 rounded-md border border-[var(--ph-border)] text-[var(--ph-text-secondary)]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 4-Section Grouped Navigation */}
          <nav aria-label="Primary application navigation" className="p-2.5 flex flex-col gap-4 overflow-y-auto flex-1">
            {mainSections.map(section => {
              const items = visibleNavItems.filter(i => i.section === section.id);
              if (items.length === 0) return null;
              return (
                <div key={section.id} className="flex flex-col gap-0.5">
                  {!collapsed && (
                    <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ph-text-muted)]">
                      {section.label}
                    </div>
                  )}
                  {items.map(item => {
                    const Icon = item.icon;
                    const active = isNavItemActive(item, screen);
                    const badge = getBadgeCount(item.badgeKey);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.target)}
                        title={collapsed ? item.label : undefined}
                        aria-current={active ? 'page' : undefined}
                        className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                          active
                            ? 'bg-[var(--ph-selected-bg)] text-[var(--ph-brand)]'
                            : 'text-[var(--ph-text-secondary)] hover:bg-[var(--ph-surface-secondary)] hover:text-[var(--ph-text-primary)]'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className={`w-[17px] h-[17px] shrink-0 ${active ? 'text-[var(--ph-brand)]' : ''}`} />
                          {!collapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
                        </span>
                        {!collapsed && badge > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-[var(--ph-selected-bg)] text-[var(--ph-brand)] tabular-nums shrink-0">
                            {badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })}

            {devItems.length > 0 && (
              <div className="flex flex-col gap-0.5 pt-2 border-t border-[var(--ph-border)]">
                {!collapsed && (
                  <div className="px-2.5 pb-1 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ph-text-muted)]">
                    Developer
                  </div>
                )}
                {devItems.map(item => {
                  const Icon = item.icon;
                  const active = isNavItemActive(item, screen);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.target)}
                      title={collapsed ? item.label : undefined}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                        active
                          ? 'bg-[var(--ph-selected-bg)] text-[var(--ph-brand)]'
                          : 'text-[var(--ph-text-secondary)] hover:bg-[var(--ph-surface-secondary)] hover:text-[var(--ph-text-primary)]'
                      }`}
                    >
                      <Icon className="w-[17px] h-[17px] shrink-0" />
                      {!collapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </nav>
        </div>

        {/* Pinned Account Section + Cloud Status */}
        <div className="p-2.5 border-t border-[var(--ph-border)] flex flex-col gap-2 shrink-0">
          <div className="flex flex-col gap-0.5">
            {!collapsed && (
              <div className="px-2.5 pb-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[var(--ph-text-muted)]">
                Account
              </div>
            )}
            {accountItems.map(item => {
              const Icon = item.icon;
              const active = isNavItemActive(item, screen);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.target)}
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                    active
                      ? 'bg-[var(--ph-selected-bg)] text-[var(--ph-brand)]'
                      : 'text-[var(--ph-text-secondary)] hover:bg-[var(--ph-surface-secondary)] hover:text-[var(--ph-text-primary)]'
                  }`}
                >
                  <Icon className={`w-[17px] h-[17px] shrink-0 ${active ? 'text-[var(--ph-brand)]' : ''}`} />
                  {!collapsed && <span className="truncate whitespace-nowrap">{item.label}</span>}
                </button>
              );
            })}
          </div>

          {!collapsed && (
            <div className="pt-2 border-t border-[var(--ph-border)] flex flex-col gap-2">
              {cloudSyncState === 'local' ? (
                <button
                  type="button"
                  onClick={() => void initializeCloudWorkspace()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)] hover:border-[var(--ph-brand)] text-[12px] font-medium text-[var(--ph-text-primary)] transition-colors"
                >
                  <CloudUpload className="w-3.5 h-3.5 text-[var(--ph-brand)]" />
                  Save Workspace to Cloud
                </button>
              ) : (
                <div className="flex items-center justify-between text-[11.5px] text-[var(--ph-text-muted)] px-1.5">
                  <span className="inline-flex items-center gap-1.5">
                    <Cloud className="w-3.5 h-3.5 text-[var(--ph-brand)]" />
                    Cloud Workspace
                  </span>
                  <span className="font-medium text-[var(--ph-text-primary)] capitalize">
                    {cloudSyncState === 'saving' ? 'Saving…' : cloudSyncState === 'loading' ? 'Loading…' : 'Synced'}
                  </span>
                </div>
              )}
              {devMode && (
                <div className="flex items-center justify-between px-1.5">
                  <span className="text-[11px] text-[var(--ph-text-muted)]">Screen ID</span>
                  <span className="font-mono text-[11px] font-medium text-[var(--ph-text-primary)]">{screen}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean, Spacious Top Navigation Header */}
        <header className="h-16 bg-[var(--ph-surface)] border-b border-[var(--ph-border)] px-4 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--ph-border)] text-[var(--ph-text-secondary)] shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Real Tenant Workspace Switcher */}
            {availableWorkspaces.length > 1 ? (
              <div className="relative shrink-0">
                <label htmlFor="workspace-select" className="sr-only">
                  Active Workspace
                </label>
                <select
                  id="workspace-select"
                  value={cloudWorkspaceId || ''}
                  onChange={e => void switchWorkspace(e.target.value)}
                  className="appearance-none rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)] pl-3 pr-8 py-1.5 text-[13px] font-medium text-[var(--ph-text-primary)] focus:border-[var(--ph-brand)] focus:ring-1 focus:ring-[var(--ph-focus-ring)] focus:outline-none max-w-[200px] truncate"
                >
                  {availableWorkspaces.map(ws => (
                    <option key={ws.workspaceId} value={ws.workspaceId}>
                      {ws.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[var(--ph-text-muted)] pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
              </div>
            ) : (
              <div className="shrink-0 rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)] px-3 py-1.5 text-[13px] font-medium text-[var(--ph-text-primary)] max-w-[200px] truncate">
                {state.workspace}
              </div>
            )}

            {/* Breadcrumb */}
            <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-1.5 text-[13px] text-[var(--ph-text-muted)] min-w-0">
              <span className="truncate whitespace-nowrap">{meta.module}</span>
              <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              <span className="font-medium text-[var(--ph-text-primary)] truncate whitespace-nowrap">{meta.page}</span>
            </nav>
          </div>

          {/* Right Controls (Streamlined — Theme & Help live inside Account/Profile Menu) */}
          <div className="flex items-center gap-2 relative shrink-0">
            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'search' ? null : 'search')}
              className="inline-flex items-center justify-between gap-3 w-9 sm:w-44 xl:w-56 px-2.5 sm:px-3 py-1.5 rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)] text-[var(--ph-text-muted)] hover:border-[var(--ph-border-strong)] transition-colors"
              aria-label="Search modules and users"
            >
              <span className="flex items-center gap-2 text-[13px] min-w-0">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline truncate">Search…</span>
              </span>
              <span className="hidden sm:inline font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-[var(--ph-surface)] border border-[var(--ph-border)] text-[var(--ph-text-secondary)] shrink-0">
                ⌘K
              </span>
            </button>

            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'notif' ? null : 'notif')}
              aria-label={`Notifications (${unreadNotifs} unread)`}
              className="relative inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface)] text-[var(--ph-text-secondary)] hover:bg-[var(--ph-surface-secondary)] hover:text-[var(--ph-text-primary)] transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifs > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--ph-brand)]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setOpenPopover(openPopover === 'profile' ? null : 'profile')}
              className="flex items-center gap-2.5 pl-2.5 ml-0.5 border-l border-[var(--ph-border)] text-left"
              aria-label={`Account menu for ${displayName}`}
            >
              <Avatar initials={displayInitials} variant="blue" />
              <div className="hidden xl:block leading-tight">
                <div className="text-[13px] font-medium text-[var(--ph-text-primary)] whitespace-nowrap">{displayName}</div>
                <div className="text-[11px] text-[var(--ph-text-muted)] whitespace-nowrap">{effectiveRoleLabel}</div>
              </div>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--ph-text-muted)] hidden xl:block" />
            </button>

            {/* Notifications Popover */}
            {openPopover === 'notif' && (
              <div className="absolute right-8 top-12 w-80 bg-[var(--ph-surface-elevated)] border border-[var(--ph-border)] rounded-xl p-4 shadow-xl z-40">
                <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-[var(--ph-border)]">
                  <span className="text-[14px] font-semibold text-[var(--ph-text-primary)]">Notifications</span>
                  <button
                    type="button"
                    onClick={() => {
                      updateState(prev => ({
                        ...prev,
                        notifications: prev.notifications.map(n => ({ ...n, unread: false })),
                      }));
                      toast('All notifications marked as read');
                    }}
                    className="text-[12px] font-medium text-[var(--ph-brand)] hover:underline"
                  >
                    Mark all read
                  </button>
                </div>
                <div className="flex flex-col gap-2">
                  {state.notifications.map(n => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        updateState(prev => ({
                          ...prev,
                          notifications: prev.notifications.map(item => (item.id === n.id ? { ...item, unread: false } : item)),
                        }));
                        handleNav(n.screenTarget);
                      }}
                      className={`text-left p-2.5 rounded-lg transition-colors ${
                        n.unread
                          ? 'bg-[var(--ph-selected-bg)] hover:opacity-95'
                          : 'bg-[var(--ph-surface-secondary)] hover:opacity-90'
                      }`}
                    >
                      <div className="text-[13px] font-medium text-[var(--ph-text-primary)]">{n.title}</div>
                      <div className="text-[12px] text-[var(--ph-text-secondary)] mt-0.5">
                        {n.detail} · {n.time}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Profile Popover (Includes Theme Switcher & Setup Shortcuts) */}
            {openPopover === 'profile' && (
              <div className="absolute right-0 top-12 w-64 bg-[var(--ph-surface-elevated)] border border-[var(--ph-border)] rounded-xl p-2 shadow-xl z-40 text-[13px] text-[var(--ph-text-primary)]">
                <div className="px-3 py-2.5 border-b border-[var(--ph-border)] mb-1.5">
                  <div className="font-semibold truncate">{displayName}</div>
                  <div className="text-[12px] text-[var(--ph-text-muted)] truncate">{displayEmail}</div>
                  <div className="text-[11px] text-[var(--ph-brand)] font-medium mt-0.5">{effectiveRoleLabel}</div>
                </div>
                <div className="px-2 py-2 mb-1 border-b border-[var(--ph-border)]">
                  <div className="px-1 text-[11px] font-medium text-[var(--ph-text-muted)] uppercase tracking-wider mb-1.5">
                    Appearance
                  </div>
                  <div className="grid grid-cols-3 gap-1 bg-[var(--ph-surface-secondary)] p-1 rounded-lg">
                    {THEME_OPTIONS.map(opt => {
                      const OptIcon = opt.icon;
                      const isActive = preference === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setPreference(opt.value)}
                          className={`flex items-center justify-center gap-1 py-1 rounded-md text-[11.5px] font-medium transition-colors ${
                            isActive
                              ? 'bg-[var(--ph-surface)] text-[var(--ph-brand)] shadow-xs'
                              : 'text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]'
                          }`}
                        >
                          <OptIcon className="w-3 h-3" />
                          <span>{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <button type="button" onClick={() => handleNav('SET-01')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--ph-surface-secondary)]">
                  Personal Settings
                </button>
                <button type="button" onClick={() => handleNav('HELP-01')} className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--ph-surface-secondary)]">
                  Help &amp; Support
                </button>
                <button
                  type="button"
                  onClick={() => handleNav('AUTH-06')}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--ph-surface-secondary)] flex items-center gap-2"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--ph-brand)]" />
                  <span>Workspace Setup Wizard</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    void signOut().then(() => toast('Signed out safely', 'info'));
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg text-[var(--ph-error)] hover:bg-[var(--ph-error-bg)] flex items-center gap-2 mt-1 border-t border-[var(--ph-border)] pt-2.5"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 lg:p-6 xl:p-8 max-w-[1480px] w-full mx-auto flex flex-col gap-6 min-w-0">
          {children}
        </main>
      </div>

      {/* Global Search / Command Palette Modal */}
      {openPopover === 'search' && (
        <div
          className="fixed inset-0 z-50 bg-[#101C21]/55 backdrop-blur-[1px] flex items-start justify-center pt-20 p-4"
          onClick={() => setOpenPopover(null)}
        >
          <div
            ref={searchDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Global command search"
            className="bg-[var(--ph-surface-elevated)] border border-[var(--ph-border)] rounded-xl w-full max-w-lg shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--ph-border)]">
              <Search className="w-4 h-4 text-[var(--ph-text-muted)] shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Jump to page, module, or user..."
                className="w-full bg-transparent text-[14px] text-[var(--ph-text-primary)] placeholder:text-[var(--ph-text-muted)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setOpenPopover(null)}
                className="font-mono text-[11px] text-[var(--ph-text-muted)] px-1.5 py-0.5 rounded border border-[var(--ph-border)]"
              >
                ESC
              </button>
            </div>
            <div className="p-2 max-h-80 overflow-y-auto flex flex-col gap-1">
              <div className="px-2.5 py-1 text-[11px] font-semibold text-[var(--ph-text-muted)] uppercase tracking-wider">
                Pages &amp; Modules
              </div>
              {screenResults.map(([id, m]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    handleNav(id as ScreenId);
                  }}
                  className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--ph-surface-secondary)] flex items-center justify-between text-[13px]"
                >
                  <span className="font-medium text-[var(--ph-text-primary)]">
                    {devMode ? `${id} · ${m.page}` : m.page}
                  </span>
                  <span className="text-[12px] text-[var(--ph-text-muted)]">{m.module}</span>
                </button>
              ))}
              {userResults.length > 0 && (
                <>
                  <div className="px-2.5 py-1 mt-2 text-[11px] font-semibold text-[var(--ph-text-muted)] uppercase tracking-wider">
                    Users
                  </div>
                  {userResults.map(u => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        navigate('IAM-02', { userId: u.id });
                        setOpenPopover(null);
                      }}
                      className="w-full text-left px-3 py-2 rounded-lg hover:bg-[var(--ph-surface-secondary)] flex items-center justify-between text-[13px]"
                    >
                      <span className="flex items-center gap-2.5">
                        <Avatar initials={u.initials} size="sm" />
                        <span className="font-medium text-[var(--ph-text-primary)]">{u.name}</span>
                      </span>
                      <span className="text-[12px] text-[var(--ph-text-muted)]">{u.department}</span>
                    </button>
                  ))}
                </>
              )}
              {screenResults.length === 0 && userResults.length === 0 && (
                <div className="px-3 py-6 text-center text-[13px] text-[var(--ph-text-muted)]">
                  No matches found for &ldquo;{searchQuery}&rdquo;
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Dismiss popover overlay */}
      {openPopover && openPopover !== 'search' && (
        <div className="fixed inset-0 z-10" onClick={() => setOpenPopover(null)} aria-hidden="true" />
      )}
    </div>
  );
};
