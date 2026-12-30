# ADM CON — Infrastructure & Integration Audit

**Audit Date:** 2026-12-29  
**Evidence Basis:** Direct inspection of `firebase-applet-config.json`, `package.json`, `vite.config.ts`, `.env.example`, `src/`, and root directory listing.

---

## 1. Infrastructure & Service Provisioning Matrix

| Capability | Business Purpose | Technical Requirement | Current Status | Dependencies | Security Considerations | Acceptance Criteria |
|---|---|---|---|---|---|---|
| **Firebase Authentication** | User identity & sign-in | Google Sign-In enabled; email/SSO/MFA for enterprise | **Provisioned (Google Only)** | Firebase project `crucial-cacao-53zd3` | Enforce `email_verified`; add enterprise SSO/MFA before GA | Verified user signs in, session survives reload, sign-out clears all client state |
| **Cloud Firestore** | Persistent multi-tenant database | Named DB `ai-studio-141f2044-bd39-468a-a4f0-e4565a1bf2fa` | **Provisioned** | Same | Currently 7 monolithic module docs; needs split collections or PG migration | Zero 1 MiB overflow risk; concurrent edits safe; per-role rules |
| **Firestore Security Rules** | Authoritative DB authorization | `firestore.rules` + ESLint + deploy | **Deployed (Static Lint Verified)** | Java JRE for dynamic tests | Owner/admin only; no multi-role RBAC inside `modules/*` yet | Passes lint **and** full Emulator suite |
| **Firebase Emulator Suite** | Automated security rules & integration CI | Java 17+ JRE + `@firebase/rules-unit-testing` | **BLOCKED (Not Installed)** | CI runner / local dev env | Prevents deploying broken rules | `firebase emulators:exec --only firestore` passes G1–G8 |
| **Cloud Storage** | Governed resume & document binaries | Storage bucket + `storage.rules` + signed URLs + AV scan | **BACKEND PENDING** (`storageBucket` key present; no rules/SDK) | Bucket activation + rules deploy | MIME/size check, tenant path isolation, malware scanning | Uploads persist real bytes; unauthorized read/write denied |
| **Cloud Functions / Backend API** | Privileged operations, RBAC, webhooks, invites | Cloud Functions v2 or NestJS + PG (`D-01`/`D-05`) | **NOT IMPLEMENTED** (`functions/` & `server.ts` absent) | Runtime provisioning & secrets | Server-only secrets, rate limits, auth verification | Privileged ops execute exclusively server-side |
| **Signed Webhook Runner** (`D-03`) | Generic outbound integration connector | Isolated worker, KMS HMAC-SHA256, retries, DLQ | **UI ONLY (Simulated)** | Backend worker + Secret Manager | Server-side SSRF blocklist, DNS check, egress timeouts, replay timestamps | Live HTTPS receiver verifies real HMAC signature; failing hook isolates core tx |
| **External API / OAuth Integrations** | Slack, Google Calendar, HR Handoff | OAuth 2.0 broker, encrypted token vault | **UI ONLY (Simulated)** | OAuth client setup + vault | Never store tokens in `localStorage` or plugin manifests | Real OAuth consent, token refresh, revocation verified |
| **Billing & Payment Integration** | Plans, invoices, subscriptions, metering (`D-08`) | Shared Entitlement service + payment provider (e.g., Stripe) | **UI ONLY (Disconnected)** | Merchant account + webhook endpoint | Server-verified webhooks; idempotent plan sync | Plan change updates backend entitlements immediately & blocks quota overrun |
| **Email & Notification Service** | Invites, approvals, alerts, scheduled reports | Transactional email provider (SES/Postmark/Resend) + queue | **NOT IMPLEMENTED** | Domain DNS (SPF/DKIM/DMARC) | Escape template inputs; unsubscribe/preferences respected | Real approval/invite emails deliver & bounce events logged |
| **Environment Configuration** | Safe secret management | `.env.example` synced with required vars | **Partial** (lists unused `GEMINI_API_KEY`, omits Firebase/billing vars) | Backend env spec | Never commit secrets; document public vs server-only vars | Clean new-dev setup from docs with zero guesswork |
| **CI/CD Pipelines** | Automated build, lint, test, audit, deploy | GitHub Actions / Cloud Build workflows | **NOT IMPLEMENTED** (no `.github/`) | Repository hosting access | Pin action versions; run tests before deploy | Every PR blocks merge on failing build, lint, tests, or audit |
| **Monitoring & Logging** | Error tracking, uptime, audit alerting | OpenTelemetry / Sentry / Cloud Logging + dashboards | **NOT IMPLEMENTED** | Backend + hosting config | Scrub PII from error logs | Real alerts fire on 5xx, webhook DLQ spikes, and auth failures |

---

## 2. Shared Platform Service Validation Summary

### Plugin Manager (`PLG-01..06`)
- **Verified Working in Pilot:** Catalog browsing, module scope filtering (`shared`, `hiring`, `hr`, `finance`, `projects`), lifecycle UI states, failure simulation isolating Hiring core transactions (`NFR-001`), SSRF URL validation helper, Platform Admin UI gates, audit log UI.
- **Not Yet Operational (Requires Backend):** Plugin registry DB across tenants, real sandboxed execution runtime, OAuth token broker, KMS-signed outbound webhooks, billing entitlement hooks, automated plugin version compatibility verification.

### Billing & Entitlements
- **Verified Working in Pilot:** Static `PLAN_LIMITS` helper math tested in `hiringEngine.test.ts`; `isPlatformAdmin` UI gate on `HIRE-09` plan selector.
- **Not Yet Operational:** Unified source of truth (`BILL-01` shows hardcoded `$184,800` / `1600 seats` independent from `HIRE-09`); no subscription state machine, invoicing, payment gateway, or server-side entitlement checks.

### Cross-Module Integration Reality
- **Hiring ↔ Approval Inbox (`WORK-04`):** Wired inside client state (`AppContext`) + `/approvals` Firestore subcollection. Needs emulator + browser UAT verification.
- **Hiring ↔ Plugin Manager (`PLG-01`):** Extension slots (`hiring.dashboard.widget`, `hiring.candidate.tab`) filter active plugins cleanly — **but** `PluginsScreen.tsx` imports helper code from `src/lib/hiringEngine.ts` (inverted coupling to fix).
- **Header Workspace Switcher ↔ Firestore:** **NOT wired** — only mutates display label string `state.workspace`.
