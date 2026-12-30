import React, { useState, useMemo } from 'react';
import {
  Search,
  Puzzle,
  ShieldCheck,
  KeyRound,
  RefreshCw,
  Plug,
  Activity,
  Trash2,
  Power,
  AlertTriangle,
  SlidersHorizontal,
  ChevronDown,
  ChevronRight,
  Lock,
  CheckCircle2,
  FileCode2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { PluginAuditEvent, PluginLifecycleState, PluginRecord, PluginTargetModule } from '../types';
import { formatTimestampNow, generateId } from '../lib/utils';
import { filterPluginsForModule, resolvePluginLifecycle, validateWebhookUrl } from '../lib/platformPlugins';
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

type TrustLevel = 'First-party' | 'Verified partner' | 'Private org';
type PluginCategory = 'All' | 'Analytics' | 'Documents' | 'Integrations' | 'Automation' | 'Recruitment' | 'Workflow';
const MODULE_FILTERS: Array<{ id: PluginTargetModule | 'all'; label: string }> = [
  { id: 'all', label: 'All Modules' },
  { id: 'shared', label: 'Shared Platform' },
  { id: 'hiring', label: 'Hiring' },
  { id: 'hr', label: 'HR' },
  { id: 'finance', label: 'Finance' },
  { id: 'projects', label: 'Projects' },
];

export const PluginsScreen: React.FC = () => {
  const { state, screen, navigate, updateState, toast } = useApp();
  const { displayName, isPlatformAdmin } = useAuth();

  const pluginState = state.modules.plugins;
  const plugins = pluginState.plugins;
  const connections = pluginState.pluginConnections;
  const audit = pluginState.pluginAudit;

  const updatePluginsSlice = (updater: (prev: typeof pluginState) => typeof pluginState) => {
    updateState(prev => ({
      ...prev,
      modules: {
        ...prev.modules,
        plugins: updater(prev.modules.plugins),
      },
    }));
  };

  const [category, setCategory] = useState<PluginCategory>('All');
  const [moduleFilter, setModuleFilter] = useState<PluginTargetModule | 'all'>('all');
  const [search, setSearch] = useState('');
  const [selectedPluginId, setSelectedPluginId] = useState<string | null>(null);
  const [installCandidate, setInstallCandidate] = useState<PluginRecord | null>(null);
  const [uninstallTarget, setUninstallTarget] = useState<PluginRecord | null>(null);
  const [deletePluginData, setDeletePluginData] = useState(false);
  const [configTarget, setConfigTarget] = useState<PluginRecord | null>(null);
  const [expandedTechScopes, setExpandedTechScopes] = useState<Record<string, boolean>>({});
  const [showManifestFor, setShowManifestFor] = useState<string | null>(null);

  const installedCount = plugins.filter(p => p.installed).length;
  const updateCount = plugins.filter(p => p.installed && p.availableUpdate).length;

  const navItems = [
    { id: 'PLG-01', label: 'Discover', active: screen === 'PLG-01', onClick: () => navigate('PLG-01') },
    { id: 'PLG-02', label: `Installed (${installedCount})`, active: screen === 'PLG-02', onClick: () => navigate('PLG-02') },
    { id: 'PLG-03', label: `Updates (${updateCount})`, active: screen === 'PLG-03', onClick: () => navigate('PLG-03') },
    { id: 'PLG-04', label: 'Permissions', active: screen === 'PLG-04', onClick: () => navigate('PLG-04') },
    { id: 'PLG-05', label: 'Connections', active: screen === 'PLG-05', onClick: () => navigate('PLG-05') },
    { id: 'PLG-06', label: 'Activity', active: screen === 'PLG-06', onClick: () => navigate('PLG-06') },
  ];

  const appendAuditEntry = (prevAudit: PluginAuditEvent[], plugin: string, action: string, outcome: PluginAuditEvent['outcome'] = 'Success') => [
    { id: generateId('pa'), plugin, action, actor: displayName, time: formatTimestampNow(), outcome },
    ...prevAudit,
  ].slice(0, 100);

  const selectedPlugin = plugins.find(p => p.id === selectedPluginId) || null;

  const filteredPlugins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return filterPluginsForModule(plugins, moduleFilter).filter(p => {
      const matchCat = category === 'All' || p.category === category;
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.publisher.toLowerCase().includes(q) ||
        (p.targetModule || 'shared').toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [plugins, moduleFilter, category, search]);

  const trustTone = (trust: TrustLevel) =>
    trust === 'First-party' ? 'success' : trust === 'Verified partner' ? 'info' : 'neutral';

  const lifecycleTone = (lc: PluginLifecycleState) =>
    lc === 'ACTIVE'
      ? 'success'
      : lc === 'FAILED' || lc === 'SUSPENDED'
      ? 'danger'
      : lc === 'DISABLED'
      ? 'warning'
      : 'neutral';

  const healthTone = (health?: PluginRecord['health']) =>
    health === 'Healthy' ? 'success' : health === 'Degraded' ? 'warning' : health === 'Failing' ? 'danger' : 'neutral';

  const confirmInstall = (plugin: PluginRecord) => {
    updatePluginsSlice(prev => ({
      ...prev,
      plugins: prev.plugins.map(p =>
        p.id === plugin.id
          ? {
              ...p,
              installed: true,
              enabled: true,
              lifecycleState: 'ACTIVE',
              health: 'Healthy',
              scopes: p.scopes.map(s => (s.level === 'required' ? { ...s, granted: true } : s)),
            }
          : p
      ),
      pluginAudit: appendAuditEntry(prev.pluginAudit, plugin.name, `Installed v${plugin.version} (required scopes granted; optional scopes kept off)`),
    }));
    setInstallCandidate(null);
    toast(`Installed ${plugin.name} (preview configuration)`, 'success');
  };

  const toggleEnable = (plugin: PluginRecord) => {
    const next = !plugin.enabled;
    updatePluginsSlice(prev => ({
      ...prev,
      plugins: prev.plugins.map(p =>
        p.id === plugin.id
          ? {
              ...p,
              enabled: next,
              lifecycleState: next ? 'ACTIVE' : 'DISABLED',
              health: next ? 'Healthy' : 'Unknown',
            }
          : p
      ),
      pluginAudit: appendAuditEntry(
        prev.pluginAudit,
        plugin.name,
        next ? 'Re-enabled execution' : 'Disabled execution (config & data retained)',
        next ? 'Success' : 'Warning'
      ),
    }));
    toast(next ? `${plugin.name} re-enabled` : `${plugin.name} disabled — configuration preserved`, next ? 'success' : 'warning');
  };

  const simulateFailureToggle = (plugin: PluginRecord) => {
    if (!isPlatformAdmin) {
      toast('Only Platform Administrators can simulate or recover plugin runtime failures.', 'warning');
      return;
    }
    const currentlyFailing = resolvePluginLifecycle(plugin) === 'FAILED' || plugin.health === 'Failing';
    updatePluginsSlice(prev => ({
      ...prev,
      plugins: prev.plugins.map(p =>
        p.id === plugin.id
          ? {
              ...p,
              installed: true,
              enabled: true,
              lifecycleState: currentlyFailing ? 'ACTIVE' : 'FAILED',
              health: currentlyFailing ? 'Healthy' : 'Failing',
            }
          : p
      ),
      pluginAudit: appendAuditEntry(
        prev.pluginAudit,
        plugin.name,
        currentlyFailing
          ? 'Recovered plugin runtime health to ACTIVE / Healthy'
          : 'Simulated plugin failure (FAILED) to validate core domain isolation',
        currentlyFailing ? 'Success' : 'Blocked'
      ),
    }));
    toast(
      currentlyFailing
        ? `${plugin.name} recovered to Healthy`
        : `${plugin.name} marked FAILED — future events will isolate to Dead Letter without blocking core modules`,
      currentlyFailing ? 'success' : 'warning'
    );
  };

  const confirmUninstall = () => {
    if (!uninstallTarget) return;
    const target = uninstallTarget;
    updatePluginsSlice(prev => ({
      ...prev,
      plugins: prev.plugins.map(p =>
        p.id === target.id
          ? {
              ...p,
              installed: false,
              enabled: false,
              lifecycleState: 'DISCOVERED',
              health: 'Unknown',
              scopes: p.scopes.map(s => ({ ...s, granted: false })),
            }
          : p
      ),
      pluginAudit: appendAuditEntry(
        prev.pluginAudit,
        target.name,
        deletePluginData
          ? 'Uninstalled plugin and requested plugin-owned data purge'
          : 'Uninstalled plugin (retained audit records & organisation data)',
        'Warning'
      ),
    }));
    toast(`${target.name} uninstalled`, 'warning');
    setUninstallTarget(null);
    setDeletePluginData(false);
  };

  const toggleScopeGrant = (pluginId: string, scopeCode: string) => {
    const plg = plugins.find(x => x.id === pluginId);
    const sc = plg?.scopes.find(x => x.code === scopeCode);
    if (!plg || !sc) return;
    updatePluginsSlice(prev => ({
      ...prev,
      plugins: prev.plugins.map(p =>
        p.id === pluginId
          ? {
              ...p,
              scopes: p.scopes.map(s => (s.code === scopeCode ? { ...s, granted: !s.granted } : s)),
            }
          : p
      ),
      pluginAudit: appendAuditEntry(
        prev.pluginAudit,
        plg.name,
        `${sc.granted ? 'Revoked' : 'Granted'} scope ${scopeCode}`,
        sc.granted ? 'Warning' : 'Success'
      ),
    }));
    toast(`${sc.granted ? 'Revoked' : 'Granted'} ${scopeCode}`, sc.granted ? 'warning' : 'success');
  };

  const emergencyDisableAll = () => {
    if (!isPlatformAdmin) {
      toast('Only Platform Administrators can trigger organization-wide emergency disablement.', 'warning');
      return;
    }
    updatePluginsSlice(prev => ({
      ...prev,
      plugins: prev.plugins.map(p => (p.installed ? { ...p, enabled: false, lifecycleState: 'DISABLED', health: 'Unknown' } : p)),
      pluginAudit: appendAuditEntry(
        prev.pluginAudit,
        'All Installed Plugins',
        'Emergency organisation-wide disablement executed',
        'Blocked'
      ),
    }));
    toast('Emergency disable triggered for all installed plugins', 'danger');
  };

  // PLG-02 Installed Plugins
  if (screen === 'PLG-02') {
    const installed = plugins.filter(p => p.installed);
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Manage enabled extensions and health" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[24px] font-semibold tracking-tight">Installed Plugins</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Disable stops execution while preserving configuration; Uninstall removes the extension explicitly.
            </p>
          </div>
          <button type="button" onClick={emergencyDisableAll} className={DangerBtn}>
            <Power className="w-4 h-4" /> Emergency Disable All
          </button>
        </div>

        <Card className="divide-y divide-[var(--ph-border)]">
          {installed.length === 0 ? (
            <div className="p-10 text-center text-[14px] text-[var(--ph-text-secondary)]">
              No plugins installed yet. Browse the Discover marketplace to add extensions.
            </div>
          ) : (
            installed.map(p => {
              const lc = resolvePluginLifecycle(p);
              const isFailing = lc === 'FAILED' || p.health === 'Failing';
              return (
                <div key={p.id} className="p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" onClick={() => setSelectedPluginId(p.id)} className="font-display text-[16px] font-semibold hover:text-[var(--ph-brand)] cursor-pointer">
                        {p.name}
                      </button>
                      <StatusLabel status={lc} tone={lifecycleTone(lc)} />
                      {p.health && <StatusLabel status={`Health: ${p.health}`} tone={healthTone(p.health)} />}
                      <StatusLabel status={`Module: ${p.targetModule || 'shared'}`} tone="primary" />
                      {p.entitlementTier && <StatusLabel status={`Tier: ${p.entitlementTier}`} tone="neutral" />}
                      <span className="font-mono text-[12px] text-[var(--ph-text-muted)]">v{p.version}</span>
                    </div>
                    <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1">{p.summary}</p>
                    <div className="text-[12px] text-[var(--ph-text-muted)] mt-1">
                      Runtime: {p.executionModel} · API: {p.hostApi} · Trust: {p.trust} · Groups: {p.allowedGroups.length ? p.allowedGroups.join(', ') : 'Org Admins only'}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button type="button" onClick={() => setConfigTarget(p)} className={SecondaryBtn}>
                      <SlidersHorizontal className="w-3.5 h-3.5" /> Configure
                    </button>
                    <button
                      type="button"
                      onClick={() => simulateFailureToggle(p)}
                      className={`${SecondaryBtn} ${isFailing ? 'text-[var(--ph-success)]' : 'text-[var(--ph-warning)]'}`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" /> {isFailing ? 'Recover' : 'Simulate Failure'}
                    </button>
                    <button type="button" onClick={() => toggleEnable(p)} className={p.enabled ? SecondaryBtn : PrimaryBtn}>
                      {p.enabled ? 'Disable' : 'Re-enable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setUninstallTarget(p); setDeletePluginData(false); }}
                      className={`${SecondaryBtn} text-[var(--ph-error)]`}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Uninstall
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </Card>

        {/* Uninstall Confirmation (Explicit Data Handling) */}
        <Modal open={!!uninstallTarget} onClose={() => setUninstallTarget(null)} title={`Uninstall ${uninstallTarget?.name}?`} subtitle="SEPARATE FROM DISABLE">
          <div className="flex flex-col gap-4 text-[13px]">
            <p className="text-[var(--ph-text-secondary)]">
              Uninstalling revokes active scopes and removes this plugin from your organisation. Records required for legal or audit retention are never removed automatically.
            </p>
            <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] cursor-pointer">
              <input
                type="checkbox"
                checked={deletePluginData}
                onChange={e => setDeletePluginData(e.target.checked)}
                className="mt-0.5 rounded"
              />
              <span>
                <strong>Also delete plugin-owned configuration and cache</strong>
                <span className="block text-[12px] text-[var(--ph-text-muted)]">Core business records remain preserved.</span>
              </span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setUninstallTarget(null)} className={SecondaryBtn}>Cancel</button>
              <button type="button" onClick={confirmUninstall} className={DangerBtn}>Confirm Uninstall</button>
            </div>
          </div>
        </Modal>

        {/* Configure Drawer */}
        <Drawer open={!!configTarget} onClose={() => setConfigTarget(null)} title={`Configure ${configTarget?.name ?? ''}`} subtitle={configTarget?.slug}>
          {configTarget && (
            <div className="flex flex-col gap-4">
              <div>
                <label htmlFor="plg-cadence" className="block text-[13px] font-medium mb-1">Execution Cadence</label>
                <select
                  id="plg-cadence"
                  value={configTarget.config.syncInterval}
                  onChange={e => setConfigTarget({ ...configTarget, config: { ...configTarget.config, syncInterval: e.target.value } })}
                  className={`${SelectClass} w-full`}
                >
                  <option>Real-time</option><option>On Event</option><option>Hourly</option><option>Daily</option>
                </select>
              </div>
              <div>
                <label htmlFor="plg-scope" className="block text-[13px] font-medium mb-1">Default Scope</label>
                <input
                  id="plg-scope"
                  value={configTarget.config.defaultScope}
                  onChange={e => setConfigTarget({ ...configTarget, config: { ...configTarget.config, defaultScope: e.target.value } })}
                  className={InputClass}
                />
              </div>
              {(configTarget.slug.includes('webhook') || configTarget.webhookEndpoint || configTarget.config.webhookUrl !== undefined) && (
                <div>
                  <label htmlFor="plg-webhook-url" className="block text-[13px] font-medium mb-1">Webhook Endpoint URL (Preview)</label>
                  <input
                    id="plg-webhook-url"
                    type="url"
                    value={configTarget.config.webhookUrl ?? configTarget.webhookEndpoint ?? ''}
                    onChange={e =>
                      setConfigTarget({
                        ...configTarget,
                        webhookEndpoint: e.target.value,
                        config: { ...configTarget.config, webhookUrl: e.target.value },
                      })
                    }
                    placeholder="https://hooks.example.com/admcon/events"
                    className={InputClass}
                  />
                  <p className="text-[11.5px] text-[var(--ph-text-muted)] mt-1">
                    Sandbox preview only. Production signing secrets are managed strictly by the host secret store.
                  </p>
                </div>
              )}
              <label className="flex items-center justify-between p-3 rounded-lg border border-[var(--ph-border)] text-[13px] cursor-pointer">
                <span>Notify admins on execution errors</span>
                <input
                  type="checkbox"
                  checked={configTarget.config.notifyErrors}
                  onChange={e => setConfigTarget({ ...configTarget, config: { ...configTarget.config, notifyErrors: e.target.checked } })}
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setConfigTarget(null)} className={SecondaryBtn}>Cancel</button>
                <button
                  type="button"
                  onClick={() => {
                    const updated = configTarget;
                    const candidateWebhook = (updated.config.webhookUrl ?? updated.webhookEndpoint ?? '').trim();
                    if (candidateWebhook) {
                      const check = validateWebhookUrl(candidateWebhook);
                      if (!check.ok) {
                        toast(check.error, 'warning');
                        return;
                      }
                      updated.webhookEndpoint = check.normalizedUrl;
                      updated.config = { ...updated.config, webhookUrl: check.normalizedUrl };
                    }
                    updatePluginsSlice(prev => ({
                      ...prev,
                      plugins: prev.plugins.map(p => (p.id === updated.id ? updated : p)),
                      pluginAudit: appendAuditEntry(prev.pluginAudit, updated.name, 'Updated plugin configuration'),
                    }));
                    setConfigTarget(null);
                    toast('Plugin configuration saved', 'success');
                  }}
                  className={PrimaryBtn}
                >
                  Save Settings
                </button>
              </div>
            </div>
          )}
        </Drawer>
      </div>
    );
  }

  // PLG-03 Updates
  if (screen === 'PLG-03') {
    const updatable = plugins.filter(p => p.installed && p.availableUpdate);
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Review available extension updates" />
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight">Available Updates</h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">Independent plugin API versioning keeps core upgrades decoupled from extensions.</p>
        </div>
        <Card className="divide-y divide-[var(--ph-border)]">
          {updatable.length === 0 ? (
            <div className="p-10 text-center text-[14px] text-[var(--ph-text-secondary)] flex flex-col items-center gap-2">
              <CheckCircle2 className="w-6 h-6 text-[var(--ph-success)]" />
              All installed plugins are up to date.
            </div>
          ) : (
            updatable.map(p => (
              <div key={p.id} className="p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[15px]">{p.name}</span>
                    <span className="font-mono text-[12px] text-[var(--ph-text-muted)]">v{p.version} → v{p.availableUpdate}</span>
                  </div>
                  <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1">{p.releaseNotes}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextVersion = p.availableUpdate || p.version;
                    updatePluginsSlice(prev => ({
                      ...prev,
                      plugins: prev.plugins.map(x => (x.id === p.id ? { ...x, version: nextVersion, availableUpdate: undefined } : x)),
                      pluginAudit: appendAuditEntry(prev.pluginAudit, p.name, `Updated from v${p.version} to v${nextVersion}`),
                    }));
                    toast(`Updated ${p.name} to v${nextVersion}`, 'success');
                  }}
                  className={PrimaryBtn}
                >
                  <RefreshCw className="w-4 h-4" /> Apply Update
                </button>
              </div>
            ))
          )}
        </Card>
      </div>
    );
  }

  // PLG-04 Permissions Review
  if (screen === 'PLG-04') {
    const installed = plugins.filter(p => p.installed);
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Review requested permissions and scopes" />
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight">Permissions Review</h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Installing a plugin never elevates user privileges beyond their host role. Revoking a scope takes effect immediately.
          </p>
        </div>

        <div className="flex flex-col gap-4">
          {installed.map(p => {
            const showTech = !!expandedTechScopes[p.id];
            return (
              <Card key={p.id} className="p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--ph-border)] pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[var(--ph-brand)]" />
                      <h2 className="font-display text-[16px] font-semibold">{p.name}</h2>
                      <StatusLabel status={p.trust} tone={trustTone(p.trust)} />
                    </div>
                    <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">Organisation-approved scopes · Expand technical identifiers for audit review</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExpandedTechScopes(prev => ({ ...prev, [p.id]: !showTech }))}
                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ph-brand)] hover:underline cursor-pointer"
                  >
                    {showTech ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    {showTech ? 'Hide technical scopes' : 'Show technical scopes'}
                  </button>
                </div>

                <div className="divide-y divide-[var(--ph-border)]">
                  {p.scopes.map(sc => (
                    <div key={sc.code} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[13.5px] font-medium">
                          {sc.label}{' '}
                          <span className="text-[11px] font-normal text-[var(--ph-text-muted)]">({sc.level})</span>
                        </div>
                        {showTech && <div className="font-mono text-[11.5px] text-[var(--ph-brand)] mt-0.5">{sc.code}</div>}
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleScopeGrant(p.id, sc.code)}
                        className={sc.granted ? SecondaryBtn : PrimaryBtn}
                      >
                        {sc.granted ? 'Revoke' : 'Grant'}
                      </button>
                    </div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      </div>
    );
  }

  // PLG-05 Connections
  if (screen === 'PLG-05') {
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Configure external service connections" />
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight">External Connections</h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Hybrid integration model: host manages OAuth callbacks, ownership, and secret storage; plugins handle mapping logic.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] flex items-start gap-2.5 text-[13px] text-[var(--ph-text-secondary)]">
          <Lock className="w-4 h-4 text-[var(--ph-brand)] shrink-0 mt-0.5" />
          <span>
            <strong>Security boundary:</strong> Credentials and tokens are never stored in browser localStorage, frontend config, or plugin manifests. Connection states below are illustrative local previews.
          </span>
        </div>

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Service</th>
                <th className="px-5 py-3 font-medium">Ownership</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {connections.map(c => (
                <tr key={c.id}>
                  <td className="px-5 py-3.5">
                    <div className="font-medium flex items-center gap-2"><Plug className="w-3.5 h-3.5 text-[var(--ph-brand)]" /> {c.service}</div>
                    <div className="text-[12px] text-[var(--ph-text-muted)]">{c.pluginName} · {c.lastSync}</div>
                  </td>
                  <td className="px-5 py-3.5">{c.ownership} ({c.owner})</td>
                  <td className="px-5 py-3.5">
                    <StatusLabel
                      status={c.status}
                      tone={c.status === 'Connected' ? 'success' : c.status === 'Needs re-auth' ? 'warning' : 'neutral'}
                    />
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    {c.status === 'Connected' ? (
                      <button
                        type="button"
                        onClick={() => {
                          updatePluginsSlice(prev => ({
                            ...prev,
                            pluginConnections: prev.pluginConnections.map(x =>
                              x.id === c.id ? { ...x, status: 'Disconnected', lastSync: 'Disconnected just now' } : x
                            ),
                            pluginAudit: appendAuditEntry(prev.pluginAudit, c.pluginName, `Disconnected ${c.service}`, 'Warning'),
                          }));
                          toast(`Disconnected ${c.service}`, 'warning');
                        }}
                        className={SecondaryBtn}
                      >
                        Disconnect
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          updatePluginsSlice(prev => ({
                            ...prev,
                            pluginConnections: prev.pluginConnections.map(x =>
                              x.id === c.id ? { ...x, status: 'Connected', lastSync: 'Preview · Authorized' } : x
                            ),
                            pluginAudit: appendAuditEntry(prev.pluginAudit, c.pluginName, `Re-authorized ${c.service} via host manager`),
                          }));
                          toast(`${c.service} connected (preview mode)`, 'success');
                        }}
                        className={PrimaryBtn}
                      >
                        {c.status === 'Needs re-auth' ? 'Re-authorize' : 'Connect'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    );
  }

  // PLG-06 Activity
  if (screen === 'PLG-06') {
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Extension lifecycle and delivery activity" />
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight">Plugin Activity</h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Monitor installation events, permission changes, revocations, and isolated runtime failures.
          </p>
        </div>
        <Card className="divide-y divide-[var(--ph-border)]">
          {audit.map(ev => (
            <div key={ev.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Activity className="w-4 h-4 text-[var(--ph-brand)] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[14px] font-medium">{ev.plugin} — {ev.action}</div>
                  <div className="text-[12px] text-[var(--ph-text-muted)]">{ev.actor} · {ev.time}</div>
                </div>
              </div>
              <StatusLabel status={ev.outcome} tone={ev.outcome === 'Success' ? 'success' : ev.outcome === 'Warning' ? 'warning' : 'danger'} />
            </div>
          ))}
        </Card>
      </div>
    );
  }

  // PLG-01 Discover Marketplace (Default)
  return (
    <div className="flex flex-col gap-5">
      <SubNavBar items={navItems} hint="Shared extensions across all workspace modules" />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight">Shared Plugin Manager</h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Single reusable extensibility service consumed by Hiring and future HR, Finance, and Projects modules. Core workflows never depend on plugins.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => navigate('HIRE-01')} className={SecondaryBtn}>
            Open Hiring Module
          </button>
          <div className="hidden sm:flex items-center gap-1.5 text-[12px] text-[var(--ph-text-muted)]">
            <KeyRound className="w-3.5 h-3.5 text-[var(--ph-brand)]" />
            <span>Admin approval required</span>
          </div>
        </div>
      </div>

      <Card className="p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Analytics', 'Documents', 'Integrations', 'Automation', 'Recruitment', 'Workflow'] as PluginCategory[]).map(c => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors cursor-pointer ${
                  category === c
                    ? 'bg-[var(--ph-brand)] text-[var(--ph-brand-contrast)]'
                    : 'bg-[var(--ph-surface-secondary)] text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="plg-module-filter" className="sr-only">Filter by module scope</label>
            <select
              id="plg-module-filter"
              value={moduleFilter}
              onChange={e => setModuleFilter(e.target.value as PluginTargetModule | 'all')}
              className={`${SelectClass} py-1.5`}
            >
              {MODULE_FILTERS.map(m => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
            <div className="relative min-w-[220px]">
              <Search className="w-4 h-4 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search extensions..." className={`${InputClass} pl-9 py-1.5 text-[13px]`} />
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filteredPlugins.length === 0 ? (
          <Card className="p-8 md:col-span-2 text-center text-[14px] text-[var(--ph-text-secondary)]">
            No plugins match this module scope and search filter.
          </Card>
        ) : (
          filteredPlugins.map(p => {
            const lc = resolvePluginLifecycle(p);
            return (
              <Card key={p.id} className="p-6 flex flex-col gap-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <Puzzle className="w-4 h-4 text-[var(--ph-brand)]" />
                      <span className="text-[12px] text-[var(--ph-text-muted)]">{p.category} · {p.pricing}</span>
                    </div>
                    <h2 className="font-display text-[18px] font-semibold">{p.name}</h2>
                    <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">{p.publisher} · v{p.version}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <StatusLabel status={p.trust} tone={trustTone(p.trust)} />
                    <StatusLabel status={lc} tone={lifecycleTone(lc)} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusLabel status={`Scope: ${p.targetModule || 'shared'}`} tone="primary" />
                  {p.health && <StatusLabel status={`Health: ${p.health}`} tone={healthTone(p.health)} />}
                  {p.entitlementTier && <StatusLabel status={`Plan: ${p.entitlementTier}+`} tone="neutral" />}
                </div>

                <p className="text-[13.5px] leading-relaxed text-[var(--ph-text-secondary)]">{p.summary}</p>

                <div className="text-[12px] text-[var(--ph-text-muted)]">
                  Extension points: <span className="font-mono">{p.extensionPoints.join(', ')}</span>
                </div>

                <div className="mt-auto pt-3 border-t border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedPluginId(p.id)}
                    className="text-[13px] font-medium text-[var(--ph-brand)] hover:underline cursor-pointer"
                  >
                    Inspect Details &amp; Manifest
                  </button>
                  {p.installed ? (
                    <button type="button" onClick={() => navigate('PLG-02')} className={SecondaryBtn}>
                      Manage ({p.enabled ? lc : 'Disabled'})
                    </button>
                  ) : (
                    <button type="button" onClick={() => setInstallCandidate(p)} className={PrimaryBtn}>
                      Review &amp; Install
                    </button>
                  )}
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Plugin Detail Drawer */}
      <Drawer
        open={!!selectedPlugin}
        onClose={() => { setSelectedPluginId(null); setShowManifestFor(null); }}
        title={selectedPlugin?.name ?? ''}
        subtitle={selectedPlugin ? `${selectedPlugin.publisher} · v${selectedPlugin.version}` : undefined}
      >
        {selectedPlugin && (
          <div className="flex flex-col gap-5 text-[13.5px]">
            <div className="flex flex-wrap gap-2">
              <StatusLabel status={selectedPlugin.trust} tone={trustTone(selectedPlugin.trust)} />
              <StatusLabel status={selectedPlugin.hostApi} tone="neutral" />
              <StatusLabel status={selectedPlugin.executionModel} tone="neutral" />
            </div>
            <p className="text-[var(--ph-text-secondary)] leading-relaxed">{selectedPlugin.description}</p>

            <div>
              <div className="font-semibold mb-2">Requested Permissions</div>
              <div className="space-y-2">
                {selectedPlugin.scopes.map(s => (
                  <div key={s.code} className="p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
                    <div className="font-medium">{s.label}</div>
                    <div className="font-mono text-[11px] text-[var(--ph-text-muted)]">{s.code} · {s.level}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="text-[12.5px] text-[var(--ph-text-secondary)] space-y-1">
              <div><strong>Data handling:</strong> {selectedPlugin.dataRetention}</div>
              <div><strong>Support contact:</strong> {selectedPlugin.supportContact}</div>
            </div>

            <div>
              <button
                type="button"
                onClick={() => setShowManifestFor(showManifestFor === selectedPlugin.id ? null : selectedPlugin.id)}
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[var(--ph-brand)] hover:underline cursor-pointer"
              >
                <FileCode2 className="w-3.5 h-3.5" /> {showManifestFor === selectedPlugin.id ? 'Hide Manifest Contract' : 'View Manifest Contract'}
              </button>
              {showManifestFor === selectedPlugin.id && (
                <pre className="mt-2 p-3 rounded-lg bg-[#101C21] text-[#F1F6F4] font-mono text-[11px] overflow-x-auto">
{JSON.stringify(
  {
    id: selectedPlugin.slug,
    version: selectedPlugin.version,
    compatibility: selectedPlugin.hostApi,
    targetModule: selectedPlugin.targetModule || 'shared',
    lifecycleState: resolvePluginLifecycle(selectedPlugin),
    entitlementTier: selectedPlugin.entitlementTier || 'essential',
    permissions: selectedPlugin.scopes.filter(s => s.level === 'required').map(s => s.code),
    optionalPermissions: selectedPlugin.scopes.filter(s => s.level === 'optional').map(s => s.code),
    extensionPoints: selectedPlugin.extensionPoints,
    events: selectedPlugin.events,
  },
  null,
  2
)}
                </pre>
              )}
            </div>

            <div className="pt-2 flex justify-end gap-2">
              {!selectedPlugin.installed && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedPlugin;
                    setSelectedPluginId(null);
                    setInstallCandidate(target);
                  }}
                  className={PrimaryBtn}
                >
                  Review &amp; Install
                </button>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Install Summary Modal (Separates Installation from Optional Authorization) */}
      <Modal
        open={!!installCandidate}
        onClose={() => setInstallCandidate(null)}
        title={`Install ${installCandidate?.name}`}
        subtitle="ORGANIZATION ADMIN REVIEW"
      >
        {installCandidate && (
          <div className="flex flex-col gap-4 text-[13px]">
            <p className="text-[var(--ph-text-secondary)]">
              Review requested access before installing. Optional permissions remain disabled until you grant them separately in Permissions Review.
            </p>
            <div className="space-y-2">
              {installCandidate.scopes.map(s => (
                <div key={s.code} className="p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] flex items-center justify-between gap-2">
                  <div>
                    <div className="font-medium">{s.label}</div>
                    <div className="font-mono text-[11px] text-[var(--ph-text-muted)]">{s.code}</div>
                  </div>
                  <StatusLabel status={s.level} tone={s.level === 'required' ? 'warning' : 'neutral'} />
                </div>
              ))}
            </div>
            <div className="p-3 rounded-lg border border-[var(--ph-border)] flex items-start gap-2 text-[12px] text-[var(--ph-text-muted)]">
              <AlertTriangle className="w-4 h-4 text-[var(--ph-warning)] shrink-0 mt-0.5" />
              <span>Local preview installation only — no external packages or credentials are modified.</span>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setInstallCandidate(null)} className={SecondaryBtn}>Cancel</button>
              <button type="button" onClick={() => confirmInstall(installCandidate)} className={PrimaryBtn}>
                Approve &amp; Install
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
