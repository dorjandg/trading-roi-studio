import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/staff/api/[action].js';
import agent, { processSupport } from '../glam/support/agent.mjs';
import { notifyPendingOwners } from '../glam/support/notification-queue.mjs';
import { processRelease, processRollback, validHelp } from '../glam/support/release.mjs';
import { test, before, after } from 'node:test';

function sqliteD1() {
  const sqlite = new DatabaseSync(':memory:');
  const db = {
    sqlite,
    prepare(sql) {
      function statement(args) {
        const stmt = sqlite.prepare(sql);
        return {
          bind: (...other) => statement(other),
          first: async () => stmt.get(...args) ?? null,
          all: async () => ({ results: stmt.all(...args) }),
          run: async () => ({ meta: stmt.run(...args) }),
          batchItem() {
            return stmt.columns().length ? { results: stmt.all(...args) } : { meta: stmt.run(...args) };
          }
        };
      }
      return statement([]);
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(value => value.batchItem());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    }
  };
  sqlite.exec(readFileSync(new URL('../glam/support/schema.sql', import.meta.url), 'utf8'));
  return db;
}

const issuer = 'https://floral-river-0fbd.cloudflareaccess.com';
const audience = '004a4fe7bf430d588b117469d3d8dfa225cf2105c7b2e49828c4250a89d25492';
const owner = 'dorjan.gjoni.dg@gmail.com';
const staff = 'glamlingerie1@gmail.com';
const origin = 'https://glam-lingerie.com';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==';
const tokens = {};
const fixturePin = '8642';
const idleMs = 15 * 60 * 1000;
const original = globalThis.fetch;
let providerCalls = 0;
let providerFails = false;
let providerBody;
let keys;

before(async () => {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  keys = [{ ...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'fixture' }];
  for (const email of [staff, owner, 'unauthorized@example.test']) {
    const encode = object => Buffer.from(JSON.stringify(object)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const token = encode({ alg: 'RS256', kid: 'fixture' }) + '.' +
      encode({ iss: issuer, aud: [audience], exp: now + 7200, iat: now, email });
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, new TextEncoder().encode(token));
    tokens[email] = token + '.' + Buffer.from(signature).toString('base64url');
  }
  globalThis.fetch = async (url, options) => {
    if (url === issuer + '/cdn-cgi/access/certs') return Response.json({ keys });
    if (url === 'https://api.openai.com/v1/responses') {
      providerCalls++;
      providerBody = JSON.parse(options.body);
      if (providerFails) throw new Error('temporary network error');
      return Response.json({
        usage: { input_tokens: 100, output_tokens: 20 },
        output: [{ type: 'message', content: [{ type: 'output_text', text: 'Kontrollo statusin e ngarkimit.' }] }]
      });
    }
    assert.fail('Unexpected outbound request: ' + url);
  };
});
after(() => { globalThis.fetch = original; });

const requestData = (overrides = {}) => ({
  submission: crypto.randomUUID(), kind: 'question', topic: 'collection',
  subject: 'Si ndryshohet sfondi?', message: 'Dua të ndryshoj sfondin e koleksionit.', ...overrides
});

function caller(env) {
  return (route = 'support', email = staff, data, other = {}) => {
    const headers = { ...other.headers };
    if (email) headers['Cf-Access-Jwt-Assertion'] = other.token ?? tokens[email];
    if (data) Object.assign(headers, { 'content-type': 'application/json', origin: other.origin ?? origin });
    return onRequest({ env, request: new Request(origin + '/staff/api/' + route, {
      method: data ? 'POST' : 'GET', headers, body: data ? JSON.stringify(data) : undefined
    }) });
  };
}

async function ownerCaller(env) {
  const call = caller({ ...env, GLAM_OWNER_PIN: fixturePin });
  const response = await call('support-owner?unlock=1', owner, { pin: fixturePin });
  assert.equal(response.status, 200);
  const cookie = response.headers.get('set-cookie').split(';')[0];
  return (route = 'support-owner', data) => call(route, owner, data, { headers: { cookie } });
}

test('owner PIN requires Google identity, bounds the body and fails closed without configuration', async () => {
  const db = sqliteD1();
  const call = caller({ GLAM_SUPPORT_DB: db, GLAM_OWNER_PIN: fixturePin });
  assert.equal((await call('support-owner?unlock=1', null, { pin: fixturePin })).status, 401);
  assert.equal((await call('support-owner?unlock=1', staff, { pin: fixturePin })).status, 403);
  assert.equal((await call('support-owner?unlock=1', owner, { pin: fixturePin }, { origin: 'https://other.example' })).status, 403);
  assert.equal((await call('support-owner?unlock=1', owner, { pin: fixturePin, padding: 'x'.repeat(128) })).status, 400);
  assert.equal((await call('support-owner?unlock=1', owner, { pin: Number(fixturePin) })).status, 400);
  assert.equal((await call('support-owner?lock=1', owner)).status, 423);
  assert.equal(db.sqlite.prepare('SELECT count(*) AS count FROM support_pin_attempts').get().count, 0);
  assert.equal((await call('support-owner?id=' + crypto.randomUUID() + '&screenshot=1', owner)).status, 423);
  assert.equal((await call('support-owner', owner, { action: 'settings' })).status, 423);
  assert.equal((await caller({ GLAM_SUPPORT_DB: db })('support-owner', owner)).status, 503);
  assert.equal((await call('support?role=1', owner)).status, 200);
  assert.equal((await call('support', staff)).status, 200);
});

test('owner PIN session expires after 15 idle minutes and lock revokes the database session', async ({ mock }) => {
  const db = sqliteD1();
  const call = caller({ GLAM_SUPPORT_DB: db, GLAM_OWNER_PIN: fixturePin });
  let now = Date.now();
  mock.method(Date, 'now', () => now);
  const unlocked = await call('support-owner?unlock=1', owner, { pin: fixturePin });
  assert.equal(unlocked.status, 200);
  assert.equal(unlocked.headers.get('cache-control'), 'private, no-store');
  assert.equal(unlocked.headers.get('x-glam-owner-idle-ms'), String(idleMs));
  const setCookie = unlocked.headers.get('set-cookie');
  assert.match(setCookie, /^__Host-glam-owner-session=[^;]+; Path=\/; Secure; HttpOnly; SameSite=Strict$/);
  const cookie = setCookie.split(';')[0];
  const stored = db.sqlite.prepare('SELECT token,expires FROM support_pin_sessions').get();
  assert.match(stored.token, /^[a-f0-9]{64}$/);
  assert.equal(cookie.includes(stored.token), false);
  assert.equal(stored.expires, now + idleMs);
  const withCookie = (route, body, actor = owner) => call(route, actor, body, { headers: { cookie } });
  assert.equal((await withCookie('support-owner', undefined, staff)).status, 403);
  assert.equal((await withCookie('support-owner', undefined, null)).status, 401);
  now += idleMs - 1;
  assert.equal((await withCookie('support-owner?activity=1', {})).status, 200);
  assert.equal(db.sqlite.prepare('SELECT expires FROM support_pin_sessions').get().expires, now + idleMs);
  now += idleMs;
  assert.equal((await withCookie('support-owner')).status, 423);
  assert.equal((await withCookie('support-owner?activity=1', {})).status, 423);

  const fresh = await call('support-owner?unlock=1', owner, { pin: fixturePin });
  const current = { headers: { cookie: fresh.headers.get('set-cookie').split(';')[0] } };
  assert.equal((await call('support-owner', owner, undefined, current)).status, 200);
  const revoked = await call('support-owner?lock=1', owner, {}, current);
  assert.equal(revoked.status, 200);
  assert.match(revoked.headers.get('set-cookie'), /^__Host-glam-owner-session=;.*Max-Age=0$/);
  assert.equal(db.sqlite.prepare('SELECT count(*) AS count FROM support_pin_sessions').get().count, 0);
  assert.equal((await call('support-owner', owner, undefined, current)).status, 423);
});

test('simultaneous invalid PINs share five attempts and lockout blocks correct PINs until expiry', async ({ mock }) => {
  const db = sqliteD1();
  const call = caller({ GLAM_SUPPORT_DB: db, GLAM_OWNER_PIN: fixturePin });
  let now = Date.now();
  mock.method(Date, 'now', () => now);
  const unlock = pin => call('support-owner?unlock=1', owner, { pin });
  const rejected = await Promise.all(Array.from({ length: 20 }, () => unlock('0000')));
  assert.equal(rejected.filter(result => result.status === 403).length, 5);
  assert.equal(rejected.filter(result => result.status === 429).length, 15);
  const blocked = await Promise.all(Array.from({ length: 6 }, () => unlock(fixturePin)));
  assert.ok(blocked.every(result => result.status === 429 && !result.headers.has('set-cookie')));
  assert.equal(db.sqlite.prepare('SELECT attempts FROM support_pin_attempts').get().attempts, 5);
  assert.equal(db.sqlite.prepare('SELECT count(*) AS count FROM support_pin_sessions').get().count, 0);
  now += idleMs;
  assert.equal((await unlock(fixturePin)).status, 200);
  assert.equal(db.sqlite.prepare('SELECT count(*) AS count FROM support_pin_attempts').get().count, 0);
});

test('owner notifications claim each review revision once across overlapping scans and uncertain sends', async () => {
  const db = sqliteD1();
  const env = {
    GLAM_SUPPORT_DB: db, GLAM_TELEGRAM_BOT_TOKEN: 'fixture', GLAM_TELEGRAM_CHAT_ID: '123'
  };
  const call = caller(env);
  const { id } = await (await call('support', staff, requestData({ kind: 'issue' }))).json();
  const fetchBeforeTest = globalThis.fetch;
  const sends = [];
  globalThis.fetch = async (url, options) => {
    sends.push({ url, body: JSON.parse(options.body) });
    if (sends.length === 2) throw new Error('delivery outcome unknown');
    return Response.json({ ok: true });
  };
  try {
    await notifyPendingOwners(env);
    assert.equal(sends.length, 0);
    await processSupport(env);
    await Promise.all(Array.from({ length: 4 }, () => notifyPendingOwners(env)));
    await notifyPendingOwners(env);
    assert.equal(sends.length, 1);
    assert.throws(() => db.sqlite.prepare(`INSERT INTO support_owner_notifications
      SELECT * FROM support_owner_notifications WHERE request_id=?`).run(id), /UNIQUE constraint failed/);

    db.sqlite.prepare('UPDATE support_requests SET revision=revision+1 WHERE id=?').run(id);
    await Promise.all([notifyPendingOwners(env), notifyPendingOwners(env)]);
    await notifyPendingOwners(env);
    assert.equal(sends.length, 2);
    for (const { url, body } of sends) {
      assert.equal(url, 'https://api.telegram.org/botfixture/sendMessage');
      assert.ok(body.text.endsWith(id));
    }
    assert.deepEqual(
      db.sqlite.prepare('SELECT revision,status FROM support_owner_notifications ORDER BY revision').all()
        .map(({ revision, status }) => [revision, status]),
      [[1, 'sent'], [2, 'uncertain']]
    );

    db.sqlite.prepare("UPDATE support_requests SET revision=revision+1,state='resolved' WHERE id=?").run(id);
    await notifyPendingOwners(env);
    assert.equal(sends.length, 2);
  } finally {
    globalThis.fetch = fetchBeforeTest;
    db.sqlite.close();
  }
});

test('verified Access JWT, staff/owner separation, cross-origin writes and signature checks', async () => {
  const call = caller({ GLAM_SUPPORT_DB: sqliteD1() });
  assert.equal((await call('support', null)).status, 401);
  assert.equal((await call('support', 'unauthorized@example.test')).status, 403);
  assert.equal((await call('support-owner')).status, 403);
  const token = tokens[staff];
  const wrong = token.slice(0, token.lastIndexOf('.') + 1) + 'AA';
  assert.equal((await call('support', staff, undefined, { token: wrong })).status, 401);
  assert.equal((await call('support', staff, requestData(), { origin: 'https://bad.example' })).status, 403);
  assert.equal((await call('support-owner', owner)).status, 503);
});

test('ticket to scheduled Albanian response, idempotency, private history and screenshots', async () => {
  const env = { GLAM_SUPPORT_DB: sqliteD1() };
  const call = caller(env);
  const body = requestData();
  const [response, repeated] = await Promise.all([call('support', staff, body), call('support', staff, body)]);
  assert.deepEqual([response.status, repeated.status].sort(), [200, 201]);
  const { id } = await response.json();
  assert.equal((await repeated.json()).id, id);
  assert.equal((await call('support', staff, { ...body, message: 'different' })).status, 409);
  assert.equal((await call('support?id=' + id, owner)).status, 404);
  assert.equal((await processSupport(env)), true);
  assert.equal((await processSupport(env)), false);
  const record = (await (await call('support?id=' + id)).json()).requests[0];
  assert.equal(record.state, 'answered');
  assert.match(record.reply, /Sfond|wallpaper/i);
  assert.equal(record.actor, undefined);
  const spoof = requestData({ screenshot: { mime: 'image/png', encoded: btoa('<svg></svg>') } });
  assert.equal((await call('support', staff, spoof)).status, 400);
  const withImage = await call('support', staff, requestData({ kind: 'issue', screenshot: { mime: 'image/png', encoded: png } }));
  assert.equal(withImage.status, 201);
  const screen = 'support?id=' + (await withImage.json()).id + '&screenshot=1';
  assert.equal((await call(screen, owner)).status, 404);
  const result = await call(screen);
  assert.equal(result.headers.get('content-security-policy'), "default-src 'none'; sandbox");
  assert.equal(Buffer.from(await result.arrayBuffer()).toString('base64'), png);
});

test('owner controls, pause, resolution and stale revision protection', async () => {
  const env = { GLAM_SUPPORT_DB: sqliteD1() };
  const call = caller(env);
  const callOwner = await ownerCaller(env);
  const { id } = await (await call('support', staff, requestData({ kind: 'feature' }))).json();
  assert.equal((await callOwner('support-owner', { action: 'settings', paused: true, dailyMicros: 0, revision: 0 })).status, 200);
  assert.equal(await processSupport(env), false);
  assert.equal((await callOwner('support-owner', { action: 'settings', paused: false, dailyMicros: 0, revision: 0 })).status, 409);
  assert.equal((await callOwner('support-owner', { action: 'settings', paused: false, dailyMicros: 0, revision: 1 })).status, 200);
  await processSupport(env);
  const { requests, events } = await (await callOwner('support-owner?id=' + id)).json();
  assert(events.some(event => event.kind === 'automatic_triage'));
  assert.equal(requests[0].actor, staff);
  const change = { action: 'revise', id, revision: requests[0].revision, text: 'Propozim privat' };
  assert.equal((await callOwner('support-owner', change)).status, 200);
  assert.equal((await callOwner('support-owner', { ...change, action: 'approve' })).status, 409);
  const staffCase = (await (await call('support?id=' + id)).json()).requests[0];
  assert.equal(staffCase.proposal, undefined);
  assert.equal((await callOwner('support-owner', { ...change, revision: change.revision + 1, action: 'resolve', text: 'U zgjidh.' })).status, 200);
  assert.equal((await (await call('support?id=' + id)).json()).requests[0].reply, 'U zgjidh.');
});

test('provider flag and budget gate, redaction, usage and no rebilling on ambiguous dispatch', async () => {
  const db = sqliteD1();
  const env = { GLAM_SUPPORT_DB: db, GLAM_OPENAI_KEY: 'test-only' };
  const call = caller(env);
  const callOwner = await ownerCaller(env);
  const body = () => requestData({ kind: 'issue', message: 'email staff@example.test token: abcdef', screenshot: { mime: 'image/png', encoded: png } });
  db.sqlite.exec('UPDATE support_settings SET daily_micros=500000');
  await call('support', staff, body());
  await processSupport(env);
  assert.equal(providerCalls, 0);
  env.GLAM_AI_ENABLED = 'true';
  const success = await (await call('support', staff, body())).json();
  await Promise.all([processSupport(env), processSupport(env)]);
  assert.equal(providerCalls, 1);
  assert.equal(providerBody.store, false);
  assert(!JSON.stringify(providerBody).includes('staff@example.test'));
  assert(!JSON.stringify(providerBody).includes('abcdef'));
  assert.equal(providerBody.input[0].content[1].type, 'input_image');
  assert.match((await (await callOwner('support-owner?id=' + success.id)).json()).requests[0].proposal, /Kontrollo/);
  assert.doesNotMatch((await (await call('support?id=' + success.id)).json()).requests[0].reply, /Kontrollo/);
  providerFails = true;
  const uncertain = await (await call('support', staff, body())).json();
  await processSupport(env);
  assert.equal(db.sqlite.prepare('SELECT state FROM support_charges WHERE request_id=?').get(uncertain.id).state, 'uncertain');
  db.sqlite.prepare("UPDATE support_jobs SET state='queued' WHERE request_id=?").run(uncertain.id);
  await processSupport(env);
  await call('support', staff, body());
  await processSupport(env);
  assert.equal(providerCalls, 2);
  const { usage } = await (await callOwner('support-owner')).json();
  assert.equal(usage.reserved_micros, 500000);
  assert.equal(usage.estimated_micros, 165);
});

test('release adapter is dormant without credentials and validates the curated file', async () => {
  const db = sqliteD1();
  await processRelease({ GLAM_SUPPORT_DB: db, GLAM_RELEASE_ENABLED: 'true' });
  assert.equal(validHelp(readFileSync(new URL('../glam/staff/support/quick-help.json', import.meta.url), 'utf8')), true);
  assert.equal(validHelp('{"upload":"incomplete"}'), false);
});

test('service wake runs a durable ticket and rejects unrelated paths', async () => {
  const db = sqliteD1();
  const env = { GLAM_SUPPORT_DB: db };
  const work = [];
  env.GLAM_SUPPORT_AGENT = {
    async fetch(url, init) {
      const result = agent.fetch(new Request(url, init), env, { waitUntil: promise => work.push(promise) });
      assert.equal(result.status, 202);
      return result;
    }
  };
  const submit = onRequest({ env, waitUntil: promise => work.push(promise), request: new Request(origin + '/staff/api/support', {
    method: 'POST', body: JSON.stringify(requestData()), headers: {
      'Cf-Access-Jwt-Assertion': tokens[staff], origin, 'content-type': 'application/json'
    }
  }) });
  assert.equal((await submit).status, 201);
  await Promise.all(work);
  assert.equal(db.sqlite.prepare('SELECT state FROM support_requests').get().state, 'answered');
  assert.equal(agent.fetch(new Request('https://glam-support.internal/'), env, {}).status, 404);
});

test('curated GitHub repair, exact CI gates, Cloudflare verification and owner rollback', async () => {
  const db = sqliteD1();
  const env = { GLAM_SUPPORT_DB: db, GLAM_RELEASE_ENABLED: 'true', GLAM_GITHUB_TOKEN: 'fixture',
    GLAM_CLOUDFLARE_TOKEN: 'fixture', GLAM_ACCESS_CLIENT_ID: 'fixture', GLAM_ACCESS_CLIENT_SECRET: 'fixture' };
  const base = '1'.repeat(40);
  const head = '2'.repeat(40);
  const merge = '3'.repeat(40);
  const previous = '1'.repeat(8) + '-1111-1111-1111-' + '1'.repeat(12);
  const deployed = '2'.repeat(8) + '-2222-2222-2222-' + '2'.repeat(12);
  const help = readFileSync(new URL('../glam/staff/support/quick-help.json', import.meta.url), 'utf8');
  const call = caller(env);
  const callOwner = await ownerCaller(env);
  const { id } = await (await call('support', staff, requestData({ kind: 'issue', topic: 'help' }))).json();
  const branch = 'glam-support-repair-' + id;
  let current = previous, prMade = false, branchMade = false, patchMade = false, verified = false, mergeCalls = 0;
  const fixtureFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (url.startsWith(issuer)) return fixtureFetch(url);
    const target = new URL(url);
    const method = options.method || 'GET';
    const data = options.body ? JSON.parse(options.body) : null;
    if (target.hostname === 'api.cloudflare.com') {
      assert.match(target.pathname, /\/pages\/projects\/glam-lingerie(?:\/deployments\/.*)?$/);
      if (target.pathname.endsWith('/rollback')) {
        assert.equal(method, 'POST');
        current = previous;
      } else if (target.pathname.endsWith(previous)) {
        return Response.json({ result: { id: previous, environment: 'production', latest_stage: { status: 'success' } } });
      }
      return Response.json({ result: { canonical_deployment: { id: current, deployment_trigger: {
        metadata: { commit_hash: current === previous ? base : merge } }, latest_stage: { status: 'success' } } } });
    }
    if (target.hostname === 'glam-lingerie.com') {
      if (target.pathname === '/api/glam-catalog') return Response.json({ products: [] });
      assert.equal(options.headers['CF-Access-Client-Id'], 'fixture');
      return new Response(current === previous ? '{}' : help, { headers: { 'content-type': 'application/json' } });
    }
    assert.equal(target.hostname, 'api.github.com');
    assert(target.pathname.startsWith('/repos/dorjandg/trading-roi-studio/'));
    const path = target.pathname.split('/trading-roi-studio')[1];
    const pr = { number: 42, state: 'open', head: { sha: head, ref: branch }, base: { ref: 'main' } };
    if (path === '/git/ref/heads/main') return Response.json({ object: { sha: base } });
    if (path === '/git/ref/heads/' + branch) {
      return branchMade ? Response.json({ object: { sha: base } }) : new Response(null, { status: 404 });
    }
    if (path === '/git/refs') {
      assert.deepEqual(data, { ref: 'refs/heads/' + branch, sha: base });
      branchMade = true;
      return Response.json({});
    }
    if (path === '/contents/glam/staff/support/quick-help.json') {
      if (method === 'PUT') {
        assert.equal(data.branch, branch);
        assert.equal(Buffer.from(data.content, 'base64').toString(), help);
        patchMade = true;
        return Response.json({});
      }
      const ref = target.searchParams.get('ref');
      return Response.json({ sha: base, content: Buffer.from(ref === base || !patchMade ? '{}' : help).toString('base64') });
    }
    if (path === '/pulls') {
      if (method === 'POST') { prMade = true; return Response.json(pr); }
      return Response.json(prMade ? [pr] : []);
    }
    if (path === '/pulls/42') return Response.json(pr);
    if (path === '/pulls/42/files') return Response.json([{ filename: 'glam/staff/support/quick-help.json', status: 'modified' }]);
    if (path.startsWith('/actions/workflows/')) {
      assert.equal(target.searchParams.get('head_sha'), head);
      return Response.json({ workflow_runs: [{ head_sha: head, head_branch: branch, event: 'pull_request',
        status: verified ? 'completed' : 'in_progress', conclusion: verified ? 'success' : null }] });
    }
    if (path === '/pulls/42/merge') {
      assert.equal(verified, true);
      assert.equal(data.sha, head);
      mergeCalls++;
      current = deployed;
      return Response.json({ merged: true, sha: merge });
    }
    assert.fail('Unexpected request ' + url);
  };
  const next = async () => {
    db.sqlite.exec('UPDATE support_releases SET updated=updated-61000');
    await processRelease(env);
  };
  try {
    assert.equal(await processSupport(env), true);
    await next();
    assert.equal(prMade, true);
    await next();
    assert.equal(mergeCalls, 0);
    verified = true;
    await next();
    assert.equal(mergeCalls, 1);
    await next();
    assert.equal((await (await call('support?id=' + id)).json()).requests[0].state, 'resolved');
    const dashboard = await (await callOwner('support-owner')).json();
    assert.equal(dashboard.rollback.previous_id, previous);
    const rollback = { action: 'rollback', id, revision: dashboard.settings.revision };
    assert.equal((await callOwner('support-owner', rollback)).status, 200);
    assert.equal((await callOwner('support-owner', rollback)).status, 409);
    assert.equal((await (await callOwner('support-owner')).json()).settings.paused, 1);
    await processRollback(env);
    assert.equal(current, previous);
    assert.equal(db.sqlite.prepare('SELECT state FROM support_rollbacks').get().state, 'done');
  } finally {
    globalThis.fetch = fixtureFetch;
  }
});
