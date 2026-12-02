import { sendOwnerNotification } from './notifications.mjs';
export async function notifyPendingOwners(env) {
  if (!env.GLAM_TELEGRAM_BOT_TOKEN || !/^[1-9][0-9]{0,19}$/.test(String(env.GLAM_TELEGRAM_CHAT_ID ?? ''))) return;
  const db = env.GLAM_SUPPORT_DB;
  await db.prepare("CREATE TABLE IF NOT EXISTS support_owner_notifications (request_id TEXT NOT NULL, revision INTEGER NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(request_id,revision))").run();
  const rows = await db.prepare("SELECT r.id,r.revision,r.state FROM support_requests r WHERE r.state='review' AND NOT EXISTS (SELECT 1 FROM support_owner_notifications n WHERE n.request_id=r.id AND n.revision=r.revision) ORDER BY r.updated LIMIT 5").all();
  for (const ticket of rows.results) {
    const claim = await db.prepare("INSERT OR IGNORE INTO support_owner_notifications(request_id,revision,status,created) SELECT id,revision,'claimed',? FROM support_requests WHERE id=? AND revision=? AND state='review'").bind(Date.now(),ticket.id,ticket.revision).run();
    if (!claim.meta.changes) continue;
    const result = await sendOwnerNotification(env,ticket);
    await db.prepare("UPDATE support_owner_notifications SET status=? WHERE request_id=? AND revision=?").bind(result.status,ticket.id,ticket.revision).run();
  }
}
