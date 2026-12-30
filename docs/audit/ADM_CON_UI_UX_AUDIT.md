# ADM CON — UI/UX Audit

**Audit Date:** 2026-12-29  
**Method:** Code-level inspection of `AppShell.tsx`, `ui.tsx`, `index.html`, `src/screens/*`, and Tailwind token/class usage. _(Note: Live browser pixel screenshots were **not** captured in this Phase Zero run; visual crowding findings reflect confirmed DOM structure, widths, and CSS classes.)_

---

## 1. Confirmed Navigation & Hierarchy Defects

| # | Defect | Severity | Evidence | Impact |
|---|---|---|---|---|
| **UX-01** | **Triple navigation duplication across 12 modules** | **High** | Top header breadcrumb + expanded sidebar child links (e.g., 9 in Hiring, 7 in Org, 7 in Workflows) + in-page `SubNavBar` repeating exact same links with mismatched labels (`Jobs & Careers` vs `Jobs (N)`). | Wastes vertical height, causes "collapsed/cluttered" feeling, and confuses users scanning two menus. |
| **UX-02** | **Flat 15-group / 60-destination sidebar with zero sections** | **High** | `AppShell.tsx` L78–213 renders all daily work, org admin, platform ops, personal settings, and dev tools in one unbroken vertical stack. | Users cannot visually distinguish daily work from admin/platform controls. |
| **UX-03** | **Developer-only info exposed to customers** | **High** | Sidebar footer shows `Screen ID: HIRE-05`; `SubNavBar` hints show internal IDs & notes (`"HIRE-07 · ... (E-Signature Deferred D-06)"`, `"WORK-06B · Meridian Operations Board"`, `"DASH-04"`); `Component Showcase (DS-01)` appears in sidebar, Help menu, and `⌘K` search. | Makes product look like an internal engineering prototype rather than commercial SaaS. |
| **UX-04** | **Header bar crowding on laptops (1024px–1280px)** | **Medium** | `AppShell.tsx` L464–566 puts 7 controls in a single `h-16` row (`workspace select`, `breadcrumb`, `w-56 search`, `theme`, `bell`, `help`, `profile + role`). Theme toggle is **duplicated** (also inside Profile popover). | Crowds breadcrumbs and causes cramped visual rhythm on standard laptops. |
| **UX-05** | **Inconsistent sidebar auto-expansion** | **Medium** | `AppShell.tsx` L242–248 auto-expands **only** `plg` and `hiring`, leaving `org`, `iam`, `rbac`, `work`, `comm`, `sys`, `set` collapsed on deep links/search. | Users lose active-location orientation. |
| **UX-06** | **Hiring pipeline board cramping** | **Medium** | `HiringScreen.tsx` L1593 uses `grid-cols-4 xl:grid-cols-8 min-w-[1100px]` inside `max-w-[1440px]` minus `256px` sidebar (`~1,120px` content width). | Immediate horizontal squeeze / overflow at 1280px–1440px. |
| **UX-07** | **Inconsistent design token adoption (456 legacy lines)** | **Medium** | `grep` confirmed **0** hardcoded `slate-*` classes in 8 newer files (`HiringScreen`, `PluginsScreen`, `AppShell`, `ui`, `WorkflowBuilder`, `Auth`, `Onboarding`, `ErrorBoundary`), vs **456 hardcoded `slate-*` lines** across 11 older screens (`WorkflowsScreen`: 89, `OrganizationScreen`: 65, `DashboardsScreen`: 65, `IamUsersScreen`: 60, `IamRbacScreen`: 49, `CommunicationsScreen`: 36, `PlatformAdminScreen`: 30, `ReportsScreen`: 29, `SecondaryScreens`: 20, `ComponentShowcaseScreen`: 20, `SettingsScreen`: 19). | Visual drift and inconsistent contrast between light/dark modes across modules. |
| **UX-08** | **Duplicate User/Access top-level entries** | **Low** | `User Management` (`IAM-01..11`) and `Roles & Permissions` (`IAM-06..09`) are split as two top-level sidebar groups. | Target nav merges them cleanly into one **Users & Access** module with tabs. |

---

## 2. Target Navigation & Layout Specification (Section 5 Compliance)

- **Central Navigation Registry:** Create `src/app/navigation.ts` as the single source of truth containing `{ id, section, label, defaultScreen, childScreens, icon, requiredRole, requiredEntitlement, devOnly }`.
- **4 Grouped Sidebar Sections (Major Destinations Only — No Duplicate Accordions):**
  1. **Workspace:** Dashboard, Hiring, Workflows & Tasks *(pending badge)*, Communications, Documents
  2. **Management:** Organization, Users & Access, Reports, Audit & Security
  3. **Platform:** Plugin Manager, Billing & Plans, Platform Administration
  4. **Account (pinned bottom):** Personal Settings, Help & Support
- **In-Page Module Tabs (`SubNavBar`):** One clean row per module using **plain-English 1–2 word labels** and **zero internal spec codes** (`DASH-04`, `D-06`, etc.).
- **Top Header Cleanup:** Keep Workspace Switcher (wired to real `cloudWorkspaceId`), 2-step breadcrumb (`Hiring / Pipeline`), responsive Search (`md:w-44 xl:w-56`), Notifications bell, and Profile menu (containing Theme switcher + Help + Sign Out).
- **Spacing & Component Standards:** Standardize `var(--ph-*)` tokens across all 11 legacy screens; keep `gap-6` page rhythm; keep 1 primary CTA per header; place record details in `Drawer` and creation forms in `Modal`; ensure Pipeline board supports comfortable scrolling + List view default on `<1400px`.

---

## 3. Accessibility & UX States Baseline
- **Positive verified patterns:** `aria-label` on icon buttons, `aria-modal="true"` on command palette, focus restoration in `AppShell.tsx` search dialog, `MotionConfig reducedMotion="user"` in `App.tsx`, `ErrorBoundary` wrapping root.
- **Unverified / pending checks:** Keyboard tab-order audit across modals/drawers, screen-reader announcement check on `Toast`, WCAG AA contrast verification on both light and dark modes (requires live browser audit under Gate `G10`).
- **Consistency gaps:** Loading skeletons are missing on module transitions (boot spinner only); empty states use `EmptyStateCard` in newer screens but inconsistent plain text in older tables; ESLint has no `eslint-plugin-jsx-a11y`.
