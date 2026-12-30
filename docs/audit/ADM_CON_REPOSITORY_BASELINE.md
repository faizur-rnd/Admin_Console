# ADM CON — Repository Baseline Audit (Phase Zero)

**Audit Date:** 2026-12-29  
**Mode:** Read-only baseline inspection (zero application source files modified)  
**Firebase Project:** `crucial-cacao-53zd3` · **Database ID:** `ai-studio-141f2044-bd39-468a-a4f0-e4565a1bf2fa`  
**Total Measured Code & Doc Lines (`src/screens`, `src/components`, `src/lib`, `docs`, root `.md`):** 17,462 lines (plus `src/types.ts` 847 lines, `src/context/AppContext.tsx` 818 lines, `src/context/AuthContext.tsx` 219 lines, and `src/data/*.ts`).

> **Distinction Policy:** Every entry separates **Reported** (previous docs), **Actual** (verified in current repository), and **Independently Verified** (executed tool output in this Phase Zero run).

---

## 1. Repository Structure & Configuration Baseline

| Item | Actual Repository State | Evidence / Notes |
|---|---|---|
| **Runtime Framework** | React `19.0.1`, Vite `8.3.0`, TypeScript `7.0.2`, Tailwind CSS `4.3.3` | `package.json` (`dev: vite --port=3000`, `build: vite build`, `lint: tsc --noEmit`). **No `test` script.** |
| **Unused / Unreferenced Deps** | `@google/genai`, `express`, `dotenv`, `tsx`, `@types/express` installed | `grep` across `src/` found **0 imports** of `@google/genai` or `express`. No `server.ts` exists. |
| **TypeScript Strictness** | `"strict": true` is **not** set | `tsconfig.json` excludes `dist`, `src/**/__tests__/**`, `tests/**`. Previous docs inaccurately described `tsc --noEmit` as "strict". |
| **Routing Mechanism** | Custom hash router (`#/${screen}?...`) in `AppContext.tsx` + `if/else` switch in `App.tsx` | 78 `ScreenId` entries in `SCREEN_META` (`src/data/seed.ts`); **no `react-router-dom`**. |
| **Empty / Unused Folders** | `src/pages/`, `src/hooks/`, `src/components/prism/` | Verified empty via directory listing. |
| **Static Design References** | `design/` (14 HTML reference mockups + `prompt.txt`) | Stored at repo root, separate from active React code. |
| **Documentation Layout** | Split across root (`security_spec.md`, `walkthrough.md`) and `docs/` (3 files) | Now consolidated with Phase Zero living audits under `docs/audit/`. |
| **Database & Persistence** | Firebase Auth + Firestore (`workspaces/{wsId}/modules/{7 docs}`, `approvals`, `activities`, `users`, `admins`, `test/connection`) | `firestore.rules` (311 lines) + `firebase-blueprint.json` (332 lines). No Cloud Functions, no server API. |
| **Cloud Storage** | `storageBucket` key exists in `firebase-applet-config.json`, **no** `storage.rules` and **0** `firebase/storage` imports | Resumes and documents store **metadata only**. |
| **CI/CD Pipelines** | `.github/` directory **does not exist** | No automated CI, security scan, or emulator pipeline configured in repo. |
| **Automated Tests** | `src/lib/__tests__/hiringEngine.test.ts` (11 unit tests); `tests/firestore.rules.test.ts` (unexecuted) | `bun test` ran 11/11 pass; Java JRE absent (`NO_JAVA`) & `@firebase/rules-unit-testing` not installed. |
| **ESLint Configuration** | Rules-only (`@firebase/eslint-plugin-security-rules`) | `eslint.config.mjs` lints `firestore.rules` only; no JS/TS/React/a11y ESLint rules configured. |

---

## 2. Full 17-Area Repository Inventory

| Area | Existing Implementation | Evidence | Findings |
|---|---|---|---|
| **Authentication** | Google Sign-In popup (`signInWithPopup`) via Firebase Auth; `AUTH-01` gate; `AUTH-06` onboarding wizard | `src/context/AuthContext.tsx` (219 lines), `src/screens/AuthScreen.tsx` (141 lines), `src/screens/OnboardingScreen.tsx` (287 lines) | **No email/password, SSO/SAML, MFA enrollment, or session revocation backend.** Auth error handling present. |
| **Authorization** | Two-tier model: `isPlatformAdmin` (verified bootstrap email + `/admins/{uid}`) vs workspace `ownerId` | `firestore.rules` L31–50, `AuthContext.tsx` L66–81 | **No multi-user tenant membership (`members/{uid}`) or granular server-side RBAC.** A second user cannot join a workspace as Recruiter/Manager/Interviewer. |
| **Tenant management** | Root `/workspaces/{wsId}` doc with immutable `ownerId` & `tenantId` | `AppContext.tsx` L244–260, `firestore.rules` L224–247 | **Workspace switcher bug/gap:** `AppShell.tsx` L480–487 updates display string `state.workspace` only — it does **not** switch `cloudWorkspaceId` or reload tenant data. |
| **Dashboard** | `DASH-01..04`, `DASH-09` (Executive, Operational, Personal, KPI drill-down, Filters) | `src/screens/DashboardsScreen.tsx` (851 lines) | Reads in-memory/Firestore `core` snapshot state + seed metrics. 65 hardcoded `slate-*` lines. Duplicates sidebar + `SubNavBar`. |
| **Hiring** | `HIRE-01..09` + pure engine + seed data | `src/screens/HiringScreen.tsx` (2,484 lines), `src/lib/hiringEngine.ts` (492 lines), `src/data/hiringSeed.ts` | Rich pilot logic (dedup, merge, stage lock, DSR JSON, scorecards, offers, outbox, HR handoff). **Stored in 1 monolithic `modules/hiring` doc.** Zero Storage upload, simulated integrations, duplicated nav. |
| **Workflows & Tasks** | `WORK-01..10` incl. visual builder, Approval Inbox, task board/list/calendar, automation log | `src/screens/WorkflowsScreen.tsx` (1,347 lines), `src/components/WorkflowBuilder.tsx` (2,591 lines), `src/lib/workflowEngine.ts` (703 lines) | Approval Inbox persists to `/approvals` subcollection. **No backend workflow execution engine** (runs simulated). 89 hardcoded `slate-*` lines in `WorkflowsScreen.tsx`. |
| **Communications** | `COMM-01..07` (Inbox, Prefs, Announcements, Threaded comments, Activity feed, Message center) | `src/screens/CommunicationsScreen.tsx` (708 lines) | Stored inside `modules/communications` snapshot. **No email/SMTP/Slack/push delivery service.** 36 hardcoded `slate-*` lines. |
| **Documents** | `DOC-01` metadata registration drawer + table | `src/screens/SecondaryScreens.tsx` L24–140 | **Metadata only.** Explicit disclaimer that binary file storage requires connecting Cloud Storage. Bundled inside catch-all `SecondaryScreens.tsx`. |
| **Organization** | `ORG-01..10` (Profile, Units, Depts, Teams, Locations, Hierarchy, Settings) | `src/screens/OrganizationScreen.tsx` (933 lines) | Stored in `modules/core` array snapshot (root org settings partially mirrored to `/workspaces/{wsId}`). 65 hardcoded `slate-*` lines. |
| **Users & Access** | `IAM-01..02`, `IAM-06..11` (User Directory, Profile, Sessions, Access History, Roles, Matrix, Groups) | `src/screens/IamUsersScreen.tsx` (972 lines), `src/screens/IamRbacScreen.tsx` (739 lines) | **Simulated directory/sessions/RBAC matrix** stored inside `modules/core`. Does **not** provision real Firebase Auth users, send invites, or enforce IAM matrix rules on Firestore. |
| **Reports** | `DASH-05..08` (Report library, builder preview, detail, schedules) | `src/screens/ReportsScreen.tsx` (548 lines) | Formula-safe CSV export works (`escapeCsvCell`). **Scheduled report delivery is UI/state only** — no cron/background mailer. 29 hardcoded `slate-*` lines. |
| **Audit & Security** | `SEC-02` event feed + CSV export | `src/screens/SecondaryScreens.tsx` L142–178, `firestore.rules` L298–307 | `/activities` subcollection is append-only (`allow update: if false`), **but** only approvals & workspace init write directly to it; Hiring/Plugin logs stay inside writable module maps. |
| **Plugin Manager** | `PLG-01..06` (Discover, Installed, Updates, Permissions, Connections, Activity) | `src/screens/PluginsScreen.tsx` (943 lines) | Correctly structured as **Shared Platform Service** (`hiring`, `hr`, `finance`, `projects`, `shared` filters). **No server-side sandbox, real webhook worker, OAuth broker, or KMS signing.** |
| **Billing & Plans** | `BILL-01` static preview + Hiring `HIRE-09` static plan selector | `src/screens/SecondaryScreens.tsx` L180–214, `src/screens/HiringScreen.tsx` L2221+ | **No payment gateway, invoices, metered usage, or server-enforced subscription table.** `BILL-01` shows hardcoded `$184,800` / `1600 seats` sample data, disconnected from `HIRE-09` plans. |
| **Platform Administration** | `SYS-02`, `SYS-10..14` (Tenant Directory, Jobs, Health, Errors, Backups, Config) | `src/screens/PlatformAdminScreen.tsx` (676 lines) | Role scope switcher gated on `isPlatformAdmin`. **Background jobs, backups, health telemetry, and error logs are simulated state inside `modules/platform`.** |
| **Personal Settings** | `SET-01..03`, `SET-07..08` (Profile, Account, MFA/Recovery, Connected Accounts, Activity) | `src/screens/SettingsScreen.tsx` (569 lines) | Profile fields sync to `/users/{uid}`. **MFA toggle, recovery codes, and connected accounts are client-state previews** (and stored inside `localStorage`!). |
| **Help & Support** | `HELP-01` static link cards | `src/screens/SecondaryScreens.tsx` L216–251 | Static navigation links only; no ticketing, searchable docs, or status page. |
| **Component Showcase (Internal)** | `DS-01` design system showcase | `src/screens/ComponentShowcaseScreen.tsx` (210 lines) | Exposed directly in customer sidebar, Help popover, and global search (`⌘K`). |

---

## 3. Large File Baseline (Actual Measured Sizes)

| File | Actual Lines | Previously Reported | Responsibilities Bundled |
|---|---:|---:|---|
| `src/components/WorkflowBuilder.tsx` | **2,591** | 2,591 | Canvas, node palette, inspector, edge logic, validation, simulation, templates UI |
| `src/screens/HiringScreen.tsx` | **2,484** | 2,484 | All 9 `HIRE-01..09` views, modals, drawers, careers preview, merge UI, handoff contract |
| `src/screens/WorkflowsScreen.tsx` | **1,347** | 1,347 | All `WORK-*` views (overview, detail, Approval Inbox, Kanban, Gantt, Calendar, logs) |
| `src/screens/IamUsersScreen.tsx` | **972** | Not listed | User directory, profile, active sessions, access history |
| `src/screens/PluginsScreen.tsx` | **943** | Not listed | All 6 `PLG-01..06` Shared Plugin Manager views + failure simulation + webhook config |
| `src/screens/OrganizationScreen.tsx` | **933** | Not listed | All 10 `ORG-01..10` views |
| `src/screens/DashboardsScreen.tsx` | **851** | Not listed | `DASH-01..04`, `DASH-09` dashboards & KPI drilldowns |
| `src/types.ts` | **847** | Not listed | All domain + UI types in one global file |
| `src/context/AppContext.tsx` | **818** | Not listed | Routing, persistence, localStorage cache, Firestore sync, approvals, CSV export, toast |
| `src/components/AppShell.tsx` | **798** | Not listed | Sidebar, header, 4 popovers, command search modal, cloud sync indicator |
| `src/screens/SecondaryScreens.tsx` | **252** | Not specified | 4 unrelated modules: `DOC-01`, `SEC-02`, `BILL-01`, `HELP-01` |

---

## 4. Key Baseline Discovery Summary (vs. Prior Reports)
1. **Hash routing already exists** in `AppContext.tsx` (`#/${screen}?...`), though it exposes raw screen codes (`#/HIRE-05`) and lacks role/entitlement route guards.
2. **Multi-user workspace membership does not exist yet** — `firestore.rules` recognizes only global `isAdmin()` or single `ownerId`.
3. **Workspace switcher in header is display-only** — changing the dropdown updates `state.workspace`, not `cloudWorkspaceId` or Firestore queries.
4. **Zero real external/backend execution exists** — no `fetch()`, no Cloud Functions, no `storage.rules`, no `server.ts`, no payment integration.
5. **Sensitive data lands in `localStorage` and is not cleared on sign-out** — `AppContext.tsx` L383 persists the entire `AppState` (including Hiring candidates, private notes, offers, messages, and preview `recoveryCodes`).
6. **`tsconfig.json` does not have `"strict": true`** enabled.
7. **Unused packages** (`@google/genai`, `express`, `dotenv`, `tsx`, `@types/express`) add install/maintenance overhead.
8. **456 hardcoded `slate-*` class lines** remain across 11 legacy screen files vs. 0 in newer Prism Horizon token files.
