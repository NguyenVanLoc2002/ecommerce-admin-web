# Indigo Wave 5 — Marketing checkpoint

Design reference: locked Design Baseline 1.0.0, approved Batch 05.
Scope: PROMO-001–003, VOU-001–004, OVL-046–053. No change to checkout formulas or Backend/Customer contracts.

- Existing permission snapshot gates the Marketing navigation and deep links; backend authorization remains authoritative. Mutation UI stays in the existing ADMIN/SUPER_ADMIN policy and re-checks the relevant effective grant before submitting.
- Saved voucher usage uses the server's recorded discount, not today's offer amount. Voucher order/customer identifiers use the fields actually returned by the API; links depend on permission/scope.
- The create/edit review step precedes writes. Promotion rules save separately for a persisted promotion. Network uncertainty and conflicts require reconciliation, not automatic replay.
- Checkout shipping-scope discounts, deleted-voucher usage lookup, mixed soft-delete labels when unknown, promotion eligibility across DTOs, admin stale-write detection and idempotency are not added by this wave.
- Backend pinned to 9175049802eed7c69f45399319c258ed281b14d4; Customer pinned to 0ebb1e56dd8dc5ca0a64e1e2e43ade5efaa30df8.
- Wave 4 development acceptance exception: #103 tracks unresolved runtime checks; it is not production approval or a fully passed Gate B.
- Preview must run on an isolated fixture. Record the owner, serving gateway, actual dist/JAR and raw fixture checksums, plus HTTPS/CORS/native zoom evidence. Do not copy credentials into diagnostics or treat local HTTPS as an owner-private Preview. Keep Loyalty pilot off except in isolated fixtures.
