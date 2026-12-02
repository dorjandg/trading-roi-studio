import { help } from './knowledge.mjs';

const repo = '/repos/dorjandg/trading-roi-studio';
const path = 'glam/staff/support/quick-help.json';
const account = 'e21cd8776c9beef277b3eb6f27ce5c58';
const pages = '/client/v4/accounts/' + account + '/pages/projects/glam-lingerie';
const live = 'https://glam-lingerie.com';
const workflows = ['glam-support-regression.yml', 'glam-catalog-check.yml', 'glam-wallpaper-regression.yml'];
const sha = /^[a-f0-9]{40}$/;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const { other, ...curated } = help;
const restore = JSON.stringify(curated, null, 2) + '\n';
const encode = value => btoa(String.fromCharCode(...new TextEncoder().encode(value)));
const decode = value => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(value), c => c.charCodeAt(0)));

export function validHelp(input) {
  try {
    const parsed = JSON.parse(input);
    return Boolean(parsed) && Object.keys(parsed).length === Object.keys(curated).length &&
      Object.keys(curated).every(key => typeof parsed[key] === 'string' && parsed[key].trim().length > 0 && parsed[key].length <= 500);
  } catch {
    return false;
  }
}

async function request(origin, route, token, method = 'GET', body, accept = 'application/json') {
  const response = await fetch(origin + route, {
    method, redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: { Accept: accept, ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}), ...(origin === 'https://api.github.com' ? { 'User-Agent': 'GLAM-Support' } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  if (response.status === 404) return null;
  if (!response.ok) throw Error('release_http_' + response.status);
  return accept === 'text/plain' ? response.text() : response.json();
}

const github = (env, route, method, body) => request('https://api.github.com', repo + route, env.GLAM_GITHUB_TOKEN, method, body);
const cloudflare = (env, route, method) => request('https://api.cloudflare.com', pages + route, env.GLAM_CLOUDFLARE_TOKEN, method);
const fileAt = (env, ref) => github(env, '/contents/' + path + '?ref=' + encodeURIComponent(ref));
const branchFor = id => 'glam-support-repair-' + id;
const active = env => env.GLAM_RELEASE_ENABLED === 'true' && env.GLAM_GITHUB_TOKEN &&
  env.GLAM_CLOUDFLARE_TOKEN && env.GLAM_ACCESS_CLIENT_ID && env.GLAM_ACCESS_CLIENT_SECRET;

async function liveHelp(env, revision = '') {
  const response = await fetch(live + '/staff/support/quick-help.json?release=' + revision, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: { 'CF-Access-Client-Id': env.GLAM_ACCESS_CLIENT_ID, 'CF-Access-Client-Secret': env.GLAM_ACCESS_CLIENT_SECRET }
  });
  if (response.status === 404) return null;
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw Error('release_access_check');
  return response.text();
}
const cleanHead = value => typeof value === 'string' && sha.test(value);
const main = async env => (await github(env, '/git/ref/heads/main'))?.object?.sha;
const dbFor = env => env.GLAM_SUPPORT_DB;

async function log(db, id, kind, detail) {
  await db.prepare('INSERT INTO support_events(event_id,request_id,kind,detail,created) VALUES(?,?,?,?,?)')
    .bind(crypto.randomUUID(), id, kind, detail, Date.now()).run();
}

export async function detectRepair(env, ticket) {
  if (!active(env) || ticket.kind !== 'issue' || ticket.topic !== 'help') return false;
  const base = await main(env);
  if (!cleanHead(base)) return false;
  const [file, current] = await Promise.all([fileAt(env, base), cloudflare(env, '')]);
  const deployment = current?.result?.canonical_deployment;
  if ((file && validHelp(decode(file.content))) || deployment?.latest_stage?.status !== 'success' ||
    deployment.deployment_trigger?.metadata?.commit_hash !== base || !uuid.test(deployment.id)) return false;
  if (validHelp(await liveHelp(env, base))) return false;
  await dbFor(env).prepare(`INSERT OR IGNORE INTO support_releases(request_id,base_sha,previous_id,phase,updated)
    SELECT ?,?,?,'prepare',? FROM support_settings WHERE id=1 AND paused=0`)
    .bind(ticket.id, base, deployment.id, Date.now()).run();
  return true;
}

async function prepare(env, release) {
  const branch = branchFor(release.request_id);
  const ref = await github(env, '/git/ref/heads/' + branch);
  if (!ref) {
    if (await main(env) !== release.base_sha) throw Error('release_base_changed');
    await github(env, '/git/refs', 'POST', { ref: 'refs/heads/' + branch, sha: release.base_sha });
  }
  const before = await fileAt(env, branch);
  if (!before || decode(before.content) !== restore) {
    await github(env, '/contents/' + path, 'PUT', {
      branch, message: 'Restore GLAM staff quick help', content: encode(restore), ...(before ? { sha: before.sha } : {})
    });
  }
  const queries = '?state=all&base=main&head=' + encodeURIComponent('dorjandg:' + branch);
  const existing = await github(env, '/pulls' + queries);
  const pr = existing?.[0] || await github(env, '/pulls', 'POST', {
    head: branch, base: 'main', title: 'Restore GLAM staff quick help',
    body: 'Restores the checked-in Albanian help text. Scope is limited to the support quick-help data file.'
  });
  if (!Number.isSafeInteger(pr?.number) || !cleanHead(pr.head?.sha)) throw Error('release_bad_pr');
  const db = dbFor(env);
  await db.prepare("UPDATE support_releases SET phase='checks',pull=?,head_sha=?,updated=? WHERE request_id=?")
    .bind(pr.number, pr.head.sha, Date.now(), release.request_id).run();
  await log(db, release.request_id, 'release_pr', 'https://github.com/dorjandg/trading-roi-studio/pull/' + pr.number + ' · ' + pr.head.sha);
}

async function checks(env, release) {
  const pr = await github(env, '/pulls/' + release.pull);
  if (pr?.merged && pr.head?.sha === release.head_sha && cleanHead(pr.merge_commit_sha)) return pr.merge_commit_sha;
  if (pr?.state !== 'open' || pr.head?.sha !== release.head_sha || pr.base?.ref !== 'main' ||
      pr.head?.ref !== branchFor(release.request_id) || await main(env) !== release.base_sha) {
    throw Error('release_head_or_base_changed');
  }
  const [files, file] = await Promise.all([
    github(env, '/pulls/' + release.pull + '/files?per_page=100'), fileAt(env, release.head_sha)
  ]);
  if (files?.length !== 1 || files[0].filename !== path || !['added', 'modified'].includes(files[0].status) ||
      !file || decode(file.content) !== restore) throw Error('release_scope_mismatch');
  const runs = await Promise.all(workflows.map(name => github(env, '/actions/workflows/' + name +
    '/runs?event=pull_request&head_sha=' + release.head_sha + '&per_page=20')));
  for (const data of runs) {
    const run = data?.workflow_runs?.find(value => value.head_sha === release.head_sha &&
      value.event === 'pull_request' && value.head_branch === branchFor(release.request_id));
    if (!run || run.status !== 'completed') return null;
    if (run.conclusion !== 'success') throw Error('release_ci_failed');
  }
  if ((await dbFor(env).prepare('SELECT paused FROM support_settings WHERE id=1').first()).paused) return null;
  const ticket = await dbFor(env).prepare('SELECT state FROM support_requests WHERE id=?').bind(release.request_id).first();
  if (ticket?.state !== 'review') return null;
  const merged = await github(env, '/pulls/' + release.pull + '/merge', 'PUT', {
    sha: release.head_sha, merge_method: 'squash'
  });
  if (!merged?.merged || !cleanHead(merged.sha)) throw Error('release_merge_failed');
  return merged.sha;
}

async function confirm(env, release) {
  const response = await cloudflare(env, '');
  const deployment = response?.result?.canonical_deployment;
  if (deployment?.deployment_trigger?.metadata?.commit_hash !== release.merge_sha) return false;
  if (deployment.latest_stage?.status !== 'success' || !uuid.test(deployment.id)) return false;
  // A release only closes after both the staff asset and public catalog respond.
  const [published, catalog] = await Promise.all([
    liveHelp(env, release.merge_sha),
    request(live, '/api/glam-catalog', null)
  ]);
  if (published !== restore || !catalog) throw Error('release_smoke_failed');
  const db = dbFor(env);
  const now = Date.now();
  await db.batch([
    db.prepare("UPDATE support_releases SET phase='done',deployment_id=?,updated=? WHERE request_id=? AND phase='deploy'")
      .bind(deployment.id, now, release.request_id),
    db.prepare(`UPDATE support_requests SET state='resolved',reply=?,revision=revision+1,updated=?
      WHERE id=? AND state='review' AND changes()=1`)
      .bind('U rivendosën udhëzimet e shpejta dhe u verifikua versioni i publikuar.', now, release.request_id),
    db.prepare("INSERT INTO support_events(event_id,request_id,kind,detail,created) VALUES(?,?,'deployed',?,?)")
      .bind(crypto.randomUUID(), release.request_id, deployment.id, now)
  ]);
  return true;
}

export async function processRelease(env) {
  if (!active(env)) return;
  const db = dbFor(env);
  const now = Date.now();
  const release = await db.prepare(`UPDATE support_releases SET lease_until=?
    WHERE request_id=(SELECT r.request_id FROM support_releases r,support_settings s,support_requests t
      WHERE s.id=1 AND s.paused=0 AND t.id=r.request_id AND t.state='review'
      AND r.phase IN ('prepare','checks','deploy') AND r.updated<? AND r.lease_until<=?
      ORDER BY r.updated LIMIT 1) RETURNING *`).bind(now+90_000, now-60_000, now).first();
  if (!release) return;
  try {
    if (Date.now() - release.updated > 3_600_000) throw Error('release_inactive');
    if (release.phase === 'prepare') {
      await prepare(env, release);
    } else if (release.phase === 'checks') {
      const commit = await checks(env, release);
      if (commit) {
        await db.prepare("UPDATE support_releases SET phase='deploy',merge_sha=?,updated=? WHERE request_id=?")
          .bind(commit, Date.now(), release.request_id).run();
        await log(db, release.request_id, 'release_tests', '3 kontrolle të GitHub kaluan · ' + release.head_sha);
      }
    } else {
      await confirm(env, release);
    }
  } catch (error) {
    const reason = /^release_[a-z0-9_]+$/.test(error.message) ? error.message : 'release_unverified';
    await db.prepare("UPDATE support_releases SET phase='review',updated=? WHERE request_id=?")
      .bind(Date.now(), release.request_id).run();
    await log(db, release.request_id, 'release_error', reason);
  } finally {
    await db.prepare('UPDATE support_releases SET lease_until=0 WHERE request_id=? AND lease_until=?')
      .bind(release.request_id, release.lease_until).run();
  }
}

export async function processRollback(env) {
  if (!env.GLAM_CLOUDFLARE_TOKEN) return;
  const db = dbFor(env);
  const now = Date.now();
  const rollback = await db.prepare(`UPDATE support_rollbacks SET state='running', lease_until=?
    WHERE request_id=(SELECT request_id FROM support_rollbacks WHERE state='queued'
      OR (state='running' AND lease_until<=?) ORDER BY created LIMIT 1) RETURNING *`)
    .bind(now+90_000, now).first();
  if (!rollback) return;
  try {
    const current = async () => (await cloudflare(env, ''))?.result?.canonical_deployment;
    let liveDeployment = await current();
    if (liveDeployment?.id !== rollback.target_id) {
      if (liveDeployment?.id !== rollback.current_id || !uuid.test(rollback.target_id)) throw Error('rollback_current_changed');
      const target = (await cloudflare(env, '/deployments/' + rollback.target_id))?.result;
      if (target?.environment !== 'production' || target?.latest_stage?.status !== 'success') throw Error('rollback_invalid_target');
      // Another release must not be started while the emergency pause is active.
      await cloudflare(env, '/deployments/' + rollback.target_id + '/rollback', 'POST');
      liveDeployment = await current();
    }
    if (liveDeployment?.id !== rollback.target_id) return;
    await db.prepare("UPDATE support_rollbacks SET state='done' WHERE request_id=? AND lease_until=?")
      .bind(rollback.request_id, rollback.lease_until).run();
    await log(db, rollback.request_id, 'rolled_back', rollback.target_id);
  } catch {
    await db.prepare("UPDATE support_rollbacks SET state='failed' WHERE request_id=? AND lease_until=?")
      .bind(rollback.request_id, rollback.lease_until).run();
    await log(db, rollback.request_id, 'release_error', 'rollback_requires_cloudflare_review');
  }
}
