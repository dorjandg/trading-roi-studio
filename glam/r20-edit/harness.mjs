import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import app from './worker.mjs';
const db=new DatabaseSync(':memory:');db.exec(readFileSync('schema.sql','utf8'));
const env={EDIT:{prepare(sql){const st=db.prepare(sql);return {first:()=>st.get(),bind:(...args)=>({run:()=>({meta:st.run(...args)})})}}}};
const alg={name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'};
const {privateKey,publicKey}=await crypto.subtle.generateKey(alg,true,['sign','verify']);
const jwk=await crypto.subtle.exportKey('jwk',publicKey);
const iss='https://floral-river-0fbd.cloudflareaccess.com',origin='https://glam-r20-edit.dorjan-gjoni-dg.workers.dev';
global.fetch=async url=>{assert.equal(url,iss+'/cdn-cgi/access/certs');return Response.json({keys:[{...jwk,kid:'test'}]})};
const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
async function token(extra={}){
 const data=enc({alg:'RS256',kid:'test'})+'.'+enc({iss,aud:[process.argv[2]],exp:Date.now()/1000+3600,email:'test@example.invalid',type:'app',sub:'test',...extra});
 return data+'.'+Buffer.from(await crypto.subtle.sign(alg,privateKey,Buffer.from(data))).toString('base64url')
}
const auth=await token();
const call=(path,body,t=auth,from=origin)=>app.fetch(new Request(origin+path,{method:body?'PUT':'GET',headers:{origin:from,'Cf-Access-Jwt-Assertion':t,'x-glam-edit':'1','content-type':'application/json'},body:body&&JSON.stringify(body)}),env);
const data=await (await call('/staff/edit')).json();
const {featured,priorities,revision}=data;
const payload={featured,priorities,revision};
for(const t of ['',auth+'bad',await token({exp:1}),await token({aud:['wrong']}),await token({iss:'https://wrong.invalid'})]){
 for(const path of ['/staff/','/staff/edit'])assert.equal((await call(path,null,t)).status,403);
 assert.equal((await call('/staff/edit',payload,t)).status,403)
}
assert.equal((await call('/staff/edit',payload,auth,'https://other.invalid')).status,403);
for(const value of [{featured:featured.slice(1)},{priorities:[...priorities,featured[0]]},{priorities:[featured[0],featured[0]]},{priorities:[{id:'unknown'}]},{priorities:[{...featured[0],color:'INVALID'}]}])assert.equal((await call('/staff/edit',{...payload,...value})).status,422);
assert.equal((await call('/selection',payload)).status,404);
assert.deepEqual(Object.keys(await (await call('/selection')).json()).sort(),['featured','priorities','revision']);
console.log('23 authorization and validation assertions passed',data.items.length);
createServer(async(req,res)=>{
 const body=[];for await(const chunk of req)body.push(chunk);
 const r=await app.fetch(new Request(origin+req.url,{method:req.method,headers:{...req.headers,origin,'Cf-Access-Jwt-Assertion':auth},body:body.length?Buffer.concat(body):undefined}),env);
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
}).listen(8022,'127.0.0.1');
