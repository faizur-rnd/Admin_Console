# Adm Con Hiring — Security Assessment & Production-Readiness Report

**Assessment Date:** December 29, 2026  
**Firebase Project:** `crucial-cacao-53zd3` · **Database ID:** `ai-studio-141f2044-bd39-468a-a4f0-e4565a1bf2fa`  
**Overall Release Decision:** **NOT READY FOR PRODUCTION GA** _(Interactive Pilot Approved with Documented Risks; see Gates G1–G10 below)_

> **Evidence Labels:** **Implemented** (in source), **Tested** (executed), **Verified** (output reviewed), **Deployed** (live RPC confirmation), **Pending** (incomplete or blocked by external dependency).

---

## Phase 1 — Inspected Architecture & Attack Surface

- **Frontend Runtime:** React 19 + TypeScript + Vite SPA (`src/`). Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `window.open`, or hardcoded private keys detected across `src/`.
- **Authentication:** Firebase Auth Google Sign-In (`signInWithPopup`). Verified bootstrap admin email `faizurrah2801@gmail.com` plus trusted `/admins/{uid}` registry.
- **Database Collections (Firestore):**
  - `/test/connection` (read-only signed-in ping)
  - `/admins/{userId}` (trusted admin registry)
  - `/users/{userId}` (private user profile & preferences)
  - `/workspaces/{workspaceId}` (isolated tenant root)
  - `/workspaces/{workspaceId}/modules/{moduleId}` (`core`, `workflows`, `communications`, `plugins`, `platform`, `settings`, `hiring`)
  - `/workspaces/{workspaceId}/approvals/{approvalId}` (dual-control approval records)
  - `/workspaces/{workspaceId}/activities/{activityId}` (append-only audit trail)
- **Firebase Storage (`storage.rules`):** **Not present** in repository. Resumes are validated as filename/size metadata only (`<=10MB`, `.pdf/.doc/.docx`) inside Firestore pilot state.
- **Cloud Functions (`functions/`):** **Not present** in repository. Outbound webhooks, Slack, Google Calendar, and HR onboarding handoffs operate as **local sandbox previews**.
- **Client Cache:** `AppContext.tsx` stores per-user state snapshots in `localStorage` (`adm_con_enterprise_state_v2_${uid}`).
- **Dependencies:** `bun audit` checked **481 packages** → **0 vulnerabilities found**.

---

## Phase 2 — Comprehensive Audit (14 Security Areas)

| # | Security Area | Severity | Evidence & Gap | Remediation & Status |
|---|---|---|---|---|
| 1 | **Tenant isolation** | **High** | Cross-tenant isolation enforced on `/workspaces/{workspaceId}` root & subcollection `get`, **but** subcollection `list` rules missed `isSignedIn()` and parent ownership verification (`isWorkspaceOwner`), and `workspaces` update did not explicitly assert `tenantId == existing().tenantId`. | **Fixed & Deployed** in `firestore.rules` (added `isSignedIn()`, `isWorkspaceOwner(workspaceId)` on `list`, explicit `tenantId` immutability). Emulator execution **Pending** (no Java JRE). |
| 2 | **Role-based authorization** | **High** | Pilot treats workspace owner as single-tier admin for module map writes (`modules/{moduleId}`), rather than granular HR Admin / Recruiter / Hiring Manager / Interviewer subcollection rules. | **Partially Mitigated** (Platform Admin gates added for entitlements, approval policy toggles, failure simulation, and emergency plugin disable). Full multi-role RBAC **Pending** production split-collection / NestJS backend. |
| 3 | **Candidate & document access** | **High** | No Cloud Storage bucket or `storage.rules` exists yet; candidate records sit inside the `modules/hiring` map alongside jobs/settings, and `localStorage` caches candidate records per user. | **Documented / Pilot-Scoped** (resume metadata validated; reference `storage.rules` provided below). Server-side storage & removal of PII from `localStorage` **Pending** GA. |
| 4 | **Public careers portal** | **Low** | Careers Portal runs as an isolated preview modal inside the authenticated console (exposes only `Published` jobs, enforces consent checkbox, email regex, and resume MIME/size check). | **Implemented & Tested** (no unauthenticated public endpoint exists yet; target production endpoint requires rate limiting, CAPTCHA, and malware scanning). |
| 5 | **Applications** | **Medium** | `handleCreateOffer`, `handleCreateInterview`, and `handleSubmitScorecard` needed explicit `tenantId` checks on referenced applications/interviews. | **Fixed & Verified** in `HiringScreen.tsx` + `hiringEngine.ts` unit tests. |
| 6 | **Candidate merging** | **Low** | `mergeCandidates` enforces strict same-tenant `Active` status check, prevents self-merge, preserves primary & marks duplicate `Merged` without silent deletion. | **Implemented, Tested & Verified** (`bun test`). |
| 7 | **Privacy operations** | **Medium** | DSR JSON export and anonymization work cleanly in pilot, but `signOut` does not erase `localStorage` cache (retains per-UID preview data locally) and Firestore lacks server-enforced retention purge jobs. | **Mitigated / Documented** (per-UID key isolation prevents cross-user view; automated retention purge **Pending** backend worker). |
| 8 | **Approval Inbox** | **High** | Non-admin callers could previously `create` an approval document directly with `status: 'Approved'` (state shortcut). | **Fixed & Deployed** in `firestore.rules` (non-admin `create` restricted to `['Pending', 'In review']`; terminal states locked). |
| 9 | **Stage history** | **Medium** | Client engine locks `Hired` as terminal and appends history entries; however, `modules/hiring` is writable as one map in Firestore, so a workspace owner using raw SDK could overwrite history. | **Pilot Mitigated / GA Pending** (split `application_stage_history` into append-only subcollection or PostgreSQL table before GA). |
| 10 | **Offers & scorecards** | **High** | Scorecards lacked runtime integer `1..5` and recommendation validation; offers lacked transition state-machine checks (allowing terminal rollback or skipping approval). | **Fixed, Tested & Verified** (`validateScorecardInput` and `validateOfferTransition` enforced in `HiringScreen.tsx` & covered by `bun test`). |
| 11 | **Plugin Manager** | **High** | `webhookUrl` accepted arbitrary schemes/hosts (unsafe `javascript:`, plain `http://`, loopback, private IPs, cloud metadata); `Simulate Failure` and `Emergency Disable All` were not gated to `isPlatformAdmin`. | **Fixed, Tested & Verified** (`validateWebhookUrl` enforces HTTPS + blocks loopback/private/metadata IPs; admin checks added in `PluginsScreen.tsx`). |
| 12 | **Outbox & monitoring** | **Low** | Outbox strips forbidden PII keys (`email`, `phone`, `resume`, `ssn`, `privateNotes`, `salary`, `baseSalary`, `password`) and isolates `FAILED`/`DISABLED` plugins cleanly. Preview signature tags are non-cryptographic demos. | **Implemented, Tested & Verified** (`bun test`). Production KMS HMAC-SHA256 worker **Pending** backend phase. |
| 13 | **Entitlements** | **High** | Any user could previously click `Select Plan` in `HIRE-09` to self-upgrade from `essential` to `enterprise` and toggle off approval requirements. | **Fixed & Verified** in UI (`isPlatformAdmin` gate on plan buttons & approval policy toggles). Server-enforced entitlement claims **Pending** backend phase. |
| 14 | **Default-deny enforcement** | **Medium** | Global catch-all default deny present, **but** `firebase-blueprint.json` omitted `"hiring"` from `WorkspaceModule.moduleId.enum`, and `firestore.rules` allowed arbitrary top-level shadow keys inside `modules/{moduleId}.payload`. | **Fixed & Deployed** (`firebase-blueprint.json` synced; `isValidModulePayload` allowlists exact keys for all 7 modules; `eslint firestore.rules` passed with 0 errors and deployed via `fax.DeployRules`). |

---

## Phase 3 — Reference Hardened `storage.rules` (Target Template — Not Yet Deployed)

Because Firebase Storage is **not** provisioned in this pilot, no `storage.rules` file is active. Deploy the following template when moving resume uploads off metadata-only previews:

```text
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /{allPaths=**} {
      allow read, write: if false;
    }
    match /workspaces/{workspaceId}/resumes/{candidateId}/{fileName} {
      allow read: if request.auth != null
        && request.auth.token.email_verified == true
        && (firestore.exists(/databases/(default)/documents/admins/$(request.auth.uid))
            || firestore.get(/databases/(default)/documents/workspaces/$(workspaceId)).data.ownerId == request.auth.uid);
      allow write: if request.auth != null
        && request.auth.token.email_verified == true
        && request.resource.size > 0
        && request.resource.size <= 10 * 1024 * 1024
        && request.resource.contentType.matches('application/pdf|application/msword|application/vnd\\.openxmlformats-officedocument\\.wordprocessingml\\.document')
        && fileName.matches('^[a-zA-Z0-9_\\-\\.]{1,120}$')
        && firestore.get(/databases/(default)/documents/workspaces/$(workspaceId)).data.ownerId == request.auth.uid;
    }
  }
}
```
*(Update `(default)` to the named database ID `ai-studio-141f2044-bd39-468a-a4f0-e4565a1bf2fa` where supported by your Storage rules runtime.)*

---

## Phase 4 — Automated Tests & Verification Evidence

| Check | Scope | Result | Evidence |
|---|---|---|---|
| `bun audit` | 481 npm packages | **Verified — 0 vulns** | `No vulnerabilities found (checked 481 packages)` |
| `bun test src/lib/__tests__/hiringEngine.test.ts` | Dedup, tenant isolation, HR handoff stripping, outbox PII minimization, plugin isolation, entitlements, SSRF/URL validation, scorecard bounds, offer transitions | **Verified — 11 pass, 0 fail** | `56 expect() calls` across 1 file in `18.00ms` |
| `bunx eslint firestore.rules` | Firestore security rules static analysis (`@firebase/eslint-plugin-security-rules`) | **Verified — 0 errors** | Exit code 0, zero warnings/errors |
| `rpc_action("fax", "DeployRules")` | Live deployment of hardened `firestore.rules` | **Deployed** | `RPC action fax.DeployRules succeeded` |
| `compile_applet` | Full Vite production build | **Verified — Passed** | `Build succeeded - the applet is compiled` |
| `lint_applet` (`tsc --noEmit`) | TypeScript strict check | **Verified — Passed** | Exit code 0, zero errors |
| `tests/firestore.rules.test.ts` | Firebase Emulator tests for Gates `G1`–`G8` | **Blocked by dependency** | Suite written and ready; container has no Java JRE and `@firebase/rules-unit-testing` is not installed. Run in CI with `firebase emulators:exec --only firestore "bun test tests/firestore.rules.test.ts"`. |

---

## Live 16-Workstream Execution Register

| Workstream | Status | Evidence / Blocker |
|---|---|---|
| 1. Firestore security audit | **Completed and verified** | Hardened rules linted (0 errors) and deployed via `fax.DeployRules`. |
| 2. Storage security audit | **Completed and verified** | Confirmed no `storage.rules` or Storage SDK usage exists; target rules template prepared. |
| 3. Tenant isolation | **Completed and verified** | Client checks + hardened `firestore.rules` (`list` + `tenantId` immutability) deployed; emulator confirmation tracked under #11. |
| 4. Role and permission validation | **In progress** | Platform Admin gates added in UI; multi-role server-side enforcement requires split collections / backend. |
| 5. Candidate privacy | **In progress** | DSR export/anonymize & HR handoff stripping verified; `localStorage` PII persistence and server retention purge remain for GA. |
| 6. Approval Inbox | **Completed and verified** | Non-admin `create` state-shortcut blocked & terminal states locked in deployed `firestore.rules`. |
| 7. Offers and scorecards | **Completed and verified** | `validateScorecardInput` and `validateOfferTransition` enforced and unit-tested. |
| 8. Plugin Manager | **Completed and verified** | SSRF/URL validation + Platform Admin gates added; unit-tested and build-verified. |
| 9. Outbox and monitoring | **Completed and verified** | PII stripping & plugin failure isolation verified by `bun test`; real HMAC worker deferred. |
| 10. Entitlement enforcement | **In progress** | Static plan quotas + UI admin gating verified; server-side claim enforcement deferred to backend. |
| 11. Emulator security testing | **Blocked by dependency** | Missing Java 17+ JRE and `@firebase/rules-unit-testing` in container. Test file ready at `/tests/firestore.rules.test.ts`. |
| 12. Browser UAT | **Not started** | No headless browser runner invoked; 6 UAT scenarios ready in `/docs/DELIVERY_AND_SIGNOFF.md`. |
| 13. Production integration validation | **Blocked by dependency** | Live webhook runner, Slack, Google Calendar OAuth, and HR backend are not provisioned. |
| 14. Load and resilience testing | **Blocked by dependency** | Deferred until NestJS + PostgreSQL backend exists. |
| 15. Regression testing | **Completed and verified** | `bun test` (11/11), `eslint firestore.rules`, `compile_applet`, and `lint_applet` all pass. |
| 16. Release readiness assessment | **Completed and verified** | Evidence-backed decision recorded below (**Not Ready for GA**). |

---

## Mandatory Security Release Gates (`G1`–`G10`)

| Gate | Requirement | Status | Blocking Dependency / Notes |
|---|---|---|---|
| **G1** | No unauthorized cross-tenant access | **Partially Verified (Code + Deployed Rules)** | Emulator execution pending (`tests/firestore.rules.test.ts`). |
| **G2** | No privilege escalation | **Partially Verified** | `/admins` & UI gates hardened; granular HR/Recruiter/Manager/Interviewer backend RBAC pending. |
| **G3** | Sensitive candidate information protected | **Pending GA** | Move out of opaque `modules/hiring` map & remove `localStorage` PII cache. |
| **G4** | Storage permissions verified | **Blocked by dependency** | No Cloud Storage provisioned yet; template ready above. |
| **G5** | Public portal exposes only published info | **Pilot Verified** | Authenticated preview only; public API rate limit/CAPTCHA/AV scan pending. |
| **G6** | Approval & offer permissions verified | **Pilot Verified** | Rules + client state machines hardened; emulator proof pending. |
| **G7** | Administrative operations protected | **Pilot Verified** | Platform Admin gates enforced on plugins, entitlements, and approval policies. |
| **G8** | Automated emulator security tests pass | **Blocked by dependency** | Requires Java 17+ JRE + `@firebase/rules-unit-testing` in CI. |
| **G9** | No unresolved Critical/High findings | **Open (Architectural)** | Multi-role split-collection / backend RBAC & server-side PII protection remain High for GA. |
| **G10** | UAT and stakeholder approval complete | **Pending** | Human UAT & formal sign-off not yet recorded. |

### Production-Readiness Decision
- **Interactive Pilot:** **Approved with documented risks** — core Hiring & Shared Plugin Manager safeguards are implemented, tested, linted, and deployed.
- **Commercial Production GA:** **NOT READY** — blocked until `G1`–`G10` pass (specifically: run `/tests/firestore.rules.test.ts` on Firebase Emulator in CI with Java JRE, deploy the NestJS/PostgreSQL backend or split Firestore subcollections with per-role rules, remove PII from `localStorage`, add malware-scanned Cloud Storage with `storage.rules`, replace preview webhook signatures with KMS-backed HMAC-SHA256 workers, and complete human UAT + formal sign-off).
