import { readSupportBody } from './glam-support.js';

const idleMs = 15 * 60 * 1000;
const attemptLimit = 5;
const cookieName = '__Host-glam-owner-session';
const cookieAttributes = '; Path=/; Secure; HttpOnly; SameSite=Strict';
const idleHeader = 'x-glam-owner-idle-ms';
const fourDigits = /^[0-9]{4}$/;
const tokenFormat = /^(?:[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}){2}$/;
const reply = (body, status = 200, headers = {}) => Response.json(body, {
  status, headers: { 'cache-control': 'private, no-store', ...headers }
});
const locked = () => reply({ error: 'Owner PIN required', pinRequired: true }, 423);

async function digest(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

async function tokenHash(token) {
  return Array.from(await digest(token), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function unlock(request, db, actor, configuredPin) {
  const body = await readSupportBody(request, 128);
  if (!body || typeof body.pin !== 'string' || !fourDigits.test(body.pin)) {
    return reply({ error: 'Enter a four-digit PIN.' }, 400);
  }

  const [actual, expected] = await Promise.all([digest(body.pin), digest(configuredPin)]);
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= actual[i] ^ expected[i];

  const token = diff === 0 ? crypto.randomUUID() + crypto.randomUUID() : null;
  const hashedToken = token && await tokenHash(token);
  const now = Date.now();
  const attempt = db.prepare(`
    INSERT INTO support_pin_attempts(actor,attempts,until_ms) VALUES (?,1,?)
    ON CONFLICT(actor) DO UPDATE SET
      attempts=CASE WHEN until_ms<=? THEN 1 ELSE attempts+1 END,
      until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END
    WHERE until_ms<=? OR attempts<?
    RETURNING attempts
  `).bind(actor, now + idleMs, now, now, now, attemptLimit);

  if (!token) {
    return await attempt.first()
      ? reply({ error: 'Incorrect PIN.' }, 403)
      : reply({ error: 'Too many attempts. Try again later.' }, 429);
  }

  // D1 runs the batch as one transaction. A blocked attempt cannot create a session
  // or reset the counter even when other unlock requests arrive simultaneously.
  const [reserved, session] = await db.batch([
    attempt,
    db.prepare(`INSERT INTO support_pin_sessions(token,actor,expires)
      SELECT ?,?,? WHERE changes()=1`).bind(hashedToken, actor, now + idleMs),
    db.prepare('DELETE FROM support_pin_attempts WHERE actor=? AND changes()=1').bind(actor),
    db.prepare('DELETE FROM support_pin_sessions WHERE expires<=?').bind(now)
  ]);
  if (!reserved.results.length || session.meta.changes !== 1) {
    return reply({ error: 'Too many attempts. Try again later.' }, 429);
  }
  return reply({ ok: true }, 200, {
    'set-cookie': cookieName + '=' + token + cookieAttributes,
    [idleHeader]: String(idleMs)
  });
}

export async function ownerPin({ request, env }, actor, openDashboard) {
  const db = env.GLAM_SUPPORT_DB;
  if (!db || typeof env.GLAM_OWNER_PIN !== 'string' || !fourDigits.test(env.GLAM_OWNER_PIN)) {
    return reply({ error: 'Owner PIN unavailable.' }, 503);
  }

  try {
    await db.prepare(`CREATE TABLE IF NOT EXISTS support_pin_attempts (
      actor TEXT PRIMARY KEY, attempts INTEGER NOT NULL, until_ms INTEGER NOT NULL)`).run();
    await db.prepare(`CREATE TABLE IF NOT EXISTS support_pin_sessions (
      token TEXT PRIMARY KEY, actor TEXT NOT NULL, expires INTEGER NOT NULL)`).run();

    const query = new URL(request.url).searchParams;
    const isPost = request.method === 'POST';
    if (isPost && query.has('unlock')) return await unlock(request, db, actor, env.GLAM_OWNER_PIN);

    const token = request.headers.get('cookie')?.split(';').map(item => item.trim())
      .find(item => item.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    const hashedToken = tokenFormat.test(token ?? '') ? await tokenHash(token) : null;
    if (isPost && query.has('lock')) {
      if (hashedToken) {
        await db.prepare('DELETE FROM support_pin_sessions WHERE token=? AND actor=?').bind(hashedToken, actor).run();
      }
      return reply({ ok: true }, 200, { 'set-cookie': cookieName + '=' + cookieAttributes + '; Max-Age=0' });
    }

    if (!hashedToken) return locked();
    const now = Date.now();
    const session = await db.prepare(`UPDATE support_pin_sessions SET expires=MAX(expires,?)
      WHERE token=? AND actor=? AND expires>? RETURNING expires`)
      .bind(now + idleMs, hashedToken, actor, now).first();
    if (!session) return locked();
    if (isPost && query.has('activity')) return reply({ ok: true }, 200, { [idleHeader]: String(idleMs) });

    const response = await openDashboard();
    response.headers.set(idleHeader, String(idleMs));
    return response;
  } catch {
    return reply({ error: 'Owner PIN unavailable.' }, 503);
  }
}
