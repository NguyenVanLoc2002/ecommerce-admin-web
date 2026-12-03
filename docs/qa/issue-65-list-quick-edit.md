# AW #65 — Quick Edit pilot

[Admin #65](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/65) · [Admin tracking #60](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/60) · [Backend contract #131](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/131)

The current integration base is Admin `007aa812802cb432ac425e2e4cd2a2b0dfb39407`. The Backend candidate is `461380870b278632b9529bfa56e6c3d7f5751a63` in [Backend PR #134](https://github.com/NguyenVanLoc2002/ecommerce-backend/pull/134). CI pins this exact Backend commit for the combined test.

The Brand and Category previews submit only changed catalog fields and the version captured when the operator opened the editor. Customer uses its existing lock, unlock and deactivate menu with the version shown at confirmation. Saving without a version is disabled in Quick Edit. A stale write shows the current server values. A subsequent write takes another confirmation; it is never sent automatically.

The Backend change adds an authorized Brand detail read, returns version strings in admin responses, and adds an account revision through migration V69. No frontend schema changes are required. V68 from Backend PR #129 is on the current Backend dev base. The V68 → V69 upgrade was validated on a database with existing users.

## Acceptance on the candidate pair

| Criterion                                   | Evidence                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Brand/Category confirmation and persistence | Chromium sent conditional PATCH requests. Brand status saved and left the Active filter. Category rejected a fractional sort order, showed the impact, and persisted the new order.                                                                                                                                                                         |
| Two sessions and recovery                   | Backend HTTP tests with real MariaDB and Redis covered sequential and simultaneous writes for each affected resource. Only one write committed and generated audit; the stale write returned 409. Chromium verified 409 for two separate Admin contexts on all three lists, including reviewing the new Category order and explicitly confirming the retry. |
| Customer authorization and feedback         | STAFF sees disabled status controls; a real PATCH returns 403 and the value stays unchanged. Chromium also exercised a 403 response during confirmation and verified the error, row focus and current page.                                                                                                                                                 |
| Search, filter, sort, pagination and focus  | Chromium verified the filtered last page fell back to the previous page without losing search, status filter, sort or page size. Focus returned to the row or list heading. Sorting by Customer Status returned 200.                                                                                                                                        |

The same two-session tests on the prior Backend dev commit `e62a08e35eda3dcdc25c73db17aba7a7418cd864` had returned two successful writes and lost the first update. The candidate exercises the replacement contract on real endpoints.

## Timing

Before syncing dev changes for the Warehouse and Review modules, the headless Chromium script measured from opening the edit control on a loaded list to receipt of the successful PATCH and completion feedback. Each flow ran three times on the same local fixture, alternating order, with equivalent edits and the record reset between runs. These are scripted local measurements; they do not measure operator time.

| Edit                | Quick Edit samples | Full form samples | Median Quick Edit | Median full form |
| ------------------- | ------------------ | ----------------- | ----------------- | ---------------- |
| Brand status        | 414, 388, 396 ms   | 417, 452, 460 ms  | 396 ms            | 452 ms           |
| Category sort order | 396, 366, 386 ms   | 292, 308, 365 ms  | 386 ms            | 308 ms           |

## Expansion matrix

| Resource                          | Candidate scope                             | Prerequisites                                                                                                                                                                                                           |
| --------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Product variants                  | An independently validated display field    | Identify the field and its sellability impact. Verify permissions and conditional writes. Inventory quantities use inventory commands.                                                                                  |
| Product attributes                | Display fields or one status transition     | Validate facet and variant impact with the existing attribute workflows.                                                                                                                                                |
| Warehouses                        | Display metadata                            | Check pickup and fulfillment references before considering a status action. Inventory and pickup remain dedicated workflows.                                                                                            |
| Voucher/promotion                 | Candidate fields after the unified contract | [Admin #53](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/53) and [Backend #94](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/94) must establish the source and activation rules first. |
| Order, payment, shipment, invoice | Existing business actions                   | Keep their state transitions within the corresponding business workflows.                                                                                                                                               |
| Audit                             | Read-only                                   | Continue to display the recorded events.                                                                                                                                                                                |
