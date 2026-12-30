import type { AppUser, WorkspaceRole } from '../types';

export type LetterCategory =
  | 'Experience & Relieving'
  | 'Employment Verification'
  | 'Compensation & Increment'
  | 'Promotion & Appreciation'
  | 'Offer & Appointment';

export type CertificateStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Changes Requested'
  | 'Rejected'
  | 'Issued';

export interface EmployeeMasterRecord {
  userId: string;
  employeeId: string;
  name: string;
  email: string;
  designation: string;
  department: string;
  businessUnit: string;
  team: string;
  location: string;
  joiningDate: string;
  relievingDate: string;
  reportingManager: string;
  employmentStatus: string;
  // Sensitive fields — strictly gated by role & category
  employeeAddress: string;
  annualCtc: string;
  taxIdMasked: string;
  bankAccountLast4: string;
  exitReason: string;
}

export interface PlaceholderDefinition {
  key: string;
  label: string;
  group: 'Employee Master' | 'Letter Context' | 'Signatory' | 'Productivity' | 'Sensitive HR';
  sensitive?: boolean;
  applicableCategories?: LetterCategory[];
  description: string;
}

export interface LetterTemplate {
  id: string;
  code: string;
  name: string;
  category: LetterCategory;
  defaultSubject: string;
  body: string;
  updatedAt: string;
  updatedBy: string;
  isSystem?: boolean;
}

export interface ProductivityPillarScore {
  id: string;
  label: string;
  weightPct: number;
  score: number; // 0..100
}

export interface ProductivityEvaluation {
  id: string;
  userId: string;
  employeeName: string;
  cycle: string;
  evaluator: string;
  evaluatedAt: string;
  pillars: ProductivityPillarScore[];
  totalScore: number;
  band: 'Outstanding' | 'Exceeds Expectations' | 'Meets Expectations' | 'Needs Improvement' | 'Action Required';
  notes: string;
}

export interface EmployeeMasterOverride {
  employeeId?: string;
  designation?: string;
  department?: string;
  location?: string;
  joiningDate?: string;
  relievingDate?: string;
  reportingManager?: string;
  employmentStatus?: string;
  employeeAddress?: string;
  annualCtc?: string;
  taxIdMasked?: string;
  bankAccountLast4?: string;
  exitReason?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface LetterheadConfig {
  accentColor: string;
  fontStyle: 'sans' | 'serif';
  tagline: string;
  footerAddress: string;
  showSeal: boolean;
  signatureDataUrl?: string;
  signatureMode: 'none' | 'typed' | 'drawn';
}

export const DEFAULT_LETTERHEAD_CONFIG: LetterheadConfig = {
  accentColor: '#167C78',
  fontStyle: 'sans',
  tagline: 'Official Corporate Correspondence',
  footerAddress: 'Registered Office · Enterprise Operations Center',
  showSeal: true,
  signatureDataUrl: undefined,
  signatureMode: 'typed',
};

export interface ApprovalTimelineEntry {
  id: string;
  action: string;
  actor: string;
  timestamp: string;
  note?: string;
  status: CertificateStatus;
}

export interface GeneratedLetter {
  id: string;
  referenceNo: string;
  templateId: string;
  templateName: string;
  category: LetterCategory;
  employeeUserId: string;
  employeeId: string;
  employeeName: string;
  designation: string;
  department: string;
  subject: string;
  letterDate: string;
  relievingDate: string;
  signatoryName: string;
  signatoryDesignation: string;
  renderedBody: string;
  status: CertificateStatus;
  verificationCode: string;
  productivityScore?: number;
  performanceBand?: string;
  linkedApprovalId?: string;
  createdBy: string;
  createdAt: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNote?: string;
  issuedAt?: string;
  signatureDataUrl?: string;
  signatureMode?: 'none' | 'typed' | 'drawn';
  letterhead?: Partial<LetterheadConfig>;
  timeline?: ApprovalTimelineEntry[];
  revision?: number;
}

export const LETTER_CATEGORIES: LetterCategory[] = [
  'Experience & Relieving',
  'Employment Verification',
  'Compensation & Increment',
  'Promotion & Appreciation',
  'Offer & Appointment',
];

export const PLACEHOLDER_CATALOG: PlaceholderDefinition[] = [
  { key: 'letter_date', label: 'Letter Date', group: 'Letter Context', description: 'Issue or draft date of the letter' },
  { key: 'letter_subject', label: 'Letter Subject', group: 'Letter Context', description: 'Official subject line' },
  { key: 'reference_no', label: 'Reference No', group: 'Letter Context', description: 'Unique certificate reference code' },
  { key: 'relieving_date', label: 'Relieving Date', group: 'Letter Context', description: 'Last working date if applicable' },
  { key: 'organization_name', label: 'Organization Name', group: 'Letter Context', description: 'Legal entity name from org profile' },

  { key: 'employee_name', label: 'Employee Name', group: 'Employee Master', description: 'Full legal name from master' },
  { key: 'employee_id', label: 'Employee ID', group: 'Employee Master', description: 'Internal HR staff ID' },
  { key: 'designation', label: 'Designation', group: 'Employee Master', description: 'Current job title' },
  { key: 'department', label: 'Department', group: 'Employee Master', description: 'Assigned department' },
  { key: 'joining_date', label: 'Date of Joining', group: 'Employee Master', description: 'Start date in employee master' },
  { key: 'reporting_manager', label: 'Reporting Manager', group: 'Employee Master', description: 'Direct manager name' },
  { key: 'employment_status', label: 'Employment Status', group: 'Employee Master', description: 'Active / Suspended / Notice / etc.' },
  { key: 'work_location', label: 'Work Location', group: 'Employee Master', description: 'Primary office or hub' },

  { key: 'signatory_name', label: 'Signatory Name', group: 'Signatory', description: 'Authorized signing officer' },
  { key: 'signatory_designation', label: 'Signatory Title', group: 'Signatory', description: 'Designation of signatory' },

  { key: 'productivity_score', label: 'Productivity Score', group: 'Productivity', description: 'Latest weighted evaluation score (0–100)' },
  { key: 'performance_band', label: 'Performance Band', group: 'Productivity', description: 'Derived rating tier from score' },
  { key: 'review_cycle', label: 'Review Cycle', group: 'Productivity', description: 'Evaluation period label' },

  {
    key: 'employee_address',
    label: 'Residential Address',
    group: 'Sensitive HR',
    sensitive: true,
    applicableCategories: ['Experience & Relieving', 'Offer & Appointment', 'Compensation & Increment', 'Employment Verification'],
    description: 'Home mailing address (authorized HR roles only)',
  },
  {
    key: 'annual_ctc',
    label: 'Annual Compensation',
    group: 'Sensitive HR',
    sensitive: true,
    applicableCategories: ['Compensation & Increment', 'Offer & Appointment', 'Employment Verification'],
    description: 'Confidential compensation package',
  },
  {
    key: 'tax_id_masked',
    label: 'Tax ID (Masked)',
    group: 'Sensitive HR',
    sensitive: true,
    applicableCategories: ['Compensation & Increment', 'Employment Verification'],
    description: 'Masked tax identification number',
  },
  {
    key: 'bank_account_last4',
    label: 'Bank Last 4',
    group: 'Sensitive HR',
    sensitive: true,
    applicableCategories: ['Compensation & Increment'],
    description: 'Payroll account trailing digits',
  },
  {
    key: 'exit_reason',
    label: 'Separation Reason',
    group: 'Sensitive HR',
    sensitive: true,
    applicableCategories: ['Experience & Relieving'],
    description: 'Confidential exit classification',
  },
];

export const DEFAULT_PILLARS: ProductivityPillarScore[] = [
  { id: 'delivery', label: 'Task Delivery & SLA', weightPct: 30, score: 86 },
  { id: 'quality', label: 'Quality & Review Accuracy', weightPct: 25, score: 88 },
  { id: 'attendance', label: 'Attendance & Reliability', weightPct: 15, score: 92 },
  { id: 'collaboration', label: 'Collaboration & Peer Feedback', weightPct: 15, score: 84 },
  { id: 'goals', label: 'OKR / Goal Attainment', weightPct: 15, score: 80 },
];

export const DEFAULT_TEMPLATES: LetterTemplate[] = [
  {
    id: 'tpl-exp-relieving',
    code: 'LET-EXP-01',
    name: 'Experience & Relieving Certificate',
    category: 'Experience & Relieving',
    defaultSubject: 'Experience & Relieving Certificate',
    updatedAt: 'Dec 29, 2026',
    updatedBy: 'HR Governance',
    isSystem: true,
    body: `Date: {{letter_date}}
Ref: {{reference_no}}

To,
{{employee_name}}
{{employee_address}}

Subject: {{letter_subject}}

This is to certify that {{employee_name}} (Employee ID: {{employee_id}}) was employed with {{organization_name}} as {{designation}} in the {{department}} department, reporting to {{reporting_manager}}.

Date of Joining: {{joining_date}}
Date of Relieving: {{relieving_date}}
Employment Status: {{employment_status}}
Work Location: {{work_location}}

During their tenure, {{employee_name}} maintained a recorded productivity score of {{productivity_score}}/100 ({{performance_band}}). We appreciate their contributions and wish them success in future endeavors.

Regards,

{{signatory_name}}
{{signatory_designation}}
{{organization_name}}`,
  },
  {
    id: 'tpl-emp-verify',
    code: 'LET-VER-01',
    name: 'Employment Verification Letter',
    category: 'Employment Verification',
    defaultSubject: 'Verification of Employment Status',
    updatedAt: 'Dec 29, 2026',
    updatedBy: 'HR Governance',
    isSystem: true,
    body: `Date: {{letter_date}}
Ref: {{reference_no}}

To Whom It May Concern,

Subject: {{letter_subject}}

This letter confirms that {{employee_name}} (Employee ID: {{employee_id}}) is employed with {{organization_name}} in the capacity of {{designation}} within the {{department}} department.

Date of Joining: {{joining_date}}
Reporting Manager: {{reporting_manager}}
Current Status: {{employment_status}}
Location: {{work_location}}

Annual Compensation (if authorized): {{annual_ctc}}
Tax Reference: {{tax_id_masked}}

This certificate is issued at the request of the employee for official verification purposes.

Regards,

{{signatory_name}}
{{signatory_designation}}
{{organization_name}}`,
  },
  {
    id: 'tpl-prod-appreciation',
    code: 'LET-APP-01',
    name: 'Promotion & Productivity Appreciation',
    category: 'Promotion & Appreciation',
    defaultSubject: 'Commendation for Outstanding Performance',
    updatedAt: 'Dec 29, 2026',
    updatedBy: 'HR Governance',
    isSystem: true,
    body: `Date: {{letter_date}}
Ref: {{reference_no}}

To,
{{employee_name}}
{{designation}}, {{department}}
Employee ID: {{employee_id}}

Subject: {{letter_subject}}

Dear {{employee_name}},

We are pleased to formally recognize your performance during the {{review_cycle}} evaluation cycle at {{organization_name}}.

Based on weighted productivity scoring across delivery, quality, reliability, collaboration, and goal attainment, you achieved a score of {{productivity_score}} / 100 — rated "{{performance_band}}".

Your leadership under {{reporting_manager}} continues to set a strong standard for the {{department}} department.

Regards,

{{signatory_name}}
{{signatory_designation}}
{{organization_name}}`,
  },
  {
    id: 'tpl-comp-increment',
    code: 'LET-INC-01',
    name: 'Compensation Revision Letter',
    category: 'Compensation & Increment',
    defaultSubject: 'Annual Compensation Revision Notice',
    updatedAt: 'Dec 29, 2026',
    updatedBy: 'HR Governance',
    isSystem: true,
    body: `Date: {{letter_date}}
Ref: {{reference_no}}

To,
{{employee_name}}
{{employee_address}}

Subject: {{letter_subject}}

Dear {{employee_name}},

Following the {{review_cycle}} performance review (Score: {{productivity_score}}/100 · {{performance_band}}), {{organization_name}} is pleased to confirm your revised compensation package effective {{letter_date}}.

Employee ID: {{employee_id}}
Designation: {{designation}}
Department: {{department}}
Revised Annual CTC: {{annual_ctc}}
Payroll Account: {{bank_account_last4}}

Please treat this document as strictly confidential.

Regards,

{{signatory_name}}
{{signatory_designation}}
{{organization_name}}`,
  },
];

// Deterministic realistic HR master details derived from directory AppUser records
const MASTER_JOIN_DATES = [
  '2022-03-14',
  '2021-08-02',
  '2023-01-19',
  '2020-11-09',
  '2024-02-05',
  '2022-09-26',
  '2021-05-17',
  '2023-07-10',
];

const MASTER_ADDRESSES = [
  '412 Mercer St, Suite 8B, New York, NY 10012',
  '28 Bishopsgate, Canary Wharf, London EC2N 4BQ',
  '19 Marina Boulevard, #14-02, Singapore 018981',
  '745 Mission St, Apt 1104, San Francisco, CA 94103',
  '62 Friedrichstraße, 10117 Berlin, Germany',
  '118 King St W, Toronto, ON M5H 1J9',
];

const MASTER_CTCS = ['$142,000', '$168,500', '$118,000', '$194,000', '$129,500', '$156,000'];

export function buildEmployeeMaster(
  users: AppUser[],
  overrides: Record<string, EmployeeMasterOverride> = {}
): EmployeeMasterRecord[] {
  return users.map((u, idx) => {
    const empNum = 1041 + idx * 7;
    const statusMap: Record<AppUser['status'], string> = {
      Active: 'Active (Full-Time)',
      Invited: 'Onboarding',
      Suspended: 'On Hold / Suspended',
      Deactivated: 'Separated / Inactive',
    };
    const ov = overrides[u.id] || {};
    return {
      userId: u.id,
      employeeId: ov.employeeId?.trim() || `EMP-${empNum}`,
      name: u.name,
      email: u.email,
      designation: ov.designation?.trim() || u.title,
      department: ov.department?.trim() || u.department,
      businessUnit: u.businessUnit,
      team: u.team,
      location: ov.location?.trim() || u.location,
      joiningDate: ov.joiningDate ?? MASTER_JOIN_DATES[idx % MASTER_JOIN_DATES.length],
      relievingDate: ov.relievingDate ?? (u.status === 'Deactivated' ? '2026-12-20' : ''),
      reportingManager: ov.reportingManager?.trim() || u.reportsTo || 'Elena Vance',
      employmentStatus: ov.employmentStatus?.trim() || statusMap[u.status] || u.status,
      employeeAddress: ov.employeeAddress ?? MASTER_ADDRESSES[idx % MASTER_ADDRESSES.length],
      annualCtc: ov.annualCtc ?? MASTER_CTCS[idx % MASTER_CTCS.length],
      taxIdMasked: ov.taxIdMasked ?? `•••-••-${String(4100 + idx * 137).slice(-4)}`,
      bankAccountLast4: ov.bankAccountLast4 ?? `•••• ${String(7821 + idx * 93).slice(-4)}`,
      exitReason: ov.exitReason ?? (u.status === 'Deactivated' ? 'Voluntary Resignation (Good Standing)' : 'N/A — Active Employee'),
    };
  });
}

export function canAccessSensitiveHrFields(role: WorkspaceRole, isPlatformAdmin: boolean): boolean {
  return isPlatformAdmin || role === 'owner' || role === 'admin' || role === 'hr_admin';
}

export function canApproveCertificates(role: WorkspaceRole, isPlatformAdmin: boolean): boolean {
  return isPlatformAdmin || role === 'owner' || role === 'admin' || role === 'hr_admin' || role === 'hiring_manager';
}

export function isSensitiveFieldApplicable(key: string, category: LetterCategory): boolean {
  const def = PLACEHOLDER_CATALOG.find(p => p.key === key);
  if (!def?.sensitive) return true;
  if (!def.applicableCategories) return true;
  return def.applicableCategories.includes(category);
}

export function calculateWeightedProductivity(pillars: ProductivityPillarScore[]): {
  totalScore: number;
  band: ProductivityEvaluation['band'];
} {
  const totalWeight = pillars.reduce((sum, p) => sum + Math.max(0, p.weightPct), 0) || 1;
  const weighted = pillars.reduce((sum, p) => sum + Math.max(0, Math.min(100, p.score)) * Math.max(0, p.weightPct), 0);
  const totalScore = Math.round((weighted / totalWeight) * 10) / 10;

  let band: ProductivityEvaluation['band'] = 'Action Required';
  if (totalScore >= 90) band = 'Outstanding';
  else if (totalScore >= 80) band = 'Exceeds Expectations';
  else if (totalScore >= 70) band = 'Meets Expectations';
  else if (totalScore >= 55) band = 'Needs Improvement';

  return { totalScore, band };
}

export function computeVerificationCode(referenceNo: string, employeeId: string, letterDate: string): string {
  const seed = `${referenceNo}|${employeeId}|${letterDate}|ADMCON`;
  let hash = 5381;
  for (let i = 0; i < seed.length; i++) {
    hash = ((hash << 5) + hash + seed.charCodeAt(i)) >>> 0;
  }
  return `VRF-${hash.toString(16).toUpperCase().padStart(8, '0')}`;
}

export function extractTemplatePlaceholders(body: string): string[] {
  const matches = body.match(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g) || [];
  const keys = new Set<string>();
  matches.forEach(m => {
    const clean = m.replace(/\{\{|\}\}/g, '').trim();
    if (clean) keys.add(clean);
  });
  return Array.from(keys);
}

export function mergeLetterTemplate(params: {
  templateBody: string;
  category: LetterCategory;
  employee: EmployeeMasterRecord;
  organizationName: string;
  letterDate: string;
  relievingDate: string;
  letterSubject: string;
  referenceNo: string;
  signatoryName: string;
  signatoryDesignation: string;
  evaluation?: ProductivityEvaluation | null;
  role: WorkspaceRole;
  isPlatformAdmin: boolean;
}): {
  mergedText: string;
  resolvedKeys: string[];
  restrictedKeys: string[];
  notApplicableKeys: string[];
  unresolvedKeys: string[];
  values: Record<string, string>;
} {
  const {
    templateBody,
    category,
    employee,
    organizationName,
    letterDate,
    relievingDate,
    letterSubject,
    referenceNo,
    signatoryName,
    signatoryDesignation,
    evaluation,
    role,
    isPlatformAdmin,
  } = params;

  const canSeeSensitive = canAccessSensitiveHrFields(role, isPlatformAdmin);

  const rawValues: Record<string, string> = {
    letter_date: letterDate,
    letter_subject: letterSubject,
    reference_no: referenceNo,
    relieving_date: relievingDate || 'Present / Not Specified',
    organization_name: organizationName,
    employee_name: employee.name,
    employee_id: employee.employeeId,
    designation: employee.designation,
    department: employee.department,
    joining_date: employee.joiningDate,
    reporting_manager: employee.reportingManager,
    employment_status: employee.employmentStatus,
    work_location: employee.location,
    signatory_name: signatoryName,
    signatory_designation: signatoryDesignation,
    productivity_score: evaluation ? String(evaluation.totalScore) : 'Pending Evaluation',
    performance_band: evaluation ? evaluation.band : 'Not Evaluated',
    review_cycle: evaluation ? evaluation.cycle : 'FY2026 Q4',
    employee_address: employee.employeeAddress,
    annual_ctc: employee.annualCtc,
    tax_id_masked: employee.taxIdMasked,
    bank_account_last4: employee.bankAccountLast4,
    exit_reason: employee.exitReason,
  };

  const values: Record<string, string> = { ...rawValues };
  const resolvedKeys: string[] = [];
  const restrictedKeys: string[] = [];
  const notApplicableKeys: string[] = [];
  const unresolvedKeys: string[] = [];

  const tokens = extractTemplatePlaceholders(templateBody);
  tokens.forEach(key => {
    const def = PLACEHOLDER_CATALOG.find(p => p.key === key);
    if (!(key in rawValues)) {
      unresolvedKeys.push(key);
      return;
    }
    if (def?.sensitive) {
      if (!isSensitiveFieldApplicable(key, category)) {
        values[key] = `[Not applicable for ${category}]`;
        notApplicableKeys.push(key);
        return;
      }
      if (!canSeeSensitive) {
        values[key] = '[Restricted — Authorized HR Only]';
        restrictedKeys.push(key);
        return;
      }
    }
    resolvedKeys.push(key);
  });

  const mergedText = templateBody.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    if (key in values) return values[key];
    return match;
  });

  return { mergedText, resolvedKeys, restrictedKeys, notApplicableKeys, unresolvedKeys, values };
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeAccentColor(color?: string): string {
  if (!color) return DEFAULT_LETTERHEAD_CONFIG.accentColor;
  return /^#[0-9a-fA-F]{6}$/.test(color.trim()) ? color.trim() : DEFAULT_LETTERHEAD_CONFIG.accentColor;
}

function isSafePngDataUrl(url?: string): boolean {
  if (!url) return false;
  return /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(url.trim());
}

export function computeDepartmentAverages(
  employees: EmployeeMasterRecord[],
  evaluations: ProductivityEvaluation[]
): Record<string, { avg: number; count: number }> {
  const buckets: Record<string, { sum: number; count: number }> = {};
  employees.forEach(emp => {
    const latest = evaluations.find(e => e.userId === emp.userId);
    if (!latest) return;
    if (!buckets[emp.department]) buckets[emp.department] = { sum: 0, count: 0 };
    buckets[emp.department].sum += latest.totalScore;
    buckets[emp.department].count += 1;
  });
  const result: Record<string, { avg: number; count: number }> = {};
  Object.entries(buckets).forEach(([dept, b]) => {
    result[dept] = { avg: Math.round((b.sum / b.count) * 10) / 10, count: b.count };
  });
  return result;
}

export function buildPrintableLetterHtml(letter: {
  organizationName: string;
  referenceNo: string;
  subject: string;
  category: string;
  status: CertificateStatus;
  renderedBody: string;
  verificationCode: string;
  letterDate: string;
  signatoryName: string;
  signatoryDesignation: string;
  signatureDataUrl?: string;
  signatureMode?: 'none' | 'typed' | 'drawn';
  letterhead?: Partial<LetterheadConfig>;
}): string {
  const accent = sanitizeAccentColor(letter.letterhead?.accentColor);
  const fontFamily =
    letter.letterhead?.fontStyle === 'serif'
      ? "Georgia, 'Times New Roman', serif"
      : "'Segoe UI', Arial, sans-serif";
  const tagline = letter.letterhead?.tagline?.trim() || `${letter.category} · Official Letterhead`;
  const footerAddress = letter.letterhead?.footerAddress?.trim() || DEFAULT_LETTERHEAD_CONFIG.footerAddress;
  const showSeal = (letter.letterhead?.showSeal ?? true) && (letter.status === 'Issued' || letter.status === 'Approved');
  const sigMode = letter.signatureMode ?? letter.letterhead?.signatureMode ?? 'typed';
  const safeSig = sigMode === 'drawn' && isSafePngDataUrl(letter.signatureDataUrl) ? letter.signatureDataUrl : undefined;

  const showWatermark = letter.status !== 'Issued';
  const watermarkText =
    letter.status === 'Issued'
      ? ''
      : letter.status === 'Approved'
      ? 'APPROVED'
      : letter.status === 'Pending Approval'
      ? 'PENDING APPROVAL'
      : letter.status.toUpperCase();

  const bodyHtml = escapeHtml(letter.renderedBody).replace(/\n/g, '<br/>');

  const sigBlockHtml =
    sigMode === 'none'
      ? ''
      : `<div class="sig-row">
          <div class="sig-box">
            ${
              safeSig
                ? `<img src="${safeSig}" alt="Authorized signature" class="sig-img" />`
                : `<div class="sig-typed">${escapeHtml(letter.signatoryName)}</div>`
            }
            <div class="sig-line"></div>
            <div class="sig-name">${escapeHtml(letter.signatoryName)}</div>
            <div class="sig-title">${escapeHtml(letter.signatoryDesignation)}</div>
          </div>
          ${
            showSeal
              ? `<div class="seal" style="border-color:${accent};color:${accent};">
                   <div class="seal-inner" style="border-color:${accent};">
                     <div class="seal-top">${escapeHtml(letter.status === 'Issued' ? 'VERIFIED' : 'APPROVED')}</div>
                     <div class="seal-org">${escapeHtml(letter.organizationName.slice(0, 18).toUpperCase())}</div>
                     <div class="seal-code">${escapeHtml(letter.verificationCode.slice(-6))}</div>
                   </div>
                 </div>`
              : ''
          }
        </div>`;

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(letter.referenceNo)} - ${escapeHtml(letter.subject)}</title>
  <style>
    body { font-family: ${fontFamily}; margin: 0; padding: 36px; background: #f3f5f4; color: #172C35; }
    .sheet { max-width: 794px; margin: 0 auto; background: #ffffff; padding: 52px 58px 44px; border: 1px solid #dce6e2; border-top: 6px solid ${accent}; position: relative; overflow: hidden; box-sizing: border-box; }
    .watermark { position: absolute; top: 44%; left: 50%; transform: translate(-50%, -50%) rotate(-32deg); font-size: 62px; font-weight: 700; color: rgba(23, 44, 53, 0.055); letter-spacing: 0.14em; pointer-events: none; white-space: nowrap; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid ${accent}; padding-bottom: 18px; margin-bottom: 26px; }
    .brand { font-size: 21px; font-weight: 700; color: #172C35; letter-spacing: -0.02em; }
    .brand-sub { font-size: 12px; color: #5F706D; margin-top: 4px; }
    .meta { text-align: right; font-size: 11.5px; color: #5F706D; font-family: ui-monospace, monospace; line-height: 1.55; }
    .content { font-size: 14px; line-height: 1.72; color: #172C35; min-height: 360px; position: relative; z-index: 1; }
    .sig-row { margin-top: 32px; display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; position: relative; z-index: 1; }
    .sig-box { min-width: 220px; }
    .sig-img { max-height: 54px; max-width: 210px; object-fit: contain; display: block; margin-bottom: 4px; }
    .sig-typed { font-family: Georgia, 'Times New Roman', serif; font-style: italic; font-size: 24px; color: #172C35; margin-bottom: 2px; }
    .sig-line { border-top: 1px solid #9ab0aa; margin-bottom: 6px; width: 220px; }
    .sig-name { font-size: 13px; font-weight: 600; color: #172C35; }
    .sig-title { font-size: 11.5px; color: #5F706D; }
    .seal { width: 92px; height: 92px; border-radius: 50%; border: 2px solid ${accent}; display: flex; align-items: center; justify-content: center; transform: rotate(-10deg); opacity: 0.85; }
    .seal-inner { width: 78px; height: 78px; border-radius: 50%; border: 1px dashed ${accent}; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: 4px; box-sizing: border-box; }
    .seal-top { font-size: 9px; font-weight: 700; letter-spacing: 0.12em; }
    .seal-org { font-size: 7px; font-weight: 600; margin-top: 2px; line-height: 1.15; }
    .seal-code { font-size: 8px; font-family: ui-monospace, monospace; margin-top: 2px; }
    .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #dce6e2; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; font-size: 10.5px; color: #5F706D; font-family: ui-monospace, monospace; }
    .footer-addr { width: 100%; font-family: ${fontFamily}; font-size: 10.5px; color: #7a8d89; margin-top: 2px; }
    @media print { body { background: #fff; padding: 0; } .sheet { border: none; border-top: 6px solid ${accent}; padding: 36px 40px; } }
  </style>
</head>
<body>
  <div class="sheet">
    ${showWatermark ? `<div class="watermark">${escapeHtml(watermarkText)}</div>` : ''}
    <div class="header">
      <div>
        <div class="brand">${escapeHtml(letter.organizationName)}</div>
        <div class="brand-sub">${escapeHtml(tagline)}</div>
      </div>
      <div class="meta">
        <div>Ref: ${escapeHtml(letter.referenceNo)}</div>
        <div>Date: ${escapeHtml(letter.letterDate)}</div>
        <div>Status: ${escapeHtml(letter.status)}</div>
      </div>
    </div>
    <div class="content">${bodyHtml}</div>
    ${sigBlockHtml}
    <div class="footer">
      <span>Verification: ${escapeHtml(letter.verificationCode)}</span>
      <span>Authorized by ${escapeHtml(letter.signatoryName)} (${escapeHtml(letter.signatoryDesignation)})</span>
      <div class="footer-addr">${escapeHtml(footerAddress)}</div>
    </div>
  </div>
</body>
</html>`;
}

export function seedEvaluationsFromEmployees(employees: EmployeeMasterRecord[]): ProductivityEvaluation[] {
  const sampleScores = [
    [94, 92, 96, 90, 91],
    [88, 86, 92, 85, 84],
    [79, 82, 88, 76, 74],
    [91, 89, 95, 88, 90],
  ];
  return employees.slice(0, 6).map((emp, idx) => {
    const scores = sampleScores[idx % sampleScores.length];
    const pillars = DEFAULT_PILLARS.map((p, pIdx) => ({ ...p, score: scores[pIdx] }));
    const { totalScore, band } = calculateWeightedProductivity(pillars);
    return {
      id: `eval-seed-${emp.userId}`,
      userId: emp.userId,
      employeeName: emp.name,
      cycle: 'Q4 2026',
      evaluator: emp.reportingManager,
      evaluatedAt: 'Dec 22, 2026',
      pillars,
      totalScore,
      band,
      notes: 'Evaluated against departmental SLA, peer review feedback, and quarterly OKR targets.',
    };
  });
}
