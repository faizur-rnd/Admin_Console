import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  deleteDoc,
  query,
  where,
  limit,
  writeBatch,
  setDoc,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import type {
  AppState,
  ApprovalItem,
  ActivityEvent,
  KpiKey,
  ScreenId,
  WorkspaceMember,
  WorkspaceRole,
  WorkspaceSummary,
} from '../types';
import { INITIAL_STATE, SCREEN_META } from '../data/seed';
import { INITIAL_MODULE_DATA } from '../data/moduleSeeds';
import { useTheme } from './ThemeContext';
import { useAuth } from './AuthContext';
import { db, OperationType, handleFirestoreError } from '../lib/firebase';
import { escapeCsvCell, formatTimestampNow, generateId, sanitizeFirestoreId } from '../lib/utils';

const LEGACY_STORAGE_KEY = 'adm_con_enterprise_state_v1';
const storageKeyForUser = (uid: string) => `adm_con_enterprise_state_v2_${uid}`;

function sanitizeStateForLocalCache(state: AppState): AppState {
  // Never persist sensitive credential previews (recovery codes) in browser localStorage
  return {
    ...state,
    modules: {
      ...state.modules,
      settings: {
        ...state.modules.settings,
        recoveryCodes: [],
      },
      hiring: {
        ...state.modules.hiring,
        scorecards: state.modules.hiring.scorecards.map(sc => ({
          ...sc,
          privateNotes: '',
        })),
      },
    },
  };
}

interface ToastMessage {
  id: string;
  text: string;
  tone?: 'default' | 'success' | 'warning' | 'danger' | 'info';
}

interface NavigateOpts {
  userId?: string;
  roleId?: string;
  deptId?: string;
  teamId?: string;
  kpi?: KpiKey;
  reportId?: string;
  workflowId?: string;
  approvalId?: string;
  taskId?: string;
}

interface ParsedHash {
  screen?: ScreenId;
  userId?: string;
  roleId?: string;
  deptId?: string;
  teamId?: string;
  kpi?: KpiKey;
  reportId?: string;
  workflowId?: string;
  approvalId?: string;
  taskId?: string;
}

function parseHashRoute(): ParsedHash {
  if (typeof window === 'undefined') return {};
  const raw = window.location.hash.replace(/^#\/?/, '');
  if (!raw) return {};
  const [screenPart, queryPart] = raw.split('?');
  const out: ParsedHash = {};
  if (screenPart && screenPart in SCREEN_META) {
    out.screen = screenPart as ScreenId;
  }
  if (queryPart) {
    const params = new URLSearchParams(queryPart);
    const get = (k: string) => params.get(k) || undefined;
    out.userId = get('userId');
    out.roleId = get('roleId');
    out.deptId = get('deptId');
    out.teamId = get('teamId');
    const kpi = get('kpi');
    if (kpi && ['users', 'teams', 'approvals', 'workflows', 'sla', 'cycle', 'failed', 'throughput'].includes(kpi)) {
      out.kpi = kpi as KpiKey;
    }
    out.reportId = get('reportId');
    out.workflowId = get('workflowId');
    out.approvalId = get('approvalId');
    out.taskId = get('taskId');
  }
  return out;
}

function buildHashRoute(screen: ScreenId, opts: NavigateOpts): string {
  const params = new URLSearchParams();
  if (opts.userId && ['IAM-02', 'IAM-10', 'IAM-11'].includes(screen)) params.set('userId', opts.userId);
  if (opts.roleId && ['IAM-07', 'IAM-08'].includes(screen)) params.set('roleId', opts.roleId);
  if (opts.deptId && screen === 'ORG-05') params.set('deptId', opts.deptId);
  if (opts.teamId && screen === 'ORG-08') params.set('teamId', opts.teamId);
  if (opts.kpi && screen === 'DASH-04') params.set('kpi', opts.kpi);
  if (opts.reportId && screen === 'DASH-07') params.set('reportId', opts.reportId);
  if (opts.workflowId && (screen === 'WORK-02' || screen === 'WORK-03')) params.set('workflowId', opts.workflowId);
  if (opts.approvalId && screen === 'WORK-05') params.set('approvalId', opts.approvalId);
  if (opts.taskId && screen === 'WORK-07') params.set('taskId', opts.taskId);
  const qs = params.toString();
  return `#/${screen}${qs ? `?${qs}` : ''}`;
}

function mergeState(parsed: Partial<AppState> | null): AppState {
  if (!parsed) return INITIAL_STATE;
  return {
    ...INITIAL_STATE,
    ...parsed,
    orgProfile: { ...INITIAL_STATE.orgProfile, ...(parsed.orgProfile || {}) },
    modules: {
      workflows: { ...INITIAL_MODULE_DATA.workflows, ...(parsed.modules?.workflows || {}) },
      communications: { ...INITIAL_MODULE_DATA.communications, ...(parsed.modules?.communications || {}) },
      plugins: { ...INITIAL_MODULE_DATA.plugins, ...(parsed.modules?.plugins || {}) },
      platform: { ...INITIAL_MODULE_DATA.platform, ...(parsed.modules?.platform || {}) },
      settings: { ...INITIAL_MODULE_DATA.settings, ...(parsed.modules?.settings || {}) },
      hiring: { ...INITIAL_MODULE_DATA.hiring, ...(parsed.modules?.hiring || {}) },
    },
  };
}

function loadUserState(uid?: string): AppState {
  if (!uid) return INITIAL_STATE;
  try {
    const raw = localStorage.getItem(storageKeyForUser(uid));
    if (!raw) return INITIAL_STATE;
    return mergeState(JSON.parse(raw) as Partial<AppState>);
  } catch {
    return INITIAL_STATE;
  }
}

interface AppContextValue {
  state: AppState;
  screen: ScreenId;
  navigate: (screen: ScreenId, opts?: NavigateOpts) => void;
  selectedUserId: string;
  setSelectedUserId: (id: string) => void;
  selectedRoleId: string;
  setSelectedRoleId: (id: string) => void;
  selectedDeptId: string;
  setSelectedDeptId: (id: string) => void;
  selectedTeamId: string;
  setSelectedTeamId: (id: string) => void;
  selectedKpi: KpiKey;
  setSelectedKpi: (k: KpiKey) => void;
  selectedReportId: string;
  setSelectedReportId: (id: string) => void;
  selectedWorkflowId: string;
  setSelectedWorkflowId: (id: string) => void;
  selectedApprovalId: string;
  setSelectedApprovalId: (id: string) => void;
  selectedTaskId: string;
  setSelectedTaskId: (id: string) => void;
  updateState: (updater: (prev: AppState) => AppState) => void;
  resetDemoData: () => void;
  toast: (text: string, tone?: ToastMessage['tone']) => void;
  currentToast: ToastMessage | null;
  dismissToast: () => void;
  toggleDarkMode: () => void;
  approveItem: (approvalId: string, note?: string) => void;
  rejectItem: (approvalId: string, note?: string) => void;
  cloudWorkspaceId: string | null;
  cloudSyncState: 'local' | 'loading' | 'synced' | 'saving';
  availableWorkspaces: WorkspaceSummary[];
  currentWorkspaceRole: WorkspaceRole;
  workspaceMembers: WorkspaceMember[];
  switchWorkspace: (workspaceId: string) => Promise<void>;
  addWorkspaceMember: (input: { uid: string; email: string; displayName: string; role: Exclude<WorkspaceRole, 'owner'> }) => Promise<void>;
  updateWorkspaceMemberRole: (memberUid: string, role: Exclude<WorkspaceRole, 'owner'>, status?: WorkspaceMember['status']) => Promise<void>;
  removeWorkspaceMember: (memberUid: string) => Promise<void>;
  initializeCloudWorkspace: (customOrg?: { name?: string; domain?: string; legalName?: string; tenantId?: string }) => Promise<string | null>;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { resolved: resolvedTheme, setPreference: setThemePreference, resetTheme } = useTheme();
  const { user, userProfile, authReady, isPlatformAdmin, displayName, saveUserProfile } = useAuth();

  const initialHash = useRef<ParsedHash>(parseHashRoute()).current;

  const [state, setState] = useState<AppState>(() => ({ ...INITIAL_STATE, darkMode: resolvedTheme === 'dark' }));
  const [screen, setScreen] = useState<ScreenId>(
    initialHash.screen && !['AUTH-01'].includes(initialHash.screen) ? initialHash.screen : 'DASH-01'
  );
  const [selectedUserId, setSelectedUserId] = useState<string>(initialHash.userId || 'USR-0419');
  const [selectedRoleId, setSelectedRoleId] = useState<string>(initialHash.roleId || 'role-dept-head');
  const [selectedDeptId, setSelectedDeptId] = useState<string>(initialHash.deptId || 'dpt-fin');
  const [selectedTeamId, setSelectedTeamId] = useState<string>(initialHash.teamId || 'tm-trs');
  const [selectedKpi, setSelectedKpi] = useState<KpiKey>(initialHash.kpi || 'users');
  const [selectedReportId, setSelectedReportId] = useState<string>(initialHash.reportId || 'rep-1');
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>(initialHash.workflowId || 'wf-1');
  const [selectedApprovalId, setSelectedApprovalId] = useState<string>(initialHash.approvalId || 'ap-1');
  const [selectedTaskId, setSelectedTaskId] = useState<string>(initialHash.taskId || 'tsk-1');
  const [currentToast, setCurrentToast] = useState<ToastMessage | null>(null);
  const [cloudWorkspaceId, setCloudWorkspaceId] = useState<string | null>(null);
  const [cloudOwnerId, setCloudOwnerId] = useState<string | null>(null);
  const [currentWorkspaceRole, setCurrentWorkspaceRole] = useState<WorkspaceRole>('owner');
  const [availableWorkspaces, setAvailableWorkspaces] = useState<WorkspaceSummary[]>([]);
  const [workspaceMembers, setWorkspaceMembers] = useState<WorkspaceMember[]>([]);
  const [cloudSyncState, setCloudSyncState] = useState<'local' | 'loading' | 'synced' | 'saving'>('local');

  const toastTimerRef = useRef<number | null>(null);
  const persistTimerRef = useRef<number | null>(null);
  const lastSavedModulesRef = useRef<string>('');
  const initializedModuleIdsRef = useRef<Set<string>>(new Set());
  const loadedUidRef = useRef<string | null>(null);
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
      if (persistTimerRef.current !== null) window.clearTimeout(persistTimerRef.current);
    };
  }, []);

  const toast = useCallback((text: string, tone: ToastMessage['tone'] = 'default') => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = generateId('toast');
    setCurrentToast({ id, text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setCurrentToast(prev => (prev && prev.id === id ? null : prev));
      toastTimerRef.current = null;
    }, 3200);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setCurrentToast(null);
  }, []);

  const hydrateWorkspaceById = useCallback(
    async (wsId: string, wsData: Record<string, unknown>, uid: string, cached: AppState) => {
      const ownerId = String(wsData.ownerId || uid);
      setCloudWorkspaceId(wsId);
      setCloudOwnerId(ownerId);

      // Resolve authoritative caller role for this workspace
      let resolvedRole: WorkspaceRole = ownerId === uid || isPlatformAdmin ? 'owner' : 'viewer';
      if (ownerId !== uid && !isPlatformAdmin) {
        try {
          const selfMemSnap = await getDoc(doc(db, 'workspaces', wsId, 'members', uid));
          if (selfMemSnap.exists() && selfMemSnap.data().status === 'active') {
            resolvedRole = (selfMemSnap.data().role as WorkspaceRole) || 'viewer';
          }
        } catch {
          resolvedRole = 'viewer';
        }
      }
      setCurrentWorkspaceRole(resolvedRole);

      const allowedModuleIds = ['core', 'workflows', 'communications', 'plugins', 'platform', 'settings', 'hiring'].filter(id => {
        if (isPlatformAdmin || resolvedRole === 'owner' || resolvedRole === 'admin') return true;
        if (id === 'platform' || id === 'settings') return false;
        if (id === 'plugins') return resolvedRole === 'hr_admin';
        if (id === 'hiring') return ['hr_admin', 'recruiter', 'hiring_manager', 'interviewer'].includes(resolvedRole);
        return true;
      });

      const [modSnaps, appSnap, actSnap, memSnap] = await Promise.all([
        Promise.all(
          allowedModuleIds.map(async modId => {
            try {
              const snap = await getDoc(doc(db, 'workspaces', wsId, 'modules', modId));
              return snap.exists() ? { id: modId, data: snap.data() } : null;
            } catch {
              return null;
            }
          })
        ),
        getDocs(query(collection(db, 'workspaces', wsId, 'approvals'), limit(50))).catch(() => null),
        getDocs(query(collection(db, 'workspaces', wsId, 'activities'), limit(50))).catch(() => null),
        isPlatformAdmin || ['owner', 'admin', 'hr_admin'].includes(resolvedRole)
          ? getDocs(query(collection(db, 'workspaces', wsId, 'members'), limit(50))).catch(() => null)
          : Promise.resolve(null),
      ]);

      const nextModules = { ...cached.modules };
      const coreData: Partial<AppState> = {};
      const presentIds = new Set<string>();

      modSnaps.forEach(entry => {
        if (!entry) return;
        presentIds.add(entry.id);
        const payload = (entry.data.payload || {}) as Record<string, unknown>;
        if (entry.id === 'core') {
          if (Array.isArray(payload.users)) coreData.users = payload.users as AppState['users'];
          if (Array.isArray(payload.roles)) coreData.roles = payload.roles as AppState['roles'];
          if (Array.isArray(payload.accessGroups)) coreData.accessGroups = payload.accessGroups as AppState['accessGroups'];
          if (Array.isArray(payload.businessUnits)) coreData.businessUnits = payload.businessUnits as AppState['businessUnits'];
          if (Array.isArray(payload.departments)) coreData.departments = payload.departments as AppState['departments'];
          if (Array.isArray(payload.teams)) coreData.teams = payload.teams as AppState['teams'];
          if (Array.isArray(payload.locations)) coreData.locations = payload.locations as AppState['locations'];
          if (Array.isArray(payload.reports)) coreData.reports = payload.reports as AppState['reports'];
          if (Array.isArray(payload.schedules)) coreData.schedules = payload.schedules as AppState['schedules'];
          if (Array.isArray(payload.documents)) coreData.documents = payload.documents as AppState['documents'];
          if (Array.isArray(payload.notifications)) coreData.notifications = payload.notifications as AppState['notifications'];
        } else if (entry.id === 'workflows') {
          nextModules.workflows = { ...nextModules.workflows, ...(payload as Partial<AppState['modules']['workflows']>) };
        } else if (entry.id === 'communications') {
          nextModules.communications = { ...nextModules.communications, ...(payload as Partial<AppState['modules']['communications']>) };
        } else if (entry.id === 'plugins') {
          nextModules.plugins = { ...nextModules.plugins, ...(payload as Partial<AppState['modules']['plugins']>) };
        } else if (entry.id === 'platform') {
          nextModules.platform = { ...nextModules.platform, ...(payload as Partial<AppState['modules']['platform']>) };
        } else if (entry.id === 'settings') {
          nextModules.settings = { ...nextModules.settings, ...(payload as Partial<AppState['modules']['settings']>) };
        } else if (entry.id === 'hiring') {
          nextModules.hiring = { ...nextModules.hiring, ...(payload as Partial<AppState['modules']['hiring']>) };
        }
      });
      initializedModuleIdsRef.current = presentIds;

      const cloudApprovals: ApprovalItem[] = appSnap
        ? appSnap.docs.map(d => {
            const data = d.data();
            return {
              id: d.id,
              code: String(data.code || d.id),
              title: String(data.title || ''),
              requester: String(data.requester || ''),
              department: String(data.department || ''),
              ...(data.amount ? { amount: String(data.amount) } : {}),
              slaRemaining: String(data.slaRemaining || ''),
              status: (data.status as ApprovalItem['status']) || 'Pending',
              ...(typeof data.urgent === 'boolean' ? { urgent: data.urgent } : {}),
              date: String(data.date || ''),
              ...(data.decisionNote ? { decisionNote: String(data.decisionNote) } : {}),
              ...(data.decidedBy ? { decidedBy: String(data.decidedBy) } : {}),
            };
          })
        : [];

      const cloudActivities: ActivityEvent[] = actSnap
        ? actSnap.docs.map(d => {
            const data = d.data();
            return {
              id: d.id,
              title: String(data.title || ''),
              meta: String(data.meta || ''),
              category: (data.category as ActivityEvent['category']) || 'info',
              actor: String(data.actor || ''),
              timestamp: String(data.timestamp || ''),
            };
          })
        : [];

      const cloudMembers: WorkspaceMember[] = memSnap
        ? memSnap.docs.map(d => {
            const data = d.data();
            return {
              uid: String(data.uid || d.id),
              workspaceId: String(data.workspaceId || wsId),
              ownerId: String(data.ownerId || ownerId),
              email: String(data.email || ''),
              displayName: String(data.displayName || ''),
              role: (data.role as WorkspaceRole) || 'viewer',
              status: (data.status as WorkspaceMember['status']) || 'active',
              invitedBy: String(data.invitedBy || ownerId),
            };
          })
        : [];
      setWorkspaceMembers(cloudMembers);

      const hydrated: AppState = mergeState({
        ...cached,
        ...coreData,
        workspace: String(wsData.name || cached.workspace),
        orgProfile: {
          ...cached.orgProfile,
          legalName: String(wsData.legalName || cached.orgProfile.legalName),
          displayName: String(wsData.name || cached.orgProfile.displayName),
          domain: String(wsData.domain || cached.orgProfile.domain),
          tenantId: String(wsData.tenantId || cached.orgProfile.tenantId),
          ...(typeof wsData.enforceMfa === 'boolean' ? { enforceMfa: wsData.enforceMfa } : {}),
          ...(typeof wsData.autoApprovals === 'boolean' ? { autoApprovals: wsData.autoApprovals } : {}),
          ...(typeof wsData.dualControlArchiving === 'boolean' ? { dualControlArchiving: wsData.dualControlArchiving } : {}),
          ...(typeof wsData.sessionTimeoutHours === 'number' ? { sessionTimeoutHours: wsData.sessionTimeoutHours } : {}),
        },
        approvals: cloudApprovals.length > 0 ? cloudApprovals : cached.approvals,
        activities: cloudActivities.length > 0 ? cloudActivities : cached.activities,
        modules: nextModules,
      });

      lastSavedModulesRef.current = JSON.stringify({
        core: {
          users: hydrated.users,
          roles: hydrated.roles,
          accessGroups: hydrated.accessGroups,
          businessUnits: hydrated.businessUnits,
          departments: hydrated.departments,
          teams: hydrated.teams,
          locations: hydrated.locations,
          reports: hydrated.reports,
          schedules: hydrated.schedules,
          documents: hydrated.documents,
          notifications: hydrated.notifications,
        },
        modules: hydrated.modules,
      });

      setState(hydrated);
      setCloudSyncState('synced');
      return resolvedRole;
    },
    [isPlatformAdmin]
  );

  // Load user-scoped local cache & existing cloud workspace (one-time bounded queries, no auto-seeding)
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      loadedUidRef.current = null;
      setCloudWorkspaceId(null);
      setCloudOwnerId(null);
      setAvailableWorkspaces([]);
      setWorkspaceMembers([]);
      setCurrentWorkspaceRole('viewer');
      setCloudSyncState('local');
      setState({ ...INITIAL_STATE, darkMode: resolvedTheme === 'dark' });
      return;
    }

    if (loadedUidRef.current === user.uid) return;
    loadedUidRef.current = user.uid;

    const cached = loadUserState(user.uid);
    setState({ ...cached, darkMode: resolvedTheme === 'dark' });

    const loadCloudWorkspace = async () => {
      setCloudSyncState('loading');
      try {
        const wsRef = collection(db, 'workspaces');
        const wsQuery = isPlatformAdmin
          ? query(wsRef, limit(10))
          : query(wsRef, where('ownerId', '==', user.uid), limit(10));
        const wsSnap = await getDocs(wsQuery);
        if (wsSnap.empty) {
          setCloudWorkspaceId(null);
          setCloudOwnerId(null);
          setAvailableWorkspaces([]);
          setWorkspaceMembers([]);
          setCurrentWorkspaceRole(isPlatformAdmin ? 'owner' : 'owner');
          setCloudSyncState('local');
          return;
        }

        const summaries: WorkspaceSummary[] = wsSnap.docs.map(d => {
          const data = d.data();
          const ownerId = String(data.ownerId || user.uid);
          return {
            workspaceId: d.id,
            name: String(data.name || d.id),
            tenantId: String(data.tenantId || d.id),
            ownerId,
            role: ownerId === user.uid || isPlatformAdmin ? 'owner' : 'member',
          };
        });
        setAvailableWorkspaces(summaries);

        const firstDoc = wsSnap.docs[0];
        await hydrateWorkspaceById(firstDoc.id, firstDoc.data(), user.uid, cached);
      } catch (error) {
        setCloudSyncState('local');
        console.error('Could not load cloud workspace:', error);
      }
    };

    void loadCloudWorkspace();
  }, [authReady, user, isPlatformAdmin, resolvedTheme, hydrateWorkspaceById]);

  // Save per-user sanitized localStorage cache whenever state changes (sensitive previews stripped)
  useEffect(() => {
    if (!user || !loadedUidRef.current) return;
    try {
      localStorage.setItem(storageKeyForUser(user.uid), JSON.stringify(sanitizeStateForLocalCache(state)));
    } catch {
      // Ignore quota errors
    }
  }, [state, user]);

  // Debounced cloud sync of module snapshots once workspace is explicitly initialized in Firestore
  useEffect(() => {
    if (!user || !user.emailVerified || !cloudWorkspaceId || !cloudOwnerId || cloudSyncState === 'loading') return;
    const serialized = JSON.stringify({
      core: {
        users: state.users,
        roles: state.roles,
        accessGroups: state.accessGroups,
        businessUnits: state.businessUnits,
        departments: state.departments,
        teams: state.teams,
        locations: state.locations,
        reports: state.reports,
        schedules: state.schedules,
        documents: state.documents,
        notifications: state.notifications,
      },
      modules: state.modules,
    });
    if (serialized === lastSavedModulesRef.current) return;

    if (persistTimerRef.current !== null) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(async () => {
      setCloudSyncState('saving');
      try {
        const snapshot = stateRef.current;
        const batch = writeBatch(db);
        const modPayloads: Record<string, Record<string, unknown>> = {
          core: {
            users: snapshot.users,
            roles: snapshot.roles,
            accessGroups: snapshot.accessGroups,
            businessUnits: snapshot.businessUnits,
            departments: snapshot.departments,
            teams: snapshot.teams,
            locations: snapshot.locations,
            reports: snapshot.reports,
            schedules: snapshot.schedules,
            documents: snapshot.documents,
            notifications: snapshot.notifications,
          },
          workflows: { ...snapshot.modules.workflows },
          communications: { ...snapshot.modules.communications },
          plugins: { ...snapshot.modules.plugins },
          platform: { ...snapshot.modules.platform },
          settings: { ...snapshot.modules.settings },
          hiring: { ...snapshot.modules.hiring },
        };
        // Only sync modules that the current authoritative role is allowed to write
        const writableModuleIds = Object.keys(modPayloads).filter(id => {
          if (isPlatformAdmin || currentWorkspaceRole === 'owner' || currentWorkspaceRole === 'admin') return id !== 'platform' || isPlatformAdmin;
          if (id === 'platform' || id === 'plugins' || id === 'settings' || id === 'core') return false;
          if (id === 'hiring') return ['hr_admin', 'recruiter', 'hiring_manager'].includes(currentWorkspaceRole);
          return ['hr_admin', 'recruiter', 'hiring_manager', 'member'].includes(currentWorkspaceRole);
        });
        if (writableModuleIds.length === 0) {
          setCloudSyncState('synced');
          return;
        }
        writableModuleIds.forEach(moduleId => {
          const payload = modPayloads[moduleId];
          const modRef = doc(db, 'workspaces', cloudWorkspaceId, 'modules', moduleId);
          if (initializedModuleIdsRef.current.has(moduleId)) {
            batch.update(modRef, {
              payload,
              updatedBy: user.uid,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(modRef, {
              moduleId,
              ownerId: cloudOwnerId,
              payload,
              updatedBy: user.uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        });
        await batch.commit();
        writableModuleIds.forEach(id => initializedModuleIdsRef.current.add(id));
        lastSavedModulesRef.current = serialized;
        setCloudSyncState('synced');
      } catch (error) {
        setCloudSyncState('local');
        console.error('Background cloud sync paused:', error);
      }
    }, 1200);
  }, [state.users, state.roles, state.accessGroups, state.businessUnits, state.departments, state.teams, state.locations, state.reports, state.schedules, state.documents, state.notifications, state.modules, user, cloudWorkspaceId, cloudOwnerId, cloudSyncState, isPlatformAdmin, currentWorkspaceRole]);

  // Keep state.darkMode synchronized with global ThemeProvider
  useEffect(() => {
    const isDark = resolvedTheme === 'dark';
    setState(prev => (prev.darkMode === isDark ? prev : { ...prev, darkMode: isDark }));
  }, [resolvedTheme]);

  // Sync URL hash back/forward navigation
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      if (parsed.screen && parsed.screen !== 'AUTH-01') {
        setScreen(parsed.screen);
      }
      if (parsed.userId) setSelectedUserId(parsed.userId);
      if (parsed.roleId) setSelectedRoleId(parsed.roleId);
      if (parsed.deptId) setSelectedDeptId(parsed.deptId);
      if (parsed.teamId) setSelectedTeamId(parsed.teamId);
      if (parsed.kpi) setSelectedKpi(parsed.kpi);
      if (parsed.reportId) setSelectedReportId(parsed.reportId);
      if (parsed.workflowId) setSelectedWorkflowId(parsed.workflowId);
      if (parsed.approvalId) setSelectedApprovalId(parsed.approvalId);
      if (parsed.taskId) setSelectedTaskId(parsed.taskId);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: ScreenId, opts?: NavigateOpts) => {
    const mergedOpts: NavigateOpts = {
      userId: opts?.userId ?? selectedUserId,
      roleId: opts?.roleId ?? selectedRoleId,
      deptId: opts?.deptId ?? selectedDeptId,
      teamId: opts?.teamId ?? selectedTeamId,
      kpi: opts?.kpi ?? selectedKpi,
      reportId: opts?.reportId ?? selectedReportId,
      workflowId: opts?.workflowId ?? selectedWorkflowId,
      approvalId: opts?.approvalId ?? selectedApprovalId,
      taskId: opts?.taskId ?? selectedTaskId,
    };
    if (opts?.userId) setSelectedUserId(opts.userId);
    if (opts?.roleId) setSelectedRoleId(opts.roleId);
    if (opts?.deptId) setSelectedDeptId(opts.deptId);
    if (opts?.teamId) setSelectedTeamId(opts.teamId);
    if (opts?.kpi) setSelectedKpi(opts.kpi);
    if (opts?.reportId) setSelectedReportId(opts.reportId);
    if (opts?.workflowId) setSelectedWorkflowId(opts.workflowId);
    if (opts?.approvalId) setSelectedApprovalId(opts.approvalId);
    if (opts?.taskId) setSelectedTaskId(opts.taskId);
    setScreen(next);
    const nextHash = buildHashRoute(next, mergedOpts);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [selectedUserId, selectedRoleId, selectedDeptId, selectedTeamId, selectedKpi, selectedReportId, selectedWorkflowId, selectedApprovalId, selectedTaskId]);

  const updateState = useCallback((updater: (prev: AppState) => AppState) => {
    setState(prev => updater(prev));
  }, []);

  const initializeCloudWorkspace = useCallback(
    async (customOrg?: { name?: string; domain?: string; legalName?: string; tenantId?: string }) => {
      if (!user || !user.emailVerified) {
        toast('Sign in with a verified Google account to sync your workspace', 'warning');
        return null;
      }
      setCloudSyncState('saving');
      const snapshot = stateRef.current;
      const wsId = cloudWorkspaceId || sanitizeFirestoreId(`ws-${user.uid.slice(0, 12)}`);
      const ownerId = cloudOwnerId || user.uid;
      const name = (customOrg?.name || snapshot.workspace || 'Meridian Global HQ').slice(0, 120);
      const legalName = (customOrg?.legalName || snapshot.orgProfile.legalName || name).slice(0, 160);
      const domain = (customOrg?.domain || snapshot.orgProfile.domain || 'example.com').slice(0, 120);
      const tenantId = sanitizeFirestoreId(customOrg?.tenantId || snapshot.orgProfile.tenantId || `TEN-${wsId.slice(-6).toUpperCase()}`, 'TEN-001');

      try {
        await setDoc(doc(db, 'workspaces', wsId), {
          workspaceId: wsId,
          name,
          ownerId,
          legalName,
          domain,
          tenantId,
          enforceMfa: snapshot.orgProfile.enforceMfa,
          autoApprovals: snapshot.orgProfile.autoApprovals,
          dualControlArchiving: snapshot.orgProfile.dualControlArchiving,
          sessionTimeoutHours: Math.min(168, Math.max(1, Math.round(snapshot.orgProfile.sessionTimeoutHours || 12))),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        const batch = writeBatch(db);

        // Seed current approvals cleanly (bounded <= 10 docs)
        snapshot.approvals.slice(0, 10).forEach(ap => {
          const apId = sanitizeFirestoreId(ap.id, generateId('ap'));
          batch.set(doc(db, 'workspaces', wsId, 'approvals', apId), {
            code: sanitizeFirestoreId(ap.code, apId),
            title: ap.title.slice(0, 200),
            requester: ap.requester.slice(0, 120),
            department: ap.department.slice(0, 120),
            ...(ap.amount ? { amount: ap.amount.slice(0, 40) } : {}),
            slaRemaining: ap.slaRemaining.slice(0, 60),
            status: ap.status,
            ...(typeof ap.urgent === 'boolean' ? { urgent: ap.urgent } : {}),
            date: ap.date.slice(0, 60),
            ...(ap.decisionNote ? { decisionNote: ap.decisionNote.slice(0, 1000) } : {}),
            ...(ap.decidedBy ? { decidedBy: ap.decidedBy.slice(0, 120) } : {}),
            ownerId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        // Record explicit cloud initialization event
        const initEvId = generateId('ev');
        batch.set(doc(db, 'workspaces', wsId, 'activities', initEvId), {
          title: `Cloud workspace initialized · ${name}`,
          meta: `Provisioned by ${displayName} · ${formatTimestampNow()}`,
          category: 'success',
          actor: displayName.slice(0, 120),
          actorUid: user.uid,
          ownerId,
          timestamp: formatTimestampNow(),
          createdAt: serverTimestamp(),
        });

        // Persist module snapshots
        const modPayloads: Record<string, Record<string, unknown>> = {
          core: {
            users: snapshot.users,
            roles: snapshot.roles,
            accessGroups: snapshot.accessGroups,
            businessUnits: snapshot.businessUnits,
            departments: snapshot.departments,
            teams: snapshot.teams,
            locations: snapshot.locations,
            reports: snapshot.reports,
            schedules: snapshot.schedules,
            documents: snapshot.documents,
            notifications: snapshot.notifications,
          },
          workflows: { ...snapshot.modules.workflows },
          communications: { ...snapshot.modules.communications },
          plugins: { ...snapshot.modules.plugins },
          platform: { ...snapshot.modules.platform },
          settings: { ...snapshot.modules.settings },
          hiring: { ...snapshot.modules.hiring },
        };

        Object.entries(modPayloads).forEach(([moduleId, payload]) => {
          batch.set(doc(db, 'workspaces', wsId, 'modules', moduleId), {
            moduleId,
            ownerId,
            payload,
            updatedBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        // Seed authoritative owner membership record
        batch.set(doc(db, 'workspaces', wsId, 'members', ownerId), {
          uid: ownerId,
          workspaceId: wsId,
          ownerId,
          email: (user.email || 'owner@example.com').slice(0, 254),
          displayName: displayName.slice(0, 120),
          role: 'owner',
          status: 'active',
          invitedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await batch.commit();
        Object.keys(modPayloads).forEach(id => initializedModuleIdsRef.current.add(id));
        setCloudWorkspaceId(wsId);
        setCloudOwnerId(ownerId);
        setCurrentWorkspaceRole('owner');
        setAvailableWorkspaces(prev => {
          const entry: WorkspaceSummary = { workspaceId: wsId, name, tenantId, ownerId, role: 'owner' };
          return prev.some(w => w.workspaceId === wsId) ? prev.map(w => (w.workspaceId === wsId ? entry : w)) : [entry, ...prev];
        });
        setWorkspaceMembers(prev =>
          prev.some(m => m.uid === ownerId)
            ? prev
            : [{ uid: ownerId, workspaceId: wsId, ownerId, email: user.email || '', displayName, role: 'owner', status: 'active', invitedBy: user.uid }, ...prev]
        );
        setCloudSyncState('synced');
        lastSavedModulesRef.current = JSON.stringify({ core: modPayloads.core, modules: snapshot.modules });
        await saveUserProfile({ defaultWorkspaceId: wsId });
        toast(`Workspace "${name}" synced to Firestore`, 'success');
        return wsId;
      } catch (error) {
        setCloudSyncState('local');
        handleFirestoreError(error, OperationType.WRITE, `workspaces/${wsId}`);
      }
    },
    [user, cloudWorkspaceId, cloudOwnerId, displayName, saveUserProfile, toast]
  );

  const switchWorkspace = useCallback(
    async (workspaceId: string) => {
      if (!user) return;
      if (workspaceId === cloudWorkspaceId) return;
      setCloudSyncState('loading');
      try {
        if (persistTimerRef.current !== null) {
          window.clearTimeout(persistTimerRef.current);
          persistTimerRef.current = null;
        }
        const wsSnap = await getDoc(doc(db, 'workspaces', workspaceId));
        if (!wsSnap.exists()) {
          setCloudSyncState(cloudWorkspaceId ? 'synced' : 'local');
          toast('Selected workspace could not be found in Firestore.', 'warning');
          return;
        }
        const wsData = wsSnap.data();
        await hydrateWorkspaceById(workspaceId, wsData, user.uid, INITIAL_STATE);
        await saveUserProfile({ defaultWorkspaceId: workspaceId });
        toast(`Switched active tenant to ${String(wsData.name || workspaceId)}`, 'success');
      } catch (error) {
        setCloudSyncState(cloudWorkspaceId ? 'synced' : 'local');
        handleFirestoreError(error, OperationType.GET, `workspaces/${workspaceId}`);
      }
    },
    [user, cloudWorkspaceId, hydrateWorkspaceById, saveUserProfile, toast]
  );

  const addWorkspaceMember = useCallback(
    async (input: { uid: string; email: string; displayName: string; role: Exclude<WorkspaceRole, 'owner'> }) => {
      if (!user || !user.emailVerified || !cloudWorkspaceId || !cloudOwnerId) {
        toast('Initialize your cloud workspace first before adding members.', 'warning');
        return;
      }
      if (!isPlatformAdmin && !['owner', 'admin'].includes(currentWorkspaceRole)) {
        toast('Only workspace owners or admins can manage members.', 'danger');
        return;
      }
      const cleanUid = sanitizeFirestoreId(input.uid, '');
      if (!cleanUid) {
        toast('Enter a valid Firebase user UID.', 'warning');
        return;
      }
      const email = input.email.trim().toLowerCase().slice(0, 254);
      const memberName = input.displayName.trim().slice(0, 120) || email.split('@')[0];
      try {
        await setDoc(doc(db, 'workspaces', cloudWorkspaceId, 'members', cleanUid), {
          uid: cleanUid,
          workspaceId: cloudWorkspaceId,
          ownerId: cloudOwnerId,
          email,
          displayName: memberName,
          role: input.role,
          status: 'active',
          invitedBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        const newMember: WorkspaceMember = {
          uid: cleanUid,
          workspaceId: cloudWorkspaceId,
          ownerId: cloudOwnerId,
          email,
          displayName: memberName,
          role: input.role,
          status: 'active',
          invitedBy: user.uid,
        };
        setWorkspaceMembers(prev => [newMember, ...prev.filter(m => m.uid !== cleanUid)]);
        toast(`Added ${memberName} (${input.role}) to workspace`, 'success');
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `workspaces/${cloudWorkspaceId}/members/${cleanUid}`);
      }
    },
    [user, cloudWorkspaceId, cloudOwnerId, isPlatformAdmin, currentWorkspaceRole, toast]
  );

  const updateWorkspaceMemberRole = useCallback(
    async (memberUid: string, role: Exclude<WorkspaceRole, 'owner'>, status: WorkspaceMember['status'] = 'active') => {
      if (!user || !user.emailVerified || !cloudWorkspaceId) return;
      if (!isPlatformAdmin && !['owner', 'admin'].includes(currentWorkspaceRole)) {
        toast('Only workspace owners or admins can change member roles.', 'danger');
        return;
      }
      const existingMember = workspaceMembers.find(m => m.uid === memberUid);
      if (!existingMember || existingMember.role === 'owner') return;
      try {
        await updateDoc(doc(db, 'workspaces', cloudWorkspaceId, 'members', memberUid), {
          role,
          status,
          updatedAt: serverTimestamp(),
        });
        setWorkspaceMembers(prev => prev.map(m => (m.uid === memberUid ? { ...m, role, status } : m)));
        toast(`Updated ${existingMember.displayName} to ${role} (${status})`, 'success');
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `workspaces/${cloudWorkspaceId}/members/${memberUid}`);
      }
    },
    [user, cloudWorkspaceId, isPlatformAdmin, currentWorkspaceRole, workspaceMembers, toast]
  );

  const removeWorkspaceMember = useCallback(
    async (memberUid: string) => {
      if (!user || !user.emailVerified || !cloudWorkspaceId) return;
      if (!isPlatformAdmin && !['owner', 'admin'].includes(currentWorkspaceRole)) {
        toast('Only workspace owners or admins can remove members.', 'danger');
        return;
      }
      const existingMember = workspaceMembers.find(m => m.uid === memberUid);
      if (!existingMember || existingMember.role === 'owner') return;
      try {
        await deleteDoc(doc(db, 'workspaces', cloudWorkspaceId, 'members', memberUid));
        setWorkspaceMembers(prev => prev.filter(m => m.uid !== memberUid));
        toast(`Removed ${existingMember.displayName} from workspace`, 'success');
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `workspaces/${cloudWorkspaceId}/members/${memberUid}`);
      }
    },
    [user, cloudWorkspaceId, isPlatformAdmin, currentWorkspaceRole, workspaceMembers, toast]
  );

  const resetDemoData = useCallback(() => {
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
      if (user) localStorage.removeItem(storageKeyForUser(user.uid));
    } catch {
      // ignore
    }
    resetTheme();
    setState({ ...INITIAL_STATE, darkMode: false });
    toast('Workspace restored to default records and light theme', 'success');
  }, [user, resetTheme, toast]);

  const toggleDarkMode = useCallback(() => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    setThemePreference(next);
    if (user && user.emailVerified) {
      void saveUserProfile({ themePreference: next });
    }
  }, [resolvedTheme, setThemePreference, user, saveUserProfile]);

  const persistApprovalDecision = useCallback(
    async (approvalId: string, nextStatus: 'Approved' | 'Rejected', note: string | undefined, ev: ActivityEvent, targetCode: string, targetTitle: string) => {
      if (!user || !user.emailVerified || !cloudWorkspaceId || !cloudOwnerId) return;
      try {
        await updateDoc(doc(db, 'workspaces', cloudWorkspaceId, 'approvals', sanitizeFirestoreId(approvalId, approvalId)), {
          status: nextStatus,
          decisionNote: (note || '').slice(0, 1000),
          decidedBy: displayName.slice(0, 120),
          updatedAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'workspaces', cloudWorkspaceId, 'activities', sanitizeFirestoreId(ev.id, generateId('ev'))), {
          title: `${nextStatus === 'Approved' ? 'Approved' : 'Declined'} ${targetCode} · ${targetTitle}`.slice(0, 240),
          meta: ev.meta.slice(0, 300),
          category: ev.category,
          actor: displayName.slice(0, 120),
          actorUid: user.uid,
          ownerId: cloudOwnerId,
          timestamp: ev.timestamp.slice(0, 60),
          createdAt: serverTimestamp(),
        });
      } catch (error) {
        console.error('Failed persisting approval decision to Firestore:', error);
      }
    },
    [user, cloudWorkspaceId, cloudOwnerId, displayName]
  );

  const approveItem = useCallback(
    (approvalId: string, note?: string) => {
      const target = stateRef.current.approvals.find(a => a.id === approvalId);
      if (!target) return;
      if (target.status === 'Approved' || (target.status === 'Rejected' && !isPlatformAdmin)) {
        toast(`Cannot approve ${target.code} in ${target.status} state`, 'warning');
        return;
      }
      const cleanNote = note?.trim() || '';
      const timeLabel = formatTimestampNow();
      const ev: ActivityEvent = {
        id: generateId('ev'),
        title: `Approved ${target.code} · ${target.title}`,
        meta: `Signed off by ${displayName}${cleanNote ? ` · Note: "${cleanNote}"` : ''} · ${timeLabel}`,
        category: 'success',
        actor: displayName,
        timestamp: timeLabel,
      };
      setState(prev => ({
        ...prev,
        approvals: prev.approvals.map(a =>
          a.id === approvalId
            ? { ...a, status: 'Approved' as const, decisionNote: cleanNote || a.decisionNote, decidedBy: displayName }
            : a
        ),
        activities: [ev, ...prev.activities],
      }));
      void persistApprovalDecision(approvalId, 'Approved', cleanNote, ev, target.code, target.title);
      toast(`Approved ${target.code} and recorded in audit log`, 'success');
    },
    [displayName, isPlatformAdmin, persistApprovalDecision, toast]
  );

  const rejectItem = useCallback(
    (approvalId: string, note?: string) => {
      const target = stateRef.current.approvals.find(a => a.id === approvalId);
      if (!target) return;
      if (target.status === 'Rejected' || (target.status === 'Approved' && !isPlatformAdmin)) {
        toast(`Cannot decline ${target.code} in ${target.status} state`, 'warning');
        return;
      }
      const cleanNote = note?.trim() || '';
      const timeLabel = formatTimestampNow();
      const ev: ActivityEvent = {
        id: generateId('ev'),
        title: `Declined ${target.code} · ${target.title}`,
        meta: `Returned by ${displayName}${cleanNote ? ` · Reason: "${cleanNote}"` : ''} · ${timeLabel}`,
        category: 'warning',
        actor: displayName,
        timestamp: timeLabel,
      };
      setState(prev => ({
        ...prev,
        approvals: prev.approvals.map(a =>
          a.id === approvalId
            ? { ...a, status: 'Rejected' as const, decisionNote: cleanNote || a.decisionNote, decidedBy: displayName }
            : a
        ),
        activities: [ev, ...prev.activities],
      }));
      void persistApprovalDecision(approvalId, 'Rejected', cleanNote, ev, target.code, target.title);
      toast(`Declined ${target.code} and logged rationale`, 'warning');
    },
    [displayName, isPlatformAdmin, persistApprovalDecision, toast]
  );

  return (
    <AppContext.Provider
      value={{
        state,
        screen,
        navigate,
        selectedUserId,
        setSelectedUserId,
        selectedRoleId,
        setSelectedRoleId,
        selectedDeptId,
        setSelectedDeptId,
        selectedTeamId,
        setSelectedTeamId,
        selectedKpi,
        setSelectedKpi,
        selectedReportId,
        setSelectedReportId,
        selectedWorkflowId,
        setSelectedWorkflowId,
        selectedApprovalId,
        setSelectedApprovalId,
        selectedTaskId,
        setSelectedTaskId,
        updateState,
        resetDemoData,
        toast,
        currentToast,
        dismissToast,
        toggleDarkMode,
        approveItem,
        rejectItem,
        cloudWorkspaceId,
        cloudSyncState,
        availableWorkspaces,
        currentWorkspaceRole,
        workspaceMembers,
        switchWorkspace,
        addWorkspaceMember,
        updateWorkspaceMemberRole,
        removeWorkspaceMember,
        initializeCloudWorkspace,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const csv = [headers.map(escapeCsvCell).join(','), ...rows.map(r => r.map(escapeCsvCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
