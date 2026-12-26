# Indigo Wave 7.4 F08 — Admin implementation readiness

Owner-approved REF-A1/B1/C1, Backend #169 / Draft #192. Admin dev baseline d429eb81466e1fbcbb6d6d96f3c877932a3872fd. No F07/F12/Wave 8 implementation.

## Frame and contract coverage

| Locked frame (Batch 06 Indigo 1.0.0) | Route / state | Evidence |
|---|---|---|
| REF-100 | `/payments/:id`, pre-existing read-only refund and webhook audit unchanged | `data-frame=REF-100`, existing regression |
| REF-101 | PaymentDetail toggle opens Outside Refund panel; original payment and verified collection availability, server cap/held/refunded and currency | `data-frame=REF-101`; no mock financial values |
| REF-102 | Step 2, create dialog; explicit reason category and reason, partial or full remaining cap, only positive exact decimal | `data-frame=REF-102` / modal; no fixed currency or guessed conversion |
| REF-103 | Step 3, case details, maker/checker decision, independent effective permissions | `data-frame=REF-103`; allowlisted actions and reason, reviewed version |
| REF-104 | Step 4, manual progress, UNKNOWN and evidence; single-transfer attestation. No provider API or transfer execution | `data-frame=REF-104` and evidence dialog |
| REF-105 | Step 5, independent verifier; exact stored evidence, revision, immutable history; separate verified no-debit release with proof | `data-frame=REF-105`; read-back, no guessed settlement |

Actual implementation preserves existing payment detail/audit components instead of redesigning REF-100. Baseline prototype references for REF-101/102 are byte-identical; REF-103/104/105 are byte-identical, with the workflow below fold. Screenshot pairs are structural review, not same fixture or pixel-parity claims. Additional account-scoped queue and detail route `/refund-cases` supports actors with refund-case read but no payment.read, with explicit known payment UUID lookup (not a new unrestricted payment search). Extra queue below workflow in embedded detail. Existing tokens and Be Vietnam Pro remain. All demo/simulated outcome controls in prototype are replaced with real server-owned state and explicit current capabilities. No duplicated provider action or fictitious bank result.

## API and permissions

Uses `/api/v1/admin/refund-cases` capability/list/detail/eligibility/history and POST create/`{id}/{action}` only. Source amounts are decimal strings; no math across currencies, no silent rounding. Create sends canonical paymentId, amount, reasonCategory PREPAID_CANCELLED/PREPAID_ERROR/COD_PAID, reason, idempotency key. Commands reuse exact opaque revision, reason and key. For submit-evidence send source currency, evidence amount, non-secret account alias and unique actual transfer reference, redacted evidenceRef, explicit SINGLE_TRANSFER kind; verify uses stored immutable evidence + confirmedSingleTransfer=true, release requires independent verified no-debit evidence + confirmedNoDebit=true. Never enter credentials, raw bank account, batch/group transfer IDs, or customer personal information. No direct provider calls. Eligibility is authoritative; unknown and holds remain visible. Flag OFF preserves read only.

UI grants use permission code prefix `payment.refund.cases.` (read/request/approve/execute/verify) for explicit per-account GLOBAL override by **another** SUPER_ADMIN to eligible ADMIN/SUPER_ADMIN target; existing self-edit denial kept. STAFF denied. Every route uses current effective read + server capabilities; per-case controls additionally require enabled flag, capability and exact allowedActions. Before new command, refetch capabilities and current eligibility/case; stale or revoked abort. Backend is always final authority. No role-wide or inherited grant path added.

## Recovery and rollout

No automatic mutation retry, including shared Axios 401 refresh replay opt-out only for F08 requests. Browser uses Web Crypto digest and Web Locks by actor/payment, persisting only a non-secret opaque intent hash, key, action and revision in localStorage (established stock recovery pattern); no payload/credential/evidence in storage. Lost/ambiguous response retains marker across reload/tabs and blocks different/new intent. User can read back and explicitly replay same intent/key, preserving original revision; historical receipt is never treated as current authority, refetch GET after receipt. A new definitive 400/403/409 aborts and GETs; a rejection on a replay doesn't prove earlier outcome. Successful server receipt remains success if storage cleanup fails; fail closed afterward. Backend replay table durable; no invented key expiry. No actual transfer.

Backend flag default OFF. All Backend writers must be compatible/fenced before activating new writes; Admin UI feature flag cannot bypass Backend. Emergency rollback must preserve PENDING/UNKNOWN/holds/audit/ledger. No automatic release on browser logout, timeout or reload. No staging/production deploy or merge requested.

## Acceptance tests
- Vitest presentation exact decimal comparison (no float rounding), monetary provenance and current capability/allowedActions; account-level GLOBAL grant UI with ADMIN/STAFF/SUPER_ADMIN matrix.
- Real API integration: pinned Backend fixture default OFF, no read by default, unauthorized ADMIN grant denied, explicit account read, capability/read success flag OFF, revoke on same authenticated session; Backend owns financial behavior tests.
- Chromium isolated synthetic fixtures: REF-100 unchanged, all five workflow steps, creator request/hold, no self approve, flag OFF read, revoke/stale before send and server 409, loss/reload/different-intent denial/same-key replay, another-tab pending lock, 401 no automatic resend, UNKNOWN holds/release explicit no-debit evidence, evidence single-transfer and source currency, verifier independent exact stored evidence, STAFF denied, UUID lookup without payment.read, desktop 1440/1280/tablet 768/mobile390/360/landscape844x390, long modal footer, focus/Escape and native Chromium Page Zoom 125% (not viewport substitution). UI fixtures prove behavior/contract, not actual provider or production.
- CI Admin normal full lint/type/build/Vitest/Chromium/image; cross-repository exact candidate with pinned Backend and Customer. Report actual results and artifact provenance separately.
