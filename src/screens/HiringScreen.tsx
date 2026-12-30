import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Briefcase,
  Calendar,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSignature,
  FileText,
  GitMerge,
  Kanban,
  List,
  Lock,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type {
  HiringApplication,
  HiringCandidate,
  HiringInterview,
  HiringJob,
  HiringModuleData,
  HiringOffer,
  HiringOutboxEvent,
  HiringPlanId,
  HiringRequisition,
  HiringScorecard,
  PipelineStageId,
} from '../types';
import {
  buildHrHandoffPayload,
  checkEntitlementLimit,
  computeAverageScore,
  computeFunnelMetrics,
  createOutboxEventWithDeliveries,
  DEFAULT_PIPELINE_STAGES,
  findDuplicateCandidates,
  getActivePluginsForExtension,
  HIRING_PLAN_ENTITLEMENTS,
  mergeCandidates,
  normalizeEmail,
  validateOfferTransition,
  validateResumeFileMeta,
  validateScorecardInput,
  validateStageTransition,
} from '../lib/hiringEngine';
import {
  downloadTextFile,
  escapeCsvCell,
  formatIsoDateNow,
  formatTimestampNow,
  generateId,
  getInitials,
} from '../lib/utils';
import {
  Avatar,
  Card,
  DangerBtn,
  Drawer,
  EmptyStateCard,
  InputClass,
  Modal,
  PrimaryBtn,
  SecondaryBtn,
  SelectClass,
  StatusLabel,
  SubNavBar,
} from '../components/ui';

function stageTone(stage: PipelineStageId): 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'primary' {
  switch (stage) {
    case 'Hired':
      return 'success';
    case 'Offer':
      return 'primary';
    case 'Interview':
    case 'Assessment':
      return 'info';
    case 'Shortlisted':
    case 'Screening':
      return 'warning';
    case 'Rejected':
      return 'danger';
    default:
      return 'neutral';
  }
}

function addMonthsLabel(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + months);
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

export const HiringScreen: React.FC = () => {
  const { state, screen, navigate, updateState, toast } = useApp();
  const { displayName, isPlatformAdmin } = useAuth();

  const tenantId = state.orgProfile.tenantId || 'TEN-MGC-001';
  const hiring = state.modules.hiring;
  const plugins = state.modules.plugins.plugins;
  const planLimits = HIRING_PLAN_ENTITLEMENTS[hiring.settings.planId];

  // Filter strictly by active tenantId for multi-tenant isolation posture
  const requisitions = useMemo(
    () => hiring.requisitions.filter(r => r.tenantId === tenantId),
    [hiring.requisitions, tenantId]
  );
  const jobs = useMemo(
    () => hiring.jobs.filter(j => j.tenantId === tenantId),
    [hiring.jobs, tenantId]
  );
  const candidates = useMemo(
    () => hiring.candidates.filter(c => c.tenantId === tenantId),
    [hiring.candidates, tenantId]
  );
  const applications = useMemo(
    () => hiring.applications.filter(a => a.tenantId === tenantId),
    [hiring.applications, tenantId]
  );
  const interviews = useMemo(
    () => hiring.interviews.filter(i => i.tenantId === tenantId),
    [hiring.interviews, tenantId]
  );
  const scorecards = useMemo(
    () => hiring.scorecards.filter(s => s.tenantId === tenantId),
    [hiring.scorecards, tenantId]
  );
  const offers = useMemo(
    () => hiring.offers.filter(o => o.tenantId === tenantId),
    [hiring.offers, tenantId]
  );
  const outboxEvents = useMemo(
    () => hiring.outboxEvents.filter(e => e.tenantId === tenantId),
    [hiring.outboxEvents, tenantId]
  );
  const activityLogs = useMemo(
    () => hiring.activityLogs.filter(l => l.tenantId === tenantId),
    [hiring.activityLogs, tenantId]
  );

  const duplicateGroups = useMemo(
    () => findDuplicateCandidates(hiring.candidates, tenantId),
    [hiring.candidates, tenantId]
  );
  const activeCandidatesCount = candidates.filter(c => c.status === 'Active').length;
  const activeJobsCount = jobs.filter(j => j.status === 'Published' || j.status === 'Pending Approval').length;
  const funnelMetrics = useMemo(
    () => computeFunnelMetrics(hiring.applications, tenantId),
    [hiring.applications, tenantId]
  );

  const dashboardWidgets = useMemo(
    () => getActivePluginsForExtension(plugins, 'hiring.dashboard.widget'),
    [plugins]
  );
  const candidateTabPlugins = useMemo(
    () => getActivePluginsForExtension(plugins, 'hiring.candidate.tab'),
    [plugins]
  );

  const mutateHiring = (
    updater: (prev: HiringModuleData, root: typeof state) => {
      hiring: HiringModuleData;
      approvals?: typeof state.approvals;
    }
  ) => {
    updateState(prev => {
      const result = updater(prev.modules.hiring, prev);
      return {
        ...prev,
        approvals: result.approvals ?? prev.approvals,
        modules: {
          ...prev.modules,
          hiring: result.hiring,
        },
      };
    });
  };

  const withLog = (
    prev: HiringModuleData,
    action: string,
    detail: string,
    category: 'core' | 'privacy' | 'approval' | 'plugin' | 'handoff' = 'core'
  ): HiringModuleData => ({
    ...prev,
    activityLogs: [
      {
        id: generateId('ha'),
        tenantId,
        action,
        detail,
        actor: displayName,
        timestamp: `${formatIsoDateNow()} · ${formatTimestampNow()}`,
        category,
      },
      ...prev.activityLogs,
    ].slice(0, 100),
  });

  const withOutbox = (
    prev: HiringModuleData,
    eventName: HiringOutboxEvent['eventName'],
    entityId: string,
    summary: string,
    payload: Record<string, string | number | boolean>
  ): HiringModuleData => {
    const evt = createOutboxEventWithDeliveries({
      id: generateId('evt'),
      eventName,
      tenantId,
      correlationId: generateId('cor'),
      entityId,
      summary,
      payload,
      createdAt: `${formatIsoDateNow()} · ${formatTimestampNow()}`,
      plugins,
    });
    return {
      ...prev,
      outboxEvents: [evt, ...prev.outboxEvents].slice(0, 60),
    };
  };

  const navItems = [
    { id: 'HIRE-01', label: 'Overview', active: screen === 'HIRE-01', onClick: () => navigate('HIRE-01') },
    { id: 'HIRE-02', label: `Requisitions (${requisitions.length})`, active: screen === 'HIRE-02', onClick: () => navigate('HIRE-02') },
    { id: 'HIRE-03', label: `Jobs (${jobs.length})`, active: screen === 'HIRE-03', onClick: () => navigate('HIRE-03') },
    { id: 'HIRE-04', label: `Candidates (${activeCandidatesCount})`, active: screen === 'HIRE-04', onClick: () => navigate('HIRE-04') },
    { id: 'HIRE-05', label: `Pipeline (${applications.length})`, active: screen === 'HIRE-05', onClick: () => navigate('HIRE-05') },
    { id: 'HIRE-06', label: `Interviews (${interviews.length})`, active: screen === 'HIRE-06', onClick: () => navigate('HIRE-06') },
    { id: 'HIRE-07', label: `Offers (${offers.length})`, active: screen === 'HIRE-07', onClick: () => navigate('HIRE-07') },
    { id: 'HIRE-08', label: 'Reports & Outbox', active: screen === 'HIRE-08', onClick: () => navigate('HIRE-08') },
    { id: 'HIRE-09', label: 'Settings & Plans', active: screen === 'HIRE-09', onClick: () => navigate('HIRE-09') },
  ];

  // --- Shared Local UI State ---
  // Requisitions
  const [reqModalOpen, setReqModalOpen] = useState(false);
  const [reqForm, setReqForm] = useState({
    title: '',
    department: state.departments[0]?.name || 'Platform Engineering',
    businessUnit: state.businessUnits[0]?.name || 'Global Shared Services',
    location: state.locations[0]?.name || 'New York HQ',
    headcount: '1',
    budgetMin: '110000',
    budgetMax: '140000',
    priority: 'Standard' as HiringRequisition['priority'],
    justification: '',
  });

  // Jobs & Careers Portal Preview
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [jobForm, setJobForm] = useState({
    title: '',
    department: state.departments[0]?.name || 'Platform Engineering',
    locations: 'New York HQ, Remote',
    employmentType: 'Full-Time' as HiringJob['employmentType'],
    workMode: 'Hybrid' as HiringJob['workMode'],
    salaryRange: '$100k – $130k USD',
    skills: 'TypeScript, SQL',
    description: '',
  });
  const [portalOpen, setPortalOpen] = useState(false);
  const [portalJobId, setPortalJobId] = useState<string>('');
  const [portalForm, setPortalForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    location: '',
    skills: '',
    resumeFileName: 'Candidate_Resume.pdf',
    consent: false,
  });

  // Candidates & Deduplication
  const [candSearch, setCandSearch] = useState('');
  const [candStatusFilter, setCandStatusFilter] = useState<'Active' | 'All' | 'Merged' | 'Anonymized'>('Active');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [mergePair, setMergePair] = useState<{ primaryId: string; duplicateId: string } | null>(null);
  const [eraseTarget, setEraseTarget] = useState<HiringCandidate | null>(null);

  // Pipeline & Applications
  const [pipelineView, setPipelineView] = useState<'kanban' | 'table'>('kanban');
  const [pipelineJobFilter, setPipelineJobFilter] = useState<string>('all');
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [appComment, setAppComment] = useState('');
  const [handoffApp, setHandoffApp] = useState<HiringApplication | null>(null);
  const [handoffStartDate, setHandoffStartDate] = useState('Feb 15, 2027');

  // Interviews & Scorecards
  const [intModalOpen, setIntModalOpen] = useState(false);
  const [intForm, setIntForm] = useState({
    applicationId: '',
    round: 'Technical & Systems Panel',
    scheduledAt: 'Jan 06, 2027 · 15:00 UTC',
    durationMin: '60',
    mode: 'Video' as HiringInterview['mode'],
    interviewer1: state.users[0]?.name || 'Kenji Sato',
    interviewer2: state.users[1]?.name || 'Elena Vance',
  });
  const [scorecardTarget, setScorecardTarget] = useState<HiringInterview | null>(null);
  const [scForm, setScForm] = useState({
    recommendation: 'Yes' as HiringScorecard['recommendation'],
    technicalScore: '4',
    communicationScore: '4',
    roleFitScore: '4',
    privateNotes: '',
  });

  // Offers
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [offerForm, setOfferForm] = useState({
    applicationId: '',
    baseSalary: '145000',
    bonusOrEquity: '10% annual target bonus',
    currency: 'USD',
    startDate: 'Feb 15, 2027',
    expiresAt: 'Jan 20, 2027',
  });

  // Settings local draft
  const [privacyDraft, setPrivacyDraft] = useState(hiring.settings.privacyNoticeText);
  const [retentionDraft, setRetentionDraft] = useState(String(hiring.settings.retentionMonths));

  const getJob = (id: string) => jobs.find(j => j.id === id);
  const getCandidate = (id: string) => candidates.find(c => c.id === id);
  const getApplication = (id: string) => applications.find(a => a.id === id);

  // --- Handlers ---
  const handleCreateRequisition = (e: React.FormEvent) => {
    e.preventDefault();
    const headcount = Number(reqForm.headcount);
    const budgetMin = Number(reqForm.budgetMin);
    const budgetMax = Number(reqForm.budgetMax);
    if (!reqForm.title.trim()) {
      toast('Requisition title is required.', 'warning');
      return;
    }
    if (!Number.isFinite(headcount) || headcount < 1) {
      toast('Headcount must be at least 1.', 'warning');
      return;
    }
    if (!Number.isFinite(budgetMin) || !Number.isFinite(budgetMax) || budgetMax < budgetMin || budgetMin <= 0) {
      toast('Budget max must be greater than or equal to a positive budget min.', 'warning');
      return;
    }
    const newReq: HiringRequisition = {
      id: generateId('req'),
      tenantId,
      code: `REQ-H-${Math.floor(200 + Math.random() * 700)}`,
      title: reqForm.title.trim(),
      department: reqForm.department,
      businessUnit: reqForm.businessUnit,
      location: reqForm.location,
      headcount,
      budgetMin,
      budgetMax,
      currency: 'USD',
      hiringManager: displayName,
      priority: reqForm.priority,
      justification: reqForm.justification.trim() || 'Business growth and operational continuity.',
      status: 'Draft',
      createdAt: formatIsoDateNow(),
    };
    mutateHiring(prev => ({
      hiring: withLog({ ...prev, requisitions: [newReq, ...prev.requisitions] }, 'Requisition Created', `${newReq.code} · ${newReq.title}`),
    }));
    setReqModalOpen(false);
    setReqForm(f => ({ ...f, title: '', justification: '' }));
    toast(`Created requisition ${newReq.code}`, 'success');
  };

  const submitReqForApproval = (req: HiringRequisition) => {
    const approvalId = generateId('ap');
    mutateHiring((prev, root) => ({
      approvals: [
        {
          id: approvalId,
          code: req.code,
          title: `Hiring Requisition: ${req.title} (${req.headcount} FTE)`,
          requester: displayName,
          department: req.department,
          amount: `$${req.budgetMin.toLocaleString()}–$${req.budgetMax.toLocaleString()} ${req.currency}`,
          slaRemaining: '2d 0h',
          status: 'Pending',
          urgent: req.priority === 'Critical',
          date: formatIsoDateNow(),
        },
        ...root.approvals,
      ],
      hiring: withLog(
        {
          ...prev,
          requisitions: prev.requisitions.map(r =>
            r.id === req.id ? { ...r, status: 'Pending Budget', linkedApprovalId: approvalId } : r
          ),
        },
        'Requisition Submitted',
        `${req.code} posted to Approval Inbox (WORK-04)`,
        'approval'
      ),
    }));
    toast(`${req.code} submitted to Approval Inbox`, 'info');
  };

  const updateReqStatus = (req: HiringRequisition, nextStatus: 'Approved' | 'Rejected') => {
    mutateHiring((prev, root) => {
      let nextHiring: HiringModuleData = {
        ...prev,
        requisitions: prev.requisitions.map(r => (r.id === req.id ? { ...r, status: nextStatus } : r)),
      };
      nextHiring = withLog(nextHiring, `Requisition ${nextStatus}`, `${req.code} marked ${nextStatus} by ${displayName}`, 'approval');
      if (nextStatus === 'Approved') {
        nextHiring = withOutbox(nextHiring, 'requisition.approved', req.id, `Requisition ${req.code} approved`, {
          requisitionCode: req.code,
          department: req.department,
          headcount: req.headcount,
        });
      }
      const nextApprovals = req.linkedApprovalId
        ? root.approvals.map(a =>
            a.id === req.linkedApprovalId ? { ...a, status: nextStatus, decidedBy: displayName } : a
          )
        : undefined;
      return { hiring: nextHiring, approvals: nextApprovals };
    });
    toast(`${req.code} ${nextStatus.toLowerCase()}`, nextStatus === 'Approved' ? 'success' : 'warning');
  };

  const convertReqToJob = (req: HiringRequisition) => {
    const job: HiringJob = {
      id: generateId('job'),
      tenantId,
      code: `JOB-${Math.floor(400 + Math.random() * 500)}`,
      requisitionId: req.id,
      title: req.title,
      department: req.department,
      locations: [req.location],
      employmentType: 'Full-Time',
      workMode: 'Hybrid',
      salaryRange: `$${Math.round(req.budgetMin / 1000)}k – $${Math.round(req.budgetMax / 1000)}k ${req.currency}`,
      skills: ['Domain Expertise', 'Collaboration'],
      description: req.justification,
      status: 'Draft',
      owner: req.hiringManager,
    };
    mutateHiring(prev => ({
      hiring: withOutbox(
        withLog(
          {
            ...prev,
            jobs: [job, ...prev.jobs],
            requisitions: prev.requisitions.map(r =>
              r.id === req.id ? { ...r, status: 'Converted', linkedJobId: job.id } : r
            ),
          },
          'Converted Requisition to Job',
          `${req.code} → ${job.code} (Draft)`
        ),
        'job.created',
        job.id,
        `Draft job ${job.code} created from ${req.code}`,
        { jobCode: job.code, requisitionCode: req.code, department: job.department }
      ),
    }));
    toast(`Created draft job ${job.code} from ${req.code}`, 'success');
    navigate('HIRE-03');
  };

  const handleCreateJob = (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobForm.title.trim()) {
      toast('Job title is required.', 'warning');
      return;
    }
    const job: HiringJob = {
      id: generateId('job'),
      tenantId,
      code: `JOB-${Math.floor(400 + Math.random() * 500)}`,
      title: jobForm.title.trim(),
      department: jobForm.department,
      locations: jobForm.locations.split(',').map(s => s.trim()).filter(Boolean),
      employmentType: jobForm.employmentType,
      workMode: jobForm.workMode,
      salaryRange: jobForm.salaryRange.trim(),
      skills: jobForm.skills.split(',').map(s => s.trim()).filter(Boolean),
      description: jobForm.description.trim() || 'Role description pending hiring manager review.',
      status: 'Draft',
      owner: displayName,
    };
    mutateHiring(prev => ({
      hiring: withOutbox(
        withLog({ ...prev, jobs: [job, ...prev.jobs] }, 'Job Created', `${job.code} · ${job.title}`),
        'job.created',
        job.id,
        `Job ${job.code} created as Draft`,
        { jobCode: job.code, department: job.department }
      ),
    }));
    setJobModalOpen(false);
    setJobForm(f => ({ ...f, title: '', description: '' }));
    toast(`Created draft job ${job.code}`, 'success');
  };

  const setJobStatus = (job: HiringJob, status: HiringJob['status']) => {
    if (status === 'Published' && job.status !== 'Published') {
      const check = checkEntitlementLimit(hiring.settings.planId, 'jobs', activeJobsCount);
      if (!check.allowed) {
        toast(check.message || 'Active job limit reached.', 'warning');
        return;
      }
    }
    mutateHiring(prev => {
      let next = withLog(
        {
          ...prev,
          jobs: prev.jobs.map(j =>
            j.id === job.id ? { ...j, status, publishedAt: status === 'Published' ? formatIsoDateNow() : j.publishedAt } : j
          ),
        },
        `Job ${status}`,
        `${job.code} · ${job.title}`
      );
      if (status === 'Published') {
        next = withOutbox(next, 'job.published', job.id, `Job ${job.code} published to Careers Portal`, {
          jobCode: job.code,
          department: job.department,
          workMode: job.workMode,
        });
      }
      return { hiring: next };
    });
    toast(`${job.code} marked ${status}`, status === 'Published' ? 'success' : 'info');
  };

  const handlePortalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const job = jobs.find(j => j.id === portalJobId && j.status === 'Published');
    if (!job) {
      toast('Select a published job to apply.', 'warning');
      return;
    }
    if (!portalForm.fullName.trim() || !portalForm.email.trim()) {
      toast('Full name and email are required.', 'warning');
      return;
    }
    const emailNorm = normalizeEmail(portalForm.email);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      toast('Enter a valid email address.', 'warning');
      return;
    }
    const fileCheck = validateResumeFileMeta(portalForm.resumeFileName);
    if (!fileCheck.ok) {
      toast(fileCheck.error, 'warning');
      return;
    }
    if (!portalForm.consent) {
      toast('You must accept the privacy notice before submitting.', 'warning');
      return;
    }

    const existing = candidates.find(c => c.status === 'Active' && c.normalizedEmail === emailNorm);
    if (!existing) {
      const cap = checkEntitlementLimit(hiring.settings.planId, 'candidates', activeCandidatesCount);
      if (!cap.allowed) {
        toast(cap.message || 'Candidate quota reached.', 'warning');
        return;
      }
    }

    const candId = existing ? existing.id : generateId('cand');
    const appId = generateId('app');
    const appCode = `APP-${Math.floor(910 + Math.random() * 90)}`;
    const nowLabel = `${formatIsoDateNow()} · ${formatTimestampNow()}`;

    const newApp: HiringApplication = {
      id: appId,
      tenantId,
      code: appCode,
      jobId: job.id,
      candidateId: candId,
      stage: 'Applied',
      appliedAt: formatIsoDateNow(),
      updatedAt: formatIsoDateNow(),
      stageHistory: [{ id: generateId('sh'), fromStage: null, toStage: 'Applied', actor: 'Careers Portal', timestamp: nowLabel }],
      comments: [],
    };

    mutateHiring(prev => {
      let nextCandidates = prev.candidates;
      if (!existing) {
        const newCand: HiringCandidate = {
          id: candId,
          tenantId,
          fullName: portalForm.fullName.trim(),
          email: portalForm.email.trim(),
          normalizedEmail: emailNorm,
          phone: portalForm.phone.trim() || 'Not provided',
          location: portalForm.location.trim() || 'Unspecified',
          source: 'Careers Portal',
          skills: portalForm.skills.split(',').map(s => s.trim()).filter(Boolean),
          resumeFileName: portalForm.resumeFileName.trim(),
          consentGranted: true,
          consentTimestamp: nowLabel,
          retentionUntil: addMonthsLabel(prev.settings.retentionMonths),
          status: 'Active',
          createdAt: formatIsoDateNow(),
        };
        nextCandidates = [newCand, ...prev.candidates];
      }
      let next = withLog(
        { ...prev, candidates: nextCandidates, applications: [newApp, ...prev.applications] },
        existing ? 'Repeat Application Linked' : 'Application Submitted',
        `${appCode} for ${job.code} via Careers Portal Preview`
      );
      next = withOutbox(next, 'application.submitted', appId, `Application ${appCode} submitted for ${job.code}`, {
        applicationCode: appCode,
        jobCode: job.code,
        source: 'Careers Portal',
        matchedExisting: Boolean(existing),
      });
      return { hiring: next };
    });

    setPortalOpen(false);
    setPortalForm({ fullName: '', email: '', phone: '', location: '', skills: '', resumeFileName: 'Candidate_Resume.pdf', consent: false });
    toast(
      existing
        ? `Application ${appCode} linked to existing candidate (${existing.fullName})`
        : `Application ${appCode} submitted (preview)`,
      'success'
    );
  };

  const handleConfirmMerge = () => {
    if (!mergePair) return;
    const res = mergeCandidates(hiring.candidates, hiring.applications, mergePair.primaryId, mergePair.duplicateId, tenantId);
    if (!res.ok) {
      toast(res.error, 'danger');
      return;
    }
    mutateHiring(prev => ({
      hiring: withLog(
        { ...prev, candidates: res.candidates, applications: res.applications },
        'Candidates Merged',
        `Merged ${mergePair.duplicateId} into ${mergePair.primaryId} (${res.movedApplicationsCount} application(s) moved)`,
        'privacy'
      ),
    }));
    setMergePair(null);
    toast(`Merged duplicate candidate (${res.movedApplicationsCount} app moved)`, 'success');
  };

  const handleAnonymizeCandidate = (cand: HiringCandidate) => {
    mutateHiring(prev => ({
      hiring: withLog(
        {
          ...prev,
          candidates: prev.candidates.map(c =>
            c.id === cand.id
              ? {
                  ...c,
                  fullName: `Anonymized Candidate (${c.id.slice(-4)})`,
                  email: `erased+${c.id}@redacted.invalid`,
                  normalizedEmail: `erased+${c.id}@redacted.invalid`,
                  phone: 'Redacted',
                  location: 'Redacted',
                  resumeFileName: undefined,
                  skills: [],
                  status: 'Anonymized',
                }
              : c
          ),
        },
        'Candidate Anonymized (DSR)',
        `Personal identifiers erased for ${cand.id}; immutable audit log retained`,
        'privacy'
      ),
    }));
    setEraseTarget(null);
    setSelectedCandidateId(null);
    toast('Candidate personal data anonymized (audit ledger preserved)', 'warning');
  };

  const handleMoveStage = (app: HiringApplication, toStage: PipelineStageId) => {
    const check = validateStageTransition(app.stage, toStage);
    if (!check.ok) {
      toast(check.reason, 'warning');
      return;
    }
    const nowLabel = `${formatIsoDateNow()} · ${formatTimestampNow()}`;
    const job = getJob(app.jobId);
    mutateHiring(prev => {
      let next: HiringModuleData = {
        ...prev,
        applications: prev.applications.map(a =>
          a.id === app.id
            ? {
                ...a,
                stage: toStage,
                updatedAt: formatIsoDateNow(),
                stageHistory: [
                  ...a.stageHistory,
                  { id: generateId('sh'), fromStage: a.stage, toStage, actor: displayName, timestamp: nowLabel },
                ],
              }
            : a
        ),
      };
      next = withLog(next, 'Stage Changed', `${app.code}: ${app.stage} → ${toStage}`);
      const evtName: HiringOutboxEvent['eventName'] =
        toStage === 'Hired'
          ? 'candidate.hired'
          : toStage === 'Shortlisted'
          ? 'application.shortlisted'
          : 'application.stage_changed';
      next = withOutbox(next, evtName, app.id, `${app.code} moved ${app.stage} → ${toStage}`, {
        applicationCode: app.code,
        jobCode: job?.code || app.jobId,
        fromStage: app.stage,
        toStage,
      });
      return { hiring: next };
    });
    toast(`${app.code} moved to ${toStage}`, toStage === 'Hired' ? 'success' : 'info');
  };

  const handleRetryDelivery = (eventId: string, pluginId: string) => {
    const plg = plugins.find(p => p.id === pluginId);
    if (!plg || plg.lifecycleState === 'FAILED' || plg.health === 'Failing') {
      toast('Plugin is still FAILED. Recover it in Shared Plugin Manager (PLG-02) before retrying.', 'warning');
      return;
    }
    mutateHiring(prev => ({
      hiring: withLog(
        {
          ...prev,
          outboxEvents: prev.outboxEvents.map(ev =>
            ev.id !== eventId
              ? ev
              : {
                  ...ev,
                  deliveries: ev.deliveries.map(d =>
                    d.pluginId === pluginId
                      ? { ...d, status: 'Delivered', attempts: d.attempts + 1, error: undefined, deliveredAt: `${formatIsoDateNow()} · ${formatTimestampNow()}` }
                      : d
                  ),
                }
          ),
        },
        'Outbox Delivery Retried',
        `Event ${eventId} redelivered to ${plg.name}`,
        'plugin'
      ),
    }));
    toast(`Retried delivery to ${plg.name}`, 'success');
  };

  const handleCreateInterview = (e: React.FormEvent) => {
    e.preventDefault();
    const app = getApplication(intForm.applicationId);
    if (!app) {
      toast('Select an application to schedule.', 'warning');
      return;
    }
    const newInt: HiringInterview = {
      id: generateId('int'),
      tenantId,
      applicationId: app.id,
      round: intForm.round.trim() || 'Interview Round',
      scheduledAt: intForm.scheduledAt.trim(),
      durationMin: Number(intForm.durationMin) || 45,
      interviewers: [intForm.interviewer1, intForm.interviewer2].filter(Boolean),
      mode: intForm.mode,
      meetingLink: intForm.mode === 'Video' ? `https://meet.admcon.example/hiring/${app.code.toLowerCase()}` : undefined,
      status: 'Scheduled',
    };
    mutateHiring(prev => ({
      hiring: withOutbox(
        withLog({ ...prev, interviews: [newInt, ...prev.interviews] }, 'Interview Scheduled', `${newInt.round} for ${app.code}`),
        'interview.scheduled',
        newInt.id,
        `Interview scheduled for ${app.code} (${newInt.round})`,
        { applicationCode: app.code, round: newInt.round, mode: newInt.mode }
      ),
    }));
    setIntModalOpen(false);
    toast(`Scheduled interview for ${app.code}`, 'success');
  };

  const handleSubmitScorecard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scorecardTarget || scorecardTarget.tenantId !== tenantId) return;
    const technicalScore = Number(scForm.technicalScore);
    const communicationScore = Number(scForm.communicationScore);
    const roleFitScore = Number(scForm.roleFitScore);
    const scCheck = validateScorecardInput({
      recommendation: scForm.recommendation,
      technicalScore,
      communicationScore,
      roleFitScore,
    });
    if (!scCheck.ok) {
      toast(scCheck.error, 'warning');
      return;
    }
    const sc: HiringScorecard = {
      id: generateId('sc'),
      tenantId,
      interviewId: scorecardTarget.id,
      applicationId: scorecardTarget.applicationId,
      reviewer: displayName,
      recommendation: scForm.recommendation,
      technicalScore,
      communicationScore,
      roleFitScore,
      privateNotes: scForm.privateNotes.trim().slice(0, 2000),
      submittedAt: `${formatIsoDateNow()} · ${formatTimestampNow()}`,
    };
    const app = getApplication(scorecardTarget.applicationId);
    mutateHiring(prev => ({
      hiring: withOutbox(
        withLog(
          {
            ...prev,
            scorecards: [sc, ...prev.scorecards],
            interviews: prev.interviews.map(i => (i.id === scorecardTarget.id ? { ...i, status: 'Completed' } : i)),
          },
          'Scorecard Submitted',
          `${sc.recommendation} submitted for ${app?.code || scorecardTarget.applicationId}`
        ),
        'scorecard.submitted',
        sc.id,
        `Scorecard submitted for ${app?.code || scorecardTarget.applicationId}`,
        { recommendation: sc.recommendation, applicationCode: app?.code || '' }
      ),
    }));
    setScorecardTarget(null);
    setScForm({ recommendation: 'Yes', technicalScore: '4', communicationScore: '4', roleFitScore: '4', privateNotes: '' });
    toast('Structured scorecard saved (private notes excluded from HR handoff)', 'success');
  };

  const handleCreateOffer = (e: React.FormEvent) => {
    e.preventDefault();
    const app = getApplication(offerForm.applicationId);
    if (!app || app.tenantId !== tenantId) {
      toast('Select a valid candidate application in the active tenant.', 'warning');
      return;
    }
    const baseSalary = Number(offerForm.baseSalary);
    if (!Number.isFinite(baseSalary) || baseSalary <= 0) {
      toast('Base salary must be a positive number.', 'warning');
      return;
    }
    const prevVersions = offers.filter(o => o.applicationId === app.id).length;
    const offer: HiringOffer = {
      id: generateId('off'),
      tenantId,
      code: `OFF-${Math.floor(410 + Math.random() * 500)}`,
      applicationId: app.id,
      version: prevVersions + 1,
      baseSalary,
      bonusOrEquity: offerForm.bonusOrEquity.trim(),
      currency: offerForm.currency,
      startDate: offerForm.startDate,
      expiresAt: offerForm.expiresAt,
      status: hiring.settings.requireOfferApproval ? 'Pending Approval' : 'Approved',
      linkedApprovalId: hiring.settings.requireOfferApproval ? generateId('ap') : undefined,
      updatedAt: `${formatIsoDateNow()} · ${formatTimestampNow()}`,
    };
    mutateHiring((prev, root) => ({
      approvals:
        offer.linkedApprovalId
          ? [
              {
                id: offer.linkedApprovalId,
                code: offer.code,
                title: `Hiring Offer: ${app.code} (v${offer.version})`,
                requester: displayName,
                department: getJob(app.jobId)?.department || 'Hiring',
                amount: `${offer.currency} ${offer.baseSalary.toLocaleString()}`,
                slaRemaining: '1d 12h',
                status: 'Pending',
                urgent: true,
                date: formatIsoDateNow(),
              },
              ...root.approvals,
            ]
          : undefined,
      hiring: withOutbox(
        withLog({ ...prev, offers: [offer, ...prev.offers] }, 'Offer Created', `${offer.code} v${offer.version} for ${app.code}`, 'approval'),
        'offer.created',
        offer.id,
        `Offer ${offer.code} created for ${app.code}`,
        { offerCode: offer.code, applicationCode: app.code, version: offer.version }
      ),
    }));
    setOfferModalOpen(false);
    toast(`Created offer ${offer.code} (${offer.status})`, 'success');
  };

  const updateOfferStatus = (offer: HiringOffer, nextStatus: HiringOffer['status']) => {
    if (offer.tenantId !== tenantId) {
      toast('Cross-tenant offer mutation blocked.', 'danger');
      return;
    }
    const transitionCheck = validateOfferTransition(offer.status, nextStatus);
    if (!transitionCheck.ok) {
      toast(transitionCheck.reason, 'warning');
      return;
    }
    const app = getApplication(offer.applicationId);
    mutateHiring((prev, root) => {
      let nextApps = prev.applications;
      if (nextStatus === 'Accepted' && app && app.stage !== 'Hired') {
        nextApps = prev.applications.map(a =>
          a.id === app.id
            ? {
                ...a,
                stage: 'Hired',
                updatedAt: formatIsoDateNow(),
                stageHistory: [
                  ...a.stageHistory,
                  {
                    id: generateId('sh'),
                    fromStage: a.stage,
                    toStage: 'Hired',
                    actor: displayName,
                    timestamp: `${formatIsoDateNow()} · ${formatTimestampNow()}`,
                    note: `Auto-advanced on ${offer.code} acceptance`,
                  },
                ],
              }
            : a
        );
      }
      let next = withLog(
        {
          ...prev,
          applications: nextApps,
          offers: prev.offers.map(o =>
            o.id === offer.id ? { ...o, status: nextStatus, updatedAt: `${formatIsoDateNow()} · ${formatTimestampNow()}` } : o
          ),
        },
        `Offer ${nextStatus}`,
        `${offer.code} marked ${nextStatus}`,
        'approval'
      );
      if (nextStatus === 'Accepted') {
        next = withOutbox(next, 'offer.accepted', offer.id, `Offer ${offer.code} accepted — candidate hired`, {
          offerCode: offer.code,
          applicationCode: app?.code || '',
        });
        if (app) {
          next = withOutbox(next, 'candidate.hired', app.id, `${app.code} transitioned to Hired`, {
            applicationCode: app.code,
          });
        }
      }
      const nextApprovals =
        offer.linkedApprovalId && (nextStatus === 'Approved' || nextStatus === 'Withdrawn')
          ? root.approvals.map(a =>
              a.id === offer.linkedApprovalId
                ? { ...a, status: nextStatus === 'Approved' ? ('Approved' as const) : ('Rejected' as const), decidedBy: displayName }
                : a
            )
          : undefined;
      return { hiring: next, approvals: nextApprovals };
    });
    toast(`${offer.code} marked ${nextStatus}`, nextStatus === 'Accepted' ? 'success' : 'info');
  };

  // --- Screen Renders ---

  // HIRE-02 Requisitions
  if (screen === 'HIRE-02') {
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Headcount requests and budget approvals" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[24px] font-semibold tracking-tight">Requisitions</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Headcount requests link directly to the platform Approval Inbox before conversion into draft jobs.
            </p>
          </div>
          <button type="button" onClick={() => setReqModalOpen(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> New Requisition
          </button>
        </div>

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Requisition</th>
                <th className="px-5 py-3 font-medium">Department / Unit</th>
                <th className="px-5 py-3 font-medium">Budget Band</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {requisitions.map(r => (
                <tr key={r.id}>
                  <td className="px-5 py-3.5">
                    <div className="font-medium">{r.title}</div>
                    <div className="font-mono text-[11.5px] text-[var(--ph-text-muted)]">
                      {r.code} · {r.headcount} FTE · {r.location}
                    </div>
                  </td>
                  <td className="px-5 py-3.5">
                    <div>{r.department}</div>
                    <div className="text-[12px] text-[var(--ph-text-muted)]">{r.hiringManager}</div>
                  </td>
                  <td className="px-5 py-3.5 tabular-nums">
                    ${r.budgetMin.toLocaleString()} – ${r.budgetMax.toLocaleString()} {r.currency}
                  </td>
                  <td className="px-5 py-3.5">
                    <StatusLabel
                      status={r.status}
                      tone={
                        r.status === 'Approved' || r.status === 'Converted'
                          ? 'success'
                          : r.status === 'Rejected'
                          ? 'danger'
                          : r.status === 'Draft'
                          ? 'neutral'
                          : 'warning'
                      }
                    />
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      {r.status === 'Draft' && (
                        <button type="button" onClick={() => submitReqForApproval(r)} className={PrimaryBtn}>
                          Submit Approval
                        </button>
                      )}
                      {(r.status === 'Pending Budget' || r.status === 'Pending HR') && (
                        <>
                          <button type="button" onClick={() => updateReqStatus(r, 'Approved')} className={PrimaryBtn}>
                            Approve
                          </button>
                          <button type="button" onClick={() => updateReqStatus(r, 'Rejected')} className={SecondaryBtn}>
                            Reject
                          </button>
                        </>
                      )}
                      {r.status === 'Approved' && (
                        <button type="button" onClick={() => convertReqToJob(r)} className={PrimaryBtn}>
                          Convert to Job
                        </button>
                      )}
                      {r.status === 'Converted' && (
                        <button type="button" onClick={() => navigate('HIRE-03')} className={SecondaryBtn}>
                          View Job
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>

        <Modal open={reqModalOpen} onClose={() => setReqModalOpen(false)} title="Create Hiring Requisition" subtitle="NEW HEADCOUNT REQUEST">
          <form onSubmit={handleCreateRequisition} className="flex flex-col gap-3.5 text-[13px]">
            <div>
              <label htmlFor="req-title" className="block font-medium mb-1">Role Title</label>
              <input id="req-title" required value={reqForm.title} onChange={e => setReqForm({ ...reqForm, title: e.target.value })} placeholder="e.g. Staff Security Engineer" className={InputClass} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="req-dept" className="block font-medium mb-1">Department</label>
                <select id="req-dept" value={reqForm.department} onChange={e => setReqForm({ ...reqForm, department: e.target.value })} className={`${SelectClass} w-full`}>
                  {state.departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="req-loc" className="block font-medium mb-1">Location</label>
                <select id="req-loc" value={reqForm.location} onChange={e => setReqForm({ ...reqForm, location: e.target.value })} className={`${SelectClass} w-full`}>
                  {state.locations.map(l => <option key={l.id} value={l.name}>{l.name}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="req-hc" className="block font-medium mb-1">Headcount</label>
                <input id="req-hc" type="number" min={1} value={reqForm.headcount} onChange={e => setReqForm({ ...reqForm, headcount: e.target.value })} className={InputClass} />
              </div>
              <div>
                <label htmlFor="req-bmin" className="block font-medium mb-1">Min (USD)</label>
                <input id="req-bmin" type="number" min={1} value={reqForm.budgetMin} onChange={e => setReqForm({ ...reqForm, budgetMin: e.target.value })} className={InputClass} />
              </div>
              <div>
                <label htmlFor="req-bmax" className="block font-medium mb-1">Max (USD)</label>
                <input id="req-bmax" type="number" min={1} value={reqForm.budgetMax} onChange={e => setReqForm({ ...reqForm, budgetMax: e.target.value })} className={InputClass} />
              </div>
            </div>
            <div>
              <label htmlFor="req-pri" className="block font-medium mb-1">Priority</label>
              <select id="req-pri" value={reqForm.priority} onChange={e => setReqForm({ ...reqForm, priority: e.target.value as HiringRequisition['priority'] })} className={`${SelectClass} w-full`}>
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Standard">Standard</option>
              </select>
            </div>
            <div>
              <label htmlFor="req-just" className="block font-medium mb-1">Justification</label>
              <textarea id="req-just" rows={3} value={reqForm.justification} onChange={e => setReqForm({ ...reqForm, justification: e.target.value })} className={InputClass} placeholder="Why this headcount is required now..." />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReqModalOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Create Draft</button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // HIRE-03 Jobs & Public Careers Portal Preview
  if (screen === 'HIRE-03') {
    const publishedJobs = jobs.filter(j => j.status === 'Published');
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Manage open roles and careers preview" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[24px] font-semibold tracking-tight">Jobs &amp; Careers Portal</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Active/published quota: <strong className="tabular-nums">{activeJobsCount} / {planLimits.maxActiveJobs}</strong> ({planLimits.label}).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setPortalJobId(publishedJobs[0]?.id || '');
                setPortalOpen(true);
              }}
              className={SecondaryBtn}
            >
              <ExternalLink className="w-4 h-4" /> Careers Portal Preview
            </button>
            <button type="button" onClick={() => setJobModalOpen(true)} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> Create Job
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {jobs.map(j => {
            const count = applications.filter(a => a.jobId === j.id).length;
            return (
              <Card key={j.id} className="p-5 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[11.5px] text-[var(--ph-text-muted)]">{j.code} · {j.department}</div>
                    <h2 className="font-display text-[17px] font-semibold mt-0.5">{j.title}</h2>
                  </div>
                  <StatusLabel
                    status={j.status}
                    tone={j.status === 'Published' ? 'success' : j.status === 'Paused' ? 'warning' : j.status === 'Closed' ? 'danger' : 'neutral'}
                  />
                </div>
                <p className="text-[13px] text-[var(--ph-text-secondary)] leading-relaxed">{j.description}</p>
                <div className="text-[12px] text-[var(--ph-text-muted)]">
                  {j.locations.join(' / ')} · {j.workMode} · {j.salaryRange} · <strong className="tabular-nums">{count} applicant(s)</strong>
                </div>
                <div className="mt-auto pt-3 border-t border-[var(--ph-border)] flex flex-wrap gap-2">
                  {j.status !== 'Published' && j.status !== 'Closed' && (
                    <button type="button" onClick={() => setJobStatus(j, 'Published')} className={PrimaryBtn}>Publish</button>
                  )}
                  {j.status === 'Published' && (
                    <button type="button" onClick={() => setJobStatus(j, 'Paused')} className={SecondaryBtn}>Pause</button>
                  )}
                  {j.status !== 'Closed' && (
                    <button type="button" onClick={() => setJobStatus(j, 'Closed')} className={SecondaryBtn}>Close</button>
                  )}
                  <button type="button" onClick={() => { setPipelineJobFilter(j.id); navigate('HIRE-05'); }} className={SecondaryBtn}>
                    View Pipeline ({count})
                  </button>
                </div>
              </Card>
            );
          })}
        </div>

        {/* Create Job Modal */}
        <Modal open={jobModalOpen} onClose={() => setJobModalOpen(false)} title="Create Job Posting" subtitle="HIRE-03 · DRAFT JOB">
          <form onSubmit={handleCreateJob} className="flex flex-col gap-3.5 text-[13px]">
            <div>
              <label htmlFor="job-title" className="block font-medium mb-1">Title</label>
              <input id="job-title" required value={jobForm.title} onChange={e => setJobForm({ ...jobForm, title: e.target.value })} className={InputClass} placeholder="e.g. Cloud Platform Engineer" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="job-dept" className="block font-medium mb-1">Department</label>
                <select id="job-dept" value={jobForm.department} onChange={e => setJobForm({ ...jobForm, department: e.target.value })} className={`${SelectClass} w-full`}>
                  {state.departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="job-mode" className="block font-medium mb-1">Work Mode</label>
                <select id="job-mode" value={jobForm.workMode} onChange={e => setJobForm({ ...jobForm, workMode: e.target.value as HiringJob['workMode'] })} className={`${SelectClass} w-full`}>
                  <option>Remote</option><option>Hybrid</option><option>On-Site</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="job-loc" className="block font-medium mb-1">Locations (comma-separated)</label>
                <input id="job-loc" value={jobForm.locations} onChange={e => setJobForm({ ...jobForm, locations: e.target.value })} className={InputClass} />
              </div>
              <div>
                <label htmlFor="job-sal" className="block font-medium mb-1">Salary Range</label>
                <input id="job-sal" value={jobForm.salaryRange} onChange={e => setJobForm({ ...jobForm, salaryRange: e.target.value })} className={InputClass} />
              </div>
            </div>
            <div>
              <label htmlFor="job-skills" className="block font-medium mb-1">Skills</label>
              <input id="job-skills" value={jobForm.skills} onChange={e => setJobForm({ ...jobForm, skills: e.target.value })} className={InputClass} />
            </div>
            <div>
              <label htmlFor="job-desc" className="block font-medium mb-1">Role Description</label>
              <textarea id="job-desc" rows={3} value={jobForm.description} onChange={e => setJobForm({ ...jobForm, description: e.target.value })} className={InputClass} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setJobModalOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Save Draft</button>
            </div>
          </form>
        </Modal>

        {/* Public Careers Portal Preview Modal */}
        <Modal open={portalOpen} onClose={() => setPortalOpen(false)} title="Public Careers Portal Preview" subtitle="ISOLATED APPLICANT FORM · NO INTERNAL DATA EXPOSED" maxWidth="max-w-xl">
          {publishedJobs.length === 0 ? (
            <p className="text-[13px] text-[var(--ph-text-secondary)]">Publish at least one job to preview the external applicant form.</p>
          ) : (
            <form onSubmit={handlePortalSubmit} className="flex flex-col gap-3.5 text-[13px]">
              <div>
                <label htmlFor="portal-job" className="block font-medium mb-1">Open Role</label>
                <select id="portal-job" value={portalJobId} onChange={e => setPortalJobId(e.target.value)} className={`${SelectClass} w-full`}>
                  {publishedJobs.map(j => <option key={j.id} value={j.id}>{j.code} · {j.title} ({j.workMode})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="portal-name" className="block font-medium mb-1">Full Name</label>
                  <input id="portal-name" required value={portalForm.fullName} onChange={e => setPortalForm({ ...portalForm, fullName: e.target.value })} className={InputClass} placeholder="Jordan Patel" />
                </div>
                <div>
                  <label htmlFor="portal-email" className="block font-medium mb-1">Email Address</label>
                  <input id="portal-email" type="email" required value={portalForm.email} onChange={e => setPortalForm({ ...portalForm, email: e.target.value })} className={InputClass} placeholder="jordan@example.com" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="portal-phone" className="block font-medium mb-1">Phone</label>
                  <input id="portal-phone" value={portalForm.phone} onChange={e => setPortalForm({ ...portalForm, phone: e.target.value })} className={InputClass} placeholder="+1 (555) 010-2200" />
                </div>
                <div>
                  <label htmlFor="portal-loc" className="block font-medium mb-1">Location</label>
                  <input id="portal-loc" value={portalForm.location} onChange={e => setPortalForm({ ...portalForm, location: e.target.value })} className={InputClass} placeholder="Toronto, CA" />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="portal-skills" className="block font-medium mb-1">Key Skills</label>
                  <input id="portal-skills" value={portalForm.skills} onChange={e => setPortalForm({ ...portalForm, skills: e.target.value })} className={InputClass} placeholder="React, TypeScript, Go" />
                </div>
                <div>
                  <label htmlFor="portal-cv" className="block font-medium mb-1">Resume File (.pdf / .doc / .docx)</label>
                  <input id="portal-cv" value={portalForm.resumeFileName} onChange={e => setPortalForm({ ...portalForm, resumeFileName: e.target.value })} className={InputClass} />
                </div>
              </div>
              <label className="flex items-start gap-2.5 p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] cursor-pointer text-[12px]">
                <input type="checkbox" checked={portalForm.consent} onChange={e => setPortalForm({ ...portalForm, consent: e.target.checked })} className="mt-0.5" />
                <span>{hiring.settings.privacyNoticeText}</span>
              </label>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setPortalOpen(false)} className={SecondaryBtn}>Cancel</button>
                <button type="submit" className={PrimaryBtn}><Send className="w-3.5 h-3.5" /> Submit Application (Preview)</button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    );
  }

  // HIRE-04 Candidates & Deduplication
  if (screen === 'HIRE-04') {
    const q = candSearch.trim().toLowerCase();
    const visibleCandidates = candidates.filter(c => {
      const matchStatus = candStatusFilter === 'All' || c.status === candStatusFilter;
      const matchQ =
        !q ||
        c.fullName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.skills.some(s => s.toLowerCase().includes(q));
      return matchStatus && matchQ;
    });
    const selectedCand = candidates.find(c => c.id === selectedCandidateId) || null;

    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Candidate profiles, duplicate checks, and privacy" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[24px] font-semibold tracking-tight">Candidates</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Tenant-scoped normalized email deduplication (Decision D-04) with controlled manual merging and DSR controls.
            </p>
          </div>
          <span className="text-[12px] text-[var(--ph-text-muted)] tabular-nums">
            Active quota: {activeCandidatesCount} / {planLimits.maxCandidates}
          </span>
        </div>

        {duplicateGroups.length > 0 && (
          <Card className="p-4 border-[var(--ph-warning)] bg-[var(--ph-warning-bg)] flex flex-col gap-3">
            <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[var(--ph-warning)]">
              <GitMerge className="w-4 h-4" />
              {duplicateGroups.length} potential duplicate email group(s) detected in {tenantId}
            </div>
            {duplicateGroups.map(grp => (
              <div key={grp.normalizedEmail} className="flex flex-wrap items-center justify-between gap-3 bg-[var(--ph-surface)] rounded-lg p-3 border border-[var(--ph-border)] text-[13px]">
                <div>
                  <span className="font-mono text-[12px] text-[var(--ph-brand)]">{grp.normalizedEmail}</span>
                  <div className="text-[var(--ph-text-secondary)] mt-0.5">
                    {grp.candidates.map(c => `${c.fullName} (${c.id})`).join(' · ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMergePair({ primaryId: grp.candidates[0].id, duplicateId: grp.candidates[1].id })}
                  className={PrimaryBtn}
                >
                  <GitMerge className="w-3.5 h-3.5" /> Review &amp; Merge
                </button>
              </div>
            ))}
          </Card>
        )}

        <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="w-4 h-4 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input value={candSearch} onChange={e => setCandSearch(e.target.value)} placeholder="Search by name, email, or skill..." className={`${InputClass} pl-9 py-1.5 text-[13px]`} />
          </div>
          <select value={candStatusFilter} onChange={e => setCandStatusFilter(e.target.value as typeof candStatusFilter)} className={`${SelectClass} py-1.5`}>
            <option value="Active">Active Only</option>
            <option value="All">All Records</option>
            <option value="Merged">Merged</option>
            <option value="Anonymized">Anonymized</option>
          </select>
        </Card>

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Candidate</th>
                <th className="px-5 py-3 font-medium">Source &amp; Retention</th>
                <th className="px-5 py-3 font-medium">Applications</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {visibleCandidates.map(c => {
                const appCount = applications.filter(a => a.candidateId === c.id).length;
                return (
                  <tr key={c.id}>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <Avatar initials={getInitials(c.fullName, c.email)} size="sm" />
                        <div>
                          <div className="font-medium">{c.fullName}</div>
                          <div className="text-[12px] text-[var(--ph-text-muted)]">{c.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div>{c.source}</div>
                      <div className="text-[11.5px] text-[var(--ph-text-muted)]">Retain until {c.retentionUntil}</div>
                    </td>
                    <td className="px-5 py-3.5 tabular-nums">{appCount}</td>
                    <td className="px-5 py-3.5">
                      <StatusLabel status={c.status} tone={c.status === 'Active' ? 'success' : c.status === 'Merged' ? 'warning' : 'neutral'} />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button type="button" onClick={() => setSelectedCandidateId(c.id)} className={SecondaryBtn}>Inspect</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>

        {/* Candidate Detail Drawer */}
        <Drawer open={!!selectedCand} onClose={() => setSelectedCandidateId(null)} title={selectedCand?.fullName ?? ''} subtitle={selectedCand ? `${selectedCand.id} · ${selectedCand.source}` : undefined}>
          {selectedCand && (
            <div className="flex flex-col gap-5 text-[13px]">
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
                <div><span className="text-[var(--ph-text-muted)] block text-[11.5px]">Email</span>{selectedCand.email}</div>
                <div><span className="text-[var(--ph-text-muted)] block text-[11.5px]">Phone</span>{selectedCand.phone}</div>
                <div><span className="text-[var(--ph-text-muted)] block text-[11.5px]">Consent</span>{selectedCand.consentGranted ? `Granted (${selectedCand.consentTimestamp})` : 'Missing'}</div>
                <div><span className="text-[var(--ph-text-muted)] block text-[11.5px]">Retention Until</span>{selectedCand.retentionUntil}</div>
              </div>

              <div>
                <div className="font-semibold mb-2">Applications ({applications.filter(a => a.candidateId === selectedCand.id).length})</div>
                <div className="flex flex-col gap-2">
                  {applications.filter(a => a.candidateId === selectedCand.id).map(a => (
                    <div key={a.id} className="p-3 rounded-lg border border-[var(--ph-border)] flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium">{getJob(a.jobId)?.title || a.jobId}</div>
                        <div className="font-mono text-[11.5px] text-[var(--ph-text-muted)]">{a.code} · Applied {a.appliedAt}</div>
                      </div>
                      <StatusLabel status={a.stage} tone={stageTone(a.stage)} />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-semibold mb-2">Skills &amp; Resume</div>
                <div className="text-[var(--ph-text-secondary)]">
                  {selectedCand.skills.length ? selectedCand.skills.join(', ') : 'None recorded'}
                </div>
                {selectedCand.resumeFileName && (
                  <div className="mt-2 inline-flex items-center gap-1.5 text-[12px] text-[var(--ph-brand)]">
                    <FileText className="w-3.5 h-3.5" /> {selectedCand.resumeFileName} (metadata preview)
                  </div>
                )}
              </div>

              {/* Active Plugin Candidate Tab Slot */}
              <div className="p-3.5 rounded-lg border border-dashed border-[var(--ph-border-strong)] bg-[var(--ph-surface-secondary)]">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span className="text-[12px] font-semibold flex items-center gap-1.5">
                    <Puzzle className="w-3.5 h-3.5 text-[var(--ph-brand)]" /> Plugin Slot: hiring.candidate.tab
                  </span>
                  <button type="button" onClick={() => navigate('PLG-01')} className="text-[11.5px] text-[var(--ph-brand)] hover:underline">Manage in PLG-01</button>
                </div>
                {candidateTabPlugins.length === 0 ? (
                  <p className="text-[12px] text-[var(--ph-text-muted)]">
                    No active plugins extend this slot. Install Google Calendar Interviews in the Shared Plugin Manager to enable scheduling previews.
                  </p>
                ) : (
                  candidateTabPlugins.map(plg => (
                    <div key={plg.id} className="text-[12px] text-[var(--ph-text-primary)]">
                      <strong>{plg.name}</strong> (v{plg.version}) · Active preview widget
                    </div>
                  ))
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--ph-border)]">
                <button
                  type="button"
                  onClick={() => {
                    downloadTextFile(
                      `dsr-${selectedCand.id}.json`,
                      JSON.stringify(
                        {
                          exportedAt: new Date().toISOString(),
                          candidate: selectedCand,
                          applications: applications.filter(a => a.candidateId === selectedCand.id).map(a => ({
                            code: a.code,
                            stage: a.stage,
                            appliedAt: a.appliedAt,
                          })),
                        },
                        null,
                        2
                      ),
                      'application/json'
                    );
                    toast('Exported candidate DSR JSON package', 'success');
                  }}
                  className={SecondaryBtn}
                >
                  <Download className="w-3.5 h-3.5" /> Export DSR JSON
                </button>
                {selectedCand.status === 'Active' && (
                  <button type="button" onClick={() => setEraseTarget(selectedCand)} className={DangerBtn}>
                    <Trash2 className="w-3.5 h-3.5" /> Anonymize / Erase
                  </button>
                )}
              </div>
            </div>
          )}
        </Drawer>

        {/* Manual Merge Modal */}
        <Modal open={!!mergePair} onClose={() => setMergePair(null)} title="Controlled Candidate Merge" subtitle="DECISION D-04 · AUDITABLE MANUAL MERGE">
          {mergePair && (
            <div className="flex flex-col gap-4 text-[13px]">
              <p className="text-[var(--ph-text-secondary)]">
                Merging reassigns all applications from the duplicate record to the primary record and marks the duplicate as <strong>Merged</strong>. Neither record is silently destroyed.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border border-[var(--ph-brand)] bg-[var(--ph-selected-bg)]">
                  <div className="text-[11px] font-semibold uppercase text-[var(--ph-brand)]">Keep Primary</div>
                  <div className="font-semibold mt-1">{getCandidate(mergePair.primaryId)?.fullName}</div>
                  <div className="text-[12px] text-[var(--ph-text-muted)]">{mergePair.primaryId}</div>
                </div>
                <div className="p-3 rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)]">
                  <div className="text-[11px] font-semibold uppercase text-[var(--ph-text-muted)]">Mark Merged</div>
                  <div className="font-semibold mt-1">{getCandidate(mergePair.duplicateId)?.fullName}</div>
                  <div className="text-[12px] text-[var(--ph-text-muted)]">{mergePair.duplicateId}</div>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setMergePair(null)} className={SecondaryBtn}>Cancel</button>
                <button type="button" onClick={handleConfirmMerge} className={PrimaryBtn}>Confirm Merge</button>
              </div>
            </div>
          )}
        </Modal>

        {/* Anonymize Confirmation */}
        <Modal open={!!eraseTarget} onClose={() => setEraseTarget(null)} title="Anonymize Candidate Data?" subtitle="GDPR / PRIVACY ERASURE">
          <div className="flex flex-col gap-4 text-[13px]">
            <p className="text-[var(--ph-text-secondary)]">
              This erases personal identifiers (name, email, phone, location, skills, and resume reference) for <strong>{eraseTarget?.fullName}</strong> while preserving anonymized audit integrity.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEraseTarget(null)} className={SecondaryBtn}>Cancel</button>
              <button type="button" onClick={() => eraseTarget && handleAnonymizeCandidate(eraseTarget)} className={DangerBtn}>Confirm Anonymize</button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // HIRE-05 Pipeline & Applications
  if (screen === 'HIRE-05') {
    const filteredApps = applications.filter(a => pipelineJobFilter === 'all' || a.jobId === pipelineJobFilter);
    const selectedApp = applications.find(a => a.id === selectedAppId) || null;
    const kanbanStages: PipelineStageId[] = ['Applied', 'Screening', 'Shortlisted', 'Interview', 'Assessment', 'Offer', 'Hired', 'Rejected'];

    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Move candidates across hiring stages" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[24px] font-semibold tracking-tight">Pipeline &amp; Applications</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Every transition writes an immutable history entry and emits a PII-minimized outbox event to subscribed plugins.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={pipelineJobFilter} onChange={e => setPipelineJobFilter(e.target.value)} className={`${SelectClass} py-1.5`}>
              <option value="all">All Jobs</option>
              {jobs.map(j => <option key={j.id} value={j.id}>{j.code} · {j.title}</option>)}
            </select>
            <div className="inline-flex rounded-lg border border-[var(--ph-border)] p-0.5 bg-[var(--ph-surface)]">
              <button type="button" onClick={() => setPipelineView('kanban')} className={`px-2.5 py-1 rounded-md text-[12px] font-medium flex items-center gap-1 ${pipelineView === 'kanban' ? 'bg-[var(--ph-brand)] text-[var(--ph-brand-contrast)]' : 'text-[var(--ph-text-secondary)]'}`}>
                <Kanban className="w-3.5 h-3.5" /> Board
              </button>
              <button type="button" onClick={() => setPipelineView('table')} className={`px-2.5 py-1 rounded-md text-[12px] font-medium flex items-center gap-1 ${pipelineView === 'table' ? 'bg-[var(--ph-brand)] text-[var(--ph-brand-contrast)]' : 'text-[var(--ph-text-secondary)]'}`}>
                <List className="w-3.5 h-3.5" /> Table
              </button>
            </div>
          </div>
        </div>

        {pipelineView === 'kanban' ? (
          <div className="overflow-x-auto pb-2">
            <div className="grid grid-cols-8 gap-3 min-w-[1440px] pb-2">
              {kanbanStages.map(stage => {
                const items = filteredApps.filter(a => a.stage === stage);
                return (
                  <div key={stage} className="bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] rounded-xl p-2.5 flex flex-col gap-2 min-h-[260px]">
                    <div className="flex items-center justify-between px-1 pb-1 border-b border-[var(--ph-border)]">
                      <span className="text-[12px] font-semibold">{stage}</span>
                      <span className="text-[11px] font-mono text-[var(--ph-text-muted)] tabular-nums">{items.length}</span>
                    </div>
                    {items.map(a => {
                      const cand = getCandidate(a.candidateId);
                      const job = getJob(a.jobId);
                      return (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setSelectedAppId(a.id)}
                          className="text-left p-2.5 rounded-lg bg-[var(--ph-surface)] border border-[var(--ph-border)] hover:border-[var(--ph-brand)] transition-colors flex flex-col gap-1 cursor-pointer"
                        >
                          <div className="text-[12.5px] font-semibold leading-snug">{cand?.fullName || a.candidateId}</div>
                          <div className="text-[11px] text-[var(--ph-text-muted)] truncate">{job?.code} · {a.code}</div>
                          <div className="text-[10.5px] text-[var(--ph-text-muted)]">{a.updatedAt}</div>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <Card className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
                <tr>
                  <th className="px-5 py-3 font-medium">Application</th>
                  <th className="px-5 py-3 font-medium">Job</th>
                  <th className="px-5 py-3 font-medium">Stage</th>
                  <th className="px-5 py-3 font-medium text-right">Move / Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {filteredApps.map(a => (
                  <tr key={a.id}>
                    <td className="px-5 py-3.5">
                      <div className="font-medium">{getCandidate(a.candidateId)?.fullName || a.candidateId}</div>
                      <div className="font-mono text-[11.5px] text-[var(--ph-text-muted)]">{a.code}</div>
                    </td>
                    <td className="px-5 py-3.5">{getJob(a.jobId)?.title || a.jobId}</td>
                    <td className="px-5 py-3.5"><StatusLabel status={a.stage} tone={stageTone(a.stage)} /></td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <button type="button" onClick={() => setSelectedAppId(a.id)} className={SecondaryBtn}>Manage</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}

        {/* Application Detail Drawer */}
        <Drawer open={!!selectedApp} onClose={() => setSelectedAppId(null)} title={selectedApp ? `${getCandidate(selectedApp.candidateId)?.fullName || selectedApp.candidateId}` : ''} subtitle={selectedApp ? `${selectedApp.code} · ${getJob(selectedApp.jobId)?.title || ''}` : undefined}>
          {selectedApp && (
            <div className="flex flex-col gap-5 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
                <div className="flex items-center gap-2">
                  <span className="text-[var(--ph-text-muted)]">Current Stage:</span>
                  <StatusLabel status={selectedApp.stage} tone={stageTone(selectedApp.stage)} />
                </div>
                {selectedApp.stage === 'Hired' && (
                  <span className="inline-flex items-center gap-1 text-[11.5px] text-[var(--ph-success)] font-medium">
                    <Lock className="w-3 h-3" /> Audit-locked
                  </span>
                )}
              </div>

              <div>
                <label htmlFor="move-stage-select" className="block font-medium mb-1.5">Transition Stage</label>
                <div className="flex flex-wrap gap-2">
                  <select
                    id="move-stage-select"
                    value={selectedApp.stage}
                    disabled={selectedApp.stage === 'Hired'}
                    onChange={e => handleMoveStage(selectedApp, e.target.value as PipelineStageId)}
                    className={`${SelectClass} flex-1`}
                  >
                    {DEFAULT_PIPELINE_STAGES.map(st => <option key={st} value={st}>{st}</option>)}
                  </select>
                  {(selectedApp.stage === 'Hired' || selectedApp.stage === 'Offer') && (
                    <button type="button" onClick={() => setHandoffApp(selectedApp)} className={PrimaryBtn}>
                      <UserCheck className="w-3.5 h-3.5" /> HR Handoff
                    </button>
                  )}
                </div>
              </div>

              <div>
                <div className="font-semibold mb-2">Immutable Stage History</div>
                <div className="space-y-2">
                  {selectedApp.stageHistory.map(sh => (
                    <div key={sh.id} className="p-2.5 rounded-lg border border-[var(--ph-border)] text-[12px]">
                      <div className="font-medium">{sh.fromStage ? `${sh.fromStage} → ${sh.toStage}` : `Created in ${sh.toStage}`}</div>
                      <div className="text-[var(--ph-text-muted)]">{sh.actor} · {sh.timestamp}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="font-semibold mb-2">Internal Collaboration Notes</div>
                <div className="space-y-2 mb-3">
                  {selectedApp.comments.length === 0 ? (
                    <p className="text-[12px] text-[var(--ph-text-muted)]">No internal notes yet.</p>
                  ) : (
                    selectedApp.comments.map(c => (
                      <div key={c.id} className="p-2.5 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-[12px]">
                        <div className="font-medium">{c.author} <span className="font-normal text-[var(--ph-text-muted)]">· {c.time}</span></div>
                        <div className="mt-0.5 text-[var(--ph-text-secondary)]">{c.text}</div>
                      </div>
                    ))
                  )}
                </div>
                <div className="flex gap-2">
                  <input value={appComment} onChange={e => setAppComment(e.target.value)} placeholder="Add internal note..." className={`${InputClass} py-1.5 text-[13px]`} />
                  <button
                    type="button"
                    onClick={() => {
                      if (!appComment.trim()) return;
                      mutateHiring(prev => ({
                        hiring: {
                          ...prev,
                          applications: prev.applications.map(a =>
                            a.id === selectedApp.id
                              ? { ...a, comments: [...a.comments, { id: generateId('hc'), author: displayName, time: formatTimestampNow(), text: appComment.trim() }] }
                              : a
                          ),
                        },
                      }));
                      setAppComment('');
                    }}
                    className={SecondaryBtn}
                  >
                    Post
                  </button>
                </div>
              </div>
            </div>
          )}
        </Drawer>

        {/* Hiring-to-HR Handoff Contract Modal */}
        <Modal open={!!handoffApp} onClose={() => setHandoffApp(null)} title="Hiring-to-HR Onboarding Handoff" subtitle="WORKFLOW H · CONFIDENTIAL FIELD STRIPPING" maxWidth="max-w-xl">
          {handoffApp && (() => {
            const cand = getCandidate(handoffApp.candidateId);
            const job = getJob(handoffApp.jobId);
            if (!cand || !job) return null;
            const offer = offers.find(o => o.applicationId === handoffApp.id);
            const payload = buildHrHandoffPayload({
              tenantId,
              candidate: cand,
              application: handoffApp,
              job,
              startDate: handoffStartDate,
              compensationSummary: offer ? `${offer.currency} ${offer.baseSalary.toLocaleString()} (${offer.bonusOrEquity})` : undefined,
            });
            return (
              <div className="flex flex-col gap-4 text-[13px]">
                <p className="text-[var(--ph-text-secondary)]">
                  Explicit boundary contract: transfers approved onboarding data to the HR domain while stripping confidential interview scorecards, private notes, and rejection histories.
                </p>
                <div>
                  <label htmlFor="ho-start" className="block font-medium mb-1">Target Start Date</label>
                  <input id="ho-start" value={handoffStartDate} onChange={e => setHandoffStartDate(e.target.value)} className={InputClass} />
                </div>
                <pre className="p-3 rounded-lg bg-[#101C21] text-[#F1F6F4] font-mono text-[11px] overflow-x-auto max-h-60">
                  {JSON.stringify(payload, null, 2)}
                </pre>
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => downloadTextFile(`hr-handoff-${handoffApp.code}.json`, JSON.stringify(payload, null, 2), 'application/json')}
                    className={SecondaryBtn}
                  >
                    <Download className="w-3.5 h-3.5" /> Download Contract JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      mutateHiring(prev => ({
                        hiring: withLog(
                          {
                            ...prev,
                            applications: prev.applications.map(a =>
                              a.id === handoffApp.id ? { ...a, hrHandoffAt: `${formatIsoDateNow()} · ${formatTimestampNow()}` } : a
                            ),
                          },
                          'HR Handoff Dispatched (Preview)',
                          `${handoffApp.code} handoff contract issued (scorecards stripped)`,
                          'handoff'
                        ),
                      }));
                      setHandoffApp(null);
                      toast('HR onboarding handoff contract issued (preview)', 'success');
                    }}
                    className={PrimaryBtn}
                  >
                    Dispatch Handoff (Preview)
                  </button>
                </div>
              </div>
            );
          })()}
        </Modal>
      </div>
    );
  }

  // HIRE-06 Interviews & Scorecards
  if (screen === 'HIRE-06') {
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Schedule interviews and collect scorecards" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[24px] font-semibold tracking-tight">Interviews &amp; Scorecards</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Structured 1–5 rubrics protect evaluation consistency. Private notes are strictly excluded from HR handoffs.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setIntForm(f => ({ ...f, applicationId: applications[0]?.id || '' }));
              setIntModalOpen(true);
            }}
            className={PrimaryBtn}
          >
            <Calendar className="w-4 h-4" /> Schedule Interview
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {interviews.map(i => {
            const app = getApplication(i.applicationId);
            const cand = app ? getCandidate(app.candidateId) : undefined;
            const job = app ? getJob(app.jobId) : undefined;
            const cards = scorecards.filter(s => s.interviewId === i.id);
            const avg = computeAverageScore(cards);
            return (
              <Card key={i.id} className="p-5 flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-[17px] font-semibold">{i.round}</h2>
                      <StatusLabel status={i.status} tone={i.status === 'Completed' ? 'success' : i.status === 'Scheduled' ? 'info' : 'danger'} />
                      {avg !== null && <StatusLabel status={`Avg ${avg} / 5`} tone="primary" />}
                    </div>
                    <div className="text-[13px] text-[var(--ph-text-secondary)] mt-1">
                      {cand?.fullName || i.applicationId} · {job?.title} ({app?.code})
                    </div>
                    <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">
                      {i.scheduledAt} · {i.durationMin} min · {i.mode} · Panel: {i.interviewers.join(', ')}
                    </div>
                  </div>
                  <button type="button" onClick={() => setScorecardTarget(i)} className={PrimaryBtn}>
                    Submit Scorecard
                  </button>
                </div>

                {cards.length > 0 && (
                  <div className="divide-y divide-[var(--ph-border)] border-t border-[var(--ph-border)] pt-3">
                    {cards.map(s => (
                      <div key={s.id} className="py-2.5 flex flex-col gap-1 text-[12.5px]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium">{s.reviewer} · Tech {s.technicalScore}/5 · Comm {s.communicationScore}/5 · Fit {s.roleFitScore}/5</span>
                          <StatusLabel status={s.recommendation} tone={s.recommendation.includes('Yes') ? 'success' : 'danger'} />
                        </div>
                        <p className="text-[var(--ph-text-secondary)]">{s.privateNotes || 'No private notes.'}</p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>

        <Modal open={intModalOpen} onClose={() => setIntModalOpen(false)} title="Schedule Interview" subtitle="HIRE-06 · PANEL INVITE (PREVIEW)">
          <form onSubmit={handleCreateInterview} className="flex flex-col gap-3.5 text-[13px]">
            <div>
              <label htmlFor="int-app" className="block font-medium mb-1">Application</label>
              <select id="int-app" value={intForm.applicationId} onChange={e => setIntForm({ ...intForm, applicationId: e.target.value })} className={`${SelectClass} w-full`}>
                {applications.map(a => (
                  <option key={a.id} value={a.id}>{a.code} · {getCandidate(a.candidateId)?.fullName} ({getJob(a.jobId)?.code})</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="int-round" className="block font-medium mb-1">Round Name</label>
              <input id="int-round" required value={intForm.round} onChange={e => setIntForm({ ...intForm, round: e.target.value })} className={InputClass} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="int-at" className="block font-medium mb-1">Date &amp; Time</label>
                <input id="int-at" value={intForm.scheduledAt} onChange={e => setIntForm({ ...intForm, scheduledAt: e.target.value })} className={InputClass} />
              </div>
              <div>
                <label htmlFor="int-mode" className="block font-medium mb-1">Mode</label>
                <select id="int-mode" value={intForm.mode} onChange={e => setIntForm({ ...intForm, mode: e.target.value as HiringInterview['mode'] })} className={`${SelectClass} w-full`}>
                  <option>Video</option><option>On-Site</option><option>Phone</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="int-p1" className="block font-medium mb-1">Interviewer 1</label>
                <select id="int-p1" value={intForm.interviewer1} onChange={e => setIntForm({ ...intForm, interviewer1: e.target.value })} className={`${SelectClass} w-full`}>
                  {state.users.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="int-p2" className="block font-medium mb-1">Interviewer 2</label>
                <select id="int-p2" value={intForm.interviewer2} onChange={e => setIntForm({ ...intForm, interviewer2: e.target.value })} className={`${SelectClass} w-full`}>
                  <option value="">None</option>
                  {state.users.map(u => <option key={u.id} value={u.name}>{u.name}</option>)}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setIntModalOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Schedule</button>
            </div>
          </form>
        </Modal>

        <Modal open={!!scorecardTarget} onClose={() => setScorecardTarget(null)} title="Submit Structured Scorecard" subtitle="CONFIDENTIAL · EXCLUDED FROM HR HANDOFF">
          <form onSubmit={handleSubmitScorecard} className="flex flex-col gap-3.5 text-[13px]">
            <div>
              <label htmlFor="sc-rec" className="block font-medium mb-1">Overall Recommendation</label>
              <select id="sc-rec" value={scForm.recommendation} onChange={e => setScForm({ ...scForm, recommendation: e.target.value as HiringScorecard['recommendation'] })} className={`${SelectClass} w-full`}>
                <option>Strong Yes</option><option>Yes</option><option>No</option><option>Strong No</option>
              </select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="sc-t" className="block font-medium mb-1">Technical (1–5)</label>
                <input id="sc-t" type="number" min={1} max={5} value={scForm.technicalScore} onChange={e => setScForm({ ...scForm, technicalScore: e.target.value })} className={InputClass} />
              </div>
              <div>
                <label htmlFor="sc-c" className="block font-medium mb-1">Comm (1–5)</label>
                <input id="sc-c" type="number" min={1} max={5} value={scForm.communicationScore} onChange={e => setScForm({ ...scForm, communicationScore: e.target.value })} className={InputClass} />
              </div>
              <div>
                <label htmlFor="sc-r" className="block font-medium mb-1">Role Fit (1–5)</label>
                <input id="sc-r" type="number" min={1} max={5} value={scForm.roleFitScore} onChange={e => setScForm({ ...scForm, roleFitScore: e.target.value })} className={InputClass} />
              </div>
            </div>
            <div>
              <label htmlFor="sc-notes" className="block font-medium mb-1">Private Evaluation Notes</label>
              <textarea id="sc-notes" rows={3} value={scForm.privateNotes} onChange={e => setScForm({ ...scForm, privateNotes: e.target.value })} className={InputClass} placeholder="Evidence-based feedback..." />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setScorecardTarget(null)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Save Scorecard</button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // HIRE-07 Offers
  if (screen === 'HIRE-07') {
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Offer approvals and status tracking" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[24px] font-semibold tracking-tight">Offers</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Versioned offer tracking with Approval Inbox governance. Accepting an offer automatically advances the candidate to <strong>Hired</strong>.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setOfferForm(f => ({ ...f, applicationId: applications[0]?.id || '' }));
              setOfferModalOpen(true);
            }}
            className={PrimaryBtn}
          >
            <FileSignature className="w-4 h-4" /> Create Offer
          </button>
        </div>

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Offer</th>
                <th className="px-5 py-3 font-medium">Candidate &amp; Role</th>
                <th className="px-5 py-3 font-medium">Compensation</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {offers.map(o => {
                const app = getApplication(o.applicationId);
                return (
                  <tr key={o.id}>
                    <td className="px-5 py-3.5">
                      <div className="font-mono font-medium">{o.code} (v{o.version})</div>
                      <div className="text-[11.5px] text-[var(--ph-text-muted)]">Start {o.startDate}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="font-medium">{app ? getCandidate(app.candidateId)?.fullName : o.applicationId}</div>
                      <div className="text-[12px] text-[var(--ph-text-muted)]">{app ? getJob(app.jobId)?.title : ''}</div>
                    </td>
                    <td className="px-5 py-3.5 tabular-nums">
                      <div>{o.currency} {o.baseSalary.toLocaleString()}</div>
                      <div className="text-[11.5px] text-[var(--ph-text-muted)]">{o.bonusOrEquity}</div>
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusLabel
                        status={o.status}
                        tone={o.status === 'Accepted' || o.status === 'Approved' ? 'success' : o.status === 'Declined' || o.status === 'Withdrawn' ? 'danger' : o.status === 'Sent' ? 'info' : 'warning'}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex gap-2">
                        {o.status === 'Pending Approval' && (
                          <button type="button" onClick={() => updateOfferStatus(o, 'Approved')} className={PrimaryBtn}>Approve</button>
                        )}
                        {o.status === 'Approved' && (
                          <button type="button" onClick={() => updateOfferStatus(o, 'Sent')} className={PrimaryBtn}>Mark Sent</button>
                        )}
                        {o.status === 'Sent' && (
                          <>
                            <button type="button" onClick={() => updateOfferStatus(o, 'Accepted')} className={PrimaryBtn}>Accept</button>
                            <button type="button" onClick={() => updateOfferStatus(o, 'Declined')} className={SecondaryBtn}>Decline</button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>

        <Modal open={offerModalOpen} onClose={() => setOfferModalOpen(false)} title="Create Offer Record" subtitle="HIRE-07 · STATIC APPROVAL WORKFLOW">
          <form onSubmit={handleCreateOffer} className="flex flex-col gap-3.5 text-[13px]">
            <div>
              <label htmlFor="off-app" className="block font-medium mb-1">Application</label>
              <select id="off-app" value={offerForm.applicationId} onChange={e => setOfferForm({ ...offerForm, applicationId: e.target.value })} className={`${SelectClass} w-full`}>
                {applications.map(a => (
                  <option key={a.id} value={a.id}>{a.code} · {getCandidate(a.candidateId)?.fullName}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="off-sal" className="block font-medium mb-1">Base Salary</label>
                <input id="off-sal" type="number" min={1} value={offerForm.baseSalary} onChange={e => setOfferForm({ ...offerForm, baseSalary: e.target.value })} className={InputClass} />
              </div>
              <div>
                <label htmlFor="off-cur" className="block font-medium mb-1">Currency</label>
                <select id="off-cur" value={offerForm.currency} onChange={e => setOfferForm({ ...offerForm, currency: e.target.value })} className={`${SelectClass} w-full`}>
                  <option>USD</option><option>EUR</option><option>GBP</option><option>CAD</option>
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="off-bon" className="block font-medium mb-1">Bonus / Equity Summary</label>
              <input id="off-bon" value={offerForm.bonusOrEquity} onChange={e => setOfferForm({ ...offerForm, bonusOrEquity: e.target.value })} className={InputClass} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="off-start" className="block font-medium mb-1">Start Date</label>
                <input id="off-start" value={offerForm.startDate} onChange={e => setOfferForm({ ...offerForm, startDate: e.target.value })} className={InputClass} />
              </div>
              <div>
                <label htmlFor="off-exp" className="block font-medium mb-1">Expiry Date</label>
                <input id="off-exp" value={offerForm.expiresAt} onChange={e => setOfferForm({ ...offerForm, expiresAt: e.target.value })} className={InputClass} />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setOfferModalOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Generate Offer</button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // HIRE-08 Reports & Outbox Delivery Monitor
  if (screen === 'HIRE-08') {
    const sourceCounts = candidates.reduce<Record<string, number>>((acc, c) => {
      acc[c.source] = (acc[c.source] || 0) + 1;
      return acc;
    }, {});

    const handleExportCsv = () => {
      const header = ['Application Code', 'Candidate', 'Job', 'Stage', 'Applied At'].map(escapeCsvCell).join(',');
      const rows = applications.map(a =>
        [a.code, getCandidate(a.candidateId)?.fullName || a.candidateId, getJob(a.jobId)?.title || a.jobId, a.stage, a.appliedAt]
          .map(escapeCsvCell)
          .join(',')
      );
      downloadTextFile(`hiring-pipeline-${tenantId}.csv`, [header, ...rows].join('\n'), 'text/csv;charset=utf-8');
      toast('Exported formula-safe pipeline CSV', 'success');
    };

    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Hiring analytics, audit log, and delivery status" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-[24px] font-semibold tracking-tight">Reports &amp; Outbox Monitor</h1>
            <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
              Track recruiting funnel conversion, source attribution, immutable activity, and isolated plugin webhook deliveries.
            </p>
          </div>
          <button type="button" onClick={handleExportCsv} className={SecondaryBtn}>
            <Download className="w-4 h-4" /> Export Pipeline CSV
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className="p-5 flex flex-col gap-3">
            <h2 className="font-display text-[16px] font-semibold">Funnel Distribution</h2>
            {funnelMetrics.map(m => (
              <div key={m.stage} className="flex items-center gap-3 text-[13px]">
                <span className="w-24 shrink-0 text-[var(--ph-text-secondary)]">{m.stage}</span>
                <div className="flex-1 h-2.5 rounded-full bg-[var(--ph-surface-secondary)] overflow-hidden">
                  <div className="h-full bg-[var(--ph-brand)] rounded-full" style={{ width: `${m.pct}%` }} />
                </div>
                <span className="w-16 text-right font-mono text-[12px] tabular-nums">{m.count} ({m.pct}%)</span>
              </div>
            ))}
          </Card>

          <Card className="p-5 flex flex-col gap-3">
            <h2 className="font-display text-[16px] font-semibold">Candidate Sources</h2>
            <div className="divide-y divide-[var(--ph-border)] text-[13px]">
              {Object.entries(sourceCounts).map(([source, count]) => (
                <div key={source} className="py-2.5 flex items-center justify-between">
                  <span>{source}</span>
                  <span className="font-mono font-semibold tabular-nums">{count}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <Card className="p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[16px] font-semibold">Transactional Outbox &amp; Plugin Deliveries</h2>
              <p className="text-[12.5px] text-[var(--ph-text-secondary)]">
                PII-minimized events dispatched to subscribed shared plugins. Preview signature tags are sandbox demonstrations only.
              </p>
            </div>
            <button type="button" onClick={() => navigate('PLG-02')} className={SecondaryBtn}>
              <Puzzle className="w-3.5 h-3.5" /> Test Failure Isolation in PLG-02
            </button>
          </div>
          <div className="divide-y divide-[var(--ph-border)]">
            {outboxEvents.map(ev => (
              <div key={ev.id} className="py-3.5 flex flex-col gap-2 text-[13px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono text-[12px] text-[var(--ph-brand)]">{ev.eventName}</span>
                    <span className="ml-2 font-medium">{ev.summary}</span>
                  </div>
                  <span className="text-[11.5px] text-[var(--ph-text-muted)]">{ev.createdAt}</span>
                </div>
                {ev.deliveries.length === 0 ? (
                  <div className="text-[12px] text-[var(--ph-text-muted)]">No installed plugins subscribed to this event.</div>
                ) : (
                  <div className="flex flex-col gap-1.5 pl-3 border-l-2 border-[var(--ph-border)]">
                    {ev.deliveries.map(d => (
                      <div key={d.pluginId} className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{d.pluginName}</span>
                          <StatusLabel status={d.status} tone={d.status === 'Delivered' ? 'success' : d.status === 'Skipped' ? 'warning' : 'danger'} />
                          {d.signaturePreview && <span className="font-mono text-[11px] text-[var(--ph-text-muted)]">{d.signaturePreview}</span>}
                          {d.error && <span className="text-[var(--ph-text-muted)]">{d.error}</span>}
                        </div>
                        {d.status === 'Dead Letter' && (
                          <button type="button" onClick={() => handleRetryDelivery(ev.id, d.pluginId)} className={SecondaryBtn}>
                            <RefreshCw className="w-3 h-3" /> Retry
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5 flex flex-col gap-3">
          <h2 className="font-display text-[16px] font-semibold">Hiring Activity Audit Log</h2>
          <div className="divide-y divide-[var(--ph-border)] text-[13px]">
            {activityLogs.map(l => (
              <div key={l.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <Activity className="w-4 h-4 text-[var(--ph-brand)] shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium">{l.action}</span> — {l.detail}
                    <div className="text-[11.5px] text-[var(--ph-text-muted)]">{l.actor} · {l.timestamp}</div>
                  </div>
                </div>
                <StatusLabel status={l.category} tone={l.category === 'privacy' ? 'warning' : l.category === 'approval' ? 'primary' : 'neutral'} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  // HIRE-09 Settings & Static Entitlements
  if (screen === 'HIRE-09') {
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Hiring policies, plan quotas, and extensions" />
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight">Hiring Settings &amp; Entitlements</h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Static tenant entitlements for MVP (Decision D-08) and single-region pilot residency (Decision D-07).
          </p>
        </div>

        <Card className="p-5 border-[var(--ph-brand)] bg-[var(--ph-selected-bg)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Puzzle className="w-5 h-5 text-[var(--ph-brand)] shrink-0 mt-0.5" />
            <div>
              <h2 className="font-display text-[16px] font-semibold">Shared Adm Con Plugin Manager (Decision D-02)</h2>
              <p className="text-[13px] text-[var(--ph-text-secondary)] mt-0.5">
                Hiring intentionally has <strong>no duplicate plugin manager</strong>. Manage Hiring connectors, webhooks, scopes, and failure simulation in the unified platform Plugin Manager.
              </p>
            </div>
          </div>
          <button type="button" onClick={() => navigate('PLG-01')} className={PrimaryBtn}>
            Open Shared Plugin Manager <ArrowRight className="w-4 h-4" />
          </button>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {(['essential', 'professional', 'enterprise'] as HiringPlanId[]).map(pid => {
            const p = HIRING_PLAN_ENTITLEMENTS[pid];
            const active = hiring.settings.planId === pid;
            return (
              <Card key={pid} className={`p-5 flex flex-col gap-3 ${active ? 'border-[var(--ph-brand)]' : ''}`}>
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-[16px] font-semibold">{p.label}</h3>
                  {active && <StatusLabel status="Active Plan" tone="success" />}
                </div>
                <div className="text-[13px] text-[var(--ph-brand)] font-medium">{p.indicativePrice}</div>
                <ul className="text-[12.5px] text-[var(--ph-text-secondary)] space-y-1">
                  <li>Up to <strong>{p.maxActiveJobs}</strong> active jobs</li>
                  <li>Up to <strong>{p.maxCandidates.toLocaleString()}</strong> active candidates</li>
                  <li>Up to <strong>{p.maxHiringPlugins}</strong> hiring plugins</li>
                  <li>Custom webhooks: {p.customWebhooks ? 'Included' : 'Not included'}</li>
                  <li>HR handoff contract: {p.hrHandoffContract ? 'Included' : 'Not included'}</li>
                </ul>
                <button
                  type="button"
                  disabled={active || !isPlatformAdmin}
                  onClick={() => {
                    if (!isPlatformAdmin) {
                      toast('Only Platform Administrators can modify tenant entitlement plans.', 'warning');
                      return;
                    }
                    mutateHiring(prev => ({
                      hiring: withLog({ ...prev, settings: { ...prev.settings, planId: pid } }, 'Entitlement Plan Updated', `Static plan switched to ${p.label}`),
                    }));
                    toast(`Switched tenant entitlement to ${p.label}`, 'success');
                  }}
                  className={active || !isPlatformAdmin ? SecondaryBtn : PrimaryBtn}
                >
                  {active ? 'Selected' : isPlatformAdmin ? 'Select Plan' : 'Platform Admin Only'}
                </button>
              </Card>
            );
          })}
        </div>

        <Card className="p-5 flex flex-col gap-4 text-[13px]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-[16px] font-semibold">Governance, Retention &amp; Residency</h2>
            {!isPlatformAdmin && (
              <span className="text-[12px] text-[var(--ph-text-muted)]">Approval policy toggles require Platform Admin</span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className={`flex items-center justify-between p-3 rounded-lg border border-[var(--ph-border)] ${isPlatformAdmin ? 'cursor-pointer' : 'opacity-70 cursor-not-allowed'}`}>
              <span>Require approval before converting requisitions</span>
              <input
                type="checkbox"
                disabled={!isPlatformAdmin}
                checked={hiring.settings.requireRequisitionApproval}
                onChange={e => {
                  if (!isPlatformAdmin) return;
                  mutateHiring(prev => ({ hiring: { ...prev, settings: { ...prev.settings, requireRequisitionApproval: e.target.checked } } }));
                }}
              />
            </label>
            <label className={`flex items-center justify-between p-3 rounded-lg border border-[var(--ph-border)] ${isPlatformAdmin ? 'cursor-pointer' : 'opacity-70 cursor-not-allowed'}`}>
              <span>Require approval before sending offers</span>
              <input
                type="checkbox"
                disabled={!isPlatformAdmin}
                checked={hiring.settings.requireOfferApproval}
                onChange={e => {
                  if (!isPlatformAdmin) return;
                  mutateHiring(prev => ({ hiring: { ...prev, settings: { ...prev.settings, requireOfferApproval: e.target.checked } } }));
                }}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-ret" className="block font-medium mb-1">Candidate Retention (Months)</label>
              <input id="set-ret" type="number" min={6} max={84} value={retentionDraft} onChange={e => setRetentionDraft(e.target.value)} className={InputClass} />
            </div>
            <div>
              <label htmlFor="set-res" className="block font-medium mb-1">Data Residency Region (Decision D-07)</label>
              <input id="set-res" disabled value={hiring.settings.dataResidencyRegion} className={`${InputClass} opacity-75`} />
            </div>
          </div>
          <div>
            <label htmlFor="set-priv" className="block font-medium mb-1">Public Careers Privacy Notice</label>
            <textarea id="set-priv" rows={3} value={privacyDraft} onChange={e => setPrivacyDraft(e.target.value)} className={InputClass} />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                const months = Math.max(6, Math.min(84, Number(retentionDraft) || 24));
                mutateHiring(prev => ({
                  hiring: withLog(
                    { ...prev, settings: { ...prev.settings, retentionMonths: months, privacyNoticeText: privacyDraft.trim() || prev.settings.privacyNoticeText } },
                    'Hiring Settings Saved',
                    `Retention ${months} months; privacy notice updated`,
                    'privacy'
                  ),
                }));
                toast('Hiring policies saved', 'success');
              }}
              className={PrimaryBtn}
            >
              Save Policies
            </button>
          </div>
        </Card>
      </div>
    );
  }

  // HIRE-01 Overview (Default)
  const pendingOfferCount = offers.filter(o => o.status === 'Pending Approval' || o.status === 'Sent').length;
  const scheduledInterviews = interviews.filter(i => i.status === 'Scheduled').length;
  const deadLetters = outboxEvents.reduce((sum, e) => sum + e.deliveries.filter(d => d.status === 'Dead Letter').length, 0);

  return (
    <div className="flex flex-col gap-5">
      <SubNavBar items={navItems} hint="Recruiting summary and pipeline status" />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight">Adm Con Hiring</h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Commercial recruitment workspace running natively on the shared Adm Con Platform &amp; Plugin Manager.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => navigate('PLG-01')} className={SecondaryBtn}>
            <Puzzle className="w-4 h-4" /> Shared Plugin Manager
          </button>
          <button type="button" onClick={() => navigate('HIRE-03')} className={PrimaryBtn}>
            <Briefcase className="w-4 h-4" /> Jobs &amp; Careers
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-5">
          <div className="text-[12px] text-[var(--ph-text-muted)]">Open / Published Jobs</div>
          <div className="text-[26px] font-semibold tabular-nums mt-1">{activeJobsCount}</div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">Quota: {planLimits.maxActiveJobs} ({planLimits.label})</div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] text-[var(--ph-text-muted)]">Active Candidates</div>
          <div className="text-[26px] font-semibold tabular-nums mt-1">{activeCandidatesCount}</div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">{duplicateGroups.length} duplicate group(s)</div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] text-[var(--ph-text-muted)]">Scheduled Interviews</div>
          <div className="text-[26px] font-semibold tabular-nums mt-1">{scheduledInterviews}</div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">{scorecards.length} scorecard(s) submitted</div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] text-[var(--ph-text-muted)]">Active Offers</div>
          <div className="text-[26px] font-semibold tabular-nums mt-1">{pendingOfferCount}</div>
          <div className="text-[12px] text-[var(--ph-text-secondary)] mt-1">{deadLetters > 0 ? `${deadLetters} dead-letter event(s)` : 'Outbox healthy'}</div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="p-5 lg:col-span-2 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[16px] font-semibold">Recruiting Pipeline Summary</h2>
            <button type="button" onClick={() => navigate('HIRE-05')} className="text-[12.5px] font-medium text-[var(--ph-brand)] hover:underline">Open Board</button>
          </div>
          {funnelMetrics.map(m => (
            <div key={m.stage} className="flex items-center gap-3 text-[13px]">
              <span className="w-24 shrink-0 text-[var(--ph-text-secondary)]">{m.stage}</span>
              <div className="flex-1 h-2.5 rounded-full bg-[var(--ph-surface-secondary)] overflow-hidden">
                <div className="h-full bg-[var(--ph-brand)] rounded-full" style={{ width: `${m.pct}%` }} />
              </div>
              <span className="w-16 text-right font-mono text-[12px] tabular-nums">{m.count} ({m.pct}%)</span>
            </div>
          ))}
        </Card>

        <Card className="p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-[16px] font-semibold">Active Plugin Widgets</h2>
            <button type="button" onClick={() => navigate('PLG-02')} className="text-[12px] text-[var(--ph-brand)] hover:underline">Manage</button>
          </div>
          <div className="text-[11.5px] font-mono text-[var(--ph-text-muted)]">slot: hiring.dashboard.widget</div>
          {dashboardWidgets.length === 0 ? (
            <EmptyStateCard
              icon={<Puzzle className="w-5 h-5" />}
              title="No active widgets"
              description="Enable Hiring plugins in the Shared Plugin Manager. Core hiring continues normally."
              actionLabel="Browse Plugins"
              onAction={() => navigate('PLG-01')}
            />
          ) : (
            <div className="flex flex-col gap-2.5">
              {dashboardWidgets.map(w => (
                <div key={w.id} className="p-3 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-[12.5px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{w.name}</span>
                    <StatusLabel status="ACTIVE" tone="success" />
                  </div>
                  <p className="text-[var(--ph-text-secondary)] mt-1">{w.summary}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button type="button" onClick={() => navigate('HIRE-02')} className="text-left">
          <Card className="p-5 hover:border-[var(--ph-brand)] transition-colors flex flex-col gap-1.5">
            <div className="flex items-center gap-2 font-semibold text-[14px]"><CheckCircle2 className="w-4 h-4 text-[var(--ph-brand)]" /> Requisitions</div>
            <p className="text-[12.5px] text-[var(--ph-text-secondary)]">Create headcount requests, approve in WORK-04, and convert to jobs.</p>
          </Card>
        </button>
        <button type="button" onClick={() => navigate('HIRE-04')} className="text-left">
          <Card className="p-5 hover:border-[var(--ph-brand)] transition-colors flex flex-col gap-1.5">
            <div className="flex items-center gap-2 font-semibold text-[14px]"><Users className="w-4 h-4 text-[var(--ph-brand)]" /> Candidates &amp; Dedup</div>
            <p className="text-[12.5px] text-[var(--ph-text-secondary)]">Review normalized-email duplicates, merge manually, or export DSR records.</p>
          </Card>
        </button>
        <button type="button" onClick={() => navigate('HIRE-08')} className="text-left">
          <Card className="p-5 hover:border-[var(--ph-brand)] transition-colors flex flex-col gap-1.5">
            <div className="flex items-center gap-2 font-semibold text-[14px]"><ShieldCheck className="w-4 h-4 text-[var(--ph-brand)]" /> Outbox &amp; Audit</div>
            <p className="text-[12.5px] text-[var(--ph-text-secondary)]">Inspect webhook delivery logs, preview signatures, and export CSV reports.</p>
          </Card>
        </button>
      </div>

      <div className="p-3.5 rounded-xl bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] flex items-start gap-2.5 text-[12px] text-[var(--ph-text-secondary)]">
        <AlertTriangle className="w-4 h-4 text-[var(--ph-warning)] shrink-0 mt-0.5" />
        <span>
          <strong>Pilot boundary notice:</strong> Outbound webhooks, Slack alerts, Google Calendar scheduling, and HR onboarding handoffs operate in <strong>local sandbox preview mode</strong>. Backend delivery runners, live OAuth tokens, and e-signature are documented for production evolution.
        </span>
      </div>
    </div>
  );
};
