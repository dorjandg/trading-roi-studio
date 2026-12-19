const security={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src https://glam-lingerie.com; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"};
function json(data,status=200,headers={}){return Response.json(data,{status,headers:{...security,...headers}})}
const decode=v=>Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const parse=v=>JSON.parse(new TextDecoder().decode(decode(v)));
let keyCache;
async function identity(request,settings){
  try{
    const parts=request.headers.get('Cf-Access-Jwt-Assertion')?.split('.');
    if(parts?.length!==3)return;
    const [head,body,sig]=parts,header=parse(head);
    if(header.alg!=='RS256'||!header.kid)return;
    if(!keyCache||keyCache.until<Date.now()){
      const r=await fetch(settings.issuer+'/cdn-cgi/access/certs',{redirect:'manual'});
      if(!r.ok)return;
      keyCache={keys:(await r.json()).keys,until:Date.now()+300000};
    }
    const jwk=keyCache.keys.find(k=>k.kid===header.kid&&k.kty==='RSA');
    if(!jwk)return;
    const key=await crypto.subtle.importKey('jwk',jwk,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
    if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,decode(sig),new TextEncoder().encode(head+'.'+body)))return;
    const t=parse(body),now=Date.now()/1000;
    if(t.iss!==settings.issuer||!Array.isArray(t.aud)||!t.aud.includes(settings.aud)||!Number.isFinite(t.exp)||now>=t.exp||t.nbf>now||!t.email||!t.sub||t.type!=='app')return;
    return t.sub;
  }catch{return}
}
export function valid(data,items){
  return ['featured','priorities'].every(k=>{
    const a=data?.[k];
    return Array.isArray(a)&&a.length<=8&&(k!=='featured'||a.length===8)&&new Set(a.map(x=>x?.id)).size===a.length&&a.every(x=>{
      const p=items.find(i=>i.id===x?.id);
      return p&&typeof x==='object'&&Object.keys(x).every(n=>['id','color'].includes(n))&&(!('color' in x)||p.colors.includes(x.color));
    });
  });
}
export function create(settings,assets){
 return {async fetch(request,env){
  const u=new URL(request.url),path=u.pathname;
  if(u.origin!=='https://'+settings.host)return json({},404);
  const publicRead=path==='/selection'&&request.method==='GET';
  if(!publicRead&&path!=='/staff'&&!path.startsWith('/staff/'))return json({},404);
  const actor=publicRead?null:await identity(request,settings);
  if(!publicRead&&!actor)return json({},403);
  if(!publicRead&&request.method==='GET'){
    if(path==='/staff')return Response.redirect(u.origin+'/staff/',302);
    const file=assets[path];
    if(file)return new Response(file[1],{headers:{...security,'content-type':file[0]}});
  }
  if(!publicRead&&path!=='/staff/edit')return json({},404);
  try{
    if(request.method==='GET'){
      const row=await env.EDIT.prepare('SELECT revision,selection FROM edits ORDER BY revision DESC LIMIT 1').first();
      const output={revision:row?.revision||0,...(row?JSON.parse(row.selection):settings.initial)};
      return publicRead?json(output,200,{'access-control-allow-origin':'*'}):json({...output,items:settings.items});
    }
    if(request.method!=='PUT'||request.headers.get('origin')!==u.origin||request.headers.get('x-glam-edit')!=='1'||request.headers.get('content-type')!=='application/json')return json({},403);
    if(Number(request.headers.get('content-length'))>8192)return json({},413);
    const raw=await request.text();
    if(raw.length>8192)return json({},413);
    let data;try{data=JSON.parse(raw)}catch{return json({},400)}
    if(!Number.isSafeInteger(data?.revision)||data.revision<0||!valid(data,settings.items))return json({},422);
    const {revision,featured,priorities}=data;
    const res=await env.EDIT.prepare('INSERT INTO edits(revision,selection,actor) SELECT ?,?,? WHERE COALESCE((SELECT MAX(revision) FROM edits),0)=?').bind(revision+1,JSON.stringify({featured,priorities}),actor,revision).run();
    return res.meta.changes===1?json({revision:revision+1}):json({},409);
  }catch{return json({},503)}
 }};
}
