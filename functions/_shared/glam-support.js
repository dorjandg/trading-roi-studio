import { help, receipt } from '../../glam/support/knowledge.mjs';

const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const kinds = new Set(['issue', 'feature', 'suggestion', 'question']);
const maximumBody = 1_415_000;
const headers = {
  'cache-control': 'private, no-store',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex, nofollow'
};
const json = (body, status = 200) => Response.json(body, { status, headers });
const error = (message, status) => json({ error: message }, status);
const clean = (input, max) => typeof input === 'string' && input.trim().length <= max ? input.trim() : '';
const validID = id => typeof id === 'string' && idPattern.test(id);
const staffColumns = 'r.id,r.kind,r.topic,r.subject,r.message,r.state,r.reply,r.created,r.updated,EXISTS(SELECT 1 FROM support_screenshots s WHERE s.request_id=r.id) AS screenshot';

export async function readSupportBody(request, limit) {
  if (!request.headers.get('content-type')?.match(/^application\/json(?:\s*;|$)/i)) return null;
  if (Number(request.headers.get('content-length')) > limit || !request.body) return null;
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let body = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    const result = JSON.parse(body + decoder.decode());
    return result && !Array.isArray(result) && typeof result === 'object' ? result : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

function screenshot(input) {
  if (!input || typeof input.encoded !== 'string' || input.encoded.length > 1_398_104 ||
      input.encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(input.encoded)) return null;
  const bytes = atob(input.encoded);
  if (bytes.length > 1_048_576) return null;
  const png = input.mime === 'image/png' && bytes.startsWith('\x89PNG\r\n\x1a\n') &&
    bytes.slice(12, 16) === 'IHDR' && bytes.endsWith('IEND\xaeB\x60\x82');
  const jpeg = input.mime === 'image/jpeg' && bytes.startsWith('\xff\xd8\xff') &&
    bytes.endsWith('\xff\xd9');
  return png || jpeg ? { mime: input.mime, encoded: input.encoded } : null;
}

async function create(db, request, actor) {
  const data = await readSupportBody(request, maximumBody);
  if (!data) return error('Kërkesa është e pavlefshme ose shumë e madhe.', 400);
  const { submission, kind, topic } = data;
  const subject = clean(data.subject, 120);
  const message = clean(data.message, 4000);
  if (!validID(submission) || !kinds.has(kind) || !Object.hasOwn(help, topic) || !subject || !message) {
    return error('Plotëso titullin dhe përshkrimin.', 400);
  }
  const image = data.screenshot == null ? null : screenshot(data.screenshot);
  if (data.screenshot != null && !image) return error('Pamja e ekranit duhet të jetë PNG ose JPEG, deri në 1 MB.', 400);
  const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(JSON.stringify([kind, topic, subject, message, image])))),
  byte => byte.toString(16).padStart(2, '0')).join('');
  const id = crypto.randomUUID();
  const now = Date.now();
  const statements = [
    db.prepare(`INSERT INTO support_requests(id,actor,submission,fingerprint,kind,topic,subject,message,reply,created,updated)
      SELECT ?,?,?,?,?,?,?,?,?,?,?
      WHERE (SELECT COUNT(*) FROM support_requests WHERE actor=? AND created>?)<30
      ON CONFLICT(actor,submission) DO NOTHING`).bind(id, actor, submission, fingerprint, kind, topic, subject, message, receipt, now, now, actor, now - 86_400_000),
    db.prepare("INSERT INTO support_jobs(request_id,due) SELECT id,? FROM support_requests WHERE id=?").bind(now, id),
    db.prepare("INSERT INTO support_events(event_id,request_id,kind,created) SELECT ?,id,'received',? FROM support_requests WHERE id=?").bind(crypto.randomUUID(), now, id)
  ];
  if (image) {
    statements.push(db.prepare('INSERT INTO support_screenshots(request_id,mime,encoded) SELECT id,?,? FROM support_requests WHERE id=?')
      .bind(image.mime, image.encoded, id));
  }
  await db.batch(statements);
  const result = await db.prepare('SELECT id,fingerprint FROM support_requests WHERE actor=? AND submission=?')
    .bind(actor, submission).first();
  if (!result) return error('Kufiri i kërkesave ditore u arrit.', 429);
  if (result.fingerprint !== fingerprint) return error('Forma ndryshoi. Rifillo dërgimin.', 409);
  return json({ id: result.id, reply: receipt }, result.id === id ? 201 : 200);
}

async function list(db, url, actor, ownerView) {
  const id = url.searchParams.get('id');
  const page = Number(url.searchParams.get('page') ?? 0);
  if (id !== null && !validID(id) || !Number.isSafeInteger(page) || page < 0 || page > 100_000) {
    return error('Kërkesë e pavlefshme.', 400);
  }
  const where = [];
  const args = [];
  if (!ownerView) { where.push('r.actor=?'); args.push(actor); }
  if (id) { where.push('r.id=?'); args.push(id); }
  const filter = where.length ? 'WHERE ' + where.join(' AND ') : '';
  if (url.searchParams.has('screenshot')) {
    if (!id) return error('Kërkesë e pavlefshme.', 400);
    const image = await db.prepare(`SELECT s.mime,s.encoded FROM support_requests r JOIN support_screenshots s ON s.request_id=r.id ${filter}`)
      .bind(...args).first();
    if (!image) return error('Pamja nuk u gjet.', 404);
    return new Response(Uint8Array.from(atob(image.encoded), c => c.charCodeAt(0)), {
      headers: { ...headers, 'content-type': image.mime, 'content-disposition': 'inline',
        'content-security-policy': "default-src 'none'; sandbox" }
    });
  }
  const ownerColumns = ownerView ? ',r.actor,r.proposal,r.revision' : '';
  const result = await db.prepare(`SELECT ${staffColumns}${ownerColumns} FROM support_requests r
    ${filter} ORDER BY r.created DESC,r.id DESC LIMIT 26 OFFSET ?`).bind(...args, page * 25).all();
  if (id && !result.results.length) return error('Kërkesa nuk u gjet.', 404);
  const payload = { requests: result.results.slice(0, 25), hasMore: result.results.length > 25 };
  if (ownerView) {
    const day = new Date().toISOString().slice(0, 10);
    const [settings, usage, events, rollback] = await db.batch([
      db.prepare('SELECT paused,daily_micros,revision FROM support_settings WHERE id=1'),
      db.prepare(`SELECT COUNT(*) calls, COALESCE(SUM(held_micros),0) reserved_micros,
        COALESCE(SUM(input_tokens),0) input_tokens, COALESCE(SUM(output_tokens),0) output_tokens,
        COALESCE(SUM(input_tokens*0.75+output_tokens*4.5),0) estimated_micros
        FROM support_charges WHERE day=?`).bind(day),
      id ? db.prepare('SELECT kind,detail,created FROM support_events WHERE request_id=? ORDER BY created DESC,rowid DESC LIMIT 100').bind(id) :
        db.prepare('SELECT request_id,kind,detail,created FROM support_events WHERE request_id IS NULL OR kind IN (\'processor_error\',\'release_error\',\'deployed\',\'rolled_back\',\'release_pr\',\'release_tests\',\'rollback_queued\') ORDER BY created DESC,rowid DESC LIMIT 30'),
      db.prepare("SELECT r.request_id,r.deployment_id,r.previous_id FROM support_releases r WHERE r.phase='done' AND NOT EXISTS (SELECT 1 FROM support_rollbacks b WHERE b.request_id=r.request_id) ORDER BY r.updated DESC LIMIT 1")
    ]);
    Object.assign(payload, { settings: settings.results[0], usage: usage.results[0], events: events.results, rollback: rollback.results[0] ?? null });
  }
  return json(payload);
}

async function ownerAction(db, request) {
  const data = await readSupportBody(request, 16_384);
  if (!data || !Number.isSafeInteger(data.revision) || data.revision < 0) return error('Kërkesë e pavlefshme.', 400);
  const now = Date.now();
  const eventID = crypto.randomUUID();
  if (data.action === 'settings') {
    if (typeof data.paused !== 'boolean' || !Number.isSafeInteger(data.dailyMicros) ||
        data.dailyMicros < 0 || data.dailyMicros > 100_000_000) return error('Kufiri ditor është i pavlefshëm.', 400);
    const result = await db.batch([
      db.prepare('UPDATE support_settings SET paused=?,daily_micros=?,revision=revision+1 WHERE id=1 AND revision=?')
        .bind(Number(data.paused), data.dailyMicros, data.revision),
      db.prepare("INSERT INTO support_events(event_id,kind,detail,created) SELECT ?,'settings',?,? WHERE changes()=1")
        .bind(eventID, JSON.stringify({ paused: data.paused, dailyMicros: data.dailyMicros }), now)
    ]);
    return result[0].meta.changes ? json({ ok: true }) : error('Rifresko faqen dhe provo përsëri.', 409);
  }
  if (data.action === 'rollback' && validID(data.id)) {
    const result = await db.batch([
      db.prepare(`INSERT OR IGNORE INTO support_rollbacks(request_id,current_id,target_id,state,created)
        SELECT r.request_id,r.deployment_id,r.previous_id,'queued',? FROM support_releases r,support_settings s
        WHERE r.request_id=? AND r.phase='done' AND s.id=1 AND s.revision=?`).bind(now, data.id, data.revision),
      db.prepare('UPDATE support_settings SET paused=1,revision=revision+1 WHERE id=1 AND changes()=1'),
      db.prepare("INSERT INTO support_events(event_id,request_id,kind,detail,created) SELECT ?,?,'rollback_queued',NULL,? WHERE changes()=1")
        .bind(eventID, data.id, now)
    ]);
    return result[0].meta.changes ? json({ ok: true }) : error('Versioni ndryshoi. Rifresko faqen.', 409);
  }
  const action = data.action;
  const text = clean(data.text, 2500);
  if (!validID(data.id) || !['approve', 'reject', 'revise', 'resolve'].includes(action) || !text) {
    return error('Shkruaj një shënim për vendimin.', 400);
  }
  const proposalAction = action === 'approve' || action === 'revise';
  const state = { approve: 'approved', reject: 'rejected', revise: 'review', resolve: 'resolved' }[action];
  const reply = { approve: 'Propozimi u miratua nga pronari.', reject: 'Kërkesa u shqyrtua. ' + text,
    revise: 'Propozimi po rishikohet.', resolve: text }[action];
  const result = await db.batch([
    db.prepare(`UPDATE support_requests SET state=?,reply=?,proposal=CASE WHEN ? THEN ? ELSE proposal END,
      revision=revision+1,updated=? WHERE id=? AND revision=? AND state IN ('review','approved','answered')`)
      .bind(state, reply, Number(proposalAction), text, now, data.id, data.revision),
    db.prepare('INSERT INTO support_events(event_id,request_id,kind,detail,created) SELECT ?,?,?,?,? WHERE changes()=1')
      .bind(eventID, data.id, 'owner_' + action, text, now)
  ]);
  return result[0].meta.changes ? json({ ok: true }) : error('Kërkesa ndryshoi. Rifresko faqen.', 409);
}

export async function support(context, actor, owner, ownerView) {
  const { request, env } = context;
  if (ownerView && !owner) return error('Kjo faqe është vetëm për pronarin.', 403);
  const db = env.GLAM_SUPPORT_DB;
  if (!db) return error('Mbështetja nuk është ende në dispozicion.', 503);
  try {
    if (request.method === 'GET') {
      const url = new URL(request.url);
      if (!ownerView && url.searchParams.has('role')) return json({ owner });
      return await list(db, url, actor, ownerView);
    }
    if (request.method === 'POST') {
      if (ownerView) return await ownerAction(db, request);
      const result = await create(db, request, actor);
      if (result.status === 201 && env.GLAM_SUPPORT_AGENT && context.waitUntil) {
        context.waitUntil(env.GLAM_SUPPORT_AGENT.fetch('https://glam-support.internal/internal/wake', { method: 'POST' })
          .catch(() => console.error('GLAM_SUPPORT_WAKE_FAILED')));
      }
      return result;
    }
    return error('Metoda nuk lejohet.', 405);
  } catch {
    console.error('GLAM_SUPPORT_API_FAILURE');
    return error('Shërbimi është përkohësisht i padisponueshëm.', 503);
  }
}
