# GLAM POS Plus Lab

The isolated custom domain is [pos-test.glam-lingerie.com](https://pos-test.glam-lingerie.com). The lab reads and changes synthetic stock in its existing `TEST_DB` binding. The public catalog and production inventory use a different deployment and database.

## Run the regression suite

`node --test workers/glam-pos-test/mock.test.mjs` runs the mock synchronization and authorization tests with Node 24 and SQLite. With Playwright and its browser installed, run `node --test workers/glam-pos-test/browser.test.mjs` for desktop and mobile dashboard coverage. Set `CHROMIUM_PATH` if using a system Chromium executable.

The release passed 27 Worker/SQLite tests and two Chromium dashboard tests. Six Cloudflare test D1 checks covered stock updates, rollback, duplicate requests, stale revisions, history and reset. The D1 fixture ended at its original quantities. Browser regressions used a simulated verified owner context.

## Deploy the isolated Worker

1. Verify the existing custom domain and owner-only Access application. Keep workers.dev and preview URLs disabled. Use the Worker name, module list and sole D1 binding in [deploy.json](deploy.json).
2. Apply [the migration](migrations/0001-mock-sync.sql) to the existing test D1 database. The migration adds revision state, history and diagnostic retention. It requires the existing seeded `mock_inventory` and `sync_log` tables.
3. Upload a Worker version containing the four listed modules. Supply the Access application's audience and owner email as Worker variables `ACCESS_AUD` and `OWNER_EMAIL`. Use the Workers Versions API and apply the version at 100% using the Deployments API after inspecting its binding and settings.
4. Verify that signed-out requests go to Cloudflare Access, that an owner can load the dashboard, and that a preview, sync and reset work. Verify the GLAM Pages production deployment ID before and after.

The Worker prefers Cloudflare's verified `ctx.access` identity. It can also verify the signed application assertion against the team's published rotating keys. The JWT fallback checks signature, issuer, audience, expiration, optional not-before time and exact owner email. It fails closed on key retrieval or token validation errors. Browser writes require same-origin JSON and a custom header.

The receipt insert and stock/revision triggers run in one SQLite statement. A failed change rolls back the receipt, revision and stock changes. The revision protects preview consistency and a request-key fingerprint makes an exact retry return the existing receipt. Keep using the same key after a transient failure. Successful receipts retain per-barcode results. The dashboard shows the latest 20 runs and diagnostics. The test diagnostic log retains up to 200 entries. Reset restores fixture quantities and keeps prior receipts.

To roll back the Worker, use the Cloudflare Deployments API to reallocate 100% to version `04a5535c-ad4e-4ed7-8a1e-0d57b0bc88fc`. The additive migration remains compatible with that Worker. Rollback restores its earlier read-only behavior and Access limitation. Use the lab reset action to restore stock before a code rollback if needed.

## POS Plus API

The supplied POS Plus External API 2.0.0 specification documents a read-only warehouse stock endpoint that requires a company code. Its stock rows are described as generic objects. Validate real response samples and quantity units before mapping color, size and barcodes. The mock engine accepts whole-number stock and only changes quantities. Never treat a missing row as zero. Live integration remains disabled. Once vendor details and read-only access are available, an adapter can implement the provider's normalized-record interface. Production activation requires owner approval.
