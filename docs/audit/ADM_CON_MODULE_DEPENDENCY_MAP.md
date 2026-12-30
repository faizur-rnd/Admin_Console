# ADM CON — Module Dependency Map

**Audit Date:** 2026-12-29  
**Source of Truth:** Direct import inspection across `src/App.tsx`, `src/components/AppShell.tsx`, `src/context/*`, `src/screens/*`, and `src/lib/*`.

---

## 1. Current Layered Dependency Diagram (Actual)

```mermaid
flowchart TD
  App[App.tsx] --> Shell[AppShell.tsx]
  App --> CtxA[AuthContext.tsx]
  App --> CtxB[AppContext.tsx - God Context]
  App --> CtxT[ThemeContext.tsx]
  CtxA --> FB[lib/firebase.ts]
  CtxB --> FB
  CtxB --> Seeds[data/seed.ts + moduleSeeds.ts + hiringSeed.ts]

  Shell --> CtxB
  Shell --> CtxA
  Shell --> CtxT

  App --> DASH[DashboardsScreen + ReportsScreen]
  App --> ORG[OrganizationScreen]
  App --> IAM[IamUsersScreen + IamRbacScreen]
  App --> WORK[WorkflowsScreen]
  WORK --> WB[WorkflowBuilder.tsx 2591L]
  WORK --> WE[lib/workflowEngine.ts]
  App --> COMM[CommunicationsScreen]
  App --> HIRE[HiringScreen.tsx 2484L]
  HIRE --> HE[lib/hiringEngine.ts]
  App --> PLG[PluginsScreen.tsx 943L]
  PLG --> HE
  App --> SYS[PlatformAdminScreen]
  App --> SET[SettingsScreen]
  App --> SEC[SecondaryScreens.tsx DOC+SEC+BILL+HELP]
  App --> DS[ComponentShowcaseScreen]

  HIRE -.->|Posts approvals| CtxB
  HIRE -.->|Reads slot plugins| PLG
  HIRE -.->|Navigates to PLG-01| PLG
```

**Notice one subtle coupling defect spotted in the diagram:**
- `PluginsScreen.tsx` (Shared Platform Service) imports hiring helper utilities from `src/lib/hiringEngine.ts` (e.g., `filterPluginsByModuleScope`, `validateWebhookUrl`, etc.)! **Dependency arrow is inverted:** a Shared Platform service must never depend on a Hiring-named file. Extract plugin/webhook/entitlement helpers into `src/shared/lib/plugins.ts`, `src/shared/lib/validation.ts`, and `src/shared/lib/entitlements.ts`.

---

## 2. Module Dependency Matrix

| Module | Consumes (Upstream) | Consumed By (Downstream) | Boundary Issue? |
|---|---|---|---|
| `lib/firebase.ts` | `firebase-applet-config.json` | `AuthContext`, `AppContext` | Clean. |
| `AuthContext` | `lib/firebase.ts`, `lib/utils.ts` | All screens, `AppShell`, `AppContext` | Clean. |
| `AppContext` | `AuthContext`, `ThemeContext`, `data/*`, `lib/firebase.ts` | Every screen + `AppShell` | **Overloaded** (routing + persistence + domain actions). |
| `ThemeContext` | Browser `localStorage` | `AppShell`, `AppContext`, `AuthContext` | Clean. |
| `components/ui.tsx` | Tailwind + `var(--ph-*)` | All screens | Clean, single 300-line file (good candidate for splitting by component). |
| `Hiring` (`HIRE-*`) | `AppContext`, `AuthContext`, `lib/hiringEngine.ts`, `Workflows` (`WORK-04`), `Plugins` (`PLG-01`) | `Dashboard` (future metrics), `Audit` | Owns plan entitlements (`HIRE-09`) — should move to Shared Billing/Entitlements. |
| `Plugin Manager` (`PLG-*`) | `AppContext`, `AuthContext`, `lib/hiringEngine.ts` | `Hiring` (extension slots) | **Inverted import** from `hiringEngine.ts` — fix in Phase 1/3. |
| `Workflows` (`WORK-*`) | `AppContext`, `WorkflowBuilder`, `workflowEngine`, `workflowTemplates` | `Hiring` (Approval Inbox `WORK-04`) | Clean domain, oversized files (`2,591` + `1,347` lines). |
| `IAM` (`IAM-*`) | `AppContext`, `Organization` data | `Hiring` (interview panel), `Workflows` (owners) | Simulated data; not wired to Firebase Auth/rules. |
| `Organization` (`ORG-*`) | `AppContext` | `Hiring` (depts/BUs/locations), `Billing` (seat sum) | Clean domain; `BILL-01` couples directly to `businessUnits`. |
| `Communications` (`COMM-*`) | `AppContext` | Notifications popover in `AppShell` | Clean domain; missing backend dispatch. |
| `SecondaryScreens.tsx` | `AppContext`, `AuthContext` | `DOC-01`, `SEC-02`, `BILL-01`, `HELP-01` | **Unrelated modules bundled together** — split into 4 folders. |
| `Platform Admin` (`SYS-*`) | `AppContext`, `AuthContext` (`isPlatformAdmin`) | None | Clean isolation; telemetry is simulated. |
| `Settings` (`SET-*`) | `AppContext`, `AuthContext`, `ThemeContext` | None | Clean isolation; fake MFA/recovery codes must be replaced/labeled. |
| `ComponentShowcase` (`DS-01`) | `components/ui.tsx` | Linked from `AppShell` + Help popover + Search | **Should not be referenced by customer shell.** |

---

## 3. Target Dependency Rule (Enforced Going Forward)
1. **Business modules (`features/hiring`, future `hr`, `finance`, `projects`)** may import from `shared/` and **public contracts** of `features/plugins`, `features/workflows`, `features/billing`, `features/organization`, `features/iam`.
2. **Shared Platform services (`plugins`, `billing`, `workflows`, `notifications`, `audit`)** must **NEVER** import from any business module (`hiring`, `hr`, `finance`, `projects`).
3. **Zero circular imports** between feature folders; enforce via ESLint `import/no-cycle` once JS/TS ESLint config is added.
