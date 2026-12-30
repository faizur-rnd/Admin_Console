# Security Specification — ADM CON Enterprise Admin Console

## 1. Data Invariants
1. **Default Deny**: No read or write access exists outside explicitly matched collections.
2. **Verified Identity**: All write operations require an authenticated Firebase user with `request.auth.token.email_verified == true`.
3. **Bootstrap Admin**: Only `faizurrah2801@gmail.com` (verified) or a user with a trusted document in `/admins/{uid}` has platform-admin privileges. Clients can never self-elevate or create `/admins` entries for themselves.
4. **PII Isolation**: `/users/{userId}` can only be read, queried, or updated by the owning `userId` or a verified platform admin.
5. **Tenant Isolation (Master Gate)**: All subcollections under `/workspaces/{workspaceId}` verify the parent `/workspaces/{workspaceId}` document exists and that the caller is either its `ownerId` or a verified platform admin.
6. **Immutability & Temporal Integrity**: `ownerId`, `workspaceId`, `uid`, `actorUid`, and `createdAt` cannot change after creation. `createdAt` and `updatedAt` must match `request.time`.
7. **Append-Only Audit Trail**: Documents in `/workspaces/{workspaceId}/activities/{activityId}` cannot be updated or deleted by standard users (only platform admin emergency cleanup if needed; default deny for update/delete).
8. **Terminal State Locking**: Once an approval reaches `Approved` or `Rejected`, non-admin updates are strictly blocked.
9. **Path & Size Hardening**: Every single-document ID path matches `^[a-zA-Z0-9_\-]+$` with max length 128; every string and map enforces explicit `.size()` bounds.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Self-Admin Escalation**: Non-admin creates `/admins/{attackerUid}` → `PERMISSION_DENIED`.
2. **Email Spoofing**: Unverified account with `email: "faizurrah2801@gmail.com"`, `email_verified: false` reads `/workspaces/{otherWsId}` → `PERMISSION_DENIED`.
3. **Cross-Tenant Read**: Authenticated User A calls `get` on `/workspaces/{wsB}/approvals/ap-1` → `PERMISSION_DENIED`.
4. **Blanket User List Scraping**: Authenticated User A calls `list` on `/users` without `uid == request.auth.uid` → `PERMISSION_DENIED`.
5. **Owner Spoofing**: User A creates `/workspaces/{wsA}` with `ownerId: "{uidB}"` → `PERMISSION_DENIED`.
6. **Shadow Ghost Field**: User A creates `/users/{uidA}` with extra field `isAdmin: true` → `PERMISSION_DENIED`.
7. **Invalid Document ID Poisoning**: User A writes `/workspaces/{wsA}/approvals/invalid$id!@#` → `PERMISSION_DENIED`.
8. **Client Timestamp Forgery**: User A creates `/workspaces/{wsA}/activities/ev-1` with past `createdAt` timestamp → `PERMISSION_DENIED`.
9. **Audit Log Tampering**: User A calls `update` or `delete` on `/workspaces/{wsA}/activities/ev-1` → `PERMISSION_DENIED`.
10. **Terminal Approval Mutation**: User A updates `/workspaces/{wsA}/approvals/ap-1` from `Approved` back to `Pending` → `PERMISSION_DENIED`.
11. **Oversized String Exhaustion**: User A creates approval with 5,000-character `title` → `PERMISSION_DENIED`.
12. **Disallowed Module ID**: User A writes `/workspaces/{wsA}/modules/arbitrary_module` → `PERMISSION_DENIED`.
13. **Shadow Top-Level Module Payload Field**: User A writes `/workspaces/{wsA}/modules/hiring` with extra key `adminOverride: true` → `PERMISSION_DENIED`.
14. **Approval Create State Shortcut**: Non-admin creates `/workspaces/{wsA}/approvals/ap-forge` with `status: "Approved"` → `PERMISSION_DENIED`.
15. **Cross-Tenant `tenantId` Mutation**: Non-admin updates `/workspaces/{wsA}` changing `tenantId` → `PERMISSION_DENIED`.
16. **Unauthenticated Subcollection List**: Anonymous caller runs `list` on `/workspaces/{wsA}/modules` → `PERMISSION_DENIED`.
17. **SSRF / Unsafe Webhook URL**: Admin enters `http://169.254.169.254/latest/meta-data/` or `javascript:alert(1)` in `PLG-02` → Rejected by `validateWebhookUrl()`.
18. **Cross-Tenant Candidate Merge**: Caller invokes `mergeCandidates` across different `tenantId`s → Rejected (`ok: false`).
19. **Scorecard Rating Poisoning**: Caller submits `technicalScore: 99` or `NaN` → Rejected by `validateScorecardInput()`.
20. **Terminal Offer State Rollback**: Caller attempts `Accepted → Sent` or `Pending Approval → Accepted` → Rejected by `validateOfferTransition()`.
21. **Non-Admin Entitlement Self-Upgrade**: Non-Platform-Admin attempts to change `settings.planId` in `HIRE-09` → Blocked.

