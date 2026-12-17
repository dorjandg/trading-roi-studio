// This endpoint is behind the existing root Hub password middleware.
// No binding => no read/write; binding is reserved solely for the Hub.
const headers={"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
const max=200000;
const validId=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9-]{0,99}$/.test(x);
const validName=x=>typeof x==="string"&&x.trim().length>0&&x.length<=80&&!/[\u0000-\u001f\u007f]/.test(x);
const object=x=>x&&typeof x==="object"&&!Array.isArray(x);
function validState(s){
 if(!object(s)||Object.keys(s).sort().join(",")!=="categoryOrder,custom,groups,linkOrder,names,placements,version"||s.version!==1)return false;
 return Array.isArray(s.custom)&&s.custom.length<=100&&s.custom.every(c=>object(c)&&Object.keys(c).sort().join(",")==="id,name"&&validId(c.id)&&c.id.startsWith("custom-")&&validName(c.name))&&
 ["categoryOrder","linkOrder"].every(k=>Array.isArray(s[k])&&s[k].length<=1000&&s[k].every(validId))&&
 ["names","placements","groups"].every(k=>object(s[k])&&Object.keys(s[k]).length<=1000&&Object.entries(s[k]).every(([id,v])=>validId(id)&&(k==="names"?validName(v):k==="placements"?validId(v):["my","guest"].includes(v))));
}
async function limitedBody(request){
 const reader=request.body?.getReader();if(!reader)throw Error("empty");
 let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw Error("large");}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(size);let pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length;}return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
}
export async function onRequest({request,env}){
 const origin=new URL(request.url).origin;
 if(!["GET","PUT"].includes(request.method))return json({error:"method"},405);
 if(request.headers.get("Sec-Fetch-Site")&&request.headers.get("Sec-Fetch-Site")!=="same-origin"&&request.headers.get("Sec-Fetch-Site")!=="none")return json({error:"origin"},403);
 if(request.method==="PUT"&&(request.headers.get("Origin")!==origin||request.headers.get("Content-Type")?.split(";")[0]!=="application/json"))return json({error:"origin-or-type"},403);
 if(!env.HUB_ORGANIZATION_DB)return json({error:"sync-unconfigured"},503);
 const db=env.HUB_ORGANIZATION_DB;
 try{
  if(request.method==="GET"){
   const row=await db.prepare("SELECT revision, snapshot FROM hub_organization WHERE id = 1").first();
   if(!row)return json({revision:0,state:null});
   const state=JSON.parse(row.snapshot);if(!validState(state))return json({error:"stored-data-invalid"},503);
   return json({revision:row.revision,state});
  }
  let input;try{input=await limitedBody(request);}catch{return json({error:"invalid-body"},400);}
  if(!object(input)||Object.keys(input).sort().join(",")!=="revision,state"||!Number.isSafeInteger(input.revision)||input.revision<0||input.revision>=Number.MAX_SAFE_INTEGER-1||!validState(input.state))return json({error:"invalid-state"},400);
  const snapshot=JSON.stringify(input.state);
  // One atomic statement per write; no read-then-write race.
  const result=input.revision===0?
   await db.prepare("INSERT INTO hub_organization(id,revision,snapshot) VALUES(1,1,?) ON CONFLICT(id) DO NOTHING").bind(snapshot).run():
   await db.prepare("UPDATE hub_organization SET revision=revision+1,snapshot=? WHERE id=1 AND revision=?").bind(snapshot,input.revision).run();
  if(!result.success)return json({error:"storage-failed"},503);
  if(result.meta.changes!==1)return json({error:"revision-conflict"},409);
  return json({revision:input.revision+1,state:input.state});
 }catch{return json({error:"storage-unavailable"},503);}
}
