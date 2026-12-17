# Personal Hub

A lightweight, mobile-first, searchable start page for personal websites, study resources, dashboards, videos and documents.

## Live sites seeded at launch

- Trading ROI Studio — https://trading-roi-studio.pages.dev/
- JJ Simon Knowledge Hub — https://jj-simon-knowledge.pages.dev/
- WHOOP — https://app.whoop.com/
- Google Sheets and YouTube general shortcuts (not private links)

## How to update it

All links and collections are in **`links.js`** in this directory.

- Add a category to the `categories` array with a unique id.
- Add a link to the `links` array with id, title, https URL, description, category, type, symbol, accent, and tags.
- `featured: true` places a link in the top "My websites" area.
- Existing IDs must remain stable to preserve device-local favorites and recent history.
- Push the change to branch **`personal-hub`**. Cloudflare Pages will redeploy once connected.

The "Add link" dialog **copies a request** for ChatGPT. It does *not* directly edit GitHub or sync across devices. Favorites, theme and recent links are saved in the individual browser's localStorage.

## Deploy with Cloudflare Pages

Create a **new Pages project**, not an edit of the Trading ROI Studio or JJ Simon projects.

| Setting | Value |
|---|---|
| GitHub repository | `dorjandg/trading-roi-studio` |
| Production branch | `personal-hub` |
| Framework preset | None |
| Build command | Leave blank |
| Root directory | Leave blank (repo root) |
| Build output directory | `personal-hub` |

Suggested project name: `personal-hub-4ds` (Cloudflare confirms whether the hostname is available).

## Privacy

This branch is in a **public GitHub repository** and the Pages URL will be public unless you configure access restrictions. Only place shareable titles, descriptions and URLs here. A destination that requires sign-in still uses its own authentication, but the URL itself and the link title are visible on the public hub.

For a private homepage, enable **Cloudflare Access** on the new Pages project before adding sensitive bookmarks. Do not add passwords, API keys, session tokens, account IDs, or confidential private document links to this file.

## Maintenance

No framework, npm, build tools, external fonts, cookies or third-party scripts required. Works as plain static HTML + CSS + JS. Do not merge this branch into `main` merely to publish the hub: the branch is used as a separate production source.

## Category Manager (R1 isolated candidate)

Open **Manage websites** in the sidebar. Move a link with its category dropdown; change My/Guest grouping separately. Select multiple links to move or regroup them together. Expand Manage categories to create, rename or reorder categories. Arrow buttons reorder links within their category. Undo restores the immediately previous organization change during the current session.

Organization is a versioned placement-only overlay in browser localStorage. The canonical link catalog, URLs, logos, IDs, favorites and recent history are not changed. Other tabs on the same origin receive storage updates. Export / Import transfers organization to a different browser or device; import replaces only organization and can be undone. There is no automatic cross-device cloud sync: this Hub has no dedicated persistent storage binding. Do not reuse another project's data or provision storage without separate authorization.

R1 release remains on HOLD pending independent acceptance and any separately authorized cross-device cloud storage integration.

## Optional automatic organization sync — isolated successor prototype

The optional same-origin endpoint `/_hub-organization` uses the existing Hub password middleware and a dedicated, currently unconfigured `HUB_ORGANIZATION_DB` D1 binding. It only stores placement metadata; it never stores URLs, authentication secrets, favorites, or another project's data. No binding means local-only behavior and a clear status message. Never bind another project's database. No deployment, migration or resource creation is authorized by this source.

For a separately approved, dedicated disposable database only, proposed initial schema:
```sql
CREATE TABLE hub_organization (
 id INTEGER PRIMARY KEY CHECK(id=1),
 revision INTEGER NOT NULL CHECK(revision>=1),
 snapshot TEXT NOT NULL CHECK(length(snapshot)<=200000)
);
```
Atomic insert/update with expected revision prevents stale writes. The client checks on load, focus, reconnect, edit and every 60 seconds while visible. Conflicts require an explicit choice (Use cloud or Keep this device); offline local changes are retained. Sync applies only to organization, not the canonical links or other preferences. Confirm the live account's cost limits before approving storage. Independent security/acceptance review and separate deployment approval remain required.
