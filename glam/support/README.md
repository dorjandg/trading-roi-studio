# GLAM staff support

- Staff access is shared with `/staff/`. The authenticated router validates the Access issuer, audience, signature and identity. The owner API requires the already configured owner account.
- The Pages project binds `GLAM_SUPPORT_DB` to the isolated support D1 database and `GLAM_SUPPORT_AGENT` to the private `glam-support-v1` Worker. Apply `schema.sql` before deployment.
- The case and job are stored in one D1 transaction. A service binding wakes the Worker, and the one-minute trigger processes missed wakes and expired leases.
- Staff can see case updates in their portal. The worker answers the curated operational topics and queues other inquiries for owner review. The owner can edit or approve a proposal and send a resolution to the employee.

## Secrets and switches

| Worker setting | Purpose |
| --- | --- |
| `GLAM_AI_ENABLED` | Defaults to `false`. When `true`, paid diagnosis also requires an OpenAI key and a positive owner-set daily budget. |
| `GLAM_OPENAI_KEY` | Store as a Worker secret. Use a key dedicated to GLAM support. |
| `GLAM_RELEASE_ENABLED` | Defaults to `false`. Enables the fixed quick-help restoration recipe after its credentials are configured. |
| `GLAM_GITHUB_TOKEN` | Store as a Worker secret. Restrict it to the GLAM repository and the endpoints needed for the recipe. |
| `GLAM_CLOUDFLARE_TOKEN` | Store as a Worker secret. The release adapter targets only the GLAM Pages project. Set the narrowest Cloudflare permissions available. |
| `GLAM_ACCESS_CLIENT_ID`, `GLAM_ACCESS_CLIENT_SECRET` | Dedicated Access service token for the deployed quick-help asset. The automated smoke test reads that one URL. |

Paid diagnosis keeps a conservative daily reservation per case. Provider timeouts or ambiguous outcomes remain reserved and are never billed again automatically for the same case. The owner dashboard shows reserved amounts and estimated reported usage. When enabled, selected screenshots and redacted issue details can be sent to the provider. Keep credentials and personal data out of tickets and screenshots.

The automatic release recipe restores malformed GLAM staff quick-help JSON from a checked-in copy. It requires the exact single-file change, successful GLAM support, catalog and wallpaper checks on the commit, and a matching Cloudflare production deployment plus smoke checks before closing the case. Arbitrary proposals remain in the owner workflow for human implementation. Emergency pause gates new work, and a verified automated release can be queued for rollback to its recorded prior deployment. The dashboard also links to the Cloudflare deployment history for operator rollback.

## Verification

Run `node --test tests/glam-support.mjs` with Node.js 24. The mobile browser check uses Playwright plus Chrome and runs with `node tests/glam-support-browser.cjs`. The existing GLAM POS, image upload, and collection wallpaper regression scripts remain separate.
