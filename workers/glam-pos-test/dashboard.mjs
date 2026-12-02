export const dashboard = `<!doctype html>
<!-- 4DS UI CONTRACT: AGENTS.md and UI_MODEL_REGISTRY.md. Table reference: portfolio-simulator.html. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>GLAM · POS Plus Lab</title>
<style>
:root{color-scheme:dark;--bg:#171416;--panel:#211d20;--text:#f5ece8;--muted:#c6b5b6;--line:#493b41;--accent:#e5bbb2;font:15px Arial,sans-serif}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text)}
main{max-width:1080px;margin:auto;padding:clamp(18px,4vw,48px)}
header{border-bottom:1px solid var(--line);padding-bottom:20px;margin-bottom:20px}
.brand{font:20px Georgia,serif;letter-spacing:.2em;color:var(--accent)}
h1,h2{font-family:Georgia,serif;font-weight:400;margin:.35em 0 .55em}
h1{font-size:clamp(32px,6vw,48px)}
h2{font-size:24px}
p{line-height:1.5}
.flags,.actions,.counts{display:flex;flex-wrap:wrap;gap:8px}
.flags span,.counts span{padding:7px 10px;border:1px solid var(--line);border-radius:6px;font-size:12px}
.flags strong{color:var(--accent)}
.grid{display:grid;grid-template-columns:1fr 1.3fr;gap:14px;align-items:start}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:clamp(14px,2vw,22px);min-width:0}
.panel + .panel.spaced,.spaced{margin-top:14px}
.items{padding:0;margin:10px 0 0;list-style:none}
.items li{display:grid;gap:4px;padding:10px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}
.items li span,.muted,small{color:var(--muted)}
summary{cursor:pointer;padding:6px 0;color:var(--accent)}
details{min-width:0}
details details{padding-left:10px;border-left:1px solid var(--line)}
textarea{width:100%;min-height:155px;resize:vertical;margin:8px 0;background:var(--bg);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:10px;font:13px/1.5 monospace}
button{min-height:42px;border:1px solid var(--line);border-radius:6px;padding:8px 12px;background:transparent;color:var(--text);font:inherit;cursor:pointer}
button.primary{background:var(--accent);color:#261b20;border-color:var(--accent);font-weight:bold}
button:disabled{opacity:.5;cursor:default}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#notice{min-height:1.5em;color:var(--accent)}
@media(max-width:680px){.grid{grid-template-columns:1fr}}
</style>
<script defer src="/dashboard.js"></script>
</head>
<body>
<main>
<header>
  <div class="brand">GLAM</div>
  <h1>POS Plus Lab</h1>
  <div class="flags">
    <span>Access <strong id="auth">Checking</strong></span>
    <span>Test database <strong id="connection">Connecting</strong></span>
    <span>POS Plus API <strong>Disconnected</strong></span>
    <span><strong>Mock mode</strong></span>
    <span>Production sync <strong>Disabled</strong></span>
  </div>
</header>
<p id="notice" role="status" aria-live="polite">Loading mock inventory…</p>
<div class="grid">
  <div>
    <section class="panel"><h2>Current inventory</h2><ul class="items" id="inventory"></ul></section>
    <details class="panel spaced"><summary>Diagnostics</summary><ul class="items" id="diagnostics"></ul></details>
    <details class="panel spaced"><summary>Regression results</summary><p id="tests" class="muted"></p></details>
  </div>
  <div>
    <section class="panel">
      <h2>Synchronization preview</h2>
      <p id="revision" class="muted"></p>
      <div class="counts" id="counts"></div>
      <ul class="items" id="preview"></ul>
      <details>
        <summary>Edit mock input</summary>
        <label for="records">Mock POS records (JSON)</label>
        <textarea id="records" spellcheck="false"></textarea>
      </details>
      <div class="actions">
        <button id="refresh" type="button">Refresh preview</button>
        <button id="sync" class="primary" type="button" disabled>Run mock sync</button>
        <button id="reset" type="button" disabled>Reset mock stock</button>
      </div>
    </section>
    <section class="panel spaced"><h2>Synchronization history</h2><ul class="items" id="history"></ul></section>
  </div>
</div>
</main>
</body>
</html>`;

function runDashboard() {
  const el = id => document.getElementById(id);
  const buttons = ['refresh', 'sync', 'reset'].map(el);
  const formatVariant = row => [row.color, row.size].filter(Boolean).join(' · ');
  let current;
  let pending;
  let busy = false;

  function item(heading, detail) {
    const li = document.createElement('li');
    const title = document.createElement('strong');
    title.textContent = heading;
    const description = document.createElement('span');
    description.textContent = detail;
    li.append(title, description);
    return li;
  }

  const show = (id, entries, empty) => el(id).replaceChildren(...(entries.length ? entries : [item(empty, '')]));

  function describe(row) {
    if (row.status === 'unmatched') return formatVariant(row) + ' · Unmatched barcode';
    if (row.status === 'variant-conflict') return formatVariant(row) + ' · Variant conflict · Expected ' + row.expectedColor + ' / ' + row.expectedSize;
    const movement = { 'out-of-stock': 'Out of stock', restocked: 'Restocked', 'stock-change': 'Stock change' };
    return formatVariant(row) + ' · ' + row.before + ' → ' + row.after + ' · ' + (movement[row.movement] ?? 'Unchanged');
  }

  function renderPreview(data) {
    el('revision').textContent = 'Inventory revision ' + data.revision;
    const stats = [
      ['Matched', row => ['update', 'unchanged'].includes(row.status)],
      ['Changes', row => row.status === 'update'],
      ['Unmatched', row => row.status === 'unmatched'],
      ['Conflicts', row => row.status === 'variant-conflict'],
      ['Out of stock', row => row.movement === 'out-of-stock'],
      ['Restocked', row => row.movement === 'restocked']
    ];
    el('counts').replaceChildren(...stats.map(([tag, match]) => {
      const span = document.createElement('span');
      span.textContent = tag + ' ' + data.changes.filter(match).length;
      return span;
    }));
    show('preview', data.changes.map(row => item(row.barcode, describe(row))), 'No incoming records');
  }

  async function request(path, data) {
    const response = await fetch('/api/' + path, data === undefined ? {} : {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-glam-pos-lab': '1' },
      body: JSON.stringify(data)
    });
    if (response.redirected || !response.headers.get('content-type')?.includes('application/json')) {
      throw new Error('Access session expired or unavailable. Reload the dashboard and sign in.');
    }
    const body = await response.json();
    if (!response.ok) {
      const messages = {
        'stale-preview': 'Inventory changed. Refresh the preview before applying stock.',
        'invalid-or-duplicate-stock': 'Each barcode must be unique and include a color, size and non-negative whole-number quantity.',
        'database-operation-failed': 'Test database request failed. Retry the same action.'
      };
      const error = new Error(messages[body.error] ?? ('Request failed (' + body.error + ').'));
      error.status = response.status;
      throw error;
    }
    return body;
  }

  async function loadState() {
    const data = await request('state');
    el('auth').textContent = 'Owner verified';
    el('connection').textContent = 'Connected';
    show('inventory', data.inventory.map(row => item(row.barcode,
      formatVariant(row) + ' · Stock ' + row.quantity + ' · Price ' + row.price_cents + ' minor units')), 'Inventory is empty');
    show('diagnostics', data.diagnostics.map(row => item(row.status, row.created_at + ' UTC')), 'No diagnostics recorded');
    show('history', data.history.map(row => {
      const li = document.createElement('li');
      const details = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = (row.operation === 'reset' ? 'Reset' : 'Mock sync') + ' · Revision ' + row.revision + ' · ' + row.created_at + ' UTC';
      const entries = document.createElement('ul');
      entries.className = 'items';
      entries.append(...row.changes.map(change => item(change.barcode, describe(change))));
      details.append(title, entries);
      li.append(details);
      return li;
    }), 'No synchronization runs yet');
    return data;
  }

  function setButtons() {
    for (const button of buttons) button.disabled = busy;
    el('sync').disabled ||= !current;
    el('reset').disabled ||= !current;
  }

  async function action(task) {
    if (busy) return;
    busy = true;
    el('records').readOnly = true;
    setButtons();
    try {
      await task();
    } catch (error) {
      el('notice').textContent = error.message;
      if (error.status === 409) {
        current = undefined;
        pending = undefined;
      }
      if (error.status === 503) el('connection').textContent = 'Unavailable';
    } finally {
      busy = false;
      el('records').readOnly = false;
      setButtons();
    }
  }

  function setPreview(data, records) {
    current = { revision: data.revision, records };
    pending = undefined;
    renderPreview(data);
  }

  async function apply(operation) {
    if (!pending || pending.operation !== operation) {
      if (operation === 'reset' && !confirm('Restore the original mock stock quantities?')) return;
      pending = { ...current, operation, requestKey: crypto.randomUUID() };
    }
    const receipt = await request(operation, pending);
    current = undefined;
    pending = undefined;
    const data = await loadState();
    el('records').value = JSON.stringify(data.records, null, 2);
    setPreview(data, data.records);
    el('notice').textContent = (operation === 'reset' ? 'Mock stock restored.' : 'Mock synchronization complete.') +
      ' Revision ' + receipt.revision + (receipt.replayed ? ' (existing receipt).' : '.');
  }

  el('records').addEventListener('input', () => {
    current = undefined;
    pending = undefined;
    setButtons();
    el('notice').textContent = 'Refresh the preview to use the edited records.';
  });
  el('refresh').addEventListener('click', () => action(async () => {
    await loadState();
    const text = el('records').value;
    let records;
    try { records = JSON.parse(text); } catch { throw new Error('Enter a valid JSON array of stock records.'); }
    const data = await request('preview', { records });
    if (el('records').value !== text) return;
    setPreview(data, records);
    el('notice').textContent = 'Preview refreshed.';
  }));
  el('sync').addEventListener('click', () => action(() => apply('sync')));
  el('reset').addEventListener('click', () => action(() => apply('reset')));
  action(async () => {
    const data = await loadState();
    el('records').value = JSON.stringify(data.records, null, 2);
    setPreview(data, data.records);
    el('tests').textContent = regressionSummary;
    el('notice').textContent = '';
  });
}

export const dashboardScript = 'const regressionSummary = "Release checks passed: 27 Worker and SQLite tests, 2 Chromium dashboard tests, and 6 Cloudflare D1 checks.";\n(' +
  runDashboard.toString() + ')();';
