import assert from 'node:assert/strict';
import { database } from './test-database.mjs';
import { test } from 'node:test';
import { authorize } from './access.mjs';
import { commitSync, diagnostics, history, mockProvider, plan, preview, readSnapshot } from './inventory.mjs';
import worker, { labOrigin } from './worker.mjs';

const prepareSync = (records, overrides = {}) => ({
  requestKey: crypto.randomUUID(), revision: 0, operation: 'sync', records, ...overrides
});
const quantities = async db => (await readSnapshot(db)).inventory.map(row => row.quantity);
const fixture = await mockProvider.reset();
const incoming = await mockProvider.read();

test('zero stock, restock, unchanged, and unknown barcode', () => {
  const changes = plan(fixture, incoming);
  assert.deepEqual(changes.map(row => row.movement ?? row.status), ['out-of-stock', 'restocked', 'unchanged', 'unmatched']);
});
test('color and size conflicts independently prevent stock changes', () => {
  for (const changed of [{ color: 'Ivory' }, { size: '80B' }]) {
    assert.equal(plan(fixture, [{ ...incoming[0], ...changed }])[0].status, 'variant-conflict');
  }
  assert.equal(plan(fixture, [{ ...incoming[0], color: ' BLACK ', size: '75b' }])[0].status, 'update');
});
test('empty input and absent products are preserved', () => assert.deepEqual(plan(fixture, []), []));
test('duplicate incoming and catalog records are rejected', () => {
  assert.throws(() => plan(fixture, [incoming[0], incoming[0]]), /duplicate-stock/);
  assert.throws(() => plan([...fixture, fixture[0]], incoming), /duplicate-catalog/);
});
for (const quantity of [-1, 2.5, '3', Number.MAX_SAFE_INTEGER + 1]) {
  test('reject invalid quantity ' + JSON.stringify(quantity), () => {
    assert.throws(() => plan(fixture, [{ ...incoming[0], quantity }]), /duplicate-stock/);
  });
}
test('dry run leaves SQLite inventory and history intact', async () => {
  const db = database();
  assert.equal((await preview(db, incoming)).changes[0].after, 0);
  assert.deepEqual(await quantities(db), [5, 0, 3]);
  assert.deepEqual(await history(db), []);
});
test('atomic success, preserved non-stock fields, and accurate before/after history', async () => {
  const db = database();
  const before = (await readSnapshot(db)).inventory;
  const receipt = await commitSync(db, prepareSync(incoming.slice(0, 2)));
  const snapshot = await readSnapshot(db);
  assert.equal(snapshot.revision, 1);
  assert.deepEqual(snapshot.inventory, before.map((row, i) => ({ ...row, quantity: [0, 7, 3][i] })));
  assert.deepEqual((await history(db))[0].changes, receipt.changes);
  assert.deepEqual(receipt.changes.map(row => [row.before, row.after]), [[5, 0], [0, 7]]);
});
test('a failing second update rolls back stock, revision and receipt and can be retried', async () => {
  const db = database();
  db.raw.exec(`CREATE TRIGGER fail_second BEFORE UPDATE ON mock_inventory WHEN OLD.barcode = 'MOCK-002'
    BEGIN SELECT RAISE(ABORT, 'test database failure'); END;`);
  const request = prepareSync(incoming);
  await assert.rejects(commitSync(db, request), /test database failure/);
  assert.deepEqual(await quantities(db), [5, 0, 3]);
  assert.equal((await readSnapshot(db)).revision, 0);
  assert.deepEqual(await history(db), []);
  db.raw.exec('DROP TRIGGER fail_second');
  assert.equal((await commitSync(db, request)).revision, 1);
});
test('concurrent duplicate requests share one immutable receipt', async () => {
  const db = database();
  const request = prepareSync(incoming);
  const receipts = await Promise.all([commitSync(db, request), commitSync(db, request)]);
  assert.deepEqual(receipts.map(r => r.replayed).sort(), [false, true]);
  assert.equal(receipts[0].id, receipts[1].id);
  assert.equal((await history(db)).length, 1);
  await assert.rejects(commitSync(db, { ...request, records: fixture }), /request-key-conflict/);
});
test('one of two concurrent syncs wins and a stale revision cannot overwrite it', async () => {
  const db = database();
  const results = await Promise.allSettled([commitSync(db, prepareSync(incoming)), commitSync(db, prepareSync(fixture))]);
  assert.deepEqual(results.map(r => r.status).sort(), ['fulfilled', 'rejected']);
  assert.match(results.find(r => r.status === 'rejected').reason.message, /stale-preview/);
  await assert.rejects(commitSync(db, prepareSync(fixture)), /stale-preview/);
  assert.equal((await readSnapshot(db)).revision, 1);
});
test('the transaction guards stock changed outside the app after read', async () => {
  const db = database();
  const wrap = db.prepare;
  db.prepare = sql => {
    if (sql.includes('INSERT INTO mock_sync_receipts')) db.raw.exec("UPDATE mock_inventory SET quantity = 9 WHERE barcode = 'MOCK-001'");
    return wrap(sql);
  };
  await assert.rejects(commitSync(db, prepareSync(incoming)), /stale-preview/);
  assert.deepEqual(await quantities(db), [9, 0, 3]);
  assert.deepEqual(await history(db), []);
});
test('reset restores only fixture quantities and keeps operation history', async () => {
  const db = database();
  await commitSync(db, prepareSync(incoming));
  await commitSync(db, prepareSync(fixture, { operation: 'reset', revision: 1 }));
  assert.deepEqual(await quantities(db), [5, 0, 3]);
  assert.deepEqual((await history(db)).map(r => r.operation), ['reset', 'sync']);
});
test('bounded diagnostics retain only recent entries', async () => {
  const db = database();
  for (let i = 0; i < 250; ++i) db.raw.prepare('INSERT INTO sync_log(status) VALUES (?)').run('diagnostic-' + i);
  assert.equal(db.raw.prepare('SELECT count(*) AS n FROM sync_log').get().n, 200);
  assert.equal((await diagnostics(db))[0].status, 'diagnostic-249');
});

const env = { ACCESS_AUD: 'test-aud', OWNER_EMAIL: 'owner@example.test' };
const native = (email, aud = env.ACCESS_AUD) => ({ access: { aud, getIdentity: async () => ({ email }) } });
const pairs = await crypto.subtle.generateKey({
  name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256'
}, true, ['sign', 'verify']);
const key = await crypto.subtle.exportKey('jwk', pairs.publicKey);
const keys = async () => Response.json({ keys: [{ ...key, kid: 'test-key' }] });
async function accessRequest(claims = {}, tamper = false) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const jose = encode({ alg: 'RS256', kid: 'test-key' });
  const payload = encode({
    iss: 'https://floral-river-0fbd.cloudflareaccess.com', aud: [env.ACCESS_AUD],
    email: env.OWNER_EMAIL, exp: Date.now() / 1000 + 300, ...claims
  });
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pairs.privateKey, Buffer.from(jose + '.' + payload));
  const bytes = Buffer.from(signature);
  if (tamper) bytes[0] ^= 1;
  return new Request(labOrigin, { headers: { 'Cf-Access-Jwt-Assertion': [jose, payload, bytes.toString('base64url')].join('.') } });
}
test('native verified identity accepts owner and rejects other identities and audiences', async () => {
  const request = new Request(labOrigin);
  assert.equal(await authorize(request, env, native(env.OWNER_EMAIL)), 'native');
  assert.equal(await authorize(request, env, native('other@example.test')), 'identity');
  assert.equal(await authorize(request, env, native(env.OWNER_EMAIL, 'other')), 'audience');
});
test('unsigned identity header and missing token are rejected', async () => {
  const request = new Request(labOrigin, { headers: { 'Cf-Access-Authenticated-User-Email': env.OWNER_EMAIL } });
  assert.equal(await authorize(request, env, {}), 'missing-token');
});
test('signing key fetch failure denies Access', async () => {
  assert.equal(await authorize(await accessRequest(), env, {}, async () => { throw new TypeError(); }), 'signing-keys-unavailable');
});
test('signed owner token works with trusted keys', async () => {
  assert.equal(await authorize(await accessRequest(), env, {}, keys), 'jwt');
});
test('altered signature is denied', async () => {
  assert.equal(await authorize(await accessRequest({}, true), env, {}, keys), 'signature');
});
for (const [claims, expected] of [
  [{ iss: 'wrong' }, 'issuer'],
  [{ aud: ['wrong'] }, 'audience'],
  [{ exp: 1 }, 'token-time'],
  [{ nbf: 9e9 }, 'token-time'],
  [{ email: 'other@example.test' }, 'identity']
]) {
  test('signed claims reject ' + Object.keys(claims)[0], async () => {
    assert.equal(await authorize(await accessRequest(claims), env, {}, keys), expected);
  });
}

test('Worker rejects other hosts, unauthenticated access, and CSRF and preserves TEST_DB isolation', async () => {
  const db = database();
  const context = { ...native(env.OWNER_EMAIL), waitUntil: () => {} };
  const services = { ...env, TEST_DB: db, get PRODUCTION_DB() { assert.fail('production binding touched'); } };
  assert.equal((await worker.fetch(new Request('https://glam-lingerie.com/api/state'), services, context)).status, 404);
  assert.equal((await worker.fetch(new Request(labOrigin + '/api/state'), services, { waitUntil: () => {} })).status, 403);
  for (const headers of [
    { origin: 'https://other.example', 'x-glam-pos-lab': '1' },
    { origin: labOrigin }
  ]) {
    const request = new Request(labOrigin + '/api/sync', {
      method: 'POST', body: JSON.stringify(prepareSync(incoming)), headers: { 'content-type': 'application/json', ...headers }
    });
    assert.equal((await worker.fetch(request, services, context)).status, 403);
  }
  assert.deepEqual(await quantities(db), [5, 0, 3]);
  const valid = new Request(labOrigin + '/api/sync', {
    method: 'POST', body: JSON.stringify(prepareSync(incoming)),
    headers: { 'content-type': 'application/json', origin: labOrigin, 'x-glam-pos-lab': '1' }
  });
  assert.equal((await worker.fetch(valid, services, context)).status, 200);
  assert.deepEqual(await quantities(db), [0, 7, 3]);
});
