import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  FileSignature,
  Download,
  Printer,
  Send,
  CheckCircle2,
  XCircle,
  Lock,
  Plus,
  Copy,
  Trash2,
  Search,
  Award,
  FolderPlus,
  AlertTriangle,
  Eye,
  RotateCcw,
  Pencil,
  Users,
  ShieldCheck,
  Palette,
  SlidersHorizontal,
  Clock,
  Check,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ReferenceLine,
} from 'recharts';
import { useApp, exportToCsv } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { AppDocument } from '../types';
import {
  LETTER_CATEGORIES,
  PLACEHOLDER_CATALOG,
  DEFAULT_PILLARS,
  DEFAULT_TEMPLATES,
  DEFAULT_LETTERHEAD_CONFIG,
  buildEmployeeMaster,
  buildPrintableLetterHtml,
  calculateWeightedProductivity,
  canAccessSensitiveHrFields,
  canApproveCertificates,
  computeDepartmentAverages,
  computeVerificationCode,
  extractTemplatePlaceholders,
  isSensitiveFieldApplicable,
  mergeLetterTemplate,
  seedEvaluationsFromEmployees,
  type ApprovalTimelineEntry,
  type CertificateStatus,
  type EmployeeMasterOverride,
  type GeneratedLetter,
  type LetterCategory,
  type LetterTemplate,
  type LetterheadConfig,
  type ProductivityEvaluation,
  type ProductivityPillarScore,
} from '../lib/lettersEngine';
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
  EmptyStateCard,
} from '../components/ui';
import { SignaturePad } from '../components/letters/SignaturePad';
import { LetterheadPreview } from '../components/letters/LetterheadPreview';
import { downloadTextFile, formatIsoDateNow, formatTimestampNow, generateId } from '../lib/utils';

type ExportFormat = 'pdf' | 'doc' | 'html' | 'txt';

const ACCENT_PRESETS = [
  { label: 'Teal', value: '#167C78' },
  { label: 'Slate Navy', value: '#172C35' },
  { label: 'Royal Blue', value: '#2563EB' },
  { label: 'Plum', value: '#6D28D9' },
];

function statusTone(status: CertificateStatus): 'success' | 'warning' | 'danger' | 'info' | 'primary' | 'neutral' {
  switch (status) {
    case 'Issued':
      return 'success';
    case 'Approved':
      return 'primary';
    case 'Pending Approval':
      return 'warning';
    case 'Changes Requested':
      return 'info';
    case 'Rejected':
      return 'danger';
    default:
      return 'neutral';
  }
}

function makeTimelineEntry(
  action: string,
  actor: string,
  status: CertificateStatus,
  note?: string
): ApprovalTimelineEntry {
  return {
    id: generateId('tl'),
    action,
    actor,
    timestamp: formatTimestampNow(),
    status,
    note: note?.trim() || undefined,
  };
}

export const LettersScreen: React.FC = () => {
  const { state, screen, navigate, updateState, currentWorkspaceRole, toast } = useApp();
  const { displayName, isPlatformAdmin } = useAuth();

  const storageKey = `admcon:${state.orgProfile.tenantId}:letters_v1`;

  const [employeeOverrides, setEmployeeOverrides] = useState<Record<string, EmployeeMasterOverride>>(() => {
    try {
      const raw = localStorage.getItem(`${storageKey}:emp_overrides`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, EmployeeMasterOverride>;
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return {};
  });

  const [letterhead, setLetterhead] = useState<LetterheadConfig>(() => {
    try {
      const raw = localStorage.getItem(`${storageKey}:letterhead`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LetterheadConfig>;
        return { ...DEFAULT_LETTERHEAD_CONFIG, ...parsed };
      }
    } catch {
      // ignore storage errors
    }
    return { ...DEFAULT_LETTERHEAD_CONFIG };
  });

  const employees = useMemo(
    () => buildEmployeeMaster(state.users, employeeOverrides),
    [state.users, employeeOverrides]
  );

  const [templates, setTemplates] = useState<LetterTemplate[]>(() => {
    try {
      const raw = localStorage.getItem(`${storageKey}:templates`);
      if (raw) {
        const parsed = JSON.parse(raw) as LetterTemplate[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_TEMPLATES;
  });

  const [evaluations, setEvaluations] = useState<ProductivityEvaluation[]>(() => {
    try {
      const raw = localStorage.getItem(`${storageKey}:evaluations`);
      if (raw) {
        const parsed = JSON.parse(raw) as ProductivityEvaluation[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return seedEvaluationsFromEmployees(employees);
  });

  const [letters, setLetters] = useState<GeneratedLetter[]>(() => {
    try {
      const raw = localStorage.getItem(`${storageKey}:letters`);
      if (raw) {
        const parsed = JSON.parse(raw) as GeneratedLetter[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    const emp0 = employees[0];
    const emp1 = employees[1];
    if (!emp0) return [];
    const starter: GeneratedLetter[] = [
      {
        id: 'let-seed-1',
        referenceNo: 'LET-2026-1001',
        templateId: DEFAULT_TEMPLATES[0].id,
        templateName: DEFAULT_TEMPLATES[0].name,
        category: 'Experience & Relieving',
        employeeUserId: emp0.userId,
        employeeId: emp0.employeeId,
        employeeName: emp0.name,
        designation: emp0.designation,
        department: emp0.department,
        subject: 'Experience & Relieving Certificate',
        letterDate: '2026-12-28',
        relievingDate: '2026-12-31',
        signatoryName: 'Elena Vance',
        signatoryDesignation: 'VP of People Operations',
        renderedBody: mergeLetterTemplate({
          templateBody: DEFAULT_TEMPLATES[0].body,
          category: 'Experience & Relieving',
          employee: emp0,
          organizationName: state.orgProfile.legalName,
          letterDate: '2026-12-28',
          relievingDate: '2026-12-31',
          letterSubject: 'Experience & Relieving Certificate',
          referenceNo: 'LET-2026-1001',
          signatoryName: 'Elena Vance',
          signatoryDesignation: 'VP of People Operations',
          evaluation: null,
          role: 'admin',
          isPlatformAdmin: true,
        }).mergedText,
        status: 'Pending Approval',
        verificationCode: computeVerificationCode('LET-2026-1001', emp0.employeeId, '2026-12-28'),
        createdBy: 'HR Governance',
        createdAt: '2026-12-28',
        revision: 1,
        signatureMode: 'typed',
        timeline: [
          {
            id: 'tl-seed-1',
            action: 'Draft created',
            actor: 'HR Governance',
            timestamp: 'Dec 28, 2026 · 09:40',
            status: 'Draft',
          },
          {
            id: 'tl-seed-2',
            action: 'Submitted for approval',
            actor: 'HR Governance',
            timestamp: 'Dec 28, 2026 · 09:42',
            status: 'Pending Approval',
            note: 'Standard offboarding clearance completed.',
          },
        ],
      },
    ];
    if (emp1) {
      starter.push({
        id: 'let-seed-2',
        referenceNo: 'LET-2026-1002',
        templateId: DEFAULT_TEMPLATES[2].id,
        templateName: DEFAULT_TEMPLATES[2].name,
        category: 'Promotion & Appreciation',
        employeeUserId: emp1.userId,
        employeeId: emp1.employeeId,
        employeeName: emp1.name,
        designation: emp1.designation,
        department: emp1.department,
        subject: 'Commendation for Outstanding Performance',
        letterDate: '2026-12-26',
        relievingDate: '',
        signatoryName: 'Elena Vance',
        signatoryDesignation: 'VP of People Operations',
        renderedBody: mergeLetterTemplate({
          templateBody: DEFAULT_TEMPLATES[2].body,
          category: 'Promotion & Appreciation',
          employee: emp1,
          organizationName: state.orgProfile.legalName,
          letterDate: '2026-12-26',
          relievingDate: '',
          letterSubject: 'Commendation for Outstanding Performance',
          referenceNo: 'LET-2026-1002',
          signatoryName: 'Elena Vance',
          signatoryDesignation: 'VP of People Operations',
          evaluation: null,
          role: 'admin',
          isPlatformAdmin: true,
        }).mergedText,
        status: 'Issued',
        verificationCode: computeVerificationCode('LET-2026-1002', emp1.employeeId, '2026-12-26'),
        createdBy: 'HR Governance',
        createdAt: '2026-12-26',
        reviewedBy: 'Elena Vance',
        reviewedAt: '2026-12-26',
        issuedAt: '2026-12-26',
        revision: 1,
        signatureMode: 'typed',
        timeline: [
          {
            id: 'tl-seed-3',
            action: 'Draft created',
            actor: 'HR Governance',
            timestamp: 'Dec 26, 2026 · 14:05',
            status: 'Draft',
          },
          {
            id: 'tl-seed-4',
            action: 'Approved & verified',
            actor: 'Elena Vance',
            timestamp: 'Dec 26, 2026 · 15:18',
            status: 'Approved',
          },
          {
            id: 'tl-seed-5',
            action: 'Issued official certificate',
            actor: 'Elena Vance',
            timestamp: 'Dec 26, 2026 · 15:20',
            status: 'Issued',
          },
        ],
      });
    }
    return starter;
  });

  useEffect(() => {
    try { localStorage.setItem(`${storageKey}:templates`, JSON.stringify(templates)); } catch { /* ignore */ }
  }, [templates, storageKey]);
  useEffect(() => {
    try { localStorage.setItem(`${storageKey}:evaluations`, JSON.stringify(evaluations)); } catch { /* ignore */ }
  }, [evaluations, storageKey]);
  useEffect(() => {
    try { localStorage.setItem(`${storageKey}:letters`, JSON.stringify(letters)); } catch { /* ignore */ }
  }, [letters, storageKey]);
  useEffect(() => {
    try { localStorage.setItem(`${storageKey}:emp_overrides`, JSON.stringify(employeeOverrides)); } catch { /* ignore */ }
  }, [employeeOverrides, storageKey]);
  useEffect(() => {
    try { localStorage.setItem(`${storageKey}:letterhead`, JSON.stringify(letterhead)); } catch { /* ignore */ }
  }, [letterhead, storageKey]);

  const canSeeSensitive = canAccessSensitiveHrFields(currentWorkspaceRole, isPlatformAdmin);
  const canApprove = canApproveCertificates(currentWorkspaceRole, isPlatformAdmin);

  // LET-01 Generator State
  const [selectedEmpId, setSelectedEmpId] = useState<string>(employees[0]?.userId || '');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(templates[0]?.id || DEFAULT_TEMPLATES[0].id);
  const [letterDate, setLetterDate] = useState<string>(() => formatIsoDateNow());
  const [relievingDate, setRelievingDate] = useState<string>('');
  const [letterSubject, setLetterSubject] = useState<string>(templates[0]?.defaultSubject || '');
  const [signatoryName, setSignatoryName] = useState<string>(displayName || 'Elena Vance');
  const [signatoryDesignation, setSignatoryDesignation] = useState<string>('VP of People Operations');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('pdf');
  const [customBodyOverride, setCustomBodyOverride] = useState<string | null>(null);
  const [editingPreviewBody, setEditingPreviewBody] = useState(false);
  const [contextTab, setContextTab] = useState<'context' | 'design'>('context');

  // Editable Employee Master Drawer
  const [empEditorOpen, setEmpEditorOpen] = useState(false);
  const [empDraft, setEmpDraft] = useState<EmployeeMasterOverride>({});

  // Batch Generation Modal
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchSelectedIds, setBatchSelectedIds] = useState<string[]>([]);
  const [batchTemplateId, setBatchTemplateId] = useState<string>(templates[0]?.id || DEFAULT_TEMPLATES[0].id);
  const [batchStatus, setBatchStatus] = useState<'Draft' | 'Pending Approval'>('Pending Approval');

  // LET-009 Template Studio State
  const [editingTplId, setEditingTplId] = useState<string>(templates[0]?.id || '');
  const [newTplOpen, setNewTplOpen] = useState(false);
  const [newTplName, setNewTplName] = useState('');
  const [newTplCategory, setNewTplCategory] = useState<LetterCategory>('Experience & Relieving');
  const tplTextareaRef = useRef<HTMLTextAreaElement>(null);

  // LET-03 Productivity Scoring State
  const [scoreEmpId, setScoreEmpId] = useState<string>(employees[0]?.userId || '');
  const [scoreCycle, setScoreCycle] = useState<string>('Q4 2026');
  const [scoreNotes, setScoreNotes] = useState<string>('');
  const [scorePillars, setScorePillars] = useState<ProductivityPillarScore[]>(() =>
    DEFAULT_PILLARS.map(p => ({ ...p }))
  );
  const [customizeWeights, setCustomizeWeights] = useState(false);
  const [newPillarLabel, setNewPillarLabel] = useState('');
  const [evalHistoryFilter, setEvalHistoryFilter] = useState('');

  // LET-04 Approvals Queue State
  const [approvalStatusFilter, setApprovalStatusFilter] = useState<'All' | CertificateStatus>('All');
  const [approvalSearch, setApprovalSearch] = useState('');
  const [inspectLetterId, setInspectLetterId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [editingInspectBody, setEditingInspectBody] = useState(false);
  const [inspectBodyDraft, setInspectBodyDraft] = useState('');
  const [deleteLetterId, setDeleteLetterId] = useState<string | null>(null);
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyOpen, setVerifyOpen] = useState(false);

  const selectedEmployee = useMemo(
    () => employees.find(e => e.userId === selectedEmpId) || employees[0] || null,
    [employees, selectedEmpId]
  );
  const selectedTemplate = useMemo(
    () => templates.find(t => t.id === selectedTemplateId) || templates[0] || DEFAULT_TEMPLATES[0],
    [templates, selectedTemplateId]
  );
  const editingTemplate = useMemo(
    () => templates.find(t => t.id === editingTplId) || templates[0] || DEFAULT_TEMPLATES[0],
    [templates, editingTplId]
  );
  const latestEmpEvaluation = useMemo(() => {
    if (!selectedEmployee) return null;
    return evaluations.find(ev => ev.userId === selectedEmployee.userId) || null;
  }, [evaluations, selectedEmployee]);

  const deptAverages = useMemo(
    () => computeDepartmentAverages(employees, evaluations),
    [employees, evaluations]
  );

  // When switching employees in Productivity Scoring, auto-load their latest scores
  useEffect(() => {
    const latest = evaluations.find(ev => ev.userId === scoreEmpId);
    if (latest) {
      setScorePillars(latest.pillars.map(p => ({ ...p })));
      setScoreNotes(latest.notes || '');
      setScoreCycle(latest.cycle || 'Q4 2026');
    } else {
      setScorePillars(DEFAULT_PILLARS.map(p => ({ ...p })));
      setScoreNotes('');
    }
    // Intentionally load only when the selected employee changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoreEmpId]);

  const draftReferenceNo = useMemo(() => {
    const maxSeq = letters.reduce((max, l) => {
      const m = l.referenceNo.match(/(\d+)$/);
      const num = m ? Number(m[1]) : 1000;
      return Math.max(max, num);
    }, 1000);
    return `LET-2026-${maxSeq + 1}`;
  }, [letters]);

  const draftVerificationCode = useMemo(
    () => computeVerificationCode(draftReferenceNo, selectedEmployee?.employeeId || 'EMP', letterDate),
    [draftReferenceNo, selectedEmployee, letterDate]
  );

  const mergedResult = useMemo(() => {
    if (!selectedEmployee) {
      return { mergedText: '', resolvedKeys: [], restrictedKeys: [], notApplicableKeys: [], unresolvedKeys: [], values: {} };
    }
    return mergeLetterTemplate({
      templateBody: selectedTemplate.body,
      category: selectedTemplate.category,
      employee: selectedEmployee,
      organizationName: state.orgProfile.legalName,
      letterDate,
      relievingDate: relievingDate || selectedEmployee.relievingDate,
      letterSubject: letterSubject || selectedTemplate.defaultSubject,
      referenceNo: draftReferenceNo,
      signatoryName,
      signatoryDesignation,
      evaluation: latestEmpEvaluation,
      role: currentWorkspaceRole,
      isPlatformAdmin,
    });
  }, [
    selectedTemplate,
    selectedEmployee,
    state.orgProfile.legalName,
    letterDate,
    relievingDate,
    letterSubject,
    draftReferenceNo,
    signatoryName,
    signatoryDesignation,
    latestEmpEvaluation,
    currentWorkspaceRole,
    isPlatformAdmin,
  ]);

  const effectiveDraftBody = customBodyOverride ?? mergedResult.mergedText;

  const inspectedLetter = useMemo(
    () => letters.find(l => l.id === inspectLetterId) || null,
    [letters, inspectLetterId]
  );

  const verifyMatch = useMemo(() => {
    const q = verifyCodeInput.trim().toUpperCase();
    if (!q) return null;
    return (
      letters.find(
        l => l.verificationCode.toUpperCase() === q || l.referenceNo.toUpperCase() === q
      ) || null
    );
  }, [verifyCodeInput, letters]);

  const pendingApprovalsCount = letters.filter(l => l.status === 'Pending Approval').length;

  const navItems = [
    { id: 'LET-01', label: 'Letter Generator', active: screen === 'LET-01', onClick: () => navigate('LET-01') },
    { id: 'LET-009', label: 'LET-009 Mapping', active: screen === 'LET-009', onClick: () => navigate('LET-009') },
    { id: 'LET-03', label: 'Productivity Scoring', active: screen === 'LET-03', onClick: () => navigate('LET-03') },
    {
      id: 'LET-04',
      label: `Approvals & Issued (${pendingApprovalsCount})`,
      active: screen === 'LET-04',
      onClick: () => navigate('LET-04'),
    },
  ];

  const logAudit = (title: string, meta: string, category: 'success' | 'info' | 'warning' | 'security' = 'info') => {
    updateState(prev => ({
      ...prev,
      activities: [
        { id: generateId('ev'), title, meta, category, actor: displayName, timestamp: formatTimestampNow() },
        ...prev.activities,
      ],
    }));
  };

  // Safe Print-to-PDF using hidden iframe (never uses window.open)
  const triggerPrintPdf = (html: string) => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      window.setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        window.setTimeout(() => iframe.remove(), 1200);
      }, 250);
    } else {
      iframe.remove();
    }
  };

  const handleExportLetter = (
    payload: {
      referenceNo: string;
      subject: string;
      category: LetterCategory;
      status: CertificateStatus;
      renderedBody: string;
      verificationCode: string;
      letterDate: string;
      signatoryName: string;
      signatoryDesignation: string;
      signatureDataUrl?: string;
      signatureMode?: 'none' | 'typed' | 'drawn';
      letterhead?: Partial<LetterheadConfig>;
    },
    format: ExportFormat
  ) => {
    const html = buildPrintableLetterHtml({
      organizationName: state.orgProfile.legalName,
      ...payload,
      signatureDataUrl: payload.signatureDataUrl ?? letterhead.signatureDataUrl,
      signatureMode: payload.signatureMode ?? letterhead.signatureMode,
      letterhead: payload.letterhead ?? letterhead,
    });
    const baseName = `${payload.referenceNo}_${payload.category.replace(/[^a-zA-Z0-9]+/g, '_')}`;
    if (format === 'pdf') {
      triggerPrintPdf(html);
      toast(`Prepared ${payload.referenceNo} for PDF / Print`, 'success');
    } else if (format === 'doc') {
      downloadTextFile(`${baseName}.doc`, html, 'application/msword;charset=utf-8');
      toast(`Downloaded ${baseName}.doc`, 'success');
    } else if (format === 'html') {
      downloadTextFile(`${baseName}.html`, html, 'text/html;charset=utf-8');
      toast(`Downloaded ${baseName}.html`, 'success');
    } else {
      downloadTextFile(`${baseName}.txt`, payload.renderedBody, 'text/plain;charset=utf-8');
      toast(`Downloaded ${baseName}.txt`, 'success');
    }
  };

  const saveLetterToDocumentWorkspace = (letter: GeneratedLetter) => {
    const docId = generateId('doc');
    const html = buildPrintableLetterHtml({
      organizationName: state.orgProfile.legalName,
      referenceNo: letter.referenceNo,
      subject: letter.subject,
      category: letter.category,
      status: letter.status,
      renderedBody: letter.renderedBody,
      verificationCode: letter.verificationCode,
      letterDate: letter.letterDate,
      signatoryName: letter.signatoryName,
      signatoryDesignation: letter.signatoryDesignation,
      signatureDataUrl: letter.signatureDataUrl ?? letterhead.signatureDataUrl,
      signatureMode: letter.signatureMode ?? letterhead.signatureMode,
      letterhead: letter.letterhead ?? letterhead,
    });
    const docRecord: AppDocument = {
      id: docId,
      name: `${letter.referenceNo}_${letter.employeeName.replace(/\s+/g, '_')}.html`,
      category: 'Contract',
      folder: 'Legal & Contracts',
      owner: displayName,
      size: `${Math.max(1, Math.round(new Blob([html]).size / 1024))} KB`,
      updatedAt: formatIsoDateNow(),
      classification: letter.category === 'Compensation & Increment' ? 'Restricted' : 'Confidential',
      version: `v${letter.revision || 1}.0`,
      description: `${letter.category} certificate (${letter.verificationCode}) — Status: ${letter.status}`,
      tags: ['certificate', letter.status.toLowerCase().replace(/\s+/g, '-')],
      sharedWith: ['Executive Admins', letter.employeeName],
    };
    updateState(prev => ({
      ...prev,
      documents: [docRecord, ...prev.documents],
    }));
    try {
      const storeKey = `admcon:${state.orgProfile.tenantId}:doc_contents_v2`;
      const existing = JSON.parse(localStorage.getItem(storeKey) || '{}');
      existing[docId] = {
        content: html,
        versions: [
          {
            version: docRecord.version,
            content: html,
            author: displayName,
            savedAt: formatTimestampNow(),
          },
        ],
      };
      localStorage.setItem(storeKey, JSON.stringify(existing));
    } catch {
      // ignore storage errors
    }
    logAudit(`Saved certificate ${letter.referenceNo} to Document Workspace`, `${letter.employeeName} · ${letter.status}`, 'success');
    toast(`Saved official letterhead to Document Workspace (${docRecord.name})`, 'success');
  };

  const openEmployeeEditor = () => {
    if (!selectedEmployee) return;
    setEmpDraft({
      employeeId: selectedEmployee.employeeId,
      designation: selectedEmployee.designation,
      department: selectedEmployee.department,
      location: selectedEmployee.location,
      joiningDate: selectedEmployee.joiningDate,
      relievingDate: selectedEmployee.relievingDate,
      reportingManager: selectedEmployee.reportingManager,
      employmentStatus: selectedEmployee.employmentStatus,
      employeeAddress: selectedEmployee.employeeAddress,
      annualCtc: selectedEmployee.annualCtc,
      taxIdMasked: selectedEmployee.taxIdMasked,
      bankAccountLast4: selectedEmployee.bankAccountLast4,
      exitReason: selectedEmployee.exitReason,
    });
    setEmpEditorOpen(true);
  };

  const handleSaveEmployeeMaster = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployee) return;
    const saved: EmployeeMasterOverride = {
      ...empDraft,
      updatedAt: formatIsoDateNow(),
      updatedBy: displayName,
    };
    if (!canSeeSensitive) {
      delete saved.employeeAddress;
      delete saved.annualCtc;
      delete saved.taxIdMasked;
      delete saved.bankAccountLast4;
      delete saved.exitReason;
    }
    setEmployeeOverrides(prev => ({
      ...prev,
      [selectedEmployee.userId]: { ...prev[selectedEmployee.userId], ...saved },
    }));
    logAudit(
      `Updated Employee Master record (${selectedEmployee.name})`,
      `${saved.employeeId || selectedEmployee.employeeId} · ${saved.department || selectedEmployee.department}`,
      'info'
    );
    setEmpEditorOpen(false);
    toast(`Employee master saved for ${selectedEmployee.name}`, 'success');
  };

  const handleSaveGeneratedLetter = (status: 'Draft' | 'Pending Approval') => {
    if (!selectedEmployee) return;
    const approvalId = status === 'Pending Approval' ? generateId('ap') : undefined;
    const timeline: ApprovalTimelineEntry[] = [
      makeTimelineEntry('Draft created', displayName, 'Draft', customBodyOverride ? 'Custom body edits applied' : undefined),
    ];
    if (status === 'Pending Approval') {
      timeline.push(makeTimelineEntry('Submitted for approval', displayName, 'Pending Approval'));
    }
    const created: GeneratedLetter = {
      id: generateId('let'),
      referenceNo: draftReferenceNo,
      templateId: selectedTemplate.id,
      templateName: selectedTemplate.name,
      category: selectedTemplate.category,
      employeeUserId: selectedEmployee.userId,
      employeeId: selectedEmployee.employeeId,
      employeeName: selectedEmployee.name,
      designation: selectedEmployee.designation,
      department: selectedEmployee.department,
      subject: letterSubject || selectedTemplate.defaultSubject,
      letterDate,
      relievingDate: relievingDate || selectedEmployee.relievingDate,
      signatoryName,
      signatoryDesignation,
      renderedBody: effectiveDraftBody,
      status,
      verificationCode: draftVerificationCode,
      productivityScore: latestEmpEvaluation?.totalScore,
      performanceBand: latestEmpEvaluation?.band,
      linkedApprovalId: approvalId,
      createdBy: displayName,
      createdAt: formatIsoDateNow(),
      signatureDataUrl: letterhead.signatureMode === 'drawn' ? letterhead.signatureDataUrl : undefined,
      signatureMode: letterhead.signatureMode,
      letterhead: {
        accentColor: letterhead.accentColor,
        fontStyle: letterhead.fontStyle,
        tagline: letterhead.tagline,
        footerAddress: letterhead.footerAddress,
        showSeal: letterhead.showSeal,
        signatureMode: letterhead.signatureMode,
      },
      timeline,
      revision: 1,
    };
    setLetters(prev => [created, ...prev]);

    if (status === 'Pending Approval' && approvalId) {
      updateState(prev => ({
        ...prev,
        approvals: [
          {
            id: approvalId,
            code: created.referenceNo,
            title: `${created.category}: ${created.employeeName}`,
            requester: displayName,
            department: created.department,
            slaRemaining: '2d remaining',
            status: 'Pending',
            date: formatIsoDateNow(),
          },
          ...prev.approvals,
        ],
      }));
    }
    logAudit(
      `Certificate ${created.referenceNo} created (${status})`,
      `${created.category} for ${created.employeeName}`,
      status === 'Pending Approval' ? 'info' : 'success'
    );
    toast(
      status === 'Pending Approval'
        ? `${created.referenceNo} submitted for certificate approval`
        : `${created.referenceNo} saved as draft`,
      'success'
    );
    setCustomBodyOverride(null);
    setEditingPreviewBody(false);
    navigate('LET-04');
    setInspectLetterId(created.id);
  };

  const handleBatchGenerate = () => {
    const tpl = templates.find(t => t.id === batchTemplateId) || templates[0];
    if (!tpl || batchSelectedIds.length === 0) {
      toast('Select at least one employee for batch generation.', 'warning');
      return;
    }
    const maxSeqStart = letters.reduce((max, l) => {
      const m = l.referenceNo.match(/(\d+)$/);
      return Math.max(max, m ? Number(m[1]) : 1000);
    }, 1000);

    const newLetters: GeneratedLetter[] = [];
    const newApprovals: typeof state.approvals = [];

    batchSelectedIds.forEach((uid, idx) => {
      const emp = employees.find(e => e.userId === uid);
      if (!emp) return;
      const refNo = `LET-2026-${maxSeqStart + idx + 1}`;
      const evalRec = evaluations.find(ev => ev.userId === emp.userId) || null;
      const merged = mergeLetterTemplate({
        templateBody: tpl.body,
        category: tpl.category,
        employee: emp,
        organizationName: state.orgProfile.legalName,
        letterDate,
        relievingDate: emp.relievingDate,
        letterSubject: tpl.defaultSubject,
        referenceNo: refNo,
        signatoryName,
        signatoryDesignation,
        evaluation: evalRec,
        role: currentWorkspaceRole,
        isPlatformAdmin,
      });
      const approvalId = batchStatus === 'Pending Approval' ? generateId('ap') : undefined;
      const timeline: ApprovalTimelineEntry[] = [
        makeTimelineEntry('Batch draft created', displayName, 'Draft'),
      ];
      if (batchStatus === 'Pending Approval') {
        timeline.push(makeTimelineEntry('Submitted for approval', displayName, 'Pending Approval'));
      }
      const created: GeneratedLetter = {
        id: generateId('let'),
        referenceNo: refNo,
        templateId: tpl.id,
        templateName: tpl.name,
        category: tpl.category,
        employeeUserId: emp.userId,
        employeeId: emp.employeeId,
        employeeName: emp.name,
        designation: emp.designation,
        department: emp.department,
        subject: tpl.defaultSubject,
        letterDate,
        relievingDate: emp.relievingDate,
        signatoryName,
        signatoryDesignation,
        renderedBody: merged.mergedText,
        status: batchStatus,
        verificationCode: computeVerificationCode(refNo, emp.employeeId, letterDate),
        productivityScore: evalRec?.totalScore,
        performanceBand: evalRec?.band,
        linkedApprovalId: approvalId,
        createdBy: displayName,
        createdAt: formatIsoDateNow(),
        signatureDataUrl: letterhead.signatureMode === 'drawn' ? letterhead.signatureDataUrl : undefined,
        signatureMode: letterhead.signatureMode,
        letterhead: {
          accentColor: letterhead.accentColor,
          fontStyle: letterhead.fontStyle,
          tagline: letterhead.tagline,
          footerAddress: letterhead.footerAddress,
          showSeal: letterhead.showSeal,
          signatureMode: letterhead.signatureMode,
        },
        timeline,
        revision: 1,
      };
      newLetters.push(created);
      if (approvalId) {
        newApprovals.push({
          id: approvalId,
          code: created.referenceNo,
          title: `${created.category}: ${created.employeeName}`,
          requester: displayName,
          department: created.department,
          slaRemaining: '2d remaining',
          status: 'Pending',
          date: formatIsoDateNow(),
        });
      }
    });

    setLetters(prev => [...newLetters, ...prev]);
    if (newApprovals.length > 0) {
      updateState(prev => ({
        ...prev,
        approvals: [...newApprovals, ...prev.approvals],
      }));
    }
    logAudit(
      `Batch generated ${newLetters.length} certificate(s)`,
      `${tpl.name} · Status: ${batchStatus}`,
      'success'
    );
    setBatchOpen(false);
    setBatchSelectedIds([]);
    toast(`Generated ${newLetters.length} certificate(s) as ${batchStatus}`, 'success');
    navigate('LET-04');
  };

  const handleReviewDecision = (letter: GeneratedLetter, nextStatus: CertificateStatus) => {
    if (
      nextStatus !== 'Pending Approval' &&
      !canApprove
    ) {
      toast('Only Owners, Admins, HR Admins, or Hiring Managers can approve or issue certificates.', 'warning');
      return;
    }
    const now = formatIsoDateNow();
    const entry = makeTimelineEntry(
      nextStatus === 'Pending Approval'
        ? 'Submitted for approval'
        : nextStatus === 'Approved'
        ? 'Approved certificate'
        : nextStatus === 'Issued'
        ? 'Issued final certificate'
        : nextStatus === 'Changes Requested'
        ? 'Requested revisions'
        : 'Rejected certificate',
      displayName,
      nextStatus,
      reviewNote
    );

    const shouldCreateApproval = nextStatus === 'Pending Approval' && !letter.linkedApprovalId;
    const newApprovalId = shouldCreateApproval ? generateId('ap') : letter.linkedApprovalId;

    setLetters(prev =>
      prev.map(l =>
        l.id === letter.id
          ? {
              ...l,
              status: nextStatus,
              linkedApprovalId: newApprovalId,
              reviewedBy: nextStatus === 'Issued' ? l.reviewedBy || displayName : displayName,
              reviewedAt: now,
              reviewNote: reviewNote.trim() || l.reviewNote,
              issuedAt: nextStatus === 'Issued' ? now : l.issuedAt,
              timeline: [...(l.timeline || []), entry],
            }
          : l
      )
    );
    if (shouldCreateApproval && newApprovalId) {
      updateState(prev => ({
        ...prev,
        approvals: [
          {
            id: newApprovalId,
            code: letter.referenceNo,
            title: `${letter.category}: ${letter.employeeName}`,
            requester: displayName,
            department: letter.department,
            slaRemaining: '2d remaining',
            status: 'Pending',
            date: now,
          },
          ...prev.approvals,
        ],
      }));
    } else if (letter.linkedApprovalId && (nextStatus === 'Approved' || nextStatus === 'Rejected')) {
      updateState(prev => ({
        ...prev,
        approvals: prev.approvals.map(a =>
          a.id === letter.linkedApprovalId
            ? {
                ...a,
                status: nextStatus === 'Approved' ? 'Approved' : 'Rejected',
                decisionNote: reviewNote.trim() || `${nextStatus} via Certificate Approvals`,
                decidedBy: displayName,
              }
            : a
        ),
      }));
    }
    logAudit(
      `Certificate ${letter.referenceNo} marked ${nextStatus}`,
      `${letter.employeeName} · Reviewed by ${displayName}`,
      nextStatus === 'Rejected' ? 'warning' : 'success'
    );
    setReviewNote('');
    toast(`${letter.referenceNo} updated to ${nextStatus}`, 'success');
  };

  const handleSaveInspectRevision = (letter: GeneratedLetter) => {
    const nextRev = (letter.revision || 1) + 1;
    setLetters(prev =>
      prev.map(l =>
        l.id === letter.id
          ? {
              ...l,
              renderedBody: inspectBodyDraft,
              revision: nextRev,
              timeline: [
                ...(l.timeline || []),
                makeTimelineEntry(`Saved revision v${nextRev}`, displayName, l.status),
              ],
            }
          : l
      )
    );
    setEditingInspectBody(false);
    logAudit(`Revised certificate ${letter.referenceNo} (v${nextRev})`, letter.employeeName, 'info');
    toast(`Saved revision v${nextRev} for ${letter.referenceNo}`, 'success');
  };

  const handleCloneLetter = (letter: GeneratedLetter) => {
    const refNo = draftReferenceNo;
    const cloned: GeneratedLetter = {
      ...letter,
      id: generateId('let'),
      referenceNo: refNo,
      status: 'Draft',
      linkedApprovalId: undefined,
      reviewedBy: undefined,
      reviewedAt: undefined,
      reviewNote: undefined,
      issuedAt: undefined,
      letterDate: formatIsoDateNow(),
      verificationCode: computeVerificationCode(refNo, letter.employeeId, formatIsoDateNow()),
      createdBy: displayName,
      createdAt: formatIsoDateNow(),
      revision: 1,
      timeline: [
        makeTimelineEntry(`Cloned from ${letter.referenceNo}`, displayName, 'Draft'),
      ],
    };
    setLetters(prev => [cloned, ...prev]);
    setInspectLetterId(cloned.id);
    toast(`Cloned as new draft ${cloned.referenceNo}`, 'success');
  };

  const handleInsertPlaceholder = (key: string) => {
    const token = `{{${key}}}`;
    const el = tplTextareaRef.current;
    const current = editingTemplate.body;
    if (!el) {
      setTemplates(prev => prev.map(t => (t.id === editingTemplate.id ? { ...t, body: `${current}\n${token}`, updatedAt: formatIsoDateNow(), updatedBy: displayName } : t)));
      return;
    }
    const start = el.selectionStart ?? current.length;
    const end = el.selectionEnd ?? current.length;
    const updated = `${current.slice(0, start)}${token}${current.slice(end)}`;
    setTemplates(prev => prev.map(t => (t.id === editingTemplate.id ? { ...t, body: updated, updatedAt: formatIsoDateNow(), updatedBy: displayName } : t)));
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    }, 10);
  };

  const handleCreateTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTplName.trim()) return;
    const created: LetterTemplate = {
      id: generateId('tpl'),
      code: `LET-CST-${templates.length + 1}`,
      name: newTplName.trim(),
      category: newTplCategory,
      defaultSubject: newTplName.trim(),
      updatedAt: formatIsoDateNow(),
      updatedBy: displayName,
      body: `Date: {{letter_date}}\n\nTo,\n{{employee_name}}\n{{employee_address}}\n\nSubject: {{letter_subject}}\n\nThis is to certify that {{employee_name}} (ID: {{employee_id}}) serves as {{designation}} in the {{department}} department since {{joining_date}}.\n\nRegards,\n\n{{signatory_name}}\n{{signatory_designation}}`,
    };
    setTemplates(prev => [created, ...prev]);
    setEditingTplId(created.id);
    setSelectedTemplateId(created.id);
    setNewTplName('');
    setNewTplOpen(false);
    toast(`Created template "${created.name}"`, 'success');
  };

  const handleNormalizeWeights = () => {
    const total = scorePillars.reduce((sum, p) => sum + Math.max(0, p.weightPct), 0);
    if (total === 0) return;
    const normalized = scorePillars.map((p, idx) => {
      if (idx === scorePillars.length - 1) return p;
      return { ...p, weightPct: Math.round((Math.max(0, p.weightPct) / total) * 100) };
    });
    const used = normalized.slice(0, -1).reduce((s, p) => s + p.weightPct, 0);
    normalized[normalized.length - 1] = {
      ...normalized[normalized.length - 1],
      weightPct: Math.max(0, 100 - used),
    };
    setScorePillars(normalized);
    toast('KPI pillar weights normalized to 100%', 'info');
  };

  const handleSaveEvaluation = () => {
    const emp = employees.find(e => e.userId === scoreEmpId);
    if (!emp) return;
    const { totalScore, band } = calculateWeightedProductivity(scorePillars);
    const evalRecord: ProductivityEvaluation = {
      id: generateId('eval'),
      userId: emp.userId,
      employeeName: emp.name,
      cycle: scoreCycle.trim() || 'Q4 2026',
      evaluator: displayName,
      evaluatedAt: formatIsoDateNow(),
      pillars: scorePillars.map(p => ({ ...p })),
      totalScore,
      band,
      notes: scoreNotes.trim() || 'Quarterly weighted KPI productivity assessment.',
    };
    setEvaluations(prev => [evalRecord, ...prev]);
    logAudit(
      `Productivity evaluation saved for ${emp.name}`,
      `${evalRecord.cycle} · ${totalScore}/100 (${band})`,
      'success'
    );
    toast(`${emp.name}: ${totalScore}/100 (${band}) saved`, 'success');
  };

  // LET-009 Dynamic Field Mapping Studio
  if (screen === 'LET-009') {
    const detected = extractTemplatePlaceholders(editingTemplate.body);
    const sampleEmp = selectedEmployee || employees[0];
    const sampleMerge = sampleEmp
      ? mergeLetterTemplate({
          templateBody: editingTemplate.body,
          category: editingTemplate.category,
          employee: sampleEmp,
          organizationName: state.orgProfile.legalName,
          letterDate,
          relievingDate: sampleEmp.relievingDate || '2026-12-31',
          letterSubject: editingTemplate.defaultSubject,
          referenceNo: 'LET-2026-SAMPLE',
          signatoryName,
          signatoryDesignation,
          evaluation: evaluations.find(e => e.userId === sampleEmp.userId) || null,
          role: currentWorkspaceRole,
          isPlatformAdmin,
        })
      : null;

    const groups = Array.from(new Set(PLACEHOLDER_CATALOG.map(p => p.group)));

    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="LET-009 · Dynamic Field Mapping" />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">LET-009 · Dynamic Field Mapping</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Configure reusable templates with <span className="font-mono text-[13px]">{'{{placeholder}}'}</span> tokens mapped to the employee master, productivity scores, and role-gated sensitive fields.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTemplates(DEFAULT_TEMPLATES);
                setEditingTplId(DEFAULT_TEMPLATES[0].id);
                toast('Restored default templates', 'info');
              }}
              className={SecondaryBtn}
            >
              <RotateCcw className="w-4 h-4" /> Reset Defaults
            </button>
            <button type="button" onClick={() => setNewTplOpen(true)} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> New Template
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Template List */}
          <Card className="lg:col-span-3 p-3 flex flex-col gap-1.5">
            <div className="px-2 py-1 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ph-text-muted)]">
              Templates ({templates.length})
            </div>
            {templates.map(tpl => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setEditingTplId(tpl.id)}
                className={`text-left px-3 py-2.5 rounded-lg transition-colors ${
                  tpl.id === editingTemplate.id
                    ? 'bg-[var(--ph-selected-bg)] text-[var(--ph-brand)]'
                    : 'hover:bg-[var(--ph-surface-secondary)] text-[var(--ph-text-primary)]'
                }`}
              >
                <div className="text-[13px] font-semibold truncate">{tpl.name}</div>
                <div className="text-[11px] text-[var(--ph-text-muted)] mt-0.5 truncate">
                  {tpl.code} · {tpl.category}
                </div>
              </button>
            ))}
          </Card>

          {/* Editor & Placeholder Chips */}
          <Card className="lg:col-span-5 p-5 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <label htmlFor="tpl-edit-name" className="sr-only">Template name</label>
                <input
                  id="tpl-edit-name"
                  value={editingTemplate.name}
                  onChange={e =>
                    setTemplates(prev => prev.map(t => (t.id === editingTemplate.id ? { ...t, name: e.target.value } : t)))
                  }
                  className={`${InputClass} font-semibold`}
                />
              </div>
              {!editingTemplate.isSystem && (
                <button
                  type="button"
                  aria-label="Delete template"
                  onClick={() => {
                    const next = templates.filter(t => t.id !== editingTemplate.id);
                    setTemplates(next);
                    setEditingTplId(next[0]?.id || '');
                    toast('Template deleted', 'info');
                  }}
                  className="p-2 rounded-lg text-[var(--ph-text-muted)] hover:text-[var(--ph-error)] border border-[var(--ph-border)]"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <div>
                <label htmlFor="tpl-cat" className="block text-[11.5px] text-[var(--ph-text-muted)] mb-1">Category</label>
                <select
                  id="tpl-cat"
                  value={editingTemplate.category}
                  onChange={e =>
                    setTemplates(prev =>
                      prev.map(t =>
                        t.id === editingTemplate.id ? { ...t, category: e.target.value as LetterCategory } : t
                      )
                    )
                  }
                  className={`${SelectClass} w-full py-1.5`}
                >
                  {LETTER_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="tpl-subj" className="block text-[11.5px] text-[var(--ph-text-muted)] mb-1">Default Subject</label>
                <input
                  id="tpl-subj"
                  value={editingTemplate.defaultSubject}
                  onChange={e =>
                    setTemplates(prev =>
                      prev.map(t => (t.id === editingTemplate.id ? { ...t, defaultSubject: e.target.value } : t))
                    )
                  }
                  className={`${InputClass} py-1.5 text-[13px]`}
                />
              </div>
            </div>

            <div>
              <label htmlFor="tpl-body" className="block text-[11.5px] text-[var(--ph-text-muted)] mb-1">
                Template Body (click a placeholder below to insert at cursor)
              </label>
              <textarea
                ref={tplTextareaRef}
                id="tpl-body"
                rows={13}
                value={editingTemplate.body}
                onChange={e =>
                  setTemplates(prev =>
                    prev.map(t =>
                      t.id === editingTemplate.id
                        ? { ...t, body: e.target.value, updatedAt: formatIsoDateNow(), updatedBy: displayName }
                        : t
                    )
                  )
                }
                className={`${InputClass} font-mono text-[12.5px] leading-relaxed`}
              />
            </div>

            <div className="flex flex-col gap-3 pt-2 border-t border-[var(--ph-border)]">
              {groups.map(group => {
                const items = PLACEHOLDER_CATALOG.filter(p => p.group === group);
                return (
                  <div key={group}>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ph-text-muted)] mb-1.5">
                      {group}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map(ph => (
                        <button
                          key={ph.key}
                          type="button"
                          title={ph.description}
                          onClick={() => handleInsertPlaceholder(ph.key)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11.5px] font-mono transition-colors ${
                            ph.sensitive
                              ? 'border-[var(--ph-warning)]/40 bg-[var(--ph-warning-bg)] text-[var(--ph-warning)] hover:opacity-90'
                              : 'border-[var(--ph-border)] bg-[var(--ph-surface-secondary)] text-[var(--ph-text-primary)] hover:border-[var(--ph-brand)]'
                          }`}
                        >
                          {ph.sensitive && <Lock className="w-3 h-3" />}
                          {`{{${ph.key}}}`}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Live Mapping Audit & Merged Preview */}
          <div className="lg:col-span-4 flex flex-col gap-4">
            <Card className="p-5 flex flex-col gap-3">
              <div className="text-[14px] font-semibold">Placeholder Resolution Audit</div>
              <div className="text-[12px] text-[var(--ph-text-secondary)]">
                Detected {detected.length} unique token(s) in <span className="font-mono">{editingTemplate.code}</span>
              </div>
              {sampleMerge && (
                <div className="grid grid-cols-2 gap-2 text-[12px]">
                  <div className="p-2.5 rounded-lg bg-[var(--ph-success-bg)] text-[var(--ph-success)]">
                    <div className="font-semibold tabular-nums">{sampleMerge.resolvedKeys.length} Mapped</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[var(--ph-warning-bg)] text-[var(--ph-warning)]">
                    <div className="font-semibold tabular-nums">
                      {sampleMerge.restrictedKeys.length + sampleMerge.notApplicableKeys.length} Guarded
                    </div>
                  </div>
                </div>
              )}
              {sampleMerge && sampleMerge.unresolvedKeys.length > 0 && (
                <div className="p-3 rounded-lg bg-[var(--ph-error-bg)] text-[var(--ph-error)] text-[12px] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Unresolved placeholder(s): {sampleMerge.unresolvedKeys.map(k => `{{${k}}}`).join(', ')}</span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedTemplateId(editingTemplate.id);
                  setLetterSubject(editingTemplate.defaultSubject);
                  setCustomBodyOverride(null);
                  navigate('LET-01');
                }}
                className={PrimaryBtn}
              >
                Use in Letter Generator
              </button>
            </Card>

            <Card className="p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between text-[13px]">
                <span className="font-semibold">Live Sample Merge</span>
                <span className="text-[11.5px] text-[var(--ph-text-muted)]">{sampleEmp?.name}</span>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-[12.5px] leading-relaxed text-[var(--ph-text-primary)] bg-[var(--ph-surface-secondary)] p-4 rounded-lg border border-[var(--ph-border)] max-h-[380px] overflow-y-auto">
                {sampleMerge?.mergedText}
              </pre>
            </Card>
          </div>
        </div>

        <Modal open={newTplOpen} onClose={() => setNewTplOpen(false)} title="Create Letter Template" maxWidth="max-w-md">
          <form onSubmit={handleCreateTemplate} className="flex flex-col gap-3.5 text-[13px]">
            <input required value={newTplName} onChange={e => setNewTplName(e.target.value)} placeholder="e.g. Internship Completion Certificate" className={InputClass} />
            <select value={newTplCategory} onChange={e => setNewTplCategory(e.target.value as LetterCategory)} className={`${SelectClass} py-2`}>
              {LETTER_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNewTplOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Create Template</button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // LET-03 Productivity Scoring (Upgraded: custom weights, auto-load employee scores, dept benchmark)
  if (screen === 'LET-03') {
    const scoreEmp = employees.find(e => e.userId === scoreEmpId) || employees[0];
    const liveCalc = calculateWeightedProductivity(scorePillars);
    const weightSum = scorePillars.reduce((sum, p) => sum + Math.max(0, p.weightPct), 0);
    const deptStat = scoreEmp ? deptAverages[scoreEmp.department] : undefined;
    const deltaVsDept = deptStat ? Math.round((liveCalc.totalScore - deptStat.avg) * 10) / 10 : null;
    const overallAvg = (() => {
      const vals = Object.values(deptAverages);
      if (vals.length === 0) return 0;
      const totSum = vals.reduce((s, v) => s + v.avg * v.count, 0);
      const totCnt = vals.reduce((s, v) => s + v.count, 0);
      return totCnt > 0 ? Math.round((totSum / totCnt) * 10) / 10 : 0;
    })();

    const chartData = employees.slice(0, 8).map(emp => {
      const latest = evaluations.find(e => e.userId === emp.userId);
      return {
        name: emp.name.split(' ')[0],
        fullName: emp.name,
        score: latest ? latest.totalScore : 0,
        band: latest ? latest.band : 'Unscored',
      };
    });

    const filteredEvals = evaluations.filter(ev => {
      const q = evalHistoryFilter.trim().toLowerCase();
      if (!q) return true;
      return (
        ev.employeeName.toLowerCase().includes(q) ||
        ev.cycle.toLowerCase().includes(q) ||
        ev.band.toLowerCase().includes(q)
      );
    });

    const gridColor = state.darkMode ? '#263B40' : '#DCE6E2';
    const tickColor = state.darkMode ? '#899D98' : '#5F706D';

    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Weighted KPI scoring linked to appreciation & increment letters" />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Productivity Scoring</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Customize KPI pillar weights, compare against department benchmarks, and auto-inject verified ratings into certificates.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomizeWeights(v => !v)}
              className={SecondaryBtn}
            >
              <SlidersHorizontal className="w-4 h-4" /> {customizeWeights ? 'Done Editing Weights' : 'Edit KPI Weights'}
            </button>
            <button
              type="button"
              onClick={() => {
                exportToCsv(
                  'adm-con-productivity-scores.csv',
                  ['Employee', 'Cycle', 'Score', 'Band', 'Evaluator', 'Date', 'Notes'],
                  evaluations.map(ev => [ev.employeeName, ev.cycle, ev.totalScore, ev.band, ev.evaluator, ev.evaluatedAt, ev.notes])
                );
                toast('Productivity scores exported (CSV)', 'success');
              }}
              className={SecondaryBtn}
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Evaluation Form */}
          <Card className="lg:col-span-6 p-6 flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
              <div>
                <label htmlFor="sc-emp" className="block font-medium mb-1">Employee</label>
                <select id="sc-emp" value={scoreEmpId} onChange={e => setScoreEmpId(e.target.value)} className={`${SelectClass} w-full py-2`}>
                  {employees.map(e => (
                    <option key={e.userId} value={e.userId}>
                      {e.name} ({e.employeeId})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="sc-cycle" className="block font-medium mb-1">Review Cycle</label>
                <input id="sc-cycle" value={scoreCycle} onChange={e => setScoreCycle(e.target.value)} className={InputClass} />
              </div>
            </div>

            {scoreEmp && (
              <div className="text-[12.5px] text-[var(--ph-text-secondary)] flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--ph-border)]">
                <div className="flex flex-wrap gap-2">
                  <span className="font-medium text-[var(--ph-text-primary)]">{scoreEmp.designation}</span>
                  <span aria-hidden="true">·</span>
                  <span>{scoreEmp.department}</span>
                  <span aria-hidden="true">·</span>
                  <span>Mgr: {scoreEmp.reportingManager}</span>
                </div>
                {deptStat && (
                  <span className="font-mono text-[11.5px] text-[var(--ph-text-muted)]">
                    Dept avg: {deptStat.avg}
                  </span>
                )}
              </div>
            )}

            {customizeWeights && (
              <div className="p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className={weightSum === 100 ? 'text-[var(--ph-success)] font-medium' : 'text-[var(--ph-warning)] font-medium'}>
                  Total Weight: {weightSum}% {weightSum === 100 ? '✓ Balanced' : '(auto-normalized when calculating)'}
                </span>
                <button type="button" onClick={handleNormalizeWeights} className="text-[var(--ph-brand)] font-medium hover:underline">
                  Normalize to 100%
                </button>
              </div>
            )}

            <div className="flex flex-col gap-4">
              {scorePillars.map(p => (
                <div key={p.id} className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    {customizeWeights ? (
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        <input
                          value={p.label}
                          aria-label="Pillar label"
                          onChange={e =>
                            setScorePillars(prev =>
                              prev.map(x => (x.id === p.id ? { ...x, label: e.target.value } : x))
                            )
                          }
                          className={`${InputClass} py-1 px-2 text-[12.5px]`}
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          <input
                            type="number"
                            min={1}
                            max={100}
                            aria-label={`${p.label} weight percentage`}
                            value={p.weightPct}
                            onChange={e => {
                              const w = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                              setScorePillars(prev =>
                                prev.map(x => (x.id === p.id ? { ...x, weightPct: w } : x))
                              );
                            }}
                            className={`${InputClass} py-1 px-2 w-[62px] text-right font-mono text-[12px]`}
                          />
                          <span className="text-[11.5px] text-[var(--ph-text-muted)]">%</span>
                        </div>
                        {scorePillars.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remove ${p.label}`}
                            onClick={() => setScorePillars(prev => prev.filter(x => x.id !== p.id))}
                            className="p-1 text-[var(--ph-text-muted)] hover:text-[var(--ph-error)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="font-medium">
                        {p.label} <span className="text-[11.5px] text-[var(--ph-text-muted)]">({p.weightPct}% weight)</span>
                      </span>
                    )}
                    <span className="font-mono font-semibold tabular-nums shrink-0">{p.score}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={p.score}
                    aria-label={`${p.label} score`}
                    onChange={e => {
                      const val = Number(e.target.value);
                      setScorePillars(prev => prev.map(x => (x.id === p.id ? { ...x, score: val } : x)));
                    }}
                    className="w-full accent-[var(--ph-brand)]"
                  />
                </div>
              ))}

              {customizeWeights && (
                <div className="flex gap-2 pt-2 border-t border-[var(--ph-border)]">
                  <input
                    value={newPillarLabel}
                    onChange={e => setNewPillarLabel(e.target.value)}
                    placeholder="Add custom KPI pillar (e.g. Innovation)…"
                    className={`${InputClass} py-1.5 text-[12.5px]`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newPillarLabel.trim()) return;
                      setScorePillars(prev => [
                        ...prev,
                        { id: generateId('pil'), label: newPillarLabel.trim(), weightPct: 10, score: 80 },
                      ]);
                      setNewPillarLabel('');
                    }}
                    className={SecondaryBtn}
                  >
                    <Plus className="w-4 h-4" /> Add
                  </button>
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[12px] text-[var(--ph-text-muted)]">Weighted Productivity Score</div>
                <div className="text-[30px] font-semibold font-mono tabular-nums text-[var(--ph-text-primary)] leading-tight">
                  {liveCalc.totalScore} <span className="text-[14px] font-normal text-[var(--ph-text-muted)]">/ 100</span>
                </div>
                {deltaVsDept !== null && (
                  <div className={`text-[11.5px] font-mono mt-0.5 ${deltaVsDept >= 0 ? 'text-[var(--ph-success)]' : 'text-[var(--ph-warning)]'}`}>
                    {deltaVsDept >= 0 ? `+${deltaVsDept}` : deltaVsDept} pts vs {scoreEmp?.department} avg
                  </div>
                )}
              </div>
              <StatusLabel
                status={liveCalc.band}
                tone={liveCalc.totalScore >= 80 ? 'success' : liveCalc.totalScore >= 70 ? 'info' : 'warning'}
              />
            </div>

            <div>
              <label htmlFor="sc-notes" className="block text-[13px] font-medium mb-1">Evaluator Summary</label>
              <textarea id="sc-notes" rows={2} value={scoreNotes} onChange={e => setScoreNotes(e.target.value)} placeholder="Key achievements, delivery highlights, or coaching notes…" className={InputClass} />
            </div>

            <div className="flex flex-wrap justify-between gap-2 pt-3 border-t border-[var(--ph-border)]">
              <button
                type="button"
                onClick={() => {
                  handleSaveEvaluation();
                  const appTpl = templates.find(t => t.category === 'Promotion & Appreciation') || templates[0];
                  setSelectedEmpId(scoreEmpId);
                  setSelectedTemplateId(appTpl.id);
                  setLetterSubject(appTpl.defaultSubject);
                  setCustomBodyOverride(null);
                  navigate('LET-01');
                }}
                className={SecondaryBtn}
              >
                <Award className="w-4 h-4" /> Save &amp; Generate Letter
              </button>
              <button type="button" onClick={handleSaveEvaluation} className={PrimaryBtn}>
                Save Evaluation
              </button>
            </div>
          </Card>

          {/* Chart & Leaderboard */}
          <div className="lg:col-span-6 flex flex-col gap-5">
            <Card className="p-6 flex flex-col gap-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold">Team Productivity Snapshot</h2>
                  <p className="text-[12.5px] text-[var(--ph-text-muted)]">Latest weighted evaluation score vs organization avg</p>
                </div>
                <span className="font-mono text-[12px] text-[var(--ph-text-muted)]">Org avg: {overallAvg}</span>
              </div>
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis dataKey="name" stroke={tickColor} fontSize={12} />
                    <YAxis domain={[0, 100]} stroke={tickColor} fontSize={12} />
                    <Tooltip contentStyle={{ backgroundColor: 'var(--ph-surface-elevated)', border: '1px solid var(--ph-border)', borderRadius: 10, fontSize: 12 }} />
                    {overallAvg > 0 && (
                      <ReferenceLine y={overallAvg} stroke="#167C78" strokeDasharray="4 4" />
                    )}
                    <Bar dataKey="score" radius={[4, 4, 0, 0]}>
                      {chartData.map(entry => (
                        <Cell
                          key={entry.fullName}
                          fill={entry.score >= 90 ? '#167C78' : entry.score >= 80 ? '#54B9A5' : entry.score >= 70 ? '#579CCB' : '#E3AD4F'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="overflow-x-auto">
              <div className="px-5 py-3 border-b border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-2">
                <span className="text-[14.5px] font-semibold">Evaluation History ({filteredEvals.length})</span>
                <input
                  type="search"
                  value={evalHistoryFilter}
                  onChange={e => setEvalHistoryFilter(e.target.value)}
                  placeholder="Filter history…"
                  aria-label="Filter evaluation history"
                  className={`${InputClass} py-1 px-2.5 text-[12px] w-[160px]`}
                />
              </div>
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[var(--ph-surface-secondary)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Employee</th>
                    <th className="px-4 py-2.5 font-medium">Cycle</th>
                    <th className="px-4 py-2.5 font-medium text-right">Score</th>
                    <th className="px-4 py-2.5 font-medium">Band</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ph-border)]">
                  {filteredEvals.slice(0, 10).map(ev => (
                    <tr
                      key={ev.id}
                      onClick={() => {
                        setScoreEmpId(ev.userId);
                        setScoreCycle(ev.cycle);
                        setScorePillars(ev.pillars.map(p => ({ ...p })));
                        setScoreNotes(ev.notes);
                      }}
                      className="hover:bg-[var(--ph-surface-secondary)]/60 cursor-pointer"
                    >
                      <td className="px-4 py-3 font-medium">{ev.employeeName}</td>
                      <td className="px-4 py-3 text-[var(--ph-text-secondary)]">{ev.cycle}</td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">{ev.totalScore}</td>
                      <td className="px-4 py-3">
                        <StatusLabel
                          status={ev.band}
                          tone={ev.totalScore >= 80 ? 'success' : ev.totalScore >= 70 ? 'info' : 'warning'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // LET-04 Certificate Approvals, Verification Lookup & Issued Archive
  if (screen === 'LET-04') {
    const filtered = letters.filter(l => {
      const q = approvalSearch.trim().toLowerCase();
      const matchStatus = approvalStatusFilter === 'All' || l.status === approvalStatusFilter;
      const matchQ =
        !q ||
        l.referenceNo.toLowerCase().includes(q) ||
        l.employeeName.toLowerCase().includes(q) ||
        l.category.toLowerCase().includes(q) ||
        l.subject.toLowerCase().includes(q) ||
        l.verificationCode.toLowerCase().includes(q);
      return matchStatus && matchQ;
    });

    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Dual-control certificate approval & verified issuance archive" />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Certificate Approvals &amp; Issued</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Review drafted letters, inspect approval timelines, verify authenticity codes, and export PDF/Word formats.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVerifyOpen(true)}
              className={SecondaryBtn}
            >
              <ShieldCheck className="w-4 h-4" /> Verify Code
            </button>
            <button
              type="button"
              onClick={() => {
                exportToCsv(
                  'adm-con-certificates.csv',
                  ['Ref No', 'Employee', 'Employee ID', 'Category', 'Status', 'Date', 'Verification Code', 'Revision'],
                  letters.map(l => [l.referenceNo, l.employeeName, l.employeeId, l.category, l.status, l.letterDate, l.verificationCode, `v${l.revision || 1}`])
                );
                toast('Certificate register exported (CSV)', 'success');
              }}
              className={SecondaryBtn}
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
            <button type="button" onClick={() => navigate('LET-01')} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> New Letter
            </button>
          </div>
        </div>

        <Card className="p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={approvalSearch}
              onChange={e => setApprovalSearch(e.target.value)}
              placeholder="Search reference #, employee, category, or verification code…"
              className={`${InputClass} pl-9 py-1.5 text-[13px]`}
            />
          </div>
          <select
            aria-label="Filter certificates by status"
            value={approvalStatusFilter}
            onChange={e => setApprovalStatusFilter(e.target.value as typeof approvalStatusFilter)}
            className={`${SelectClass} py-1.5 text-[12.5px]`}
          >
            <option value="All">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Pending Approval">Pending Approval</option>
            <option value="Approved">Approved</option>
            <option value="Changes Requested">Changes Requested</option>
            <option value="Rejected">Rejected</option>
            <option value="Issued">Issued</option>
          </select>
        </Card>

        {filtered.length === 0 ? (
          <EmptyStateCard
            icon={<FileSignature className="w-5 h-5" />}
            title="No certificates match filters"
            description="Generate a new letter from the Letter Generator or reset your status filters."
            actionLabel="Open Letter Generator"
            onAction={() => navigate('LET-01')}
          />
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
                <tr>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Employee</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Verification</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {filtered.map(l => (
                  <tr
                    key={l.id}
                    onClick={() => {
                      setInspectLetterId(l.id);
                      setEditingInspectBody(false);
                    }}
                    className="hover:bg-[var(--ph-surface-secondary)]/70 cursor-pointer"
                  >
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="font-mono font-medium">{l.referenceNo}</div>
                      <div className="text-[11px] text-[var(--ph-text-muted)]">Rev v{l.revision || 1}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-medium">{l.employeeName}</div>
                      <div className="text-[11.5px] text-[var(--ph-text-muted)]">{l.employeeId} · {l.designation}</div>
                    </td>
                    <td className="px-4 py-3.5 text-[var(--ph-text-secondary)] whitespace-nowrap">{l.category}</td>
                    <td className="px-4 py-3.5"><StatusLabel status={l.status} tone={statusTone(l.status)} /></td>
                    <td className="px-4 py-3.5 font-mono text-[11.5px] text-[var(--ph-text-muted)] whitespace-nowrap">{l.verificationCode}</td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setInspectLetterId(l.id);
                          setEditingInspectBody(false);
                        }}
                        className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--ph-brand)] hover:underline"
                      >
                        <Eye className="w-3.5 h-3.5" /> Inspect
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {/* Certificate Review, Revision & Official Export Drawer */}
        <Drawer
          open={Boolean(inspectedLetter)}
          onClose={() => {
            setInspectLetterId(null);
            setEditingInspectBody(false);
          }}
          title={inspectedLetter?.referenceNo || 'Certificate'}
          subtitle={inspectedLetter ? `${inspectedLetter.category} · Rev v${inspectedLetter.revision || 1}` : undefined}
        >
          {inspectedLetter && (
            <div className="flex flex-col gap-4 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--ph-border)]">
                <StatusLabel status={inspectedLetter.status} tone={statusTone(inspectedLetter.status)} />
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11.5px] text-[var(--ph-text-muted)]">{inspectedLetter.verificationCode}</span>
                  {(inspectedLetter.status === 'Draft' || inspectedLetter.status === 'Changes Requested') && !editingInspectBody && (
                    <button
                      type="button"
                      onClick={() => {
                        setInspectBodyDraft(inspectedLetter.renderedBody);
                        setEditingInspectBody(true);
                      }}
                      className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--ph-brand)] hover:underline"
                    >
                      <Pencil className="w-3 h-3" /> Revise Body
                    </button>
                  )}
                </div>
              </div>

              {editingInspectBody ? (
                <div className="flex flex-col gap-2">
                  <textarea
                    rows={12}
                    aria-label="Revise certificate body"
                    value={inspectBodyDraft}
                    onChange={e => setInspectBodyDraft(e.target.value)}
                    className={`${InputClass} font-mono text-[12px] leading-relaxed`}
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setEditingInspectBody(false)} className={SecondaryBtn}>
                      Cancel
                    </button>
                    <button type="button" onClick={() => handleSaveInspectRevision(inspectedLetter)} className={PrimaryBtn}>
                      Save Revision
                    </button>
                  </div>
                </div>
              ) : (
                <LetterheadPreview
                  compact
                  organizationName={state.orgProfile.legalName}
                  referenceNo={inspectedLetter.referenceNo}
                  category={inspectedLetter.category}
                  status={inspectedLetter.status}
                  letterDate={inspectedLetter.letterDate}
                  renderedBody={inspectedLetter.renderedBody}
                  verificationCode={inspectedLetter.verificationCode}
                  signatoryName={inspectedLetter.signatoryName}
                  signatoryDesignation={inspectedLetter.signatoryDesignation}
                  signatureDataUrl={inspectedLetter.signatureDataUrl ?? letterhead.signatureDataUrl}
                  signatureMode={inspectedLetter.signatureMode ?? letterhead.signatureMode}
                  letterhead={inspectedLetter.letterhead ?? letterhead}
                />
              )}

              {inspectedLetter.reviewNote && (
                <div className="p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-[12px]">
                  <span className="font-semibold">Latest Review Note ({inspectedLetter.reviewedBy}):</span> {inspectedLetter.reviewNote}
                </div>
              )}

              {/* Approval Decision Controls */}
              <div className="flex flex-col gap-2.5 pt-2 border-t border-[var(--ph-border)]">
                <label htmlFor="cert-rev-note" className="text-[12px] font-medium text-[var(--ph-text-muted)]">
                  Reviewer Sign-Off Note
                </label>
                <input
                  id="cert-rev-note"
                  value={reviewNote}
                  onChange={e => setReviewNote(e.target.value)}
                  placeholder="Optional verification comment or requested revision…"
                  className={InputClass}
                />
                <div className="flex flex-wrap gap-2">
                  {(inspectedLetter.status === 'Draft' || inspectedLetter.status === 'Changes Requested') && (
                    <button type="button" onClick={() => handleReviewDecision(inspectedLetter, 'Pending Approval')} className={PrimaryBtn}>
                      <Send className="w-4 h-4" /> Submit for Approval
                    </button>
                  )}
                  {inspectedLetter.status === 'Pending Approval' && (
                    <>
                      <button type="button" onClick={() => handleReviewDecision(inspectedLetter, 'Approved')} className={PrimaryBtn}>
                        <CheckCircle2 className="w-4 h-4" /> Approve
                      </button>
                      <button type="button" onClick={() => handleReviewDecision(inspectedLetter, 'Changes Requested')} className={SecondaryBtn}>
                        Request Changes
                      </button>
                      <button type="button" onClick={() => handleReviewDecision(inspectedLetter, 'Rejected')} className={DangerBtn}>
                        <XCircle className="w-4 h-4" /> Reject
                      </button>
                    </>
                  )}
                  {inspectedLetter.status === 'Approved' && (
                    <button type="button" onClick={() => handleReviewDecision(inspectedLetter, 'Issued')} className={PrimaryBtn}>
                      <Award className="w-4 h-4" /> Issue Final Certificate
                    </button>
                  )}
                </div>
              </div>

              {/* Approval Timeline */}
              {inspectedLetter.timeline && inspectedLetter.timeline.length > 0 && (
                <div className="pt-3 border-t border-[var(--ph-border)] flex flex-col gap-2">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ph-text-muted)] inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" /> Approval &amp; Audit Timeline
                  </div>
                  <div className="flex flex-col gap-2 pl-2 border-l-2 border-[var(--ph-border)]">
                    {inspectedLetter.timeline.map(ev => (
                      <div key={ev.id} className="pl-2.5 text-[12px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-[var(--ph-text-primary)]">{ev.action}</span>
                          <span className="font-mono text-[10.5px] text-[var(--ph-text-muted)]">{ev.timestamp}</span>
                        </div>
                        <div className="text-[11.5px] text-[var(--ph-text-muted)]">
                          {ev.actor}{ev.note ? ` · "${ev.note}"` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Export Controls */}
              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--ph-border)]">
                <button type="button" onClick={() => handleExportLetter(inspectedLetter, 'pdf')} className={SecondaryBtn}>
                  <Printer className="w-4 h-4" /> PDF / Print
                </button>
                <button type="button" onClick={() => handleExportLetter(inspectedLetter, 'doc')} className={SecondaryBtn}>
                  <Download className="w-4 h-4" /> Word (.doc)
                </button>
                <button type="button" onClick={() => saveLetterToDocumentWorkspace(inspectedLetter)} className={SecondaryBtn}>
                  <FolderPlus className="w-4 h-4" /> Save to Docs
                </button>
                <button type="button" onClick={() => handleCloneLetter(inspectedLetter)} className={SecondaryBtn}>
                  <Copy className="w-4 h-4" /> Clone
                </button>
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-[var(--ph-border)]">
                <button
                  type="button"
                  onClick={() => setDeleteLetterId(inspectedLetter.id)}
                  className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[var(--ph-error)] hover:underline"
                >
                  <Trash2 className="w-4 h-4" /> Delete draft
                </button>
                <button type="button" onClick={() => setInspectLetterId(null)} className={SecondaryBtn}>Close</button>
              </div>
            </div>
          )}
        </Drawer>

        {/* Authenticity Verification Lookup Modal */}
        <Modal open={verifyOpen} onClose={() => setVerifyOpen(false)} title="Verify Certificate Authenticity" subtitle="Lookup by Verification Code or Reference #" maxWidth="max-w-md">
          <div className="flex flex-col gap-4 text-[13px]">
            <div>
              <label htmlFor="verify-input" className="block font-medium mb-1">Verification Code or Reference No.</label>
              <input
                id="verify-input"
                value={verifyCodeInput}
                onChange={e => setVerifyCodeInput(e.target.value)}
                placeholder="e.g. VRF-8A3C19F2 or LET-2026-1002"
                className={`${InputClass} font-mono`}
              />
            </div>
            {verifyCodeInput.trim() && (
              verifyMatch ? (
                <div className="p-4 rounded-xl border border-[var(--ph-success)]/40 bg-[var(--ph-success-bg)] flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--ph-success)]">
                      <ShieldCheck className="w-4 h-4" /> Record Verified
                    </span>
                    <StatusLabel status={verifyMatch.status} tone={statusTone(verifyMatch.status)} />
                  </div>
                  <div className="text-[12.5px] text-[var(--ph-text-primary)] grid grid-cols-2 gap-1.5 pt-1">
                    <div><span className="text-[var(--ph-text-muted)] block text-[11px]">Reference</span><span className="font-mono">{verifyMatch.referenceNo}</span></div>
                    <div><span className="text-[var(--ph-text-muted)] block text-[11px]">Employee</span><span>{verifyMatch.employeeName}</span></div>
                    <div><span className="text-[var(--ph-text-muted)] block text-[11px]">Category</span><span>{verifyMatch.category}</span></div>
                    <div><span className="text-[var(--ph-text-muted)] block text-[11px]">Issued / Date</span><span className="font-mono">{verifyMatch.issuedAt || verifyMatch.letterDate}</span></div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setInspectLetterId(verifyMatch.id);
                      setVerifyOpen(false);
                    }}
                    className={`${SecondaryBtn} mt-1 w-fit`}
                  >
                    Open Certificate
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-[var(--ph-error)]/40 bg-[var(--ph-error-bg)] text-[var(--ph-error)] flex items-center gap-2 text-[12.5px]">
                  <XCircle className="w-4 h-4 shrink-0" />
                  <span>No certificate matches "{verifyCodeInput.trim()}".</span>
                </div>
              )
            )}
            <div className="flex justify-end">
              <button type="button" onClick={() => setVerifyOpen(false)} className={SecondaryBtn}>Close</button>
            </div>
          </div>
        </Modal>

        <Modal open={Boolean(deleteLetterId)} onClose={() => setDeleteLetterId(null)} title="Delete Certificate?" maxWidth="max-w-sm">
          <p className="text-[13px] text-[var(--ph-text-secondary)] mb-5">Removes this generated certificate record from the queue.</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteLetterId(null)} className={SecondaryBtn}>Cancel</button>
            <button
              type="button"
              onClick={() => {
                setLetters(prev => prev.filter(x => x.id !== deleteLetterId));
                setDeleteLetterId(null);
                setInspectLetterId(null);
                toast('Certificate removed', 'info');
              }}
              className={DangerBtn}
            >
              Delete
            </button>
          </div>
        </Modal>
      </div>
    );
  }

  // LET-01 Default: Enhanced Letter Generator Studio
  return (
    <div className="flex flex-col gap-6">
      <SubNavBar items={navItems} hint="Employee master auto-population, branding, signatures & batch generation" />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[var(--ph-text-primary)]">
            Letter &amp; Certificate Generator
          </h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Auto-populate editable employee records, customize letterhead &amp; digital signatures, generate in batches, and route for approval.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBatchTemplateId(selectedTemplateId);
              setBatchSelectedIds(employees.slice(0, Math.min(3, employees.length)).map(e => e.userId));
              setBatchOpen(true);
            }}
            className={SecondaryBtn}
          >
            <Users className="w-4 h-4" /> Batch Generate
          </button>
          <button type="button" onClick={() => handleSaveGeneratedLetter('Draft')} className={SecondaryBtn}>
            Save Draft
          </button>
          <button type="button" onClick={() => handleSaveGeneratedLetter('Pending Approval')} className={PrimaryBtn}>
            <Send className="w-4 h-4" /> Submit for Approval
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Employee Master + Context / Letterhead Design */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <Card className="p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[15px] font-semibold">1. Select Employee &amp; Template</span>
              {selectedEmployee && (
                <button
                  type="button"
                  onClick={openEmployeeEditor}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ph-brand)] hover:underline"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit Master
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 text-[13px]">
              <div>
                <label htmlFor="gen-emp" className="block font-medium mb-1">Employee (from Master)</label>
                <select
                  id="gen-emp"
                  value={selectedEmpId}
                  onChange={e => {
                    setSelectedEmpId(e.target.value);
                    setCustomBodyOverride(null);
                  }}
                  className={`${SelectClass} w-full py-2`}
                >
                  {employees.map(emp => (
                    <option key={emp.userId} value={emp.userId}>
                      {emp.name} — {emp.employeeId} ({emp.department})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="gen-tpl" className="block font-medium mb-1">Letter Template</label>
                <select
                  id="gen-tpl"
                  value={selectedTemplateId}
                  onChange={e => {
                    setSelectedTemplateId(e.target.value);
                    const found = templates.find(t => t.id === e.target.value);
                    if (found) setLetterSubject(found.defaultSubject);
                    setCustomBodyOverride(null);
                  }}
                  className={`${SelectClass} w-full py-2`}
                >
                  {templates.map(tpl => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.name} ({tpl.category})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedEmployee && (
              <div className="pt-3 border-t border-[var(--ph-border)] flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--ph-text-muted)]">
                    Auto-Populated Employee Master
                  </span>
                  {employeeOverrides[selectedEmployee.userId] && (
                    <span className="text-[11px] font-mono text-[var(--ph-brand)]">Customized</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-[12.5px]">
                  <div><span className="text-[var(--ph-text-muted)] block">Employee Name</span><span className="font-medium">{selectedEmployee.name}</span></div>
                  <div><span className="text-[var(--ph-text-muted)] block">Employee ID</span><span className="font-mono font-medium">{selectedEmployee.employeeId}</span></div>
                  <div><span className="text-[var(--ph-text-muted)] block">Designation</span><span className="font-medium">{selectedEmployee.designation}</span></div>
                  <div><span className="text-[var(--ph-text-muted)] block">Department</span><span className="font-medium">{selectedEmployee.department}</span></div>
                  <div><span className="text-[var(--ph-text-muted)] block">Date of Joining</span><span className="font-mono">{selectedEmployee.joiningDate}</span></div>
                  <div><span className="text-[var(--ph-text-muted)] block">Reporting Manager</span><span className="font-medium">{selectedEmployee.reportingManager}</span></div>
                  <div><span className="text-[var(--ph-text-muted)] block">Employment Status</span><span className="font-medium">{selectedEmployee.employmentStatus}</span></div>
                  <div>
                    <span className="text-[var(--ph-text-muted)] block">Productivity Score</span>
                    <span className="font-mono font-semibold text-[var(--ph-brand)]">
                      {latestEmpEvaluation ? `${latestEmpEvaluation.totalScore}/100 (${latestEmpEvaluation.band})` : 'Not evaluated'}
                    </span>
                  </div>
                </div>

                {/* Role & Category Gated Sensitive Fields */}
                <div className="pt-3 border-t border-[var(--ph-border)]">
                  <div className="flex items-center justify-between text-[11.5px] mb-2">
                    <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[var(--ph-text-muted)]">
                      <Lock className="w-3.5 h-3.5" /> Sensitive Fields Policy
                    </span>
                    <span className="text-[var(--ph-text-secondary)]">
                      {canSeeSensitive ? 'Authorized HR Access' : 'Restricted View'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 text-[12px]">
                    {(['employee_address', 'annual_ctc', 'tax_id_masked', 'exit_reason'] as const).map(key => {
                      const applicable = isSensitiveFieldApplicable(key, selectedTemplate.category);
                      const def = PLACEHOLDER_CATALOG.find(p => p.key === key);
                      const allowed = applicable && canSeeSensitive;
                      return (
                        <div key={key} className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--ph-surface-secondary)]">
                          <span className="text-[var(--ph-text-secondary)]">{def?.label}</span>
                          <span className={`font-mono text-[11px] truncate max-w-[190px] ${allowed ? 'text-[var(--ph-text-primary)]' : 'text-[var(--ph-warning)]'}`}>
                            {!applicable
                              ? 'N/A for category'
                              : !canSeeSensitive
                              ? 'Locked (HR only)'
                              : mergedResult.values[key]}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5 flex flex-col gap-4 text-[13px]">
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
              <button
                type="button"
                onClick={() => setContextTab('context')}
                className={`flex-1 py-1.5 px-2.5 rounded-md text-[12.5px] font-medium transition-colors ${
                  contextTab === 'context'
                    ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs'
                    : 'text-[var(--ph-text-muted)]'
                }`}
              >
                2. Context &amp; Signatory
              </button>
              <button
                type="button"
                onClick={() => setContextTab('design')}
                className={`flex-1 py-1.5 px-2.5 rounded-md text-[12.5px] font-medium transition-colors inline-flex items-center justify-center gap-1.5 ${
                  contextTab === 'design'
                    ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs'
                    : 'text-[var(--ph-text-muted)]'
                }`}
              >
                <Palette className="w-3.5 h-3.5" /> Letterhead &amp; Signature
              </button>
            </div>

            {contextTab === 'context' ? (
              <div className="flex flex-col gap-3">
                <div>
                  <label htmlFor="gen-subj" className="block font-medium mb-1">Subject</label>
                  <input id="gen-subj" value={letterSubject} onChange={e => setLetterSubject(e.target.value)} className={InputClass} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="gen-ldate" className="block font-medium mb-1">Letter Date</label>
                    <input id="gen-ldate" type="date" value={letterDate} onChange={e => setLetterDate(e.target.value)} className={InputClass} />
                  </div>
                  <div>
                    <label htmlFor="gen-rdate" className="block font-medium mb-1">Relieving Date</label>
                    <input id="gen-rdate" type="date" value={relievingDate} onChange={e => setRelievingDate(e.target.value)} className={InputClass} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="gen-sign" className="block font-medium mb-1">Signatory Name</label>
                    <input id="gen-sign" value={signatoryName} onChange={e => setSignatoryName(e.target.value)} className={InputClass} />
                  </div>
                  <div>
                    <label htmlFor="gen-sdes" className="block font-medium mb-1">Signatory Title</label>
                    <input id="gen-sdes" value={signatoryDesignation} onChange={e => setSignatoryDesignation(e.target.value)} className={InputClass} />
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3.5">
                <div>
                  <div className="text-[12px] font-medium mb-1.5">Brand Accent Color</div>
                  <div className="flex flex-wrap items-center gap-2">
                    {ACCENT_PRESETS.map(p => (
                      <button
                        key={p.value}
                        type="button"
                        onClick={() => setLetterhead(prev => ({ ...prev, accentColor: p.value }))}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11.5px] ${
                          letterhead.accentColor === p.value
                            ? 'border-[var(--ph-text-primary)] font-semibold'
                            : 'border-[var(--ph-border)] text-[var(--ph-text-secondary)]'
                        }`}
                      >
                        <span className="w-3 h-3 rounded-full" style={{ backgroundColor: p.value }} />
                        {p.label}
                      </button>
                    ))}
                    <input
                      type="color"
                      aria-label="Custom letterhead accent color"
                      value={letterhead.accentColor}
                      onChange={e => setLetterhead(prev => ({ ...prev, accentColor: e.target.value }))}
                      className="w-8 h-7 rounded cursor-pointer border border-[var(--ph-border)] bg-transparent"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="lh-font" className="block text-[12px] font-medium mb-1">Typography</label>
                    <select
                      id="lh-font"
                      value={letterhead.fontStyle}
                      onChange={e => setLetterhead(prev => ({ ...prev, fontStyle: e.target.value as 'sans' | 'serif' }))}
                      className={`${SelectClass} w-full py-1.5 text-[12.5px]`}
                    >
                      <option value="sans">Modern Sans</option>
                      <option value="serif">Classic Serif</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="lh-sigmode" className="block text-[12px] font-medium mb-1">Signature Style</label>
                    <select
                      id="lh-sigmode"
                      value={letterhead.signatureMode}
                      onChange={e =>
                        setLetterhead(prev => ({
                          ...prev,
                          signatureMode: e.target.value as LetterheadConfig['signatureMode'],
                        }))
                      }
                      className={`${SelectClass} w-full py-1.5 text-[12.5px]`}
                    >
                      <option value="typed">Typed Script</option>
                      <option value="drawn">Drawn Signature</option>
                      <option value="none">No Signature Block</option>
                    </select>
                  </div>
                </div>

                {letterhead.signatureMode === 'drawn' && (
                  <SignaturePad
                    value={letterhead.signatureDataUrl}
                    onChange={url => setLetterhead(prev => ({ ...prev, signatureDataUrl: url }))}
                  />
                )}

                <div>
                  <label htmlFor="lh-tagline" className="block text-[12px] font-medium mb-1">Header Tagline</label>
                  <input
                    id="lh-tagline"
                    value={letterhead.tagline}
                    onChange={e => setLetterhead(prev => ({ ...prev, tagline: e.target.value }))}
                    className={`${InputClass} py-1.5 text-[12.5px]`}
                  />
                </div>
                <div>
                  <label htmlFor="lh-addr" className="block text-[12px] font-medium mb-1">Footer Registered Address</label>
                  <input
                    id="lh-addr"
                    value={letterhead.footerAddress}
                    onChange={e => setLetterhead(prev => ({ ...prev, footerAddress: e.target.value }))}
                    className={`${InputClass} py-1.5 text-[12.5px]`}
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-[12.5px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={letterhead.showSeal}
                    onChange={e => setLetterhead(prev => ({ ...prev, showSeal: e.target.checked }))}
                    className="rounded accent-[var(--ph-brand)]"
                  />
                  <span>Stamp official circular seal on Approved / Issued certificates</span>
                </label>
              </div>
            )}
          </Card>
        </div>

        {/* Right: Official Generated Document Preview, Inline Body Override & Format Selector */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <Card className="p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[13px]">
              <FileText className="w-4 h-4 text-[var(--ph-brand)]" />
              <span className="font-semibold">Live Letterhead Preview</span>
              <span className="text-[var(--ph-text-muted)]">· {draftReferenceNo}</span>
              {customBodyOverride !== null && (
                <span className="text-[11px] font-medium text-[var(--ph-warning)]">(Custom Copy)</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!editingPreviewBody && customBodyOverride === null) {
                    setCustomBodyOverride(mergedResult.mergedText);
                  }
                  setEditingPreviewBody(v => !v);
                }}
                className={`${SecondaryBtn} py-1.5 text-[12.5px]`}
              >
                <Pencil className="w-3.5 h-3.5" /> {editingPreviewBody ? 'Preview' : 'Edit Copy'}
              </button>
              <select
                aria-label="Generated document format"
                value={exportFormat}
                onChange={e => setExportFormat(e.target.value as ExportFormat)}
                className={`${SelectClass} py-1.5 text-[12.5px]`}
              >
                <option value="pdf">PDF (Print Layout)</option>
                <option value="doc">Word Document (.doc)</option>
                <option value="html">Web Letterhead (.html)</option>
                <option value="txt">Plain Text (.txt)</option>
              </select>
              <button
                type="button"
                onClick={() =>
                  handleExportLetter(
                    {
                      referenceNo: draftReferenceNo,
                      subject: letterSubject || selectedTemplate.defaultSubject,
                      category: selectedTemplate.category,
                      status: 'Draft',
                      renderedBody: effectiveDraftBody,
                      verificationCode: draftVerificationCode,
                      letterDate,
                      signatoryName,
                      signatoryDesignation,
                    },
                    exportFormat
                  )
                }
                className={SecondaryBtn}
              >
                <Download className="w-4 h-4" /> Export
              </button>
            </div>
          </Card>

          {editingPreviewBody ? (
            <Card className="p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between text-[12.5px]">
                <span className="font-medium">Customize Letter Body for {selectedEmployee?.name}</span>
                <button
                  type="button"
                  onClick={() => {
                    setCustomBodyOverride(null);
                    setEditingPreviewBody(false);
                    toast('Reset letter body to template auto-merge', 'info');
                  }}
                  className="text-[var(--ph-brand)] hover:underline inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset to Template
                </button>
              </div>
              <textarea
                rows={18}
                aria-label="Customize letter body copy"
                value={effectiveDraftBody}
                onChange={e => setCustomBodyOverride(e.target.value)}
                className={`${InputClass} font-mono text-[13px] leading-relaxed`}
              />
            </Card>
          ) : (
            <LetterheadPreview
              organizationName={state.orgProfile.legalName}
              referenceNo={draftReferenceNo}
              category={selectedTemplate.category}
              status="Draft"
              letterDate={letterDate}
              renderedBody={effectiveDraftBody}
              verificationCode={draftVerificationCode}
              signatoryName={signatoryName}
              signatoryDesignation={signatoryDesignation}
              signatureDataUrl={letterhead.signatureMode === 'drawn' ? letterhead.signatureDataUrl : undefined}
              signatureMode={letterhead.signatureMode}
              letterhead={letterhead}
            />
          )}
        </div>
      </div>

      {/* Edit Employee Master Drawer */}
      <Drawer
        open={empEditorOpen}
        onClose={() => setEmpEditorOpen(false)}
        title={`Edit Master: ${selectedEmployee?.name || ''}`}
        subtitle="Changes persist per tenant and auto-populate generated letters"
      >
        <form onSubmit={handleSaveEmployeeMaster} className="flex flex-col gap-3.5 text-[13px]">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="em-id" className="block text-[12px] font-medium mb-1">Employee ID</label>
              <input id="em-id" value={empDraft.employeeId || ''} onChange={e => setEmpDraft(p => ({ ...p, employeeId: e.target.value }))} className={`${InputClass} font-mono`} />
            </div>
            <div>
              <label htmlFor="em-status" className="block text-[12px] font-medium mb-1">Employment Status</label>
              <input id="em-status" value={empDraft.employmentStatus || ''} onChange={e => setEmpDraft(p => ({ ...p, employmentStatus: e.target.value }))} className={InputClass} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="em-des" className="block text-[12px] font-medium mb-1">Designation</label>
              <input id="em-des" value={empDraft.designation || ''} onChange={e => setEmpDraft(p => ({ ...p, designation: e.target.value }))} className={InputClass} />
            </div>
            <div>
              <label htmlFor="em-dept" className="block text-[12px] font-medium mb-1">Department</label>
              <input id="em-dept" value={empDraft.department || ''} onChange={e => setEmpDraft(p => ({ ...p, department: e.target.value }))} className={InputClass} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="em-mgr" className="block text-[12px] font-medium mb-1">Reporting Manager</label>
              <input id="em-mgr" value={empDraft.reportingManager || ''} onChange={e => setEmpDraft(p => ({ ...p, reportingManager: e.target.value }))} className={InputClass} />
            </div>
            <div>
              <label htmlFor="em-loc" className="block text-[12px] font-medium mb-1">Work Location</label>
              <input id="em-loc" value={empDraft.location || ''} onChange={e => setEmpDraft(p => ({ ...p, location: e.target.value }))} className={InputClass} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="em-join" className="block text-[12px] font-medium mb-1">Date of Joining</label>
              <input id="em-join" type="date" value={empDraft.joiningDate || ''} onChange={e => setEmpDraft(p => ({ ...p, joiningDate: e.target.value }))} className={InputClass} />
            </div>
            <div>
              <label htmlFor="em-rel" className="block text-[12px] font-medium mb-1">Relieving Date</label>
              <input id="em-rel" type="date" value={empDraft.relievingDate || ''} onChange={e => setEmpDraft(p => ({ ...p, relievingDate: e.target.value }))} className={InputClass} />
            </div>
          </div>

          {canSeeSensitive ? (
            <div className="pt-3 border-t border-[var(--ph-border)] flex flex-col gap-3">
              <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wider text-[var(--ph-warning)]">
                <Lock className="w-3.5 h-3.5" /> Sensitive HR Fields
              </div>
              <div>
                <label htmlFor="em-addr" className="block text-[12px] font-medium mb-1">Residential Address</label>
                <input id="em-addr" value={empDraft.employeeAddress || ''} onChange={e => setEmpDraft(p => ({ ...p, employeeAddress: e.target.value }))} className={InputClass} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="em-ctc" className="block text-[12px] font-medium mb-1">Annual CTC</label>
                  <input id="em-ctc" value={empDraft.annualCtc || ''} onChange={e => setEmpDraft(p => ({ ...p, annualCtc: e.target.value }))} className={`${InputClass} font-mono`} />
                </div>
                <div>
                  <label htmlFor="em-tax" className="block text-[12px] font-medium mb-1">Tax ID (Masked)</label>
                  <input id="em-tax" value={empDraft.taxIdMasked || ''} onChange={e => setEmpDraft(p => ({ ...p, taxIdMasked: e.target.value }))} className={`${InputClass} font-mono`} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="em-bank" className="block text-[12px] font-medium mb-1">Bank Account Last 4</label>
                  <input id="em-bank" value={empDraft.bankAccountLast4 || ''} onChange={e => setEmpDraft(p => ({ ...p, bankAccountLast4: e.target.value }))} className={`${InputClass} font-mono`} />
                </div>
                <div>
                  <label htmlFor="em-exit" className="block text-[12px] font-medium mb-1">Separation Reason</label>
                  <input id="em-exit" value={empDraft.exitReason || ''} onChange={e => setEmpDraft(p => ({ ...p, exitReason: e.target.value }))} className={InputClass} />
                </div>
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-[var(--ph-warning-bg)] text-[var(--ph-warning)] text-[12px] flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Sensitive HR fields can only be modified by Owner, Admin, or HR Admin roles.</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--ph-border)]">
            {selectedEmployee && employeeOverrides[selectedEmployee.userId] ? (
              <button
                type="button"
                onClick={() => {
                  setEmployeeOverrides(prev => {
                    const next = { ...prev };
                    delete next[selectedEmployee.userId];
                    return next;
                  });
                  setEmpEditorOpen(false);
                  toast(`Reset ${selectedEmployee.name} to directory defaults`, 'info');
                }}
                className="text-[12px] font-medium text-[var(--ph-text-muted)] hover:text-[var(--ph-error)]"
              >
                Reset to Directory Defaults
              </button>
            ) : <span />}
            <div className="flex gap-2">
              <button type="button" onClick={() => setEmpEditorOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>
                <Check className="w-4 h-4" /> Save Master
              </button>
            </div>
          </div>
        </form>
      </Drawer>

      {/* Batch Certificate Generation Modal */}
      <Modal open={batchOpen} onClose={() => setBatchOpen(false)} title="Batch Generate Certificates" subtitle="Generate letters for multiple employees simultaneously" maxWidth="max-w-lg">
        <div className="flex flex-col gap-4 text-[13px]">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="batch-tpl" className="block font-medium mb-1">Template</label>
              <select id="batch-tpl" value={batchTemplateId} onChange={e => setBatchTemplateId(e.target.value)} className={`${SelectClass} w-full py-2`}>
                {templates.map(t => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="batch-status" className="block font-medium mb-1">Initial Status</label>
              <select id="batch-status" value={batchStatus} onChange={e => setBatchStatus(e.target.value as 'Draft' | 'Pending Approval')} className={`${SelectClass} w-full py-2`}>
                <option value="Pending Approval">Submit for Approval</option>
                <option value="Draft">Save as Draft</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-medium text-[var(--ph-text-muted)]">Select Employees ({batchSelectedIds.length} / {employees.length})</span>
              <div className="flex gap-3">
                <button type="button" onClick={() => setBatchSelectedIds(employees.map(e => e.userId))} className="text-[var(--ph-brand)] hover:underline">
                  Select All
                </button>
                <button type="button" onClick={() => setBatchSelectedIds([])} className="text-[var(--ph-text-muted)] hover:underline">
                  Clear
                </button>
              </div>
            </div>
            <div className="max-h-[240px] overflow-y-auto border border-[var(--ph-border)] rounded-lg divide-y divide-[var(--ph-border)]">
              {employees.map(emp => {
                const checked = batchSelectedIds.includes(emp.userId);
                return (
                  <label key={emp.userId} className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-[var(--ph-surface-secondary)] cursor-pointer">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setBatchSelectedIds(prev =>
                            checked ? prev.filter(id => id !== emp.userId) : [...prev, emp.userId]
                          )
                        }
                        className="rounded accent-[var(--ph-brand)]"
                      />
                      <div className="min-w-0">
                        <div className="font-medium truncate">{emp.name}</div>
                        <div className="text-[11.5px] text-[var(--ph-text-muted)] truncate">{emp.employeeId} · {emp.department}</div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-[var(--ph-text-muted)] shrink-0">{emp.employmentStatus.split(' ')[0]}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--ph-border)]">
            <button type="button" onClick={() => setBatchOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="button" onClick={handleBatchGenerate} className={PrimaryBtn}>
              <Users className="w-4 h-4" /> Generate {batchSelectedIds.length} Certificate{batchSelectedIds.length === 1 ? '' : 's'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
