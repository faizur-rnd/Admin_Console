import React, { useEffect, useState } from 'react';
import {
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  Link2,
  History,
  KeyRound,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { ConnectedAccount } from '../types';
import {
  copyToClipboard,
  downloadTextFile,
  formatTimestampNow,
  generateId,
  generateRecoveryCodes,
} from '../lib/utils';
import {
  Card,
  PrimaryBtn,
  SecondaryBtn,
  DangerBtn,
  StatusLabel,
  Avatar,
  SubNavBar,
  Modal,
  InputClass,
  SelectClass,
} from '../components/ui';

export const SettingsScreen: React.FC = () => {
  const { state, screen, navigate, toggleDarkMode, resetDemoData, updateState, toast } = useApp();
  const {
    userProfile,
    displayName: authDisplayName,
    displayEmail,
    displayInitials,
    roleLabel,
    saveUserProfile,
  } = useAuth();

  const settings = state.modules.settings;

  // SET-01 Profile drafts
  const [profileName, setProfileName] = useState(authDisplayName);
  const [phone, setPhone] = useState(userProfile?.phone ?? settings.userPhone);
  const [bio, setBio] = useState(userProfile?.bio ?? settings.userBio);
  const [savingProfile, setSavingProfile] = useState(false);

  // SET-02 Account Pref drafts
  const [timezone, setTimezone] = useState(userProfile?.timezone ?? settings.timezone);
  const [dateFormat, setDateFormat] = useState<'MMM DD, YYYY' | 'YYYY-MM-DD (ISO)' | 'DD/MM/YYYY'>(
    userProfile?.dateFormat ?? settings.dateFormat
  );
  const [landingScreen, setLandingScreen] = useState(userProfile?.landingScreen ?? settings.landingScreen);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    setProfileName(authDisplayName);
    setPhone(userProfile?.phone ?? settings.userPhone);
    setBio(userProfile?.bio ?? settings.userBio);
  }, [authDisplayName, userProfile?.phone, userProfile?.bio, settings.userPhone, settings.userBio]);

  useEffect(() => {
    setTimezone(userProfile?.timezone ?? settings.timezone);
    setDateFormat(userProfile?.dateFormat ?? settings.dateFormat);
    setLandingScreen(userProfile?.landingScreen ?? settings.landingScreen);
  }, [
    userProfile?.timezone,
    userProfile?.dateFormat,
    userProfile?.landingScreen,
    settings.timezone,
    settings.dateFormat,
    settings.landingScreen,
  ]);

  // SET-03 Security
  const [recoveryModalOpen, setRecoveryModalOpen] = useState(false);

  // SET-07 Connected Accounts
  const [disconnectTarget, setDisconnectTarget] = useState<ConnectedAccount | null>(null);

  // SET-08 Activity
  const [activityFilter, setActivityFilter] = useState('All');

  const navItems = [
    { id: 'SET-01', label: 'My Profile', active: screen === 'SET-01', onClick: () => navigate('SET-01') },
    { id: 'SET-02', label: 'Account', active: screen === 'SET-02', onClick: () => navigate('SET-02') },
    { id: 'SET-03', label: 'Security', active: screen === 'SET-03', onClick: () => navigate('SET-03') },
    { id: 'SET-07', label: 'Connected Accounts', active: screen === 'SET-07', onClick: () => navigate('SET-07') },
    { id: 'SET-08', label: 'My Activity', active: screen === 'SET-08', onClick: () => navigate('SET-08') },
  ];

  const appendPersonalEvent = (type: string, detail: string) => {
    updateState(prev => ({
      ...prev,
      modules: {
        ...prev.modules,
        settings: {
          ...prev.modules.settings,
          personalEvents: [
            { id: generateId('pa'), type, detail, time: formatTimestampNow() },
            ...prev.modules.settings.personalEvents,
          ].slice(0, 50),
        },
      },
    }));
  };

  // SET-02 Account Settings
  if (screen === 'SET-02') {
    const handleSavePrefs = async () => {
      setSavingPrefs(true);
      updateState(prev => ({
        ...prev,
        modules: {
          ...prev.modules,
          settings: {
            ...prev.modules.settings,
            timezone,
            dateFormat,
            landingScreen,
          },
        },
      }));
      try {
        await saveUserProfile({ timezone, dateFormat, landingScreen });
        toast('Account preferences saved', 'success');
      } catch {
        toast('Saved locally; could not sync preferences to cloud', 'warning');
      } finally {
        setSavingPrefs(false);
      }
    };

    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Timezone, date format, and default view" />
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Account Settings</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Configure localization, default landing view, theme appearance, and workspace reset.</p>
        </div>

        <Card className="p-6 flex flex-col gap-5">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="set-timezone" className="block text-[13px] font-medium mb-1">Timezone</label>
              <select id="set-timezone" value={timezone} onChange={e => setTimezone(e.target.value)} className={`${SelectClass} w-full`}>
                <option>America/New_York (UTC-05:00)</option>
                <option>Europe/London (UTC+00:00)</option>
                <option>Asia/Singapore (UTC+08:00)</option>
              </select>
            </div>
            <div>
              <label htmlFor="set-date-format" className="block text-[13px] font-medium mb-1">Date Format</label>
              <select
                id="set-date-format"
                value={dateFormat}
                onChange={e => setDateFormat(e.target.value as 'MMM DD, YYYY' | 'YYYY-MM-DD (ISO)' | 'DD/MM/YYYY')}
                className={`${SelectClass} w-full`}
              >
                <option value="MMM DD, YYYY">MMM DD, YYYY</option>
                <option value="YYYY-MM-DD (ISO)">YYYY-MM-DD (ISO)</option>
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              </select>
            </div>
            <div>
              <label htmlFor="set-landing" className="block text-[13px] font-medium mb-1">Default Landing Screen</label>
              <select id="set-landing" value={landingScreen} onChange={e => setLandingScreen(e.target.value)} className={`${SelectClass} w-full`}>
                <option>DASH-01 · Executive Dashboard</option>
                <option>WORK-04 · Approval Inbox</option>
                <option>DASH-03 · Personal Dashboard</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[14px] font-medium">Appearance Theme</div>
              <div className="text-[12px] text-[var(--ph-text-muted)]">Toggle between Light and Dark enterprise themes.</div>
            </div>
            <button type="button" onClick={toggleDarkMode} className={SecondaryBtn}>
              Switch to {state.darkMode ? 'Light' : 'Dark'} Mode
            </button>
          </div>

          <div className="pt-4 border-t border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-[14px] font-medium">Reset Workspace Sample Data</div>
              <div className="text-[12px] text-[var(--ph-text-muted)]">Restore all users, roles, approvals, and reports to defaults.</div>
            </div>
            <button type="button" onClick={resetDemoData} className={SecondaryBtn}>
              <RotateCcw className="w-4 h-4" /> Restore Defaults
            </button>
          </div>

          <div className="flex justify-end">
            <button type="button" disabled={savingPrefs} onClick={handleSavePrefs} className={PrimaryBtn}>
              {savingPrefs ? 'Saving…' : 'Save Preferences'}
            </button>
          </div>
        </Card>
      </div>
    );
  }

  // SET-03 Security Settings
  if (screen === 'SET-03') {
    const handleGenerateCodes = () => {
      const codes = generateRecoveryCodes(8);
      updateState(prev => ({
        ...prev,
        modules: {
          ...prev.modules,
          settings: {
            ...prev.modules.settings,
            recoveryCodes: codes,
            personalEvents: [
              { id: generateId('pa'), type: 'Security', detail: 'Generated 8 new emergency recovery codes', time: formatTimestampNow() },
              ...prev.modules.settings.personalEvents,
            ].slice(0, 50),
          },
        },
      }));
      setRecoveryModalOpen(true);
      toast('Generated 8 single-use recovery codes', 'success');
    };

    const handleCopyCodes = async () => {
      const ok = await copyToClipboard(settings.recoveryCodes.join('\n'));
      toast(ok ? 'Recovery codes copied to clipboard' : 'Could not copy recovery codes', ok ? 'success' : 'danger');
    };

    const handleDownloadCodes = () => {
      downloadTextFile(
        'adm-con-recovery-codes.txt',
        `ADM CON Emergency Recovery Codes\nAccount: ${displayEmail || authDisplayName}\nGenerated: ${formatTimestampNow()}\n\n${settings.recoveryCodes.join('\n')}\n`
      );
      toast('Recovery codes downloaded', 'success');
    };

    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Account sign-in and security preferences" />
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Security Settings</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Manage workspace MFA policy preferences and emergency recovery codes.</p>
        </div>

        <Card className="p-6 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <ShieldCheck className={`w-6 h-6 ${settings.mfaEnabled ? 'text-emerald-600' : 'text-amber-600'}`} />
              <div>
                <div className="text-[15px] font-semibold">Workspace Multi-Factor Requirement</div>
                <div className="text-[12.5px] text-[var(--ph-text-muted)]">Enforce MFA verification across high-privilege console operations.</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !settings.mfaEnabled;
                updateState(prev => ({
                  ...prev,
                  modules: {
                    ...prev.modules,
                    settings: {
                      ...prev.modules.settings,
                      mfaEnabled: next,
                      personalEvents: [
                        {
                          id: generateId('pa'),
                          type: 'Security',
                          detail: next ? 'Enabled workspace MFA policy flag' : 'Disabled workspace MFA policy flag',
                          time: formatTimestampNow(),
                        },
                        ...prev.modules.settings.personalEvents,
                      ].slice(0, 50),
                    },
                  },
                }));
                toast(next ? 'MFA requirement enabled' : 'MFA requirement disabled (policy alert logged)', next ? 'success' : 'warning');
              }}
              className={settings.mfaEnabled ? SecondaryBtn : PrimaryBtn}
            >
              {settings.mfaEnabled ? 'Disable MFA' : 'Enable MFA'}
            </button>
          </div>
          {!settings.mfaEnabled && (
            <div className="p-3.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center gap-2.5 text-[13px] text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Disabling MFA violates {state.orgProfile.legalName} SOC 2 policy. Re-enable before ending this session.</span>
            </div>
          )}
        </Card>

        <Card className="p-6 flex flex-col gap-4">
          <h2 className="text-[16px] font-semibold flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-blue-600" /> Password &amp; Sign-In Provider
          </h2>
          <p className="text-[13px] text-[var(--ph-text-secondary)]">
            Your account signs in with <strong>Google Sign-In</strong> ({displayEmail || 'connected identity'}). Password changes, passkeys, and 2-Step Verification are managed directly inside your Google Account security settings.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href="https://myaccount.google.com/security"
              target="_blank"
              rel="noopener noreferrer"
              className={SecondaryBtn}
            >
              Manage Google Security <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button type="button" onClick={handleGenerateCodes} className={PrimaryBtn}>
              Regenerate Recovery Codes
            </button>
            {settings.recoveryCodes.length > 0 && (
              <button type="button" onClick={() => setRecoveryModalOpen(true)} className={SecondaryBtn}>
                View Saved Codes ({settings.recoveryCodes.length})
              </button>
            )}
          </div>
        </Card>

        <Modal open={recoveryModalOpen} onClose={() => setRecoveryModalOpen(false)} title="Emergency Recovery Codes" subtitle="SET-03" maxWidth="max-w-md">
          <div className="flex flex-col gap-4">
            <p className="text-[13px] text-[var(--ph-text-secondary)]">
              Store these single-use codes in your password manager. Each code is generated using browser cryptographic randomness.
            </p>
            <div className="grid grid-cols-2 gap-2 p-3.5 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] font-mono text-[13px]">
              {settings.recoveryCodes.map(code => (
                <div key={code} className="px-2 py-1 text-center select-all">{code}</div>
              ))}
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={handleCopyCodes} className={SecondaryBtn}>
                <Copy className="w-3.5 h-3.5" /> Copy All
              </button>
              <button type="button" onClick={handleDownloadCodes} className={SecondaryBtn}>
                <Download className="w-3.5 h-3.5" /> Download .txt
              </button>
              <button type="button" onClick={() => setRecoveryModalOpen(false)} className={PrimaryBtn}>
                Done
              </button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // SET-07 Connected Accounts
  if (screen === 'SET-07') {
    const accounts = settings.connectedAccounts;
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Manage linked external accounts" />
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Connected Accounts</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Manage SSO identity providers and notification integrations linked to your workspace profile (preview toggles).</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {accounts.map(acc => (
            <Card key={acc.id} className="p-5 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <Link2 className={`w-5 h-5 mt-0.5 ${acc.connected ? 'text-blue-600' : 'text-[var(--ph-text-muted)]'}`} />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-[15px]">{acc.provider}</span>
                    <StatusLabel status={acc.connected ? 'Connected' : 'Disconnected'} tone={acc.connected ? 'success' : 'neutral'} />
                  </div>
                  <div className="text-[12.5px] text-[var(--ph-text-muted)] mt-0.5">{acc.account}</div>
                  <div className="text-[11.5px] text-[var(--ph-text-muted)]">{acc.scope}</div>
                </div>
              </div>
              {acc.connected ? (
                <button type="button" onClick={() => setDisconnectTarget(acc)} className={SecondaryBtn}>Disconnect</button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    updateState(prev => ({
                      ...prev,
                      modules: {
                        ...prev.modules,
                        settings: {
                          ...prev.modules.settings,
                          connectedAccounts: prev.modules.settings.connectedAccounts.map(x =>
                            x.id === acc.id ? { ...x, connected: true, account: displayEmail || authDisplayName } : x
                          ),
                        },
                      },
                    }));
                    appendPersonalEvent('Security', `Connected ${acc.provider} integration`);
                    toast(`Connected ${acc.provider}`, 'success');
                  }}
                  className={PrimaryBtn}
                >
                  Connect
                </button>
              )}
            </Card>
          ))}
        </div>

        <Modal open={!!disconnectTarget} onClose={() => setDisconnectTarget(null)} title={`Disconnect ${disconnectTarget?.provider}?`} subtitle="SET-07">
          <div className="flex flex-col gap-4">
            <p className="text-[13px] text-[var(--ph-text-secondary)]">
              Disconnecting <strong>{disconnectTarget?.provider}</strong> will stop syncing {disconnectTarget?.scope.toLowerCase()}.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDisconnectTarget(null)} className={SecondaryBtn}>Cancel</button>
              <button
                type="button"
                onClick={() => {
                  if (disconnectTarget) {
                    const targetName = disconnectTarget.provider;
                    const targetId = disconnectTarget.id;
                    updateState(prev => ({
                      ...prev,
                      modules: {
                        ...prev.modules,
                        settings: {
                          ...prev.modules.settings,
                          connectedAccounts: prev.modules.settings.connectedAccounts.map(x =>
                            x.id === targetId ? { ...x, connected: false, account: 'Not connected' } : x
                          ),
                        },
                      },
                    }));
                    appendPersonalEvent('Security', `Disconnected ${targetName} integration`);
                    toast(`Disconnected ${targetName}`, 'warning');
                  }
                  setDisconnectTarget(null);
                }}
                className={DangerBtn}
              >
                Disconnect Account
              </button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // SET-08 Personal Activity
  if (screen === 'SET-08') {
    const shown = settings.personalEvents.filter(ev => activityFilter === 'All' || ev.type === activityFilter);
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Your recent account sign-in activity" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Personal Activity</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Recent sign-ins, exports, and security actions recorded for your account.</p>
          </div>
          <div>
            <label htmlFor="set-activity-filter" className="sr-only">Filter activity type</label>
            <select id="set-activity-filter" value={activityFilter} onChange={e => setActivityFilter(e.target.value)} className={SelectClass}>
              <option>All</option><option>Sign-In</option><option>Approval</option><option>Export</option><option>Security</option>
            </select>
          </div>
        </div>
        <Card className="divide-y divide-[var(--ph-border)]">
          {shown.map(ev => (
            <div key={ev.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <History className="w-4 h-4 text-blue-600 shrink-0" />
                <div>
                  <div className="text-[14px] font-medium">{ev.detail}</div>
                  <div className="font-mono text-[12px] text-[var(--ph-text-muted)]">{ev.time}</div>
                </div>
              </div>
              <StatusLabel status={ev.type} tone="info" />
            </div>
          ))}
        </Card>
      </div>
    );
  }

  // SET-01 My Profile (Default)
  const handleSaveProfile = async () => {
    if (!profileName.trim()) {
      toast('Display name cannot be empty', 'danger');
      return;
    }
    setSavingProfile(true);
    updateState(prev => ({
      ...prev,
      modules: {
        ...prev.modules,
        settings: {
          ...prev.modules.settings,
          userPhone: phone,
          userBio: bio,
        },
      },
    }));
    try {
      await saveUserProfile({ displayName: profileName.trim(), phone, bio });
      toast('Profile details saved', 'success');
    } catch {
      toast('Saved locally; could not sync profile to cloud', 'warning');
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <SubNavBar items={navItems} hint="Manage your personal profile details" />
      <div>
        <h1 className="text-[24px] font-semibold tracking-tight">My Profile</h1>
        <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Update your personal details. Identity fields provided by Google Sign-In are read-only.</p>
      </div>

      <Card className="p-6 flex flex-col gap-6">
        <div className="flex items-center gap-4">
          <Avatar initials={displayInitials} size="lg" variant="navy" />
          <div>
            <div className="text-[18px] font-semibold">{profileName || authDisplayName}</div>
            <div className="text-[13px] text-[var(--ph-text-muted)]">{displayEmail || 'Signed in'} · {roleLabel}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-display-name" className="block text-[13px] font-medium mb-1">Display Name *</label>
            <input id="set-display-name" value={profileName} onChange={e => setProfileName(e.target.value)} className={InputClass} />
          </div>
          <div>
            <label htmlFor="set-phone" className="block text-[13px] font-medium mb-1">Work Phone</label>
            <input id="set-phone" value={phone} onChange={e => setPhone(e.target.value)} className={InputClass} />
          </div>
          <div>
            <label htmlFor="set-email" className="block text-[13px] font-medium mb-1">Corporate Email (Google Sign-In managed)</label>
            <input id="set-email" disabled value={displayEmail} className={`${InputClass} opacity-60 cursor-not-allowed`} />
          </div>
          <div>
            <label htmlFor="set-role-dept" className="block text-[13px] font-medium mb-1">Role &amp; Organization (Managed)</label>
            <input id="set-role-dept" disabled value={`${roleLabel} · ${state.orgProfile.legalName}`} className={`${InputClass} opacity-60 cursor-not-allowed`} />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="set-bio" className="block text-[13px] font-medium mb-1">Bio</label>
            <textarea id="set-bio" rows={3} value={bio} onChange={e => setBio(e.target.value)} className={InputClass} />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={savingProfile}
            onClick={handleSaveProfile}
            className={PrimaryBtn}
          >
            <CheckCircle2 className="w-4 h-4" /> {savingProfile ? 'Saving…' : 'Save Profile'}
          </button>
        </div>
      </Card>
    </div>
  );
};
