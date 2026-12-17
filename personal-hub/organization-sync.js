/* Optional same-origin cloud synchronization. No external service or credentials. */
(() => {
"use strict";
function create({getLocal,applyLocal,readMeta,writeMeta,normalize,request,status,isDefault}){
 let busy=false,conflict=null;
 const str=x=>JSON.stringify(normalize(x));
 function report(s){status(s);}
 function validate(r){if(!r||!Number.isSafeInteger(r.revision)||r.revision<0||(r.revision===0)!==(r.state===null))throw Error("Invalid sync response");return r;}
 async function cycle(mode="auto"){
  if(busy)return;busy=true;
  try{
   const remote=validate(await request("GET"));
   const local=getLocal(),localText=str(local),remoteText=remote.state===null?null:str(remote.state);
   const meta=readMeta();
   const trusted=meta&&Number.isSafeInteger(meta.revision)&&typeof meta.snapshot==="string";
   const dirty=trusted?localText!==meta.snapshot:!isDefault(local);
   const changed=trusted?remote.revision!==meta.revision:remote.revision!==0;
   const same=localText===remoteText;
   if(mode!=="auto"&&(!conflict||conflict.revision!==remote.revision||conflict.local!==localText)){report("Conflict changed; review again.");conflict=null;return;}
   if(same){writeMeta({revision:remote.revision,snapshot:localText});conflict=null;report("Synced across devices.");return;}
   if(mode==="cloud"||(!dirty&&remote.state!==null)){
    if(str(getLocal())!==localText)return;
    if(remote.state===null){report("No cloud arrangement to load.");return;}
    applyLocal(normalize(remote.state));writeMeta({revision:remote.revision,snapshot:remoteText});conflict=null;report("Synced across devices.");return;
   }
   if(mode==="auto"&&dirty&&changed){conflict={revision:remote.revision,local:localText};report("Conflict: choose Use cloud or Keep this device.");return;}
   if(!dirty&&remote.state===null){report("Cloud ready; changes will sync.");return;}
   if(mode==="local"||dirty){
    const saved=validate(await request("PUT",{revision:remote.revision,state:local}));
    if(str(saved.state)!==localText||saved.revision!==remote.revision+1)throw Error("Unexpected write response");
    writeMeta({revision:saved.revision,snapshot:localText});conflict=null;
    report(str(getLocal())===localText?"Synced across devices.":"New local changes pending.");return;
   }
  }catch(e){report(e.status===409?"Cloud changed concurrently; checking again on next sync.":e.status===503?"Cloud sync unavailable; organization saved locally.":"Sync paused; organization saved locally.");}
  finally{busy=false;}
 }
 return {cycle};
}
window.HubOrganizationSync={create};
})();
