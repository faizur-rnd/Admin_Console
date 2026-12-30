# ADM CON — Release Readiness Report (Phase Zero)

**Assessment Date:** 2026-12-29  
**Current Release Classification:** **`Interactive Pilot`**  
**Production GA Decision:** **NOT READY**

> A passing frontend build, zero npm vulnerabilities, and client-side unit tests do **not** constitute production readiness. Promotion to `Controlled Beta`, `Production Candidate`, or `Production Ready` requires passing every mandatory gate below with verifiable execution evidence.

---

## 1. Mandatory Production-Readiness Gates (`G1`–`G13`)

| Gate | Requirement | Status | Evidence / Blocking Gap |
|---|---|---|---|
| **G1** | Architecture approved | **Approved & Stabilized (Phase 1)** | `AD-1`–`AD-4` approved and implemented: multi-user `members/{uid}`, inverted `PluginsScreen → hiringEngine` import removed via `src/lib/platformPlugins.ts`, unused deps removed from `package.json`, empty folders removed. |
| **G2** | Core modules operational | **Partial (Pilot Only)** | `SecondaryScreens.tsx` split into `DocumentsScreen`, `AuditSecurityScreen`, `BillingScreen` (synced with `HIRING_PLAN_ENTITLEMENTS`), and `HelpScreen`. Decomposing `HiringScreen` (2,484L), `WorkflowBuilder` (2,591L), and `WorkflowsScreen` (1,347L) queued for Phase 3. |
| **G3** | Navigation and UX validated | **Implemented (Pending Browser UAT)** | 4-section single-level sidebar (`Workspace`, `Management`, `Platform`, `Account`), central `src/app/navigation.ts`, duplicate header theme button removed, `Screen ID` & `DS-01` gated behind `?dev=1`, 17 tab prefixes & 39 spec hints stripped, legacy `slate-*` classes tokenized to `var(--ph-*)`, Hiring 8-col board widened (`min-w-[1440px]`). |
| **G4** | Authentication and authorization verified | **Implemented (Static Verified, Emulator Blocked)** | `/workspaces/{wsId}/members/{memberUid}` subcollection + tiered module/approval RBAC rules deployed via `fax.DeployRules` + `WorkspaceMembersPanel` UI mounted in `IamUsersScreen.tsx`. |
| **G5** | Tenant isolation verified | **Implemented (Static Verified, Emulator Blocked)** | Header workspace switcher wired to real `switchWorkspace()` / `availableWorkspaces`; member lookup fallback via `defaultWorkspaceId`; rules lint clean & deployed. Dynamic emulator tests still blocked (`NO_JAVA`). |
| **G6** | Shared platform services operational | **Partial (UI Only Runtime)** | Plugin Manager is shared with zero inverted imports (`src/lib/platformPlugins.ts`); server-side runtime/KMS/OAuth/billing backend remain for GA. |
| **G7** | Required infrastructure provisioned | **Fail** | Auth + Firestore exist; **missing** `storage.rules` / Storage SDK, Cloud Functions / NestJS API, email service, CI/CD (`.github/`), payment gateway. |
| **G8** | Integration tests passed | **Blocked / Not Run** | Only pure unit tests (`11/11`) executed; zero API, webhook, Storage, or cross-user integration tests. |
| **G9** | Security tests passed | **Partial (Emulator Blocked)** | `bun audit` (0 vulns/481 pkgs), `eslint firestore.rules` (0 errors), `DeployRules` succeeded, `localStorage` sanitizes `recoveryCodes`/`privateNotes` & sweeps all user caches on `signOut()`. Firebase Emulator tests still blocked (`NO_JAVA` + `@firebase/rules-unit-testing`). |
| **G10** | Browser UAT completed | **Not Run** | 6 UAT scenarios drafted; zero executed browser E2E or human UAT sign-offs recorded. |
| **G11** | Performance validated | **Not Run** | No Lighthouse, bundle budget, or backend load/concurrency test evidence. |
| **G12** | Monitoring and operational readiness established | **Not Implemented** | No Sentry/OTel, alerting, real backup verification, or staffed incident SLA. |
| **G13** | Stakeholder sign-off completed | **Pending** | Requires Product Owner, Security Lead, Architecture Lead, and Business Owner approval. |

---

## 2. Classification Ladder

- [x] `Development`
- [x] `Internal Testing` *(static lint, unit tests, build verified)*
- [x] **`Interactive Pilot`** *(current stage — documented limitations)*
- [ ] `Controlled Beta` *(blocked by G1, G3, G4, G5, G9, G10)*
- [ ] `Production Candidate` *(blocked by G2, G6, G7, G8, G11, G12)*
- [ ] `Production Ready` *(blocked by G13)*

---

## 3. Top 5 Immediate Risks Before Broadening Access
1. **Single-owner Firestore model + no server-side RBAC** prevents real multi-user teams from using the platform safely.
2. **Display-only workspace switcher** creates confusion/risk if users assume selecting another workspace isolates cloud data.
3. **Unverified dynamic Firestore rules** (emulator suite blocked by missing Java JRE + test library).
4. **Full `AppState` (incl. candidate PII & preview `recoveryCodes`) persisted in `localStorage`** without clearing on sign-out.
5. **UI clutter from duplicated navigation & exposed dev jargon** reduces commercial credibility during customer demos/UAT.
