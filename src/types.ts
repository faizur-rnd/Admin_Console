export type ScreenId =
  | 'DASH-01'
  | 'DASH-02'
  | 'DASH-03'
  | 'DASH-04'
  | 'DASH-05'
  | 'DASH-06'
  | 'DASH-07'
  | 'DASH-08'
  | 'DASH-09'
  | 'ORG-01'
  | 'ORG-02'
  | 'ORG-03'
  | 'ORG-04'
  | 'ORG-05'
  | 'ORG-06'
  | 'ORG-07'
  | 'ORG-08'
  | 'ORG-09'
  | 'ORG-10'
  | 'IAM-01'
  | 'IAM-02'
  | 'IAM-06'
  | 'IAM-07'
  | 'IAM-08'
  | 'IAM-09'
  | 'IAM-10'
  | 'IAM-11'
  | 'WORK-01'
  | 'WORK-02'
  | 'WORK-03'
  | 'WORK-04'
  | 'WORK-05'
  | 'WORK-06'
  | 'WORK-06B'
  | 'WORK-07'
  | 'WORK-08'
  | 'WORK-09'
  | 'WORK-10'
  | 'HIRE-01'
  | 'HIRE-02'
  | 'HIRE-03'
  | 'HIRE-04'
  | 'HIRE-05'
  | 'HIRE-06'
  | 'HIRE-07'
  | 'HIRE-08'
  | 'HIRE-09'
  | 'LET-01'
  | 'LET-009'
  | 'LET-03'
  | 'LET-04'
  | 'COMM-01'
  | 'COMM-02'
  | 'COMM-03'
  | 'COMM-04'
  | 'COMM-05'
  | 'COMM-06'
  | 'COMM-07'
  | 'DOC-01'
  | 'SEC-02'
  | 'SYS-02'
  | 'SYS-10'
  | 'SYS-11'
  | 'SYS-12'
  | 'SYS-13'
  | 'SYS-14'
  | 'BILL-01'
  | 'SET-01'
  | 'SET-02'
  | 'SET-03'
  | 'SET-07'
  | 'SET-08'
  | 'PLG-01'
  | 'PLG-02'
  | 'PLG-03'
  | 'PLG-04'
  | 'PLG-05'
  | 'PLG-06'
  | 'HELP-01'
  | 'DS-01'
  | 'AUTH-01'
  | 'AUTH-06';

export type DateRange = '30d' | '90d' | 'ytd';

export type KpiKey = 'users' | 'teams' | 'approvals' | 'workflows' | 'sla' | 'cycle' | 'failed' | 'throughput';

export type UserStatus = 'Active' | 'Invited' | 'Suspended' | 'Deactivated';

export interface UserSession {
  id: string;
  device: string;
  client: string;
  ip: string;
  location: string;
  lastActive: string;
  current?: boolean;
}

export interface AccessEvent {
  id: string;
  timestamp: string;
  event: 'SSO Sign-In' | 'MFA Challenge' | 'Permission Denied' | 'Data Export' | 'Role Update';
  detail: string;
  ipLocation: string;
  outcome: 'Success' | 'Blocked' | 'Verified';
}

export interface AppUser {
  id: string;
  name: string;
  initials: string;
  email: string;
  title: string;
  phone: string;
  timezone: string;
  businessUnit: string;
  department: string;
  team: string;
  reportsTo: string;
  location: string;
  roles: string[];
  status: UserStatus;
  mfaEnabled: boolean;
  lastLogin: string;
  sessions: UserSession[];
  accessHistory: AccessEvent[];
}

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'approve' | 'export' | 'admin';

export interface ModulePermission {
  moduleId: string;
  moduleName: string;
  description: string;
  inherited: Partial<Record<PermissionAction, boolean>>;
  direct: Record<PermissionAction, boolean>;
}

export interface RoleDefinition {
  id: string;
  name: string;
  description: string;
  type: 'System' | 'Custom';
  inheritsFrom: string | null;
  assignedUsersCount: number;
  permissions: ModulePermission[];
}

export interface AccessGroup {
  id: string;
  name: string;
  description: string;
  department: string;
  roles: string[];
  membersCount: number;
  capabilities: string[];
}

export interface BusinessUnit {
  id: string;
  name: string;
  code: string;
  lead: string;
  departmentsCount: number;
  membersCount: number;
  status: 'Active' | 'Archived';
}

export interface Department {
  id: string;
  name: string;
  code: string;
  businessUnit: string;
  head: string;
  location: string;
  teamsCount: number;
  membersCount: number;
  costCenter: string;
  status: 'Active' | 'Archived';
}

export interface Team {
  id: string;
  name: string;
  code: string;
  department: string;
  location: string;
  lead: string;
  members: Array<{ id: string; name: string; email: string; role: string; status: string }>;
  status: 'Active' | 'Archived';
}

export interface OrgLocation {
  id: string;
  name: string;
  code: string;
  type: 'Primary HQ' | 'Regional Hub' | 'Branch Office';
  address: string;
  timezone: string;
  teamsCount: number;
  usedSeats: number;
  capacitySeats: number;
}

export interface OrgProfile {
  legalName: string;
  displayName: string;
  domain: string;
  tenantId: string;
  industry: string;
  headquarters: string;
  timezone: string;
  taxId: string;
  fiscalYearStart: string;
  enforceMfa: boolean;
  autoApprovals: boolean;
  dualControlArchiving: boolean;
  sessionTimeoutHours: number;
}

export interface ApprovalItem {
  id: string;
  code: string;
  title: string;
  requester: string;
  department: string;
  amount?: string;
  slaRemaining: string;
  status: 'Pending' | 'In review' | 'Approved' | 'Rejected';
  urgent?: boolean;
  date: string;
  decisionNote?: string;
  decidedBy?: string;
}

export interface ActivityEvent {
  id: string;
  title: string;
  meta: string;
  category: 'success' | 'workflow' | 'info' | 'warning' | 'security';
  actor: string;
  timestamp: string;
}

export interface ReportRecord {
  id: string;
  name: string;
  source: string;
  owner: string;
  category: 'Compliance' | 'Operations' | 'Security' | 'Finance';
  generatedAt: string;
  scope: string;
  rows: Array<{ unit: string; events: number; sla: string; cycleTime: string; status: 'Compliant' | 'Attention' }>;
}

export interface ScheduledReport {
  id: string;
  reportName: string;
  schedule: string;
  recipients: string;
  owner: string;
  nextRun: string;
  status: 'Active' | 'Paused';
}

export interface AppDocument {
  id: string;
  name: string;
  category: 'Policy' | 'Audit' | 'Contract' | 'Runbook';
  owner: string;
  size: string;
  updatedAt: string;
  classification: 'Internal' | 'Confidential' | 'Restricted';
  folder?: string;
  description?: string;
  version?: string;
  tags?: string[];
  starred?: boolean;
  sharedWith?: string[];
}

export interface AppNotification {
  id: string;
  title: string;
  detail: string;
  time: string;
  unread: boolean;
  screenTarget: ScreenId;
}

export type WorkflowNodeType =
  | 'trigger'
  | 'action'
  | 'condition'
  | 'approval'
  | 'delay'
  | 'notify'
  | 'sync';

export type ConditionOperator = 'equals' | 'not_equals' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains';

export interface WorkflowNodeConfig {
  // Trigger
  triggerMode?: 'webhook' | 'schedule' | 'event' | 'manual';
  eventKey?: string;
  scheduleCron?: string;
  hmacRequired?: boolean;
  // Action / Integration
  connector?: string;
  httpMethod?: 'GET' | 'POST' | 'PUT' | 'PATCH';
  endpoint?: string;
  idempotent?: boolean;
  // Condition / Router
  conditionField?: string;
  conditionOp?: ConditionOperator;
  conditionValue?: string;
  trueLabel?: string;
  falseLabel?: string;
  // Approval Gate
  approverRole?: string;
  quorum?: 'Single' | 'Dual Control' | 'Majority (2/3)';
  slaHours?: number;
  escalateTo?: string;
  // Delay / Wait
  delayAmount?: number;
  delayUnit?: 'minutes' | 'hours' | 'days';
  // Notify
  channel?: 'Email' | 'Slack' | 'In-App' | 'PagerDuty';
  recipient?: string;
  template?: string;
  // Sync / Output
  destination?: string;
  writeChecksum?: boolean;
  // Shared reliability
  onError?: 'fail' | 'continue' | 'fallback';
}

export interface FlowNode {
  id: string;
  stage: 'trigger' | 'task' | 'approval' | 'sync';
  nodeType?: WorkflowNodeType;
  title: string;
  subtitle: string;
  accent: string;
  description: string;
  retryStrategy: string;
  timeoutSec: number;
  x?: number;
  y?: number;
  enabled?: boolean;
  config?: WorkflowNodeConfig;
}

export interface FlowEdge {
  id: string;
  from: string;
  to: string;
  branch?: 'default' | 'true' | 'false' | 'fallback';
  label?: string;
}

export interface WorkflowVersion {
  id: string;
  version: string;
  publishedAt: string;
  publishedBy: string;
  note: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface WorkflowDef {
  id: string;
  name: string;
  description?: string;
  trigger: string;
  owner: string;
  runs30d: number;
  successRate: string;
  status: 'Active' | 'Paused' | 'Draft';
  lastRun: string;
  version?: string;
  updatedAt?: string;
  hasUnpublishedChanges?: boolean;
  nodes?: FlowNode[];
  edges?: FlowEdge[];
  versions?: WorkflowVersion[];
  samplePayload?: string;
}

export interface TaskItem {
  id: string;
  code: string;
  title: string;
  status: 'Backlog' | 'In Progress' | 'In Review' | 'Completed';
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  assignee: string;
  initials: string;
  due: string;
  workflowRef: string;
  description: string;
  comments: Array<{ id: string; author: string; time: string; text: string }>;
}

export interface AutomationRun {
  id: string;
  workflow: string;
  trigger: string;
  startedAt: string;
  duration: string;
  status: 'Completed' | 'Failed' | 'Running';
  errorMessage?: string;
}

export interface Announcement {
  id: string;
  title: string;
  category: 'Policy' | 'Operations' | 'Security' | 'HR';
  author: string;
  date: string;
  pinned?: boolean;
  body: string;
  pdfName: string;
  ackCount: number;
  totalAudience: number;
  acknowledged: boolean;
}

export interface ThreadComment {
  id: string;
  author: string;
  initials: string;
  time: string;
  text: string;
  resolved?: boolean;
}

export interface MessageThread {
  id: string;
  subject: string;
  linkedRecord: string;
  participant: string;
  initials: string;
  unread: boolean;
  messages: Array<{ id: string; sender: string; time: string; text: string; mine?: boolean }>;
}

export interface NotifPrefItem {
  inApp: boolean;
  email: boolean;
  slack: boolean;
}

export type PluginTargetModule = 'shared' | 'hiring' | 'hr' | 'finance' | 'projects';

export type PluginLifecycleState =
  | 'DISCOVERED'
  | 'INSTALLING'
  | 'CONFIGURING'
  | 'ACTIVE'
  | 'DISABLED'
  | 'FAILED'
  | 'SUSPENDED'
  | 'UNINSTALLING'
  | 'REMOVED';

export interface PluginPermissionScope {
  code: string;
  label: string;
  level: 'required' | 'optional';
  granted: boolean;
}

export interface PluginRecord {
  id: string;
  slug: string;
  name: string;
  category: 'Analytics' | 'Documents' | 'Integrations' | 'Automation' | 'Recruitment' | 'Workflow';
  publisher: string;
  trust: 'First-party' | 'Verified partner' | 'Private org';
  targetModule?: PluginTargetModule;
  lifecycleState?: PluginLifecycleState;
  health?: 'Healthy' | 'Degraded' | 'Failing' | 'Unknown';
  entitlementTier?: 'essential' | 'professional' | 'enterprise';
  secretConfigured?: boolean;
  webhookEndpoint?: string;
  lastExecutedAt?: string;
  version: string;
  availableUpdate?: string;
  releaseNotes?: string;
  hostApi: string;
  pricing: string;
  executionModel: 'In-process (trusted)' | 'Isolated service' | 'Sandboxed worker';
  summary: string;
  description: string;
  extensionPoints: string[];
  events: string[];
  supportContact: string;
  dataRetention: string;
  installed: boolean;
  enabled: boolean;
  scopes: PluginPermissionScope[];
  allowedGroups: string[];
  config: { syncInterval: string; defaultScope: string; notifyErrors: boolean; webhookUrl?: string };
}

export interface ExternalConnection {
  id: string;
  service: string;
  pluginName: string;
  ownership: 'Organization' | 'Personal' | 'Service';
  owner: string;
  status: 'Connected' | 'Disconnected' | 'Needs re-auth';
  lastSync: string;
}

export interface PluginAuditEvent {
  id: string;
  plugin: string;
  action: string;
  actor: string;
  time: string;
  outcome: 'Success' | 'Warning' | 'Blocked';
}

export interface BackgroundJob {
  id: string;
  name: string;
  queue: string;
  schedule: string;
  lastRun: string;
  duration: string;
  status: 'Running' | 'Completed' | 'Failed' | 'Queued';
}

export interface SystemError {
  id: string;
  traceId: string;
  service: string;
  severity: 'Critical' | 'High' | 'Warning';
  message: string;
  count: number;
  lastSeen: string;
  resolved: boolean;
  stackPreview: string;
}

export interface BackupSnapshot {
  id: string;
  region: string;
  type: 'Automated' | 'Manual';
  size: string;
  createdAt: string;
  verified: boolean;
}

export interface SystemConfigState {
  maxPayloadMb: string;
  sessionTtl: string;
  webhookRetries: string;
  maintenanceMode: boolean;
}

export interface ConfigHistoryEntry {
  id: string;
  key: string;
  value: string;
  actor: string;
  time: string;
}

export interface ConnectedAccount {
  id: string;
  provider: string;
  account: string;
  scope: string;
  connected: boolean;
}

export interface PersonalEvent {
  id: string;
  type: string;
  detail: string;
  time: string;
}

export interface ModuleData {
  workflows: {
    workflows: WorkflowDef[];
    workflowNodes: FlowNode[];
    tasks: TaskItem[];
    automationRuns: AutomationRun[];
  };
  communications: {
    announcements: Announcement[];
    commComments: ThreadComment[];
    messageThreads: MessageThread[];
    notifPrefs: Record<string, NotifPrefItem>;
    digestCadence: string;
    quietHours: boolean;
  };
  plugins: {
    plugins: PluginRecord[];
    pluginConnections: ExternalConnection[];
    pluginAudit: PluginAuditEvent[];
  };
  platform: {
    jobs: BackgroundJob[];
    systemErrors: SystemError[];
    snapshots: BackupSnapshot[];
    systemConfig: SystemConfigState;
    configHistory: ConfigHistoryEntry[];
  };
  settings: {
    connectedAccounts: ConnectedAccount[];
    personalEvents: PersonalEvent[];
    userBio: string;
    userPhone: string;
    timezone: string;
    dateFormat: 'MMM DD, YYYY' | 'YYYY-MM-DD (ISO)' | 'DD/MM/YYYY';
    landingScreen: string;
    mfaEnabled: boolean;
    recoveryCodes: string[];
  };
  hiring: HiringModuleData;
}

export type PipelineStageId =
  | 'Applied'
  | 'Screening'
  | 'Shortlisted'
  | 'Interview'
  | 'Assessment'
  | 'Offer'
  | 'Hired'
  | 'Rejected';

export type HiringPlanId = 'essential' | 'professional' | 'enterprise';

export interface HiringRequisition {
  id: string;
  tenantId: string;
  code: string;
  title: string;
  department: string;
  businessUnit: string;
  location: string;
  headcount: number;
  budgetMin: number;
  budgetMax: number;
  currency: string;
  hiringManager: string;
  priority: 'Critical' | 'High' | 'Standard';
  justification: string;
  status: 'Draft' | 'Pending Budget' | 'Pending HR' | 'Approved' | 'Rejected' | 'Converted';
  linkedApprovalId?: string;
  linkedJobId?: string;
  createdAt: string;
}

export interface HiringJob {
  id: string;
  tenantId: string;
  code: string;
  requisitionId?: string;
  title: string;
  department: string;
  locations: string[];
  employmentType: 'Full-Time' | 'Contract' | 'Part-Time';
  workMode: 'Remote' | 'Hybrid' | 'On-Site';
  salaryRange: string;
  skills: string[];
  description: string;
  status: 'Draft' | 'Pending Approval' | 'Published' | 'Paused' | 'Closed';
  publishedAt?: string;
  owner: string;
}

export interface HiringCandidate {
  id: string;
  tenantId: string;
  fullName: string;
  email: string;
  normalizedEmail: string;
  phone: string;
  location: string;
  source: 'Careers Portal' | 'Referral' | 'Direct' | 'Agency' | 'Talent Pool';
  skills: string[];
  resumeFileName?: string;
  consentGranted: boolean;
  consentTimestamp?: string;
  retentionUntil: string;
  status: 'Active' | 'Merged' | 'Anonymized';
  mergedIntoId?: string;
  createdAt: string;
}

export interface ApplicationStageHistoryEntry {
  id: string;
  fromStage: PipelineStageId | null;
  toStage: PipelineStageId;
  actor: string;
  timestamp: string;
  note?: string;
}

export interface HiringApplication {
  id: string;
  tenantId: string;
  code: string;
  jobId: string;
  candidateId: string;
  stage: PipelineStageId;
  rejectionReason?: string;
  screeningNote?: string;
  appliedAt: string;
  updatedAt: string;
  stageHistory: ApplicationStageHistoryEntry[];
  comments: Array<{ id: string; author: string; time: string; text: string }>;
  hrHandoffAt?: string;
}

export interface HiringInterview {
  id: string;
  tenantId: string;
  applicationId: string;
  round: string;
  scheduledAt: string;
  durationMin: number;
  interviewers: string[];
  mode: 'Video' | 'On-Site' | 'Phone';
  meetingLink?: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled';
}

export interface HiringScorecard {
  id: string;
  tenantId: string;
  interviewId: string;
  applicationId: string;
  reviewer: string;
  recommendation: 'Strong Yes' | 'Yes' | 'No' | 'Strong No';
  technicalScore: number;
  communicationScore: number;
  roleFitScore: number;
  privateNotes: string;
  submittedAt: string;
}

export interface HiringOffer {
  id: string;
  tenantId: string;
  code: string;
  applicationId: string;
  version: number;
  baseSalary: number;
  bonusOrEquity: string;
  currency: string;
  startDate: string;
  expiresAt: string;
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Sent' | 'Accepted' | 'Declined' | 'Withdrawn';
  linkedApprovalId?: string;
  updatedAt: string;
}

export interface HiringOutboxEvent {
  id: string;
  eventName:
    | 'requisition.approved'
    | 'job.created'
    | 'job.published'
    | 'candidate.created'
    | 'application.submitted'
    | 'application.shortlisted'
    | 'application.stage_changed'
    | 'interview.scheduled'
    | 'scorecard.submitted'
    | 'offer.created'
    | 'offer.accepted'
    | 'candidate.hired';
  eventVersion: '1.0';
  tenantId: string;
  correlationId: string;
  entityId: string;
  summary: string;
  payload: Record<string, string | number | boolean>;
  createdAt: string;
  deliveries: Array<{
    pluginId: string;
    pluginName: string;
    status: 'Delivered' | 'Failed' | 'Skipped' | 'Dead Letter';
    attempts: number;
    signaturePreview?: string;
    error?: string;
    deliveredAt: string;
  }>;
}

export interface HiringActivityLog {
  id: string;
  tenantId: string;
  action: string;
  detail: string;
  actor: string;
  timestamp: string;
  category: 'core' | 'privacy' | 'approval' | 'plugin' | 'handoff';
}

export interface HiringSettingsState {
  planId: HiringPlanId;
  retentionMonths: number;
  privacyNoticeText: string;
  dataResidencyRegion: string;
  requireRequisitionApproval: boolean;
  requireOfferApproval: boolean;
  stages: PipelineStageId[];
}

export interface HiringModuleData {
  requisitions: HiringRequisition[];
  jobs: HiringJob[];
  candidates: HiringCandidate[];
  applications: HiringApplication[];
  interviews: HiringInterview[];
  scorecards: HiringScorecard[];
  offers: HiringOffer[];
  outboxEvents: HiringOutboxEvent[];
  activityLogs: HiringActivityLog[];
  settings: HiringSettingsState;
}

export interface AppState {
  workspace: string;
  workspaces: string[];
  orgProfile: OrgProfile;
  users: AppUser[];
  roles: RoleDefinition[];
  accessGroups: AccessGroup[];
  businessUnits: BusinessUnit[];
  departments: Department[];
  teams: Team[];
  locations: OrgLocation[];
  approvals: ApprovalItem[];
  activities: ActivityEvent[];
  reports: ReportRecord[];
  schedules: ScheduledReport[];
  documents: AppDocument[];
  notifications: AppNotification[];
  modules: ModuleData;
  dateRange: DateRange;
  filterDept: string;
  filterUnit: string;
  darkMode: boolean;
}

export type WorkspaceRole =
  | 'owner'
  | 'admin'
  | 'hr_admin'
  | 'recruiter'
  | 'hiring_manager'
  | 'interviewer'
  | 'member'
  | 'viewer';

export interface WorkspaceMember {
  uid: string;
  workspaceId: string;
  ownerId: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  status: 'active' | 'invited' | 'suspended';
  invitedBy: string;
}

export interface WorkspaceSummary {
  workspaceId: string;
  name: string;
  tenantId: string;
  ownerId: string;
  role: WorkspaceRole;
}
