# ADM CON — Security Audit (Phase Zero Reassessment)

**Audit Date:** 2026-12-29  
**Scope:** Reassessment of reported security hardening against actual current code, rules, dependencies, and runtime tooling. _(Cross-references `/docs/SECURITY_ASSESSMENT.md` without blindly trusting prior claims.)_

---

## 1. Independently Verified Controls (This Session)

| Control | Verification Method | Actual Result |
|---|---|---|
| Dependency vulnerability scan | `bun audit` | **Verified — 0 vulnerabilities** across 481 packages. |
| Firestore rules static analysis | `bunx eslint firestore.rules` | **Verified — Exit 0**, zero errors/warnings. |
| Default-deny catch-all | Inspected `firestore.rules` L6–8 | **Present** (`allow read, write: if false`). |
| Module payload key allowlists | Inspected `firestore.rules` L103–129 vs `src/types.ts` `ModuleData` & `HiringModuleData` | **100% key match** across all 7 modules (`core`, `workflows`, `communications`, `plugins`, `platform`, `settings`, `hiring`). |
| Tenant immutability on workspace update | Inspected `firestore.rules` L234–236 | **Present** (`workspaceId`, `ownerId`, `tenantId`, `createdAt` locked). |
| Subcollection `list` ownership checks | Inspected `firestore.rules` L252, L273, L300 | **Present** (`isSignedIn() && (isAdmin() || (existing().ownerId == request.auth.uid && isWorkspaceOwner(workspaceId)))`). |
| Approval create state-shortcut lock | Inspected `firestore.rules` L280 | **Present** (`isAdmin() || incoming().status in ['Pending', 'In review']`). |
| Webhook URL / scorecard / offer validators | Executed `bun test src/lib/__tests__/hiringEngine.test.ts` | **Verified — 11/11 pass, 56 assertions** (client pure logic). |
| Platform Admin UI gates | Inspected `PluginsScreen.tsx` & `HiringScreen.tsx` & `PlatformAdminScreen.tsx` | **Present** (UI-side only for fields stored inside `modules/*`). |
| No raw HTML injection / unsafe `eval` | Prior grep confirmed; `src/` has 0 real `fetch()`/`XMLHttpRequest` calls | **Confirmed.** |

---

## 2. Remaining Security Gaps & Risks (Ordered by Severity)

| ID | Severity | Finding | Evidence | Remediation Required |
|---|---|---|---|---|
| **SEC-GAP-01** | **High** | **No multi-user RBAC or record-level security on Firestore.** Any workspace owner can read/overwrite all records inside `modules/{moduleId}` maps (including `scorecards`, `offers`, `activityLogs`, `settings.planId`, `plugins`, `recoveryCodes`) via direct Firestore SDK calls, bypassing client-side UI gates (`isPlatformAdmin` checks on `HIRE-09` plan selector, approval policies, and `PLG-02` controls). | `firestore.rules` L250–268 allows owner to `update` entire `payload` map. | Separate sensitive records (`offers`, `scorecards`, `entitlements`, `plugins`, `stageHistory`, `auditLogs`) into dedicated collections or PostgreSQL tables with strict per-role server authorization. |
| **SEC-GAP-02** | **High** | **Unverified Firebase Emulator security tests.** Rules look sound statically, but zero dynamic emulator tests have executed. | `which java` → `NO_JAVA`; `@firebase/rules-unit-testing` missing from `package.json`. | Run `/tests/firestore.rules.test.ts` in CI with Java 17+ JRE and `@firebase/rules-unit-testing`. |
| **SEC-GAP-03** | **High** | **Sensitive PII & preview `recoveryCodes` cached in `localStorage` and retained after sign-out.** | `AppContext.tsx` L383 writes full `AppState`; `AuthContext.tsx` `signOut()` L154–159 never removes `adm_con_enterprise_state_v2_${uid}`. | Clear user cache immediately on sign-out (quick win); stop caching Hiring PII/private notes/offers/recovery codes in `localStorage` for GA. |
| **SEC-GAP-04** | **High** | **No `storage.rules` deployed despite `storageBucket` key in config.** If someone later enables Storage SDK uploads without deploying rules, bucket policy could be misconfigured. | `firebase-applet-config.json` contains `storageBucket`; no `storage.rules` file exists. | Author and deploy hardened default-deny `storage.rules` before any file upload feature launches. |
| **SEC-GAP-05** | **Medium** | **No server-side plugin execution sandbox, KMS HMAC secret storage, or webhook egress SSRF defense.** Client-side `validateWebhookUrl()` prevents obvious bad inputs in the UI, but real SSRF protection (DNS rebinding, IP checks, egress proxy) must run server-side. | `grep` found 0 Cloud Functions / `fetch()` calls. | Enforce egress allow/block rules, timeouts, HMAC-SHA256 via KMS/Secret Manager in backend worker. |
| **SEC-GAP-06** | **Medium** | **Audit log coverage is partial.** Only approval decisions & workspace init write to immutable `/activities`. Hiring stage moves, merges, DSR erasures, and plugin toggles write inside mutable module maps. | `AppContext.tsx` L583, L675 vs `HiringScreen.tsx` & `PluginsScreen.tsx`. | Route all privileged audit events to immutable server-written `/activities` (or PG append-only table). |
| **SEC-GAP-07** | **Medium** | **`tsconfig.json` lacks `"strict": true`.** Reduces static guarantees around nullable values and unsafe casts. | `tsconfig.json` L2–26. | Enable `strict` incrementally after refactoring monolith files. |
| **SEC-GAP-08** | **Low** | **Bootstrap admin email hardcoded in client (`firebase.ts`) and rules (`firestore.rules`).** Acceptable for initial pilot bootstrap; replace with trusted `/admins/{uid}` + custom claims before broader team onboarding. | `src/lib/firebase.ts` L13, `firestore.rules` L33. | Seed bootstrap admin record into `/admins/{uid}` and manage via audited admin workflow. |

---

## 3. Honest Authorization Boundary Statement
Client-side checks (`isPlatformAdmin`, `validateOfferTransition`, `validateScorecardInput`, `validateWebhookUrl`, hiding sidebar items) **improve UX and reduce mistakes**, **but are NOT authoritative security controls**. Only **Firestore security rules, Storage rules, Cloud Functions, or a dedicated backend API** enforce real authorization.
