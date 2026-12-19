// Pure shared colour model. Legacy keys are immutable; appearance is independent.
export const keys = value => [...new Set(String(value ?? '').split(',').map(v => v.trim()).filter(Boolean))];
export const normal = value => String(value ?? '').normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
export const identity = key => 'colour:' + encodeURIComponent(key);
const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (obj, key) => plain(obj) && Object.hasOwn(obj,key) ? obj[key] : undefined;
const text = (v, max=200) => typeof v === 'string' && v.length <= max && v.trim() && !/[\x00-\x1f\x7f]/.test(v);
const hex = v => {if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) throw Error('Invalid HEX colour');return v.toUpperCase()};
const number = (v,min,max) => {if(typeof v !== 'number' || !Number.isFinite(v)||v<min||v>max)throw Error('Invalid colour parameter');return v};
export const validImage = v => typeof v==='string' && /^\/api\/product-image\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif|avif)$/.test(v);
export function appearance(value){
 if(!plain(value))throw Error('Invalid appearance');
 switch(value.kind){
  case 'unknown':return {kind:'unknown'};
  case 'solid':return {kind:'solid',color:hex(value.color)};
  case 'two-tone':return {kind:'two-tone',first:hex(value.first),second:hex(value.second),split:number(value.split,1,99),angle:number(value.angle,0,360)};
  case 'gradient':{
   if(!['linear','radial'].includes(value.type)||!Array.isArray(value.stops)||value.stops.length<2||value.stops.length>8)throw Error('Invalid gradient');
   const stops=value.stops.map(s=>({color:hex(s.color),at:number(s.at,0,100)})).sort((a,b)=>a.at-b.at);
   return {kind:'gradient',type:value.type,angle:number(value.angle,0,360),stops};
  }
  case 'metallic':if(!['gold','silver','rose-gold','bronze'].includes(value.preset))throw Error('Invalid metallic preset');return {kind:'metallic',preset:value.preset};
  case 'pattern':if(!['stripes','dots','checks'].includes(value.pattern))throw Error('Invalid pattern');return {kind:'pattern',pattern:value.pattern,first:hex(value.first),second:hex(value.second),size:number(value.size,2,16),angle:number(value.angle,0,360)};
  case 'image':if(!validImage(value.url))throw Error('Invalid fabric image URL');return {kind:'image',url:value.url};
  default:throw Error('Unsupported appearance');
 }
}
export function background(value){
 let a;try{a=appearance(value)}catch{return ''}
 const stop=s=>s.color+' '+s.at+'%';
 switch(a.kind){
  case 'solid':return a.color;
  case 'two-tone':return `linear-gradient(${a.angle}deg,${a.first} ${a.split}%,${a.second} ${a.split}%)`;
  case 'gradient':return `${a.type}-gradient(${a.type==='linear'?a.angle+'deg,':'circle,'}${a.stops.map(stop).join(',')})`;
  case 'metallic':return {gold:'linear-gradient(135deg,#8F671F,#F5E7AE,#C29A47,#FFF3BC,#8F671F)',silver:'linear-gradient(135deg,#727780,#F8F8FA,#A4A7AF,#F1F3F4,#777A84)','rose-gold':'linear-gradient(135deg,#9F5E50,#F3CDC0,#B97866,#F7DED2,#95594C)',bronze:'linear-gradient(135deg,#674021,#D8AD7B,#986032,#F0CBA1,#674021)'}[a.preset];
  case 'pattern':return a.pattern==='stripes'?`repeating-linear-gradient(${a.angle}deg,${a.first} 0 ${a.size}px,${a.second} ${a.size}px ${a.size*2}px)`:a.pattern==='dots'?`radial-gradient(circle,${a.first} 26%,${a.second} 28%)`:`conic-gradient(${a.first} 25%,${a.second} 0 50%,${a.first} 0 75%,${a.second} 0)`;
  case 'image':return `url("${a.url}") center / cover no-repeat`;
  default:return '';
 }
}
export function paint(el,value){const bg=background(value);el.style.background=bg||'';el.style.backgroundSize='';if(value?.kind==='pattern'&&bg&&value.pattern!=='stripes')el.style.backgroundSize=`${value.size}px ${value.size}px`;el.classList.toggle('glam-colour-unknown',!bg);el.textContent=bg?'':'?';return !!bg}
export function associatedKeys(p){const out=new Set(keys(p?.colors));for(const k of ['color_gallery','color_images','color_hex','pos_plus_codes','pos_plus_size_codes','colour_refs'])if(plain(p?.[k]))for(const c of Object.keys(p[k]))if(c.trim())out.add(c);if(plain(p?.variant_stock))for(const k of Object.keys(p.variant_stock))try{const v=JSON.parse(k);if(Array.isArray(v)&&typeof v[0]==='string'&&v[0].trim())out.add(v[0])}catch{}return [...out]}
export function discover(records,products){
 const map=new Map(records.map(r=>[r.key,r]));
 for(const p of products)for(const key of associatedKeys(p))if(!map.has(key))map.set(key,{id:identity(key),key,name:key,appearance:{kind:'unknown'},confirmed:false,archived:false,history:[],persisted:false});
 return [...map.values()];
}
export function definitionFor(records,p,key){const id=own(p?.colour_refs,key);return records.find(r=>r.id===id)||records.find(r=>r.key===key)}
export function usage(records,products){const m=new Map(records.map(r=>[r.id,[]]));for(const p of products){const refs=new Set();for(const key of associatedKeys(p)){const original=records.find(r=>r.key===key);if(original)refs.add(original.id);const effective=definitionFor(records,p,key);if(effective)refs.add(effective.id)}for(const ref of refs)m.get(ref)?.push({id:p.id,name:p.name||p.id})}return m}
export function validateName(name,records,except){if(!text(name,160)||name.includes(',')||['__proto__','prototype','constructor'].includes(normal(name)))throw Error('Invalid colour name (no commas or control characters)');const n=normal(name);if(records.some(r=>r.id!==except&&(normal(r.name)===n||normal(r.key)===n)))throw Error('Duplicate colour name');return name.trim()}
export function snapshot(r){return {name:r.name,appearance:r.appearance,confirmed:r.confirmed,archived:r.archived}}
export function changeRegistry(records,products,command,now=new Date().toISOString()){
 if(!plain(command))throw Error('Invalid colour operation');const current=records.find(r=>r.id===command.id), action=command.action;
 if(action==='sync')return records.map(r=>({...r,persisted:true}));
 if(action==='create'||action==='duplicate'){
  if(action==='duplicate'&&(!current||current.archived))throw Error('Colour not found');const name=validateName(command.name,records), a=appearance(command.appearance??current?.appearance??{kind:'unknown'});
  return [...records,{id:identity(name),key:name,name,appearance:a,confirmed:command.confirmed===true&&a.kind!=='unknown',archived:false,history:[],persisted:true,...(current?{originId:current.id}:{})}];
 }
 if(!current)throw Error('Colour not found');
 const count=usage(records,products).get(current.id)?.length||0;
 if(action==='archive'&&count)throw Error('Colour is associated with products');
 if(['edit','restore'].includes(action)&&count>1&&command.confirmShared!==true)throw Error('Shared colour confirmation required');
 let next;
 if(action==='edit'){
  if(current.archived)throw Error('Colour is archived');
  const name=command.name===current.name?current.name:validateName(command.name,records,current.id);
  const a=appearance(command.appearance);next={name,appearance:a,confirmed:command.confirmed===true&&a.kind!=='unknown',archived:false};
 }else if(action==='archive')next={...snapshot(current),archived:true};
 else if(action==='restore'){
  if(!Number.isInteger(command.index)||command.index<0||command.index>=current.history.length)throw Error('Invalid history version');
  const previous=current.history[command.index];const name=previous.name===current.name?current.name:validateName(previous.name,records,current.id);next={name,appearance:appearance(previous.appearance),confirmed:previous.confirmed===true,archived:false};
 }else throw Error('Unknown colour operation');
 return records.map(r=>r.id===current.id?{...r,...next,persisted:true,history:[{...snapshot(current),at:now},...(r.history||[])].slice(0,40)}:r);
}
// Only new associations and new overrides are validated. Never rewrite legacy keys.
export function validateProductColours(records,previous,next){
 const old=new Set(associatedKeys(previous)), known=new Map(records.map(r=>[r.key,r])), newKeys=keys(next.colors), newSet=new Set(newKeys);
 for(const key of associatedKeys(next))if(!old.has(key)&&(!known.has(key)||known.get(key).archived))throw Error('Register colour first: '+key);
 let refs=next.colour_refs??previous?.colour_refs??{};
 if(typeof refs==='string'){try{refs=JSON.parse(refs)}catch{throw Error('Invalid colour references')}}
 if(!plain(refs)||Object.keys(refs).length>500)throw Error('Invalid colour references');
 const result=[];
 for(const [key,id] of Object.entries(refs)){
  if(!newSet.has(key)){if(own(previous?.colour_refs,key)===id)continue;throw Error('Colour reference has no product colour')}
  const r=records.find(x=>x.id===id);if(!r||r.archived&&own(previous?.colour_refs,key)!==id)throw Error('Unknown colour definition');
  result.push([key,id]);
 }
 return Object.fromEntries(result);
}
export function rgbFromHex(v){const s=hex(v).slice(1);return [0,2,4].map(i=>parseInt(s.slice(i,i+2),16))}
export function hexFromRgb(r,g,b){return '#'+[r,g,b].map(v=>Math.round(number(v,0,255)).toString(16).padStart(2,'0')).join('').toUpperCase()}
export function hslFromHex(v){const [r,g,b]=rgbFromHex(v).map(v=>v/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,l=(max+min)/2;let h=0,s=0;if(d){s=d/(1-Math.abs(2*l-1));h=60*(max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4);if(h<0)h+=360}return [Math.round(h),Math.round(s*100),Math.round(l*100)]}
export function hexFromHsl(h,s,l){h=number(h,0,360);s=number(s,0,100)/100;l=number(l,0,100)/100;const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;const v=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];return hexFromRgb(...v.map(n=>Math.min(255,Math.max(0,(n+m)*255))))}
