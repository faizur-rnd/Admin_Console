import { describe, expect, it } from 'bun:test';
import {
  buildHrHandoffPayload,
  checkEntitlementLimit,
  computeAverageScore,
  createOutboxEventWithDeliveries,
  filterPluginsForModule,
  findDuplicateCandidates,
  mergeCandidates,
  normalizeEmail,
  validateOfferTransition,
  validateResumeFileMeta,
  validateScorecardInput,
  validateStageTransition,
  validateWebhookUrl,
} from '../hiringEngine';
import { INITIAL_HIRING_DATA, HIRING_SHARED_PLUGINS } from '../../data/hiringSeed';
import type { PluginRecord } from '../../types';

const TENANT = 'TEN-MGC-001';

describe('Adm Con Hiring Core Engine', () => {
  it('normalizes candidate emails consistently', () => {
    expect(normalizeEmail('  Priya.Nair@Example.COM  ')).toBe('priya.nair@example.com');
  });

  it('detects normalized-email duplicates strictly within tenant scope', () => {
    const crossTenant = {
      ...INITIAL_HIRING_DATA.candidates[0],
      id: 'cand-other-tenant',
      tenantId: 'TEN-OTHER-999',
    };
    const groups = findDuplicateCandidates([...INITIAL_HIRING_DATA.candidates, crossTenant], TENANT);
    expect(groups.length).toBe(1);
    expect(groups[0].normalizedEmail).toBe('priya.nair@example.com');
    expect(groups[0].candidates.map(c => c.id)).toEqual(['cand-1', 'cand-4']);
  });

  it('merges duplicate candidates cleanly and blocks cross-tenant merges', () => {
    const crossTenant = {
      ...INITIAL_HIRING_DATA.candidates[3],
      id: 'cand-other',
      tenantId: 'TEN-OTHER-999',
    };
    const blocked = mergeCandidates(
      [...INITIAL_HIRING_DATA.candidates, crossTenant],
      INITIAL_HIRING_DATA.applications,
      'cand-1',
      'cand-other',
      TENANT
    );
    expect(blocked.ok).toBe(false);

    const merged = mergeCandidates(
      INITIAL_HIRING_DATA.candidates,
      INITIAL_HIRING_DATA.applications,
      'cand-1',
      'cand-4',
      TENANT
    );
    expect(merged.ok).toBe(true);
    if (merged.ok) {
      expect(merged.movedApplicationsCount).toBe(1);
      expect(merged.candidates.find(c => c.id === 'cand-4')?.status).toBe('Merged');
      expect(merged.candidates.find(c => c.id === 'cand-4')?.mergedIntoId).toBe('cand-1');
      expect(merged.applications.find(a => a.id === 'app-4')?.candidateId).toBe('cand-1');
    }
  });

  it('locks terminal Hired stage from direct backward moves', () => {
    expect(validateStageTransition('Applied', 'Shortlisted').ok).toBe(true);
    expect(validateStageTransition('Hired', 'Screening').ok).toBe(false);
    expect(validateStageTransition('Applied', 'Applied').ok).toBe(false);
  });

  it('strips confidential scorecards and private notes from HR handoff payload', () => {
    const handoff = buildHrHandoffPayload({
      tenantId: TENANT,
      candidate: INITIAL_HIRING_DATA.candidates[0],
      application: INITIAL_HIRING_DATA.applications[0],
      job: INITIAL_HIRING_DATA.jobs[0],
      startDate: 'Feb 01, 2027',
    });
    const keys = Object.keys(handoff);
    expect(keys).not.toContain('scorecards');
    expect(keys).not.toContain('privateNotes');
    expect(handoff.excludedConfidentialFields).toContain('interview_scorecards');
    expect(handoff.excludedConfidentialFields).toContain('interviewer_private_notes');
  });

  it('minimizes PII inside outbox events and isolates failing/disabled plugins', () => {
    const failingPlugin: PluginRecord = {
      ...HIRING_SHARED_PLUGINS[0],
      id: 'plg-failing',
      name: 'Failing Test Webhook',
      lifecycleState: 'FAILED',
      health: 'Failing',
    };
    const disabledPlugin: PluginRecord = {
      ...HIRING_SHARED_PLUGINS[1],
      id: 'plg-disabled',
      name: 'Disabled Slack',
      enabled: false,
      lifecycleState: 'DISABLED',
    };
    const evt = createOutboxEventWithDeliveries({
      id: 'evt-test',
      eventName: 'application.submitted',
      tenantId: TENANT,
      correlationId: 'cor-1',
      entityId: 'app-1',
      summary: 'New application submitted',
      payload: {
        applicationCode: 'APP-901',
        email: 'must-strip@example.com',
        phone: '555-0100',
        baseSalary: 165000,
      },
      createdAt: 'Today',
      plugins: [HIRING_SHARED_PLUGINS[0], failingPlugin, disabledPlugin],
    });
    expect(evt.payload.email).toBeUndefined();
    expect(evt.payload.phone).toBeUndefined();
    expect(evt.payload.baseSalary).toBeUndefined();
    expect(evt.payload.applicationCode).toBe('APP-901');
    expect(evt.deliveries.find(d => d.pluginId === 'plg-webhook-core')?.status).toBe('Delivered');
    expect(evt.deliveries.find(d => d.pluginId === 'plg-failing')?.status).toBe('Dead Letter');
    expect(evt.deliveries.find(d => d.pluginId === 'plg-disabled')?.status).toBe('Skipped');
  });

  it('filters shared plugin manager catalog accurately by module scope', () => {
    const hiringPlugins = filterPluginsForModule(HIRING_SHARED_PLUGINS, 'hiring');
    expect(hiringPlugins.some(p => p.id === 'plg-webhook-core')).toBe(true); // shared included
    expect(hiringPlugins.some(p => p.id === 'plg-hiring-slack')).toBe(true);
    const sharedOnly = filterPluginsForModule(HIRING_SHARED_PLUGINS, 'shared');
    expect(sharedOnly.some(p => p.id === 'plg-hiring-slack')).toBe(false);
  });

  it('enforces static MVP plan entitlements and resume MIME checks', () => {
    expect(checkEntitlementLimit('essential', 'jobs', 10).allowed).toBe(false);
    expect(checkEntitlementLimit('professional', 'jobs', 10).allowed).toBe(true);
    expect(validateResumeFileMeta('cv.pdf', 1024).ok).toBe(true);
    expect(validateResumeFileMeta('malware.exe', 1024).ok).toBe(false);
    expect(validateResumeFileMeta('huge.pdf', 20 * 1024 * 1024).ok).toBe(false);
    expect(computeAverageScore(INITIAL_HIRING_DATA.scorecards)).toBe(5);
  });

  it('blocks unsafe webhook schemes and SSRF internal/metadata targets', () => {
    expect(validateWebhookUrl('https://hooks.meridian.example/admcon/events').ok).toBe(true);
    expect(validateWebhookUrl('http://hooks.meridian.example/events').ok).toBe(false);
    expect(validateWebhookUrl('javascript:alert(1)').ok).toBe(false);
    expect(validateWebhookUrl('https://user:pass@hooks.example.com/hook').ok).toBe(false);
    expect(validateWebhookUrl('https://localhost:8080/hook').ok).toBe(false);
    expect(validateWebhookUrl('https://127.0.0.1/hook').ok).toBe(false);
    expect(validateWebhookUrl('https://169.254.169.254/latest/meta-data/').ok).toBe(false);
    expect(validateWebhookUrl('https://10.0.0.5/internal').ok).toBe(false);
    expect(validateWebhookUrl('https://172.16.0.12/internal').ok).toBe(false);
    expect(validateWebhookUrl('https://192.168.1.10/internal').ok).toBe(false);
    expect(validateWebhookUrl('https://metadata.internal/token').ok).toBe(false);
  });

  it('enforces scorecard integer rating bounds and valid recommendation enum', () => {
    expect(
      validateScorecardInput({ recommendation: 'Strong Yes', technicalScore: 5, communicationScore: 4, roleFitScore: 5 }).ok
    ).toBe(true);
    expect(
      validateScorecardInput({ recommendation: 'Yes', technicalScore: 99, communicationScore: 4, roleFitScore: 4 }).ok
    ).toBe(false);
    expect(
      validateScorecardInput({ recommendation: 'Yes', technicalScore: Number.NaN, communicationScore: 4, roleFitScore: 4 }).ok
    ).toBe(false);
    expect(
      validateScorecardInput({ recommendation: 'Yes', technicalScore: 3.5, communicationScore: 4, roleFitScore: 4 }).ok
    ).toBe(false);
    expect(
      validateScorecardInput({ recommendation: 'Maybe' as string, technicalScore: 3, communicationScore: 4, roleFitScore: 4 }).ok
    ).toBe(false);
  });

  it('enforces valid offer lifecycle transitions and locks terminal states', () => {
    expect(validateOfferTransition('Pending Approval', 'Approved').ok).toBe(true);
    expect(validateOfferTransition('Pending Approval', 'Accepted').ok).toBe(false);
    expect(validateOfferTransition('Approved', 'Sent').ok).toBe(true);
    expect(validateOfferTransition('Sent', 'Accepted').ok).toBe(true);
    expect(validateOfferTransition('Accepted', 'Sent').ok).toBe(false);
    expect(validateOfferTransition('Declined', 'Approved').ok).toBe(false);
    expect(validateOfferTransition('Withdrawn', 'Sent').ok).toBe(false);
  });
});
