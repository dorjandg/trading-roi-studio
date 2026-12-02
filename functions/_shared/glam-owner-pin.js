const ttl=900000;
const cookie='__Host-glam-owner-session';
const reply=(body,status=200,extra={})=>Response.json(body,{status,headers:{'cache-control':'private, no-store',...extra}});
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))),b=>b.toString(16).padStart(2,'0')).join('');
export async function ownerPin(context,actor){
 const {request,env}=context,db=env.GLAM_SUPPORT_DB,now=Date.now();
 if(!db||!/^\d{4}$/.test(env.GLAM_OWNER_PIN||''))return reply({error:'Owner PIN unavailable'},503);
 await db.prepare('CREATE TABLE IF NOT EXISTS support_pin_attempts(actor TEXT PRIMARY KEY, attempts INTEGER NOT NULL, until_ms INTEGER NOT NULL)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS support_pin_sessions(token TEXT PRIMARY KEY, actor TEXT NOT NULL, expires INTEGER NOT NULL)').run();
 const url=new URL(request.url);
 if(url.searchParams.has('unlock')&&request.method==='POST'){
  if(!request.headers.get('content-type')?.startsWith('application/json'))return reply({error:'Invalid request'},400);
  const raw=await request.text();if(raw.length>128)return reply({error:'Invalid request'},400);
  let pin;try{pin=JSON.parse(raw).pin}catch{return reply({error:'Invalid request'},400)}
  if(typeof pin!=='string'||!/^\d{4}$/.test(pin))return reply({error:'Invalid PIN'},400);
  const attempt=await db.prepare('INSERT INTO support_pin_attempts(actor,attempts,until_ms) VALUES (?,1,?) ON CONFLICT(actor) DO UPDATE SET attempts=CASE WHEN until_ms<=? THEN 1 ELSE attempts+1 END,until_ms=CASE WHEN until_ms<=? THEN excluded.until_ms ELSE until_ms END WHERE until_ms<=? OR attempts<5 RETURNING attempts').bind(actor,now+ttl,now,now,now).first();
  if(!attempt)return reply({error:'PIN locked; try again later'},429);
  const a=await hash(pin),b=await hash(env.GLAM_OWNER_PIN);let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);
  if(diff)return reply({error:'Invalid PIN'},403);
  const token=crypto.randomUUID()+crypto.randomUUID();
  await db.batch([db.prepare('DELETE FROM support_pin_attempts WHERE actor=?').bind(actor),db.prepare('DELETE FROM support_pin_sessions WHERE expires<=?').bind(now),db.prepare('INSERT INTO support_pin_sessions VALUES (?,?,?)').bind(await hash(token),actor,now+ttl)]);
  return reply({ok:true},200,{'set-cookie':cookie+'='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict'});
 }
 const token=request.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1);
 if(!token||token.length!==72)return reply({error:'Owner PIN required',pinRequired:true},423);
 const result=await db.prepare('UPDATE support_pin_sessions SET expires=? WHERE token=? AND actor=? AND expires>? RETURNING token').bind(now+ttl,await hash(token),actor,now).first();
 return result?null:reply({error:'Owner PIN required',pinRequired:true},423);
}
