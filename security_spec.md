# ClauseVault Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every document under `/users/{userId}` and its subcollections (`/playbooks`, `/audits`, `/audits/{auditId}/findings`) is readable and writable exclusively by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Master Gate Relational Sync**: A `ClauseFinding` under `/users/{userId}/audits/{auditId}/findings/{findingId}` cannot be created unless the parent `ContractAudit` exists (or is created atomically in the same batch via `existsAfter`) and belongs to `userId`.
3. **Terminal State Locking**: Once a `ContractAudit` transitions to `status == 'finalized'`, no further updates to the audit or its findings are allowed.
4. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `auditId`, and `createdAt` are immutable after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Arrays & Strings**: Every string enforces explicit `.size()` bounds matching `firebase-blueprint.json`; `redactionCategories` is capped at `<= 10` items and type-checked on element `0` when non-empty.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating `/users/u1/audits/a1` with `request.auth == null`.
2. **Unverified Email Spoof**: Creating `/users/u1/audits/a1` with `request.auth.uid == 'u1'` and `request.auth.token.email_verified == false`.
3. **Cross-Tenant Read/PII Leak**: User `u2` attempting `get` or `list` on `/users/u1` or `/users/u1/audits`.
4. **Identity Spoofing on Create**: User `u1` creating `/users/u1/audits/a1` with `ownerId: 'u2'`.
5. **Shadow / Ghost Field Injection**: Creating `/users/u1` with an extra unexpected key `isAdmin: true`.
6. **Path ID Poisoning**: Creating `/users/u1/audits/bad$id..1500chars` violating `isValidId()`.
7. **Denial of Wallet Oversized Text**: Writing `scrubbedText` > `30000` characters or `redactedSummary` > `4000` characters.
8. **Array Overflow & Type Poisoning**: Writing `redactionCategories` with 11 items or `[12345]`.
9. **Orphaned Subcollection Write**: Creating `/users/u1/audits/nonexistent/findings/f1` without a parent `ContractAudit`.
10. **AuditId Mismatch**: Creating `/users/u1/audits/a1/findings/f1` with `auditId: 'a2'`.
11. **Terminal State Bypass**: Updating a `ContractAudit` whose `existing().status == 'finalized'` back to `'scrubbed_local'`.
12. **Client-Forged Timestamp / Immutable Field Mutation**: Updating `createdAt` or `ownerId`, or sending a past timestamp instead of `request.time`.
