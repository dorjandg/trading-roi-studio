/* Personal Hub organization: only placement metadata; canonical links never change. */
(() => {
  "use strict";
  const guests = new Set(["pizza","glam","jp-realty","gerti","vocal-mastery","pavin"]);
  const hiddenPrefix = "hub-hidden-category-";
  const key = "personal-hub:organization-v1";
  const clone = value => JSON.parse(JSON.stringify(value));
  const name = v => typeof v === "string" && v.trim().length > 0 && v.trim().length <= 80 && !/[\u0000-\u001f\u007f]/.test(v) ? v.trim() : null;
  const obj = v => v && typeof v === "object" && !Array.isArray(v);
  const id = v => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,99}$/.test(v);
  const order = (list, valid) => [...new Set((Array.isArray(list)?list:[]).filter(x=>valid.has(x))), ...[...valid].filter(x=>!(Array.isArray(list)&&list.includes(x)))];
  function model(data) {
    const baseCats = [...data.categories].sort((a,b)=>a.order-b.order);
    const baseLinks = data.links.filter(l=>/^https:\/\//i.test(l.url));
    const catIds = new Set(baseCats.map(c=>c.id)), linkIds=new Set(baseLinks.map(l=>l.id));
    function normalize(raw) {
      const s={version:1,custom:[],names:{},placements:{},groups:{},categoryOrder:[],linkOrder:[]};
      if (!obj(raw)||raw.version!==1) raw={};
      const known=new Set(catIds);
      for(const c of Array.isArray(raw.custom)?raw.custom.slice(0,100):[]) {
        if(!obj(c)||!id(c.id)||!c.id.startsWith("custom-")||known.has(c.id)||!name(c.name))continue;
        known.add(c.id);s.custom.push({id:c.id,name:name(c.name)});
      }
      // Hide built-in categories only when every canonical link has a valid home.
      // A future link or malformed import restores its original category rather than orphaning it.
      const hidden=new Set((Array.isArray(raw.categoryOrder)?raw.categoryOrder:[]).filter(k=>typeof k==="string"&&k.startsWith(hiddenPrefix)&&catIds.has(k.slice(hiddenPrefix.length))).map(k=>k.slice(hiddenPrefix.length)));
      let changed=true;
      while(changed){
        changed=false;
        for(const l of baseLinks){
          const target=obj(raw.placements)&&Object.hasOwn(raw.placements,l.id)?raw.placements[l.id]:null;
          if(hidden.has(l.category)&&(!known.has(target)||hidden.has(target))){
            hidden.delete(l.category);changed=true;
          }
        }
      }
      if([...known].every(k=>hidden.has(k)))hidden.delete(baseCats[0]?.id);
      for(const k of hidden)known.delete(k);
      for(const k of known) if(obj(raw.names)&&Object.hasOwn(raw.names,k)&&name(raw.names[k]))s.names[k]=name(raw.names[k]);
      for(const k of linkIds) {
        if(obj(raw.placements)&&Object.hasOwn(raw.placements,k)&&known.has(raw.placements[k]))s.placements[k]=raw.placements[k];
        if(obj(raw.groups)&&Object.hasOwn(raw.groups,k)&&["my","guest"].includes(raw.groups[k]))s.groups[k]=raw.groups[k];
      }
      s.categoryOrder=order(raw.categoryOrder,known).concat([...catIds].filter(k=>hidden.has(k)).map(k=>hiddenPrefix+k));
      s.linkOrder=order(raw.linkOrder,linkIds);
      return s;
    }
    function materialize(raw) {
      const s=normalize(raw), cats=new Map([...baseCats,...s.custom.map(c=>({...c,icon:"grid",description:"",order:0}))].map(c=>[c.id,{...c,name:s.names[c.id]||c.name}]));
      const links=new Map(baseLinks.map(l=>[l.id,{...l,category:s.placements[l.id]||l.category,group:s.groups[l.id]||(guests.has(l.category)?"guest":"my")}]));
      return {categories:s.categoryOrder.filter(k=>cats.has(k)).map(k=>cats.get(k)),links:s.linkOrder.map(k=>links.get(k))};
    }
    function edit(raw, action) {
      const s=normalize(raw), d=materialize(s), cat=new Set(d.categories.map(c=>c.id));
      const ids=[...new Set(action.ids||[])];
      if(action.type==="move") {
        if(!ids.length||ids.some(k=>!linkIds.has(k))||!cat.has(action.category))throw Error("Choose websites and a valid category.");
        for(const k of ids)s.placements[k]=action.category;
        const moved=s.linkOrder.filter(k=>ids.includes(k));
        s.linkOrder=s.linkOrder.filter(k=>!ids.includes(k)).concat(moved);
      } else if(action.type==="group") {
        if(!ids.length||ids.some(k=>!linkIds.has(k))||!["my","guest"].includes(action.group))throw Error("Choose websites and a valid group.");
        for(const k of ids)s.groups[k]=action.group;
      } else if(action.type==="create"||action.type==="rename") {
        const label=name(action.name);
        if(!label||d.categories.some(c=>c.id!==action.id&&c.name.toLowerCase()===label.toLowerCase()))throw Error("Enter a unique category name (1–80 characters).");
        if(action.type==="create"){
          if(s.custom.length>=100||!id(action.id)||!action.id.startsWith("custom-")||cat.has(action.id))throw Error("Cannot create another category.");
          s.custom.push({id:action.id,name:label});s.categoryOrder.push(action.id);
        }else{if(!cat.has(action.id))throw Error("Category no longer exists.");s.names[action.id]=label;}
      } else if(action.type==="delete") {
        if(!cat.has(action.id)||cat.size<=1)throw Error("Keep at least one category.");
        const affected=d.links.filter(l=>l.category===action.id);
        if(affected.length&&(!cat.has(action.category)||action.category===action.id))throw Error("Choose a destination for every website.");
        for(const l of affected)s.placements[l.id]=action.category;
        // Remove stale name/order metadata; keep ownership and link order unchanged.
        delete s.names[action.id];
        s.categoryOrder=s.categoryOrder.filter(k=>k!==action.id);
        if(catIds.has(action.id))s.categoryOrder.push(hiddenPrefix+action.id);
        else s.custom=s.custom.filter(c=>c.id!==action.id);
      } else if(action.type==="categoryOrder"||action.type==="linkOrder") {
        const seq=action.type==="categoryOrder"?s.categoryOrder:s.linkOrder;
        const visible=action.type==="categoryOrder"?d.categories.map(c=>c.id):d.links.filter(l=>l.category===d.links.find(x=>x.id===action.id)?.category).map(l=>l.id);
        const i=visible.indexOf(action.id), j=i+action.delta;
        if(i<0||![1,-1].includes(action.delta)||j<0||j>=visible.length)return s;
        const a=seq.indexOf(visible[i]),b=seq.indexOf(visible[j]);[seq[a],seq[b]]=[seq[b],seq[a]];
      } else throw Error("Unknown operation.");
      return normalize(s);
    }
    function importText(text) {
      if(typeof text!=="string"||text.length>200000)throw Error("Invalid organization file.");
      const raw=JSON.parse(text);
      if(!obj(raw)||raw.version!==1||!Array.isArray(raw.custom)||!Array.isArray(raw.categoryOrder)||!Array.isArray(raw.linkOrder)||!obj(raw.names)||!obj(raw.placements)||!obj(raw.groups))throw Error("Not a Personal Hub organization file.");
      return normalize(raw);
    }
    return {normalize,materialize,edit,importText,clone,key};
  }
  window.HubOrganization={model};
})();
