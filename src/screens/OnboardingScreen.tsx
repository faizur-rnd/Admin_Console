import React, { useState } from 'react';
import { CheckCircle2, ArrowLeft, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { InputClass, PrimaryBtn, SecondaryBtn, SelectClass } from '../components/ui';
import { sanitizeFirestoreId } from '../lib/utils';

export const OnboardingScreen: React.FC = () => {
  const { state, updateState, navigate, toast, initializeCloudWorkspace } = useApp();
  const { displayName } = useAuth();
  const [step, setStep] = useState(1);
  const [orgName, setOrgName] = useState(state.orgProfile.legalName);
  const [domain, setDomain] = useState(state.orgProfile.domain);
  const [adminName, setAdminName] = useState(displayName);
  const [region, setRegion] = useState('North America (US-East)');
  const [wsName, setWsName] = useState(state.workspace);
  const [tz, setTz] = useState('UTC-05:00 Eastern Time');
  const [enforceMfa, setEnforceMfa] = useState(state.orgProfile.enforceMfa);
  const [autoApprovals, setAutoApprovals] = useState(state.orgProfile.autoApprovals);
  const [invite1, setInvite1] = useState('');
  const [role1, setRole1] = useState('Department Head');
  const [invite2, setInvite2] = useState('');
  const [role2, setRole2] = useState('Vendor Risk Auditor');
  const [provisioning, setProvisioning] = useState(false);

  const steps = [
    { code: 'AUTH-06', label: 'Organization' },
    { code: 'AUTH-07', label: 'Workspace' },
    { code: 'AUTH-08', label: 'Configuration' },
    { code: 'AUTH-09', label: 'Invite Team' },
    { code: 'AUTH-10', label: 'Complete' },
  ];

  const handleFinish = async () => {
    setProvisioning(true);
    const cleanWs = wsName.trim() || state.workspace;
    const cleanOrg = orgName.trim() || state.orgProfile.legalName;
    const cleanDom = domain.trim() || state.orgProfile.domain;
    const tenantId = sanitizeFirestoreId(`TEN-${cleanDom.split('.')[0].toUpperCase().slice(0, 8)}`, 'TEN-001');

    updateState(prev => ({
      ...prev,
      workspace: cleanWs,
      workspaces: prev.workspaces.includes(cleanWs) ? prev.workspaces : [cleanWs, ...prev.workspaces],
      orgProfile: {
        ...prev.orgProfile,
        legalName: cleanOrg,
        displayName: cleanOrg,
        domain: cleanDom,
        tenantId,
        enforceMfa,
        autoApprovals,
      },
    }));

    try {
      await initializeCloudWorkspace({
        name: cleanWs,
        legalName: cleanOrg,
        domain: cleanDom,
        tenantId,
      });
      toast(`${cleanWs} provisioned and synced`, 'success');
      navigate('DASH-01');
    } finally {
      setProvisioning(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--ph-surface-secondary)] text-[var(--ph-text-primary)]">
      <header className="h-16 bg-[var(--ph-surface)] border-b border-[var(--ph-border)] px-6 lg:px-10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="w-8 h-8 rounded-lg bg-[#172C35] dark:bg-[#54B9A5] text-[#F7F9F8] dark:text-[#101C21] flex items-center justify-center text-[12px] font-bold">
            AC
          </span>
          <span className="text-[15px] font-semibold">ADM CON · Organization Setup</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="font-mono text-[12px] text-[var(--ph-text-muted)]">
            {steps[step - 1].code} · Step {step} of 5
          </span>
          <button
            type="button"
            onClick={() => navigate('DASH-01')}
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Exit setup
          </button>
        </div>
      </header>

      <main className="flex-1 p-6 lg:p-12 max-w-4xl w-full mx-auto flex flex-col gap-8">
        <nav aria-label="Onboarding progress" className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          {steps.map((s, idx) => {
            const active = idx + 1 === step;
            const done = idx + 1 < step;
            return (
              <button
                key={s.code}
                type="button"
                onClick={() => setStep(idx + 1)}
                className={`p-3.5 rounded-xl border text-left transition-colors ${
                  active
                    ? 'border-[var(--ph-brand)] bg-[var(--ph-selected-bg)]'
                    : done
                    ? 'border-[var(--ph-border-strong)] bg-[var(--ph-success-bg)]'
                    : 'border-[var(--ph-border)] bg-[var(--ph-surface)]'
                }`}
              >
                <div className={`font-mono text-[11px] ${active ? 'text-[var(--ph-brand)]' : 'text-[var(--ph-text-muted)]'}`}>
                  {s.code}
                </div>
                <div className="text-[13px] font-medium text-[var(--ph-text-primary)] mt-0.5">{s.label}</div>
              </button>
            );
          })}
        </nav>

        <div className="bg-[var(--ph-surface-elevated)] border border-[var(--ph-border)] rounded-xl p-8 flex flex-col gap-6 shadow-[var(--shadow-subtle)]">
          {step === 1 && (
            <>
              <div>
                <h1 className="text-[24px] font-semibold">Register your organization</h1>
                <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1">
                  Provide legal entity and primary administrator details to provision your tenant.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="onb-org" className="block text-[13px] font-medium mb-1">Organization name</label>
                  <input id="onb-org" value={orgName} onChange={e => setOrgName(e.target.value)} className={InputClass} />
                </div>
                <div>
                  <label htmlFor="onb-dom" className="block text-[13px] font-medium mb-1">Primary domain</label>
                  <input id="onb-dom" value={domain} onChange={e => setDomain(e.target.value)} className={InputClass} />
                </div>
                <div>
                  <label htmlFor="onb-admin" className="block text-[13px] font-medium mb-1">Administrator full name</label>
                  <input id="onb-admin" value={adminName} onChange={e => setAdminName(e.target.value)} className={InputClass} />
                </div>
                <div>
                  <label htmlFor="onb-region" className="block text-[13px] font-medium mb-1">Data residency region</label>
                  <select id="onb-region" value={region} onChange={e => setRegion(e.target.value)} className={`${SelectClass} w-full py-2`}>
                    <option>North America (US-East)</option>
                    <option>Europe (EU-Frankfurt)</option>
                    <option>Asia Pacific (SG)</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end pt-4 border-t border-[var(--ph-border)]">
                <button type="button" onClick={() => setStep(2)} className={PrimaryBtn}>
                  Continue to workspace
                </button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <h1 className="text-[24px] font-semibold">Create your first workspace</h1>
                <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1">
                  Workspaces isolate business units, workflows, and permissions inside your tenant.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="onb-ws" className="block text-[13px] font-medium mb-1">Workspace name</label>
                  <input id="onb-ws" value={wsName} onChange={e => setWsName(e.target.value)} className={InputClass} />
                </div>
                <div>
                  <label htmlFor="onb-tz" className="block text-[13px] font-medium mb-1">Default time zone</label>
                  <select id="onb-tz" value={tz} onChange={e => setTz(e.target.value)} className={`${SelectClass} w-full py-2`}>
                    <option>UTC-05:00 Eastern Time</option>
                    <option>UTC+00:00 London</option>
                    <option>UTC+01:00 Berlin</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-between pt-4 border-t border-[var(--ph-border)]">
                <button type="button" onClick={() => setStep(1)} className={SecondaryBtn}>Back</button>
                <button type="button" onClick={() => setStep(3)} className={PrimaryBtn}>Continue to setup</button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <h1 className="text-[24px] font-semibold">Initial configuration</h1>
                <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1">
                  Enable core enterprise modules and security defaults for your workspace.
                </p>
              </div>
              <div className="flex flex-col gap-3">
                <label htmlFor="onb-mfa" className="p-4 rounded-xl border border-[var(--ph-border)] flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <div className="text-[14px] font-medium">Enforce Two-Factor Authentication (MFA)</div>
                    <div className="text-[13px] text-[var(--ph-text-secondary)]">
                      Require MFA policy on administrator accounts.
                    </div>
                  </div>
                  <input id="onb-mfa" type="checkbox" checked={enforceMfa} onChange={e => setEnforceMfa(e.target.checked)} className="w-4 h-4 rounded accent-[var(--ph-brand)]" />
                </label>
                <label htmlFor="onb-auto" className="p-4 rounded-xl border border-[var(--ph-border)] flex items-center justify-between gap-4 cursor-pointer">
                  <div>
                    <div className="text-[14px] font-medium">Automated Approval Workflows</div>
                    <div className="text-[13px] text-[var(--ph-text-secondary)]">
                      Provision default procurement and role-elevation approval chains.
                    </div>
                  </div>
                  <input id="onb-auto" type="checkbox" checked={autoApprovals} onChange={e => setAutoApprovals(e.target.checked)} className="w-4 h-4 rounded accent-[var(--ph-brand)]" />
                </label>
              </div>
              <div className="flex justify-between pt-4 border-t border-[var(--ph-border)]">
                <button type="button" onClick={() => setStep(2)} className={SecondaryBtn}>Back</button>
                <button type="button" onClick={() => setStep(4)} className={PrimaryBtn}>Continue to invitations</button>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <div>
                <h1 className="text-[24px] font-semibold">Invite team members</h1>
                <p className="text-[13px] text-[var(--ph-text-secondary)] mt-1">
                  Optional: note initial colleague emails to add to your directory after setup.
                </p>
              </div>
              <div className="flex flex-col gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input id="onb-inv1" type="email" placeholder="colleague@company.com" value={invite1} onChange={e => setInvite1(e.target.value)} className={`${InputClass} sm:col-span-2`} aria-label="Member 1 email" />
                  <select id="onb-role1" value={role1} onChange={e => setRole1(e.target.value)} className={`${SelectClass} py-2`} aria-label="Member 1 role">
                    <option>Department Head</option>
                    <option>Org Admin</option>
                    <option>Standard Member</option>
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input id="onb-inv2" type="email" placeholder="auditor@company.com" value={invite2} onChange={e => setInvite2(e.target.value)} className={`${InputClass} sm:col-span-2`} aria-label="Member 2 email" />
                  <select id="onb-role2" value={role2} onChange={e => setRole2(e.target.value)} className={`${SelectClass} py-2`} aria-label="Member 2 role">
                    <option>Vendor Risk Auditor</option>
                    <option>Workflow Approver</option>
                    <option>Read-Only Analyst</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-between pt-4 border-t border-[var(--ph-border)]">
                <button type="button" onClick={() => setStep(3)} className={SecondaryBtn}>Back</button>
                <button type="button" onClick={() => setStep(5)} className={PrimaryBtn}>Review &amp; finish</button>
              </div>
            </>
          )}

          {step === 5 && (
            <div className="flex flex-col items-center text-center gap-5 py-6">
              <div className="w-14 h-14 rounded-full bg-[var(--ph-success-bg)] text-[var(--ph-success)] flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div>
                <h1 className="text-[24px] font-semibold">{wsName} is ready</h1>
                <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1 max-w-md">
                  Your isolated cloud workspace ({orgName}) and security defaults will be written to Firestore when you launch.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-3">
                <button type="button" onClick={() => setStep(1)} className={SecondaryBtn} disabled={provisioning}>Review setup</button>
                <button type="button" onClick={() => void handleFinish()} className={PrimaryBtn} disabled={provisioning}>
                  {provisioning ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Provisioning…
                    </>
                  ) : (
                    'Provision & Launch Workspace'
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
