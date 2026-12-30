import type {
  HiringApplication,
  HiringCandidate,
  HiringJob,
  HiringOutboxEvent,
  HiringPlanId,
  HiringScorecard,
  PipelineStageId,
  PluginRecord,
} from '../types';
import { resolvePluginLifecycle } from './platformPlugins';
export {
  filterPluginsForModule,
  getActivePluginsForExtension,
  resolvePluginLifecycle,
  validateWebhookUrl,
} from './platformPlugins';

export const DEFAULT_PIPELINE_STAGES: PipelineStageId[] = [
  'Applied',
  'Screening',
  'Shortlisted',
  'Interview',
  'Assessment',
  'Offer',
  'Hired',
  'Rejected',
];

export interface EntitlementLimits {
  planId: HiringPlanId;
  label: string;
  indicativePrice: string;
  maxActiveJobs: number;
  maxCandidates: number;
  maxHiringPlugins: number;
  dualControlOffers: boolean;
  customWebhooks: boolean;
  hrHandoffContract: boolean;
  retentionConfigurable: boolean;
}

export const HIRING_PLAN_ENTITLEMENTS: Record<HiringPlanId, EntitlementLimits> = {
  essential: {
    planId: 'essential',
    label: 'Hiring Essential',
    indicativePrice: '$99–$149 / mo (hypothesis)',
    maxActiveJobs: 10,
    maxCandidates: 500,
    maxHiringPlugins: 2,
    dualControlOffers: false,
    customWebhooks: false,
    hrHandoffContract: false,
    retentionConfigurable: false,
  },
  professional: {
    planId: 'professional',
    label: 'Hiring Professional',
    indicativePrice: '$249–$399 / mo (hypothesis)',
    maxActiveJobs: 50,
    maxCandidates: 5000,
    maxHiringPlugins: 8,
    dualControlOffers: true,
    customWebhooks: true,
    hrHandoffContract: true,
    retentionConfigurable: true,
  },
  enterprise: {
    planId: 'enterprise',
    label: 'Hiring Enterprise',
    indicativePrice: 'Custom pricing (hypothesis)',
    maxActiveJobs: 9999,
    maxCandidates: 999999,
    maxHiringPlugins: 999,
    dualControlOffers: true,
    customWebhooks: true,
    hrHandoffContract: true,
    retentionConfigurable: true,
  },
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export interface DuplicateGroup {
  normalizedEmail: string;
  candidates: HiringCandidate[];
}

export function findDuplicateCandidates(
  candidates: HiringCandidate[],
  tenantId: string
): DuplicateGroup[] {
  const byEmail = new Map<string, HiringCandidate[]>();
  candidates.forEach(c => {
    if (c.tenantId !== tenantId || c.status !== 'Active') return;
    const key = normalizeEmail(c.normalizedEmail || c.email);
    if (!key) return;
    const bucket = byEmail.get(key) || [];
    bucket.push(c);
    byEmail.set(key, bucket);
  });
  return Array.from(byEmail.entries())
    .filter(([, group]) => group.length > 1)
    .map(([normalizedEmail, group]) => ({ normalizedEmail, candidates: group }));
}

export function mergeCandidates(
  candidates: HiringCandidate[],
  applications: HiringApplication[],
  primaryId: string,
  duplicateId: string,
  tenantId: string
): {
  ok: true;
  candidates: HiringCandidate[];
  applications: HiringApplication[];
  movedApplicationsCount: number;
} | { ok: false; error: string } {
  if (primaryId === duplicateId) {
    return { ok: false, error: 'Cannot merge a candidate record into itself.' };
  }
  const primary = candidates.find(c => c.id === primaryId && c.tenantId === tenantId);
  const dup = candidates.find(c => c.id === duplicateId && c.tenantId === tenantId);
  if (!primary || !dup) {
    return { ok: false, error: 'Both candidates must belong to the same active tenant.' };
  }
  if (primary.status !== 'Active' || dup.status !== 'Active') {
    return { ok: false, error: 'Only active candidate records can be merged.' };
  }

  const mergedSkills = Array.from(new Set([...primary.skills, ...dup.skills]));
  let movedApplicationsCount = 0;
  const nextApps = applications.map(app => {
    if (app.tenantId === tenantId && app.candidateId === duplicateId) {
      movedApplicationsCount += 1;
      return { ...app, candidateId: primaryId };
    }
    return app;
  });

  const nextCandidates = candidates.map(c => {
    if (c.id === primaryId) {
      return {
        ...c,
        skills: mergedSkills,
        phone: c.phone || dup.phone,
        resumeFileName: c.resumeFileName || dup.resumeFileName,
      };
    }
    if (c.id === duplicateId) {
      return {
        ...c,
        status: 'Merged' as const,
        mergedIntoId: primaryId,
      };
    }
    return c;
  });

  return { ok: true, candidates: nextCandidates, applications: nextApps, movedApplicationsCount };
}

export function validateStageTransition(
  fromStage: PipelineStageId,
  toStage: PipelineStageId
): { ok: true } | { ok: false; reason: string } {
  if (fromStage === toStage) {
    return { ok: false, reason: 'Application is already in this stage.' };
  }
  if (fromStage === 'Hired' && toStage !== 'Hired') {
    return { ok: false, reason: 'Hired records are locked for audit integrity. Create a new requisition/application to re-hire.' };
  }
  return { ok: true };
}

export function checkEntitlementLimit(
  planId: HiringPlanId,
  metric: 'jobs' | 'candidates' | 'plugins',
  currentCount: number
): { allowed: boolean; limit: number; message?: string } {
  const limits = HIRING_PLAN_ENTITLEMENTS[planId];
  const limit =
    metric === 'jobs'
      ? limits.maxActiveJobs
      : metric === 'candidates'
      ? limits.maxCandidates
      : limits.maxHiringPlugins;
  if (currentCount >= limit) {
    return {
      allowed: false,
      limit,
      message: `${limits.label} allows up to ${limit} ${metric}. Upgrade entitlement plan in Hiring Settings.`,
    };
  }
  return { allowed: true, limit };
}

/**
 * Hiring-to-HR handoff contract: explicitly transfers ONLY approved employee
 * onboarding attributes and strips confidential interview scorecards, private notes,
 * and rejection histories.
 */
export interface HrHandoffPayload {
  schemaVersion: '1.0';
  tenantId: string;
  applicationCode: string;
  jobCode: string;
  jobTitle: string;
  department: string;
  location: string;
  employeeName: string;
  workEmailCandidate: string;
  phone: string;
  startDate?: string;
  compensationSummary?: string;
  excludedConfidentialFields: string[];
}

export function buildHrHandoffPayload(params: {
  tenantId: string;
  candidate: HiringCandidate;
  application: HiringApplication;
  job: HiringJob;
  startDate?: string;
  compensationSummary?: string;
}): HrHandoffPayload {
  return {
    schemaVersion: '1.0',
    tenantId: params.tenantId,
    applicationCode: params.application.code,
    jobCode: params.job.code,
    jobTitle: params.job.title,
    department: params.job.department,
    location: params.job.locations[0] || 'Unspecified',
    employeeName: params.candidate.fullName,
    workEmailCandidate: params.candidate.email,
    phone: params.candidate.phone,
    startDate: params.startDate,
    compensationSummary: params.compensationSummary,
    excludedConfidentialFields: [
      'interview_scorecards',
      'interviewer_private_notes',
      'rejection_reasons',
      'background_check_raw_documents',
    ],
  };
}

/**
 * Lightweight deterministic HMAC-style preview tag (pure JS, synchronous for unit tests
 * and local sandbox preview — never labeled as cryptographic production signing).
 */
export function buildPreviewSignatureHeader(secretHint: string, timestampSec: number, bodyJson: string): string {
  const raw = `${timestampSec}.${secretHint}.${bodyJson}`;
  let h1 = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    h1 ^= raw.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  const hex = (h1 >>> 0).toString(16).padStart(8, '0');
  return `t=${timestampSec},v1=preview_${hex}`;
}


/**
 * Creates a PII-minimized transactional outbox event and dispatches isolated
 * sandbox deliveries to subscribed active shared plugins. Plugin failures NEVER
 * throw or roll back Hiring Core transactions.
 */
export function createOutboxEventWithDeliveries(params: {
  id: string;
  eventName: HiringOutboxEvent['eventName'];
  tenantId: string;
  correlationId: string;
  entityId: string;
  summary: string;
  payload: Record<string, string | number | boolean>;
  createdAt: string;
  plugins: PluginRecord[];
}): HiringOutboxEvent {
  // Strip any accidental sensitive keys from outbox payload (data minimization)
  const forbiddenKeys = new Set(['email', 'phone', 'resume', 'ssn', 'privateNotes', 'salary', 'baseSalary', 'password']);
  const safePayload: Record<string, string | number | boolean> = {};
  Object.entries(params.payload).forEach(([k, v]) => {
    if (!forbiddenKeys.has(k)) safePayload[k] = v;
  });

  const subscribers = params.plugins.filter(
    p =>
      p.installed &&
      p.events.includes(params.eventName)
  );

  const tsSec = Math.floor(Date.now() / 1000);
  const deliveries: HiringOutboxEvent['deliveries'] = subscribers.map(p => {
    const lifecycle = resolvePluginLifecycle(p);
    if (!p.enabled || lifecycle === 'DISABLED' || lifecycle === 'SUSPENDED') {
      return {
        pluginId: p.id,
        pluginName: p.name,
        status: 'Skipped',
        attempts: 0,
        deliveredAt: params.createdAt,
        error: 'Plugin disabled/suspended — event isolated cleanly.',
      };
    }
    if (lifecycle === 'FAILED' || p.health === 'Failing') {
      return {
        pluginId: p.id,
        pluginName: p.name,
        status: 'Dead Letter',
        attempts: 3,
        deliveredAt: params.createdAt,
        error: 'Sandbox endpoint unreachable after 3 retries. Core hiring operation preserved.',
      };
    }
    const sig = buildPreviewSignatureHeader(p.slug, tsSec, JSON.stringify(safePayload));
    return {
      pluginId: p.id,
      pluginName: p.name,
      status: 'Delivered',
      attempts: 1,
      signaturePreview: sig,
      deliveredAt: params.createdAt,
    };
  });

  return {
    id: params.id,
    eventName: params.eventName,
    eventVersion: '1.0',
    tenantId: params.tenantId,
    correlationId: params.correlationId,
    entityId: params.entityId,
    summary: params.summary,
    payload: safePayload,
    createdAt: params.createdAt,
    deliveries,
  };
}

export function computeAverageScore(scorecards: HiringScorecard[]): number | null {
  if (scorecards.length === 0) return null;
  const total = scorecards.reduce(
    (sum, s) => sum + (s.technicalScore + s.communicationScore + s.roleFitScore) / 3,
    0
  );
  return Number((total / scorecards.length).toFixed(1));
}

export function computeFunnelMetrics(
  applications: HiringApplication[],
  tenantId: string
): Array<{ stage: PipelineStageId; count: number; pct: number }> {
  const scoped = applications.filter(a => a.tenantId === tenantId);
  const total = scoped.length || 1;
  return DEFAULT_PIPELINE_STAGES.map(stage => {
    const count = scoped.filter(a => a.stage === stage).length;
    return { stage, count, pct: Math.round((count / total) * 100) };
  });
}

export function validateResumeFileMeta(fileName: string, sizeBytes?: number): { ok: true } | { ok: false; error: string } {
  const allowed = /\.(pdf|doc|docx)$/i;
  if (!allowed.test(fileName.trim())) {
    return { ok: false, error: 'Only PDF, DOC, or DOCX resume files are accepted.' };
  }
  if (sizeBytes !== undefined && sizeBytes > 10 * 1024 * 1024) {
    return { ok: false, error: 'Resume file must be 10 MB or smaller.' };
  }
  return { ok: true };
}

/**
 * Validates outbound webhook URLs against unsafe schemes and SSRF targets
 * (loopback, link-local cloud metadata, and RFC1918 private networks).
 */

export function validateScorecardInput(input: {
  recommendation: string;
  technicalScore: number;
  communicationScore: number;
  roleFitScore: number;
}): { ok: true } | { ok: false; error: string } {
  const validRecs = ['Strong Yes', 'Yes', 'No', 'Strong No'];
  if (!validRecs.includes(input.recommendation)) {
    return { ok: false, error: 'Invalid recommendation value.' };
  }
  const scores = [input.technicalScore, input.communicationScore, input.roleFitScore];
  if (scores.some(s => !Number.isInteger(s) || s < 1 || s > 5)) {
    return { ok: false, error: 'All scorecard ratings must be whole numbers between 1 and 5.' };
  }
  return { ok: true };
}

export function validateOfferTransition(
  fromStatus: 'Draft' | 'Pending Approval' | 'Approved' | 'Sent' | 'Accepted' | 'Declined' | 'Withdrawn',
  toStatus: 'Draft' | 'Pending Approval' | 'Approved' | 'Sent' | 'Accepted' | 'Declined' | 'Withdrawn'
): { ok: true } | { ok: false; reason: string } {
  if (fromStatus === toStatus) {
    return { ok: false, reason: 'Offer is already in this status.' };
  }
  const allowed: Record<typeof fromStatus, Array<typeof toStatus>> = {
    Draft: ['Pending Approval', 'Approved', 'Withdrawn'],
    'Pending Approval': ['Approved', 'Withdrawn'],
    Approved: ['Sent', 'Withdrawn'],
    Sent: ['Accepted', 'Declined', 'Withdrawn'],
    Accepted: [],
    Declined: [],
    Withdrawn: [],
  };
  if (!allowed[fromStatus].includes(toStatus)) {
    return {
      ok: false,
      reason: `Cannot transition offer from ${fromStatus} to ${toStatus}.`,
    };
  }
  return { ok: true };
}

