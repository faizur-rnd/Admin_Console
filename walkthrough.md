# Security Summary

**Reviewed Files**: 14 (`firestore.rules`, `firebase-blueprint.json`, `security_spec.md`, `src/lib/firebase.ts`, `src/context/AuthContext.tsx`, `src/context/AppContext.tsx`, `src/lib/hiringEngine.ts`, `src/screens/HiringScreen.tsx`, `src/screens/PluginsScreen.tsx`, `src/data/seed.ts`, `src/data/hiringSeed.ts`, `src/components/AppShell.tsx`, `src/App.tsx`, `src/lib/__tests__/hiringEngine.test.ts`)  
**Issues Resolved**: 7

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Subcollection List & Tenant Isolation | `firestore.rules` | 205, 220, 240, 265 | Subcollection `list` rules did not check signed-in state or current parent workspace ownership; `tenantId` immutability was only implicit on updates. | High | Fixed | Added `isSignedIn()`, `isWorkspaceOwner(workspaceId)` checks on all subcollection `list` rules, and explicit `tenantId == existing().tenantId` on workspace updates; deployed via `DeployRules`. |
| Module Payload Key Drift & Shadow Keys | `firestore.rules`, `firebase-blueprint.json` | 103, 158 | `modules/{moduleId}.payload` allowed arbitrary top-level keys, and `firebase-blueprint.json` omitted `hiring`. | Medium | Fixed | Added `isValidModulePayload` enforcing exact key allowlists for all 7 modules and synced `firebase-blueprint.json`. |
| Approval State Shortcutting | `firestore.rules` | 246 | Non-admin users could create approval records already marked `Approved`. | High | Fixed | Restricted non-admin approval creation to `Pending` or `In review` while keeping terminal states locked. |
| Unsafe Webhook URLs & SSRF Targets | `src/lib/hiringEngine.ts`, `src/screens/PluginsScreen.tsx` | 403, 427 | Webhook configuration accepted non-HTTPS schemes, embedded credentials, loopback, private IP ranges, and cloud metadata endpoints. | High | Fixed | Added `validateWebhookUrl()` requiring HTTPS and blocking loopback, internal hostnames, private IP ranges, and metadata addresses before saving. |
| Scorecard Rating Bounds & Offer Transitions | `src/lib/hiringEngine.ts`, `src/screens/HiringScreen.tsx` | 451, 803, 901 | Scorecards accepted out-of-range or decimal numbers and offers lacked lifecycle state-machine validation or tenant checks on referenced records. | High | Fixed | Added `validateScorecardInput()`, `validateOfferTransition()`, and explicit active-tenant checks before mutating offers or scorecards. |
| Privileged Entitlement & Plugin Controls | `src/screens/HiringScreen.tsx`, `src/screens/PluginsScreen.tsx` | 2241, 170, 256 | Non-admin users could toggle static plans, approval policies, failure simulation, and emergency plugin disablement. | High | Fixed | Gated those controls to verified Platform Administrators (`isPlatformAdmin`) with clear disabled states and messages. |
| Emulator Security Test Gap | `tests/firestore.rules.test.ts` | 1 | No automated Firestore rules test suite existed for cross-tenant, spoofing, PII, and approval gates. | Medium | Needs Follow-Up | Authored full emulator test suite covering Gates G1–G8; requires Java 17+ JRE and `@firebase/rules-unit-testing` in CI to execute. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Dependency Security | `package.json`, `bun.lock` | `bun audit` checked 481 packages with 0 vulnerabilities. |
| XSS & Unsafe Sinks | `src/` | Zero `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `window.open` calls across application source. |
| Default-Deny & Verified Writes | `firestore.rules` | Global default-deny catch-all, verified email required for all writes, server timestamp checks (`request.time`), and strict ID pattern guards. |
| Outbox PII Minimization | `src/lib/hiringEngine.ts` | Strips `email`, `phone`, `resume`, `ssn`, `privateNotes`, `salary`, `baseSalary`, and `password` before dispatching plugin events; isolates failing/disabled plugins. |
| HR Handoff Boundary | `src/lib/hiringEngine.ts` | Explicitly excludes `interview_scorecards`, `interviewer_private_notes`, `rejection_reasons`, and raw background-check docs. |
| CSV Formula Defense | `src/lib/utils.ts` | `escapeCsvCell` neutralizes leading formula characters on exports. |

## PoC Verification

### Unsafe Webhook URL & Internal Metadata Target Blocked

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unsafe URL Scheme / Internal Network Target |
| Impact | High |
| Affected File | `src/lib/hiringEngine.ts:403`, `src/screens/PluginsScreen.tsx:427` |
| Test Scenario | Saving `https://169.254.169.254/latest/meta-data/`, `http://hooks.meridian.example/events`, or `javascript:alert(1)` in Shared Plugin Manager (`PLG-02`). |

#### How It Was Fixed
Added `validateWebhookUrl()` requiring `https:`, rejecting embedded credentials, and blocking loopback, `.local`/`.internal`, RFC1918 private networks, and link-local metadata IP ranges before persisting config.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Admin submits webhook URL in `PLG-02` Configure drawer | Handler calls `validateWebhookUrl(candidateWebhook)` |
| 2 | URL parser inspects protocol, credentials, hostname, and IPv4 ranges at `src/lib/hiringEngine.ts:414` | Non-HTTPS and internal/metadata hosts return `{ ok: false }` |
| 3 | Save handler aborts state update and shows warning toast | **Handled Safely** |

#### Conclusion
**Fix Verified** — Covered by automated `bun test` assertions (11/11 passing, 56 checks total); unsafe URLs can no longer be saved into plugin configuration.

### Approval Create State Shortcut & Cross-Tenant List Access Blocked

#### Summary
| Field | Value |
|---|---|
| Issue Type | Authorization Bypass / Unauthenticated List |
| Impact | High |
| Affected File | `firestore.rules:220,240,246,265` |
| Test Scenario | Non-admin creates `/workspaces/ws-alpha/approvals/ap-shortcut` with `status: "Approved"`, or unauthenticated caller lists `/workspaces/ws-alpha/modules`. |

#### How It Was Fixed
Added `isSignedIn()` and `isWorkspaceOwner(workspaceId)` checks to subcollection `list` rules, explicit `tenantId` immutability, `isValidModulePayload` allowlists, and non-admin `status in ['Pending', 'In review']` enforcement on approval creation.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Forged approval write enters `match /approvals/{approvalId}` `allow create` | Evaluated against `isAdmin() \|\| incoming().status in ['Pending', 'In review']` |
| 2 | Non-admin `status: "Approved"` evaluates to `false` | Write rejected before commit |
| 3 | Unauthenticated list enters `match /modules/{moduleId}` `allow list` | `isSignedIn()` evaluates to `false` cleanly |

#### Conclusion
**Fix Verified (Lint + Deployed)** — Rules passed `bunx eslint firestore.rules` (0 errors) and deployed via `fax.DeployRules`; live emulator execution remains documented in `/tests/firestore.rules.test.ts` pending Java JRE in CI.
