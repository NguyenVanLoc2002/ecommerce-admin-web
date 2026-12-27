# Wave 3 Preview fixtures

Use only in an **isolated, empty, disposable** preview database. Never run on shared staging, production, or a database containing real data. This harness has no business runtime imports and is not deployed as an API.

1. Start the pinned Backend on loopback and a fresh MariaDB database named `wave3_preview_*` with Flyway applied. Start a disposable Redis instance. Use the exact three commits in the release handoff; this harness does not implement the Preview gateway or choose commits. Use the built-in Mock payment and Mock carrier in an isolated `dev` profile. Disable external billing, carrier, mail and storage integrations. Private-database SQL writes in this harness are limited to creating synthetic principals, catalog/configuration, and explicitly marked carrier and online refund display preconditions; checkout, settlement, release, delivery, return processing and document mutations are verified through the real API.
2. Enable `APP_TAX_ORDER_ESTIMATES_ENABLED=true`, `APP_TAX_SHIPPING_CATEGORY=STANDARD_NON_REDUCIBLE`; the fixture seeds dedicated goods and shipping tax-rate revisions. Set `APP_PAYMENT_BASE_CALLBACK_URL=http://127.0.0.1:<backend-port>/api/v1/payments`. The Preview gateway must not forward `/api/v1/payments/mock/*` or provider webhook paths from the private viewer surface; the seeder calls the loopback Backend directly.
3. Set `APP_CORS_ALLOWED_ORIGINS` to the exact HTTPS Preview origin and keep the refresh cookie Secure and HttpOnly. Do not turn on wildcard CORS to work around browser sign-in. Optional PDF: point Backend's private-assets settings at an isolated path-style local S3-compatible bucket and **real** ClamAV, with upload URL host `127.0.0.1` and the same configured port used below. Do not enable private assets against deployed R2 for preview validation. If omitted, the manifest explicitly marks PDF unverified and no fake document rows are inserted.

Example (replace the example ports and user; use the disposable DB account's local credentials):

```sh
python3 ci/wave3-preview/seed.py --confirm-fresh-disposable-preview \
  --api-port 18081 --db-port 13306 --db-user preview_fixture \
  --database wave3_preview_r09 --output /tmp/wave3-fixture-kit \
  --storage-port 19000  # omit this entire flag/value if private storage and scanner are not available
```

The script refuses a DB name outside the disposable prefix, a database with existing orders, and any endpoint other than the declared localhost resources. It uses local MariaDB CLI authentication (`MYSQL_PWD` only if required by your isolated setup). Keep `fixture-credentials.local.json` private to the Preview operator; it contains newly generated fixture passwords and is never a PR/CI/QA artifact. Share credentials only via the authorized private Preview handoff. `fixture-manifest.json` is the shareable evidence for stable scenario aliases and exact generated routes; no password, token, cookie or short-lived ticket belongs there. Create a new database and output directory to rerun; do not clear unrelated data or reuse stale links.

The manifest distinguishes built-in Mock booking, manual shipment and seeded precondition. Third-party carrier, real payments/payouts, deployed R2/CORS, and a target Preview HTTPS/browser session are not verified by this seeder. The ONLINE PROCESSING badge uses a marked display precondition on a real pending refund, not a provider call. Refund verification uses local bookkeeping or supported COD maker/checker, not real processor payouts. The suite includes concurrency for COD collection; disappearance of a gateway response is verified by a separate Wave 3 regression rather than forced in this dataset.

`W3-CANCEL-WAIT` appears in the latest ten orders by design. Find it by that scenario alias in the manifest and use the actual generated order code for order search.
