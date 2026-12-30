# Adm Con Hiring — Product, Functional & Technical Specification

**Status:** Delivered for Interactive Pilot (Stages 2–4)  
**Platform Strategy:** **Shared Adm Con Platform Plugin Manager** (`PLG-01`..`PLG-06`) consumed by **Adm Con Hiring** (`HIRE-01`..`HIRE-09`) and future HR, Finance, and Projects modules (**no duplicate plugin manager**).

---

## Locked Stage 1 Decisions (`D-01`–`D-08`)

| Decision | Locked Direction | Rationale |
|---|---|---|
| **D-01 Architecture** | **Option A:** Continue React + Vite + Firebase Auth + Firestore for the interactive pilot; document NestJS + PostgreSQL as the production evolution path. | Preserves existing auth, Firestore persistence, and Prism Horizon UI while keeping a clean migration boundary. |
| **D-02 Plugin Manager** | **Option A:** Single Shared Adm Con Platform Plugin Manager (`PLG-01`..`PLG-06`). | Prevents duplicated plugin governance across Hiring, HR, Finance, and Projects. |
| **D-03 First Integration** | Generic HMAC-signed outbound webhook connector (`com.admcon.webhooks`) first, followed by Slack (`com.admcon.hiring.slack`), Google Calendar (`com.partner.hiring.gcal`), and HR Handoff (`com.admcon.hiring.handoff`). | Maximizes commercial interoperability before building vendor-specific OAuth runners. |
| **D-04 Deduplication** | Tenant-scoped normalized email matching with controlled manual merge. | Prevents silent merges or accidental cross-tenant candidate leakage. |
| **D-05 ORM** | Drizzle ORM documented for the future PostgreSQL backend. | Not required in the current Firestore pilot. |
| **D-06 MVP Scope** | P0: Requisition, budget approval, job, careers portal preview, candidate, application, pipeline, interview, scorecard, and offer status. E-signature & job syndication deferred. | Tight MVP delivering end-to-end hiring value without third-party licensing blockers. |
| **D-07 Data Residency** | Single-region pilot using the project's provisioned Firestore region. | Legal/customer residency commitments required before multi-region expansion. |
| **D-08 Commercial Metering** | Static tenant entitlements (`essential`, `professional`, `enterprise`) in MVP; automated billing/metering later. | Enables packaging validation without building a billing engine prematurely. |

---

## Stage 2 — Business Requirements Document (BRD)

### 2.1 Vision & Measurable Outcomes
Adm Con Hiring is the first commercial domain application built on the reusable Adm Con extensibility platform. Target pilot outcomes:
- **Requisition-to-Job Cycle Time:** Reduce handoff from approved headcount to published job to under 2 minutes.
- **Duplicate Candidate Hygiene:** Surface 100% of normalized-email duplicates within the active tenant without silent overwrites.
- **Plugin Isolation (`NFR-001`):** 0 core Hiring transaction rollbacks when any plugin is `DISABLED` or `FAILED`.
- **Audit Traceability:** 100% of pipeline stage transitions, approvals, candidate merges, DSR erasures, and plugin state changes recorded with actor and timestamp.

### 2.2 Personas & Journeys
- **Platform Admin:** Governs tenants, shared plugin registry, lifecycle states (`ACTIVE`/`DISABLED`/`FAILED`), scopes, and failure isolation (`PLG-01`..`PLG-06`).
- **HR Administrator:** Configures retention policies, privacy notices, static entitlements, DSR exports/anonymization, and HR handoffs (`HIRE-04`, `HIRE-08`, `HIRE-09`).
- **Recruiter / Talent Acquisition:** Publishes jobs, reviews duplicate groups, advances applications through pipeline stages, schedules interviews, tracks offers (`HIRE-03`..`HIRE-07`).
- **Hiring Manager:** Creates requisitions, monitors approvals, reviews shortlisted candidates and scorecards (`HIRE-01`, `HIRE-02`, `HIRE-05`, `HIRE-06`).
- **Interviewer:** Views scheduled interviews and submits structured 1–5 scorecards with confidential notes (`HIRE-06`).

---

## Stage 3 — Functional Requirements & UX Specification (FRD/SRS)

### 3.1 Screen Inventory & Behavior

| Screen ID | Title | Key Capabilities & Validations |
|---|---|---|
| `HIRE-01` | Overview | Dynamic KPIs, funnel bars, active `hiring.dashboard.widget` plugin slot, quick links to core flows & `PLG-01`. |
| `HIRE-02` | Requisitions | Headcount (`>=1`) & budget (`max>=min>0`) validation; Submit posts to `WORK-04` Approval Inbox; Approve/Reject; Convert Approved → Draft Job. |
| `HIRE-03` | Jobs & Careers Portal | Create/publish/pause/close enforcing plan active-job quota; **Public Careers Portal Preview** with email regex, resume MIME/size check (`.pdf/.doc/.docx <= 10MB`), mandatory privacy consent, normalized-email matching, and `application.submitted` outbox event. |
| `HIRE-04` | Candidates & Dedup | Tenant-scoped search & status filter; normalized-email duplicate banner; controlled manual merge (reassigns apps, marks duplicate `Merged`); Detail Drawer with DSR JSON export, anonymize/erase, and `hiring.candidate.tab` plugin slot. |
| `HIRE-05` | Pipeline & Applications | Kanban + Table toggle; job filter; immutable stage history; terminal `Hired` lock; internal comments; `application.stage_changed`/`shortlisted`/`candidate.hired` outbox emission; **HR Handoff Contract Modal** explicitly stripping confidential scorecards/private notes. |
| `HIRE-06` | Interviews & Scorecards | Schedule interview with panel from `state.users`; structured scorecard modal (1–5 scores + recommendation + confidential notes); live average score calculation. |
| `HIRE-07` | Offers | Versioned offers linked to Approval Inbox when policy requires; Accept auto-advances application to `Hired` and emits `offer.accepted` + `candidate.hired`. |
| `HIRE-08` | Reports & Outbox Log | Funnel distribution, candidate source counts, formula-safe CSV export (`escapeCsvCell`), immutable activity log, transactional outbox delivery monitor with preview signature tags and Retry for `Dead Letter` deliveries. |
| `HIRE-09` | Settings & Entitlements | Static plan selector (`essential`/`professional`/`enterprise`), approval policy toggles, retention months (6–84), privacy notice editor, residency label, direct link to `PLG-01`. |
| `PLG-01`..`PLG-06` | Shared Plugin Manager | Unified platform registry with module scope filter (`all`, `shared`, `hiring`, `hr`, `finance`, `projects`), lifecycle states, health indicators, **Simulate Failure / Recover** control (`NFR-001`), webhook endpoint preview URL, least-privilege scope revocation, connections, and audit log. |

### 3.2 Core Workflows (`A`–`H`)
- **A. Requisition → Job:** Draft → Submit (`WORK-04`) → Approve → Convert to Draft Job → Publish (quota checked).
- **B. Careers Application:** Public form → Validate MIME + consent → Match/create candidate by normalized email → Create `Applied` application → Emit `application.submitted`.
- **C. Candidate Deduplication:** Active tenant records grouped by `trim(lowercase(email))` → Admin executes manual merge → Applications reassigned → Duplicate retained with `status = 'Merged'`.
- **D. Pipeline Progression:** Stage transition validated (`Hired` is terminal) → Append immutable history → Emit outbox event.
- **E. Interview → Scorecard:** Panel scheduled → Interviewer submits 1–5 structured scorecard → Average updated; private notes isolated from HR handoff.
- **F. Offer → Hire:** Create versioned offer → Optional Approval Inbox gate → Mark Sent → Accept → Auto-advance application to `Hired`.
- **G. Plugin Failure Isolation:** Mark plugin `FAILED` in `PLG-02` → Trigger Hiring action → Core state succeeds → Outbox records `Dead Letter` delivery → Recover plugin → Retry succeeds.
- **H. Hiring-to-HR Handoff:** Issue `HrHandoffPayload` v1.0 containing approved employee attributes only; confidential scorecards, private notes, rejection reasons, and raw background-check docs explicitly excluded.

### 3.3 RBAC Matrix (Target Production Enforcement)

| Capability | Platform Admin | HR Admin | Recruiter | Hiring Manager | Interviewer |
|---|---|---|---|---|---|
| Manage Shared Plugins (`PLG-01`..`06`) | Full | View | None | None | None |
| Entitlements & Retention (`HIRE-09`) | Full | Edit | View | None | None |
| Requisitions & Approvals (`HIRE-02`) | Full | Approve | View | Create/Edit | None |
| Jobs & Careers Portal (`HIRE-03`) | Full | Full | Full | View | View |
| Candidates, Merge & DSR (`HIRE-04`) | Full | Full (incl. Erase) | Create/Edit | View Assigned | None |
| Pipeline & HR Handoff (`HIRE-05`) | Full | Full | Transition | View/Comment | View Assigned |
| Interviews & Scorecards (`HIRE-06`) | Full | View | Schedule | View/Submit | Submit Own |
| Offers (`HIRE-07`) | Full | Approve/Issue | Draft | View | None |

---

## Stage 4 — Solution Architecture & Technical Design

### 4.1 Pilot vs. Production Evolution Path
- **Current Interactive Pilot (D-01 Option A):** React 19 + TypeScript + Vite SPA persisting workspace modules to Firestore (`modules/hiring`, `modules/plugins`) under `firestore.rules` RBAC allowlists. Pure domain logic lives in `src/lib/hiringEngine.ts` with automated unit tests.
- **Production Backend Path (Future Phase):** NestJS modular monolith + PostgreSQL + **Drizzle ORM (D-05)** + transactional outbox worker (`pg-boss` / BullMQ) + isolated webhook runner with real HMAC-SHA256 signing using KMS-managed secrets + S3/GCS signed object uploads for resumes.

### 4.2 PostgreSQL Reference DDL (Fixes Starter ERD Gaps)
The starter ERD omitted requisitions, outbox events, DSR consent/retention, normalized email dedup keys, and tenant RLS. Target production schema:

```sql
-- Core Tenant & RLS Helper
CREATE TABLE tenants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  plan_id TEXT NOT NULL CHECK (plan_id IN ('essential', 'professional', 'enterprise')),
  data_region TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Hiring Domain
CREATE TABLE hiring_requisitions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  department_id UUID,
  location TEXT NOT NULL,
  headcount INT NOT NULL CHECK (headcount >= 1),
  budget_min NUMERIC(12,2) NOT NULL CHECK (budget_min > 0),
  budget_max NUMERIC(12,2) NOT NULL CHECK (budget_max >= budget_min),
  currency CHAR(3) NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL,
  linked_approval_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE hiring_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  requisition_id UUID REFERENCES hiring_requisitions(id),
  code TEXT NOT NULL,
  title TEXT NOT NULL,
  work_mode TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Draft','Pending Approval','Published','Paused','Closed')),
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE hiring_candidates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  normalized_email TEXT GENERATED ALWAYS AS (lower(btrim(email))) STORED,
  phone TEXT,
  consent_granted BOOLEAN NOT NULL DEFAULT false,
  consent_timestamp TIMESTAMPTZ,
  retention_until DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Active','Merged','Anonymized')) DEFAULT 'Active',
  merged_into_id UUID REFERENCES hiring_candidates(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_candidates_tenant_norm_email ON hiring_candidates(tenant_id, normalized_email) WHERE status = 'Active';

CREATE TABLE hiring_applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  code TEXT NOT NULL,
  job_id UUID NOT NULL REFERENCES hiring_jobs(id),
  candidate_id UUID NOT NULL REFERENCES hiring_candidates(id),
  stage TEXT NOT NULL,
  hr_handoff_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE application_stage_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  application_id UUID NOT NULL REFERENCES hiring_applications(id),
  from_stage TEXT,
  to_stage TEXT NOT NULL,
  actor_id UUID NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE hiring_interviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  application_id UUID NOT NULL REFERENCES hiring_applications(id),
  round TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ NOT NULL,
  duration_min INT NOT NULL CHECK (duration_min > 0),
  mode TEXT NOT NULL,
  status TEXT NOT NULL
);

CREATE TABLE hiring_scorecards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  interview_id UUID NOT NULL REFERENCES hiring_interviews(id),
  application_id UUID NOT NULL REFERENCES hiring_applications(id),
  reviewer_id UUID NOT NULL,
  recommendation TEXT NOT NULL,
  technical_score SMALLINT CHECK (technical_score BETWEEN 1 AND 5),
  communication_score SMALLINT CHECK (communication_score BETWEEN 1 AND 5),
  role_fit_score SMALLINT CHECK (role_fit_score BETWEEN 1 AND 5),
  private_notes_encrypted TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE hiring_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  code TEXT NOT NULL,
  application_id UUID NOT NULL REFERENCES hiring_applications(id),
  version INT NOT NULL DEFAULT 1,
  base_salary NUMERIC(12,2) NOT NULL CHECK (base_salary > 0),
  currency CHAR(3) NOT NULL,
  status TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code, version)
);

-- Shared Platform Plugin Manager
CREATE TABLE plugin_registry (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  target_module TEXT NOT NULL CHECK (target_module IN ('shared','hiring','hr','finance','projects')),
  trust_level TEXT NOT NULL,
  entitlement_tier TEXT NOT NULL
);

CREATE TABLE plugin_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plugin_id UUID NOT NULL REFERENCES plugin_registry(id),
  version TEXT NOT NULL,
  host_api TEXT NOT NULL,
  manifest_json JSONB NOT NULL,
  UNIQUE (plugin_id, version)
);

CREATE TABLE plugin_installations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  plugin_version_id UUID NOT NULL REFERENCES plugin_versions(id),
  lifecycle_state TEXT NOT NULL CHECK (lifecycle_state IN ('DISCOVERED','INSTALLING','CONFIGURING','ACTIVE','DISABLED','FAILED','SUSPENDED','UNINSTALLING','REMOVED')),
  granted_scopes TEXT[] NOT NULL DEFAULT '{}',
  config_json JSONB NOT NULL DEFAULT '{}',
  secret_ref TEXT,
  UNIQUE (tenant_id, plugin_version_id)
);

CREATE TABLE outbox_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  event_name TEXT NOT NULL,
  event_version TEXT NOT NULL DEFAULT '1.0',
  correlation_id TEXT NOT NULL,
  payload_minimized JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE plugin_execution_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id),
  installation_id UUID NOT NULL REFERENCES plugin_installations(id),
  outbox_event_id UUID REFERENCES outbox_events(id),
  status TEXT NOT NULL CHECK (status IN ('Delivered','Failed','Skipped','Dead Letter')),
  attempts INT NOT NULL DEFAULT 1,
  signature_header TEXT,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enforce strict tenant isolation via RLS (example policy pattern)
ALTER TABLE hiring_candidates ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation_candidates ON hiring_candidates
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid);
```

### 4.3 Shared Plugin Manifest Contract (`v1.x`)
```json
{
  "id": "com.admcon.webhooks",
  "version": "1.0.0",
  "compatibility": "Plugin API v1.x",
  "targetModule": "shared",
  "lifecycleState": "ACTIVE",
  "entitlementTier": "professional",
  "permissions": ["events.subscribe", "webhooks.dispatch"],
  "optionalPermissions": ["records.read_summary"],
  "extensionPoints": ["hiring.workflow", "workflow.action", "event.subscriber", "settings.page"],
  "events": ["job.published", "application.submitted", "application.stage_changed", "offer.accepted", "candidate.hired"]
}
```

### 4.4 Production REST API Contract Summary (OpenAPI 3.1 Target)
- `POST /v1/hiring/requisitions` · `POST /v1/hiring/requisitions/:id/approve` · `POST /v1/hiring/requisitions/:id/convert`
- `GET/POST /v1/hiring/jobs` · `POST /v1/hiring/jobs/:id/publish`
- `POST /public/v1/:tenantSlug/jobs/:jobCode/apply` (rate-limited, CAPTCHA, malware-scanned upload)
- `GET /v1/hiring/candidates` · `GET /v1/hiring/candidates/duplicates` · `POST /v1/hiring/candidates/merge`
- `GET /v1/hiring/candidates/:id/dsr-export` · `POST /v1/hiring/candidates/:id/anonymize`
- `POST /v1/hiring/applications/:id/stage` · `POST /v1/hiring/applications/:id/hr-handoff`
- `POST /v1/hiring/interviews` · `POST /v1/hiring/interviews/:id/scorecards`
- `POST /v1/hiring/offers` · `POST /v1/hiring/offers/:id/status`
- `GET /v1/platform/plugins` · `POST /v1/platform/plugins/:id/install` · `POST /v1/platform/plugins/:id/toggle` · `POST /v1/platform/plugins/:id/retry-delivery`

### 4.5 Security, Privacy & Webhook Specification
- **Webhook Signing:** Pilot uses a deterministic non-cryptographic preview header (`t=<ts>,v1=preview_<hash>`). Production MUST compute `HMAC-SHA256(tenantSecret, `${timestamp}.${rawBody}`)` server-side using KMS/Vault secrets, enforce 5-minute replay windows, and apply exponential backoff (10s / 60s / 300s) before Dead Lettering.
- **PII Minimization:** Outbox payloads strip `email`, `phone`, `resume`, `ssn`, `privateNotes`, `salary`, `baseSalary`, and `password`.
- **CSV Injection Defense:** All exports use `escapeCsvCell` (neutralizing `=`, `+`, `-`, `@`, `\t`, `\r`).
- **Firestore Boundary:** `modules/hiring` is explicitly allowlisted in `firestore.rules` under role-gated tenant writes with payload-size checks.

### 4.6 Commercial Packaging Hypotheses (`D-08`)
- **Hiring Essential ($99–$149/mo hypothesis):** 10 active jobs, 500 candidates, 2 hiring plugins.
- **Hiring Professional ($249–$399/mo hypothesis):** 50 active jobs, 5,000 candidates, 8 hiring plugins, dual-control offers, signed webhooks, HR handoff contract.
- **Hiring Enterprise (Custom hypothesis):** Unlimited jobs/candidates/plugins, SSO/SCIM, dedicated data residency, SLA.
