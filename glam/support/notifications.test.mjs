import test from 'node:test';
import assert from 'node:assert/strict';
import { sendOwnerNotification } from './notifications.mjs';
const env={GLAM_TELEGRAM_BOT_TOKEN:'fake',GLAM_TELEGRAM_CHAT_ID:'123'};
const ticket={id:'12345678-1234-1234-1234-123456789abc',state:'review',message:'private'};
test('private destination and authenticated review link',async()=>{
 const result=await sendOwnerNotification(env,ticket,async(url,options)=>{
 const body=JSON.parse(options.body);
 assert.equal(body.chat_id,'123');
 assert.ok(!body.text.includes('private'));
 assert.equal(body.reply_markup.inline_keyboard[0][0].url,'https://glam-lingerie.com/staff/support/?owner=1');
 return {ok:true,json:async()=>({ok:true})};
 });
 assert.equal(result.status,'sent');
});
test('missing credentials and non-review requests never send',async()=>{
 const fail=()=>{throw Error('unexpected transport')};
 assert.equal((await sendOwnerNotification({},ticket,fail)).status,'unconfigured');
 assert.equal((await sendOwnerNotification(env,{...ticket,state:'resolved'},fail)).status,'skipped');
});
test('ambiguous failure is recorded',async()=>{
 assert.equal((await sendOwnerNotification(env,ticket,async()=>{throw Error('network')})).status,'uncertain');
});
test('Telegram redirects are rejected without following them', async () => {
  const origins = [];
  const result = await sendOwnerNotification(env, ticket, async (url, options) => {
    origins.push(new URL(url).origin);
    assert.equal(options.redirect, 'manual');
    return Response.redirect('https://redirect.example.test/', 307);
  });
  assert.deepEqual(origins, ['https://api.telegram.org']);
  assert.equal(result.status, 'failed');
});
