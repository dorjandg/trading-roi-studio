export async function sendOwnerNotification(env, ticket, transport = fetch) {
  const token = env.GLAM_TELEGRAM_BOT_TOKEN;
  const chat = String(env.GLAM_TELEGRAM_CHAT_ID ?? '');
  if (!token || !/^[1-9][0-9]{0,19}$/.test(chat)) return { status: 'unconfigured' };
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(ticket.id) || ticket.state !== 'review') return { status: 'skipped' };
  try {
    const response = await transport('https://api.telegram.org/bot' + token + '/sendMessage', {
      method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(10000),
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: 'GLAM Support: a request requires owner review. Reference: ' + ticket.id,
        reply_markup: { inline_keyboard: [[{ text: 'Review securely', url: 'https://glam-lingerie.com/staff/support/?owner=1' }]] } })
    });
    if (!response.ok) return { status: 'failed' };
    const result = await response.json();
    return { status: result.ok === true ? 'sent' : 'failed' };
  } catch { return { status: 'uncertain' }; }
}
