import { authorize } from './access.mjs';
import { commitSync, diagnostics, history, LabError, mockProvider, preview } from './inventory.mjs';
import { dashboard, dashboardScript } from './dashboard.mjs';

export const labOrigin = 'https://pos-test.glam-lingerie.com';
const headers = {
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'x-robots-tag': 'noindex, nofollow'
};

const respond = (body, type, status = 200) => new Response(body, {
  status, headers: { ...headers, 'content-type': type + '; charset=utf-8' }
});
const json = (body, status) => respond(JSON.stringify(body), 'application/json', status);

async function record(db, code) {
  try {
    await db.prepare('INSERT INTO sync_log(status) VALUES (?)').bind(code).run();
  } catch {
    console.warn('POS Plus Lab diagnostics write failed');
  }
}

async function readBody(request) {
  if (request.headers.get('origin') !== labOrigin ||
      request.headers.get('x-glam-pos-lab') !== '1') throw new LabError('invalid-origin', 403);
  if (request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
    throw new LabError('expected-json', 415);
  }
  if (!request.body) throw new LabError('invalid-json');
  const reader = request.body.pipeThrough(new TextDecoderStream('utf-8', { fatal: true })).getReader();
  let input = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      input += value;
      if (input.length > 65_536) {
        await reader.cancel();
        throw new LabError('body-too-large', 413);
      }
    }
    const body = JSON.parse(input);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new LabError('invalid-json');
    return body;
  } catch (error) {
    if (error instanceof LabError) throw error;
    throw new LabError('invalid-json');
  } finally {
    reader.releaseLock();
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.origin !== labOrigin) return respond('Not found', 'text/plain', 404);
    const db = env.TEST_DB;
    const auth = await authorize(request, env, ctx);
    if (auth !== 'native' && auth !== 'jwt') {
      console.warn('POS Plus Lab authentication denied', auth);
      if (auth !== 'missing-token') ctx.waitUntil(record(db, 'auth-denied:' + auth));
      return respond('Access required', 'text/plain', 403);
    }
    try {
      if (request.method === 'GET') {
        if (url.pathname === '/') {
          ctx.waitUntil(record(db, 'auth-success:' + auth));
          return respond(dashboard, 'text/html');
        }
        if (url.pathname === '/dashboard.js') return respond(dashboardScript, 'text/javascript');
        if (url.pathname === '/api/state') {
          const records = await mockProvider.read();
          const [snapshot, receipts, logs] = await Promise.all([
            preview(db, records), history(db), diagnostics(db)
          ]);
          return json({ ...snapshot, records, history: receipts, diagnostics: logs, auth, mode: 'mock' });
        }
      }
      if (request.method === 'POST' && ['/api/preview', '/api/sync', '/api/reset'].includes(url.pathname)) {
        const body = await readBody(request);
        if (url.pathname === '/api/preview') return json(await preview(db, body.records));
        const operation = url.pathname === '/api/reset' ? 'reset' : 'sync';
        const records = operation === 'reset' ? await mockProvider.reset() : body.records;
        const receipt = await commitSync(db, {
          requestKey: body.requestKey, revision: body.revision, operation, records
        });
        return json(receipt);
      }
      return json({ error: 'not-found' }, 404);
    } catch (error) {
      if (error instanceof LabError) return json({ error: error.message }, error.status);
      ctx.waitUntil(record(db, 'database-operation-failed'));
      return json({ error: 'database-operation-failed' }, 503);
    }
  }
};
