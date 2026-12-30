# ADM CON — Architecture Assessment

**Audit Date:** 2026-12-29  
**Reference Direction:** Target 6-Layer Adm Con Architecture + Locked Decisions `D-01`–`D-08` (React + Firebase pilot; NestJS + PostgreSQL + Drizzle production evolution path).

---

## 1. Existing vs. Target Architecture Comparison

| Target Layer | Required Responsibilities | Actual Implementation | Compliance & Gap |
|---|---|---|---|
| **A. Core Platform Services** | Auth, authorization, tenant management, identity, RBAC, entitlements, shared config, service interfaces | `AuthContext.tsx`, `AppContext.tsx` (818-line god-context), `firebase.ts`, single `ownerId` workspace model | **Non-Compliant (High):** No multi-user tenant membership (`members/{uid}`), no real server RBAC beyond `ownerId`/`isAdmin()`, workspace switcher is display-only, entitlements live inside Hiring instead of Core Platform. |
| **B. Workspace Administration** | Organization, workspace config, user admin, access management, org settings | `OrganizationScreen.tsx`, `IamUsersScreen.tsx`, `IamRbacScreen.tsx` | **Partial:** Screens exist and look thorough, but IAM users/roles are snapshot arrays disconnected from Firebase Auth & Firestore rules. |
| **C. Business Applications** | Hiring, Workflows & Tasks, Communications, Documents, Dashboard consuming shared services | `HiringScreen.tsx` (2,484 lines), `WorkflowsScreen.tsx` (1,347 lines), `WorkflowBuilder.tsx` (2,591 lines), `CommunicationsScreen.tsx`, `DashboardsScreen.tsx`, `ReportsScreen.tsx`, `SecondaryScreens.tsx` (`DOC-01`) | **Partial:** Hiring correctly calls Shared Plugin Manager (`PLG-01`) and Approval Inbox (`WORK-04`), **but** Hiring also owns entitlements (`HIRE-09` plan selector), and `SecondaryScreens.tsx` mixes 4 unrelated layers (`DOC`, `SEC`, `BILL`, `HELP`). |
| **D. Shared Platform Services** | Independent Plugin Manager, integration mgmt, workflow execution, notifications, billing/entitlements | `PluginsScreen.tsx` (`PLG-01..06`), `BILL-01` preview, `workflowEngine.ts` | **Correct Ownership, Missing Runtime:** Plugin Manager is properly **shared** (not owned by Hiring — major win!). However, execution runtime, webhook worker, OAuth broker, notification dispatcher, and unified Billing/Entitlement service are **missing**. |
| **E. Governance & Security** | Audit logging, security policies, admin controls, compliance, approval governance, tenant isolation | `firestore.rules`, `firebase-blueprint.json`, `/approvals`, `/activities`, `SEC-02` view | **Strong Rules Base, Structural Ceiling:** Rules are linted and deployed with payload allowlists and approval locks, **but** storing 7 entire modules inside single map documents prevents record-level RBAC, server-enforced stage history immutability, and safe scaling past Firestore's 1 MiB document limit. |
| **F. Personal Settings** | Profile, preferences, notifications, account settings, help | `SettingsScreen.tsx` + `HELP-01` in `SecondaryScreens.tsx` | **Partial:** Profile syncs to `/users/{uid}`; MFA/recovery codes/connected accounts are client previews stored in `localStorage`. |

---

## 2. Critical Architectural Violations Identified

1. **`AppContext.tsx` God-Context (818 lines):** Couples URL hash routing, `localStorage` caching, Firestore batch persistence, toast notifications, selected-entity IDs for 9 screens, CSV exporting, and Approval Inbox mutations into one provider. Any change triggers broad re-renders and high debugging cost.
2. **Monolithic Document Snapshot Anti-Pattern:** Packing all records of `core`, `workflows`, `communications`, `plugins`, `platform`, `settings`, and `hiring` into 7 single Firestore documents means:
   - **1 MiB document limit** will fail under real customer growth (applications, audit logs, automation runs, messages).
   - **Last-write-wins overwrites** whenever two users edit in the same workspace concurrently.
   - **No record-level security rules** (e.g., Interviewer cannot be restricted from Offer salary or other candidates' scorecards).
3. **Display-Only Workspace Switcher:** `AppShell.tsx` L480 updates `state.workspace` string without switching `cloudWorkspaceId` or re-querying Firestore — breaks the multi-tenant mental model.
4. **Split Entitlement / Billing Truth:** `BILL-01` renders hardcoded `$184,800` / `1600 seats` while `HIRE-09` manages its own `essential | professional | enterprise` plan selector inside Hiring.
5. **Sensitive Data Cached in `localStorage` Across Sign-Out:** `AppContext.tsx` L383 writes candidate PII, private notes, offers, messages, and preview `recoveryCodes` to `localStorage`; `signOut()` never purges it.
6. **Catch-All & Empty Folders:** `SecondaryScreens.tsx` mixes Documents, Audit, Billing, and Help; `src/pages/`, `src/hooks/`, and `src/components/prism/` sit empty; unused server packages (`express`, `@google/genai`, `dotenv`, `tsx`) sit in `package.json`.

---

## 3. Recommended Migration Approach (Incremental, Zero Big-Bang Rewrite)

1. **Preserve working code:** Keep `hiringEngine.ts`, `workflowEngine.ts`, `firestore.rules`, `AuthContext.tsx`, `ThemeContext.tsx`, `ui.tsx`, and the Prism Horizon tokens (`var(--ph-*)`).
2. **Keep `D-01` Option A for Pilot → Clean Seam for GA:** Add a thin repository/service interface layer inside `src/features/<module>/` so UI components stop calling `updateState(prev => ...)` directly. That seam lets you move seamlessly from Firestore snapshots → split Firestore subcollections → NestJS + PostgreSQL + Drizzle (`D-05`) later.
3. **Solo-Developer Sustainability Rule:** Avoid microservices. Target a **modular monolith** both in frontend (`src/features/*`) and future backend (NestJS + PostgreSQL + Drizzle + `pg-boss` worker).
4. **Central Shared Services First:** Extract `EntitlementService`, `AuditService`, `NavigationConfig`, and `PluginRegistry` contracts before adding any new business module (HR, Finance, Projects).

---

## 4. Open Architectural Decisions Requiring Explicit Approval

| # | Decision | Options | Recommendation |
|---|---|---|---|
| **AD-1** | Multi-user tenant model in Pilot | (A) Add `/workspaces/{wsId}/members/{uid}` + role claims in Firestore now; (B) Wait for NestJS/PG | **(A)** — Low effort, unlocks real multi-user UAT & enforces role RBAC before GA. |
| **AD-2** | Navigation structure | (A) Grouped single-level sidebar + in-page module tabs; (B) Expandable sidebar accordions with no `SubNavBar` | **(A)** — Matches Section 5 target cleanly, kills triple nav duplication, minimizes scrolling. |
| **AD-3** | Firestore data split timing | (A) Split `hiring` & `plugins` into subcollections before beta; (B) Migrate straight to PostgreSQL | **(B)** for GA if NestJS/PG starts soon; **(A)** only if Firebase remains primary past pilot. |
| **AD-4** | Unused root dependencies | (A) Remove `@google/genai`, `express`, `dotenv`, `tsx`; (B) Keep for planned API proxy | **(A)** unless an Express `/api/*` proxy is planned in the immediate next sprint. |
