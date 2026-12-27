# LOCEN Admin Indigo Wave 4 · Customers & Loyalty

Baseline: Design Freeze 1.0.0, Batch 04. Admin base `c095574d50a61fed95e05f3fd30a6b4421bb6e81`; Backend `9175049802eed7c69f45399319c258ed281b14d4`; Customer `0ebb1e56dd8dc5ca0a64e1e2e43ade5efaa30df8`. The Admin PR head is the Admin candidate. No Backend or Customer source change.

## Scope

- Customers: compact list and profile, five deep-linkable tabs, server-provided segment/purchase metrics, permission-scoped addresses and orders, separate order snapshots and current profile.
- Reviews: lazy protected media, row menu/filter drawer, reports per-review outcomes and retries only retryable items after reading authoritative status.
- Membership: service-owned points/tier, linked ledger, confirmation before adjustment, explicit maker/checker; replay the same intent rather than sending another adjustment after a lost response.
- Loyalty: program and reward configuration, queue and event-ledger detail on existing API; publication is not effectiveness; acceptance is not receipt; restoration and reorder stock are not inferred. LOY-107 is not implemented.

## Rollout

`VITE_ENABLE_LOYALTY_PILOT=true` enables the new admin routes at build time. The default is off. Local fixture only until the owner confirms pilot area/groups, permitted document types and rollout. The setting is not an authorization control. All backend permissions still apply. STAFF subgroup write capability is not available to the client; a read response is not permission to write. Existing Membership features are not controlled by this flag.

Customer creation, unapproved offers, assignment/operational SLA/whole-period Loyalty reports, and other hypothetical actions have no approved contract in this wave. No fake data, role grants, or endpoint substitutions. Private media target storage, scanner, target CORS and owner acceptance remain rollout gates. Wave 3 #95 remains independent.

Keep the PR Draft until test evidence on the exact head, native viewport/zoom review, and the owner-only Preview are confirmed. See #60, #63, #65, #70, #71, #72 and #73 for tracking.
