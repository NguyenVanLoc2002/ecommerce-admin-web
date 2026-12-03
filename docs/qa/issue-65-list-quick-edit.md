# AW #65 — Quick Edit pilot

[Admin #65](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/65) · [Admin tracking #60](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/60) · [Backend contract #131](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/131)

The pilot starts from Admin `ec74d74e466ea6aaa9ea9f5ed7417144110b4990`. Catalog edits previously required the modal or the dedicated category form. The pilot shows a preview from the current list row for Brand status and Category status and sort order. The preview uses data already fetched for the page and explains the possible effects on category browsing and sibling order. Save is disabled pending Backend #131. The existing forms remain available.

Customer status still uses the existing authorized lock, unlock and deactivate actions. The confirmation identifies the account, the state transition and the sign-in impact. The list waits for the mutation and refresh, then reports the server's result and any status filter mismatch. An empty last page moves to the last valid page. The row action regains focus after cancel or rejection. When the updated row disappears, the heading is the fallback if focus fell back to the document.

## Contract gap

Backend `dev` at `e62a08e35eda3dcdc25c73db17aba7a7418cd864` accepts the three PATCH calls without a token from the operator's original read. The catalog entities have internal optimistic locking, while Customer account status is written on the linked User. The API contract must make the original read part of the write check. This PR makes no API, DB, or migration changes.

## Two-session check on Backend dev

The check used two authenticated admin accounts, isolated MariaDB and Redis, and synthetic records. Both sessions read the initial value. The first session saved, then the second saved from its original view without rereading. The final read showed the second write on all three records.

| Resource | Initial    | First PATCH       | Second PATCH from stale view | Final value |
| -------- | ---------- | ----------------- | ---------------------------- | ----------- |
| Brand    | Active     | 200, Inactive     | 200, Active                  | Active      |
| Category | Active, 10 | 200, Inactive, 20 | 200, Active, 30              | Active, 30  |
| Customer | Active     | 200, Locked       | 200, Inactive                | Inactive    |

A STAFF attempt to lock the same Customer returned 403 and left the initial value unchanged.

## Acceptance and timing

| Criterion                                        | Evidence                                                                                                                                                                                                                             |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Brand/Category preview and Customer confirmation | UI tests cover the preview, integer bounds, disabled save, focus and Customer confirmation. Catalog persistence is blocked by Backend #131.                                                                                          |
| Saving, errors and server value                  | Customer shows pending state, handles 403 and reports the response from the existing endpoint. The API fixture verifies 403 for STAFF and lock/unlock for ADMIN.                                                                     |
| Search, sort, filter, page and focus             | Customer UI tests cover 403, a filtered row leaving the last page, preserved URL parameters and focus. Catalog preview leaves list queries and paging untouched.                                                                     |
| Two-session protection                           | Blocked on Backend #131. The existing Customer menu and catalog forms use legacy PATCH calls.                                                                                                                                        |
| Time compared with the full form                 | Pending a writable pilot. On the same fixture compare the median time from a loaded list to a confirmed server result, using the same records and equivalent edits through each route. Record the row and list state after each run. |

## Expansion matrix

| Resource                          | Candidate scope                             | Prerequisites                                                                                                                                                                                                           |
| --------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product variants                  | An independently validated display field    | Identify the field and its sellability impact. Verify permissions and conditional writes. Inventory quantities use inventory commands.                                                                                  |
| Product attributes                | Display fields or one status transition     | Validate facet and variant impact with the existing attribute workflows.                                                                                                                                                |
| Warehouses                        | Display metadata                            | Check pickup and fulfillment references before considering a status action. Inventory and pickup remain dedicated workflows.                                                                                            |
| Voucher/promotion                 | Candidate fields after the unified contract | [Admin #53](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/53) and [Backend #94](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/94) must establish the source and activation rules first. |
| Order, payment, shipment, invoice | Existing business actions                   | Keep their state transitions within the corresponding business workflows.                                                                                                                                               |
| Audit                             | Read-only                                   | Continue to display the recorded events.                                                                                                                                                                                |
