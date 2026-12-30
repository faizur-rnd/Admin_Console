# ADM CON — Controlled Implementation Plan

**Status:** Proposed for Approval (Phase Zero Complete — **No App Code Modified Yet**)  
**Strategy:** Incremental, low-risk, solo-developer-sustainable execution preserving all functioning pilot capabilities.

---

## Phase 1 — Architecture Stabilization *(No Visual Disruption)*
- Consolidate root docs (`security_spec.md`, `walkthrough.md`) into `docs/` and remove empty folders (`src/pages/`, `src/hooks/`, `src/components/prism/`).
- Audit & remove unused packages (`@google/genai`, `express`, `dotenv`, `tsx`, `@types/express`) **after approval of AD-4**.
- Extract shared non-Hiring utilities out of `src/lib/hiringEngine.ts` into `src/shared/lib/` (`plugins.ts`, `validation.ts`, `entitlements.ts`) to fix the inverted `PluginsScreen → hiringEngine` dependency.
- Create single central `src/app/navigation.ts` defining the 4 grouped sections (`Workspace`, `Management`, `Platform`, `Account`), role visibility, entitlement visibility, and `devOnly` flags.
- Fix quick-win privacy bug: purge `adm_con_enterprise_state_v2_${uid}` from `localStorage` on `signOut()`.
- Wire header workspace switcher cleanly (either real Firestore workspace switching OR honest single-workspace label until multi-workspace creation is ready).
- Update `.env.example`, add `"test": "bun test"` script to `package.json`, and configure JS/TS ESLint + CI workflow blueprint (`.github/workflows/ci.yml`).
- **Acceptance:** `npm test`, `npm run lint`, `eslint firestore.rules`, `vite build` all pass; zero inverted imports.

## Phase 2 — UI/UX Restructuring *(Addresses Clutter Immediately)*
- Update `AppShell.tsx` to render the **4 grouped sidebar sections**, remove duplicate accordion child links (using **module-level sidebar + clean in-page `SubNavBar` tabs** per AD-2), remove duplicate header Theme button, tighten responsive header widths, and hide `Screen ID` / `DS-01` behind a dev flag (`?dev=1`).
- Strip internal spec codes & deferred notes (`HIRE-07 · ... D-06`, `WORK-06B`, `DASH-04`) from all `SubNavBar` hints and subtitles.
- Merge `User Management` and `Roles & Permissions` navigation under **Users & Access** with tabs.
- Replace the **456 hardcoded `slate-*` lines** across the 11 legacy screens with `var(--ph-*)` semantic design tokens.
- Add comfortable horizontal scroll + responsive List default to the Hiring 8-column pipeline board (`HIRE-05`).
- Add consistent loading skeletons and `EmptyStateCard` usage across legacy tables.
- **Acceptance:** Clean visual hierarchy on 1280px & 1440px, zero duplicate menus, consistent dark/light contrast, zero developer jargon in customer views.

## Phase 3 — Core Module Refactoring *(Maintainability & Testability)*
- Decompose `SecondaryScreens.tsx` into 4 clean feature folders: `features/documents`, `features/security-audit`, `features/billing`, `features/help`.
- Split `src/screens/HiringScreen.tsx` (**2,484 lines**) into focused view files (`HiringOverviewView`, `RequisitionsView`, `JobsCareersView`, `CandidatesView`, `PipelineView`, `InterviewsView`, `OffersView`, `HiringReportsView`, `HiringSettingsView`) + shared modals/drawers.
- Split `src/components/WorkflowBuilder.tsx` (**2,591 lines**) into focused sub-components (`BuilderCanvas`, `NodePalette`, `NodeInspector`, `EdgeLayer`, `SimulatorPanel`, `TemplatesModal`, `builderValidation`).
- Split `src/screens/WorkflowsScreen.tsx` (**1,347 lines**) into focused views (`WorkflowOverviewView`, `ApprovalInboxView`, `TaskBoardView`, `OperationalCalendarView`, `AutomationLogView`).
- Decompose `AppContext.tsx` (**818 lines**) into focused hooks/contexts (routing, cloud persistence, approvals, toast) so UI edits don't re-render the entire app.
- Add unit tests for `workflowEngine.ts`.
- **Acceptance:** Zero broken routes/data contracts; every view file <= ~400–500 lines; full regression checklist green.

## Phase 4 — Shared Platform & Backend Integration *(Production Evolution)*
- Implement multi-user tenant membership (`/workspaces/{wsId}/members/{uid}` + role claims per AD-1) or begin NestJS + PostgreSQL + Drizzle backend (`D-01`/`D-05`).
- Move sensitive collections (`offers`, `scorecards`, `stageHistory`, `entitlements`, `plugins`, `auditLogs`) out of monolithic map docs into server-enforced collections/tables.
- Unify `BILL-01` and `HIRE-09` onto a single **Shared Entitlement & Billing Service** + payment gateway integration.
- Provision **Cloud Storage** + deploy hardened `storage.rules` + signed upload/AV-scan flow for `DOC-01` and Hiring resumes.
- Build **server-side Plugin Runtime & Outbox Worker** (KMS HMAC-SHA256 signing, egress SSRF checks, retries, DLQ, OAuth token broker).
- Replace preview MFA/recovery codes with real Firebase Auth MFA or remove misleading fake codes.
- Centralize immutable audit logging so every privileged mutation writes to `/activities` / append-only DB table.
- **Acceptance:** Server-side authorization enforces every RBAC role; real webhook delivery & storage uploads work end-to-end.

## Phase 5 — Testing, Security Proof & Production Readiness
- Run `tests/firestore.rules.test.ts` on Firebase Emulator Suite in CI with Java 17+ JRE + `@firebase/rules-unit-testing`.
- Enable `"strict": true` in `tsconfig.json` and resolve any flagged nullability issues.
- Add Playwright E2E coverage for the 6 core UAT journeys (`UAT-01`–`UAT-06`).
- Run load/resilience tests, accessibility audit (axe + keyboard/contrast), monitoring/alerting setup, incident runbook staffing, and legal/privacy review.
- Complete stakeholder sign-off against Gates `G1`–`G13`.
