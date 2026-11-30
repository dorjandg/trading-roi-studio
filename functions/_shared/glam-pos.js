const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(v,k)=>Object.hasOwn(v||{},k);
const validKey=k=>typeof k==='string'&&k.trim()&&k.length<=300;
function list(codes,seen){if(!Array.isArray(codes))throw Error('Invalid POS Plus codes');return codes.map(code=>{if(typeof code!=='string'||!code.trim()||code.length>200)throw Error('Invalid POS Plus code');const v=code.trim(),key=v.toLowerCase();if(seen.has(key))throw Error('Duplicate POS Plus code');seen.add(key);return v})}
export function normalizePosCodes(value,seen=new Set()){if(!object(value))throw Error('Invalid POS Plus codes');return Object.fromEntries(Object.entries(value).map(([color,codes])=>{if(!validKey(color))throw Error('Invalid POS Plus color');return [color,list(codes,seen)]}))}
export function normalizeSizeCodes(value,seen=new Set()){if(!object(value))throw Error('Invalid POS Plus size codes');return Object.fromEntries(Object.entries(value).map(([color,sizes])=>{if(!validKey(color)||!object(sizes))throw Error('Invalid POS Plus color');return [color,Object.fromEntries(Object.entries(sizes).map(([size,codes])=>{if(!validKey(size))throw Error('Invalid POS Plus size');return [size,list(codes,seen)]}))]}))}
export function mergePosFields(record,previous={},update){
 const next={...record};
 // Older products and clients may omit either field. Never erase stored mappings on omission.
 for(const key of ['pos_plus_codes','pos_plus_size_codes'])if(!own(next,key)&&own(previous,key))next[key]=previous[key];
 if(update!==undefined){
  if(!object(update)||!validKey(update.color)||!Array.isArray(update.unassigned)||!object(update.sizes))throw Error('Invalid POS Plus update');
  const color=update.color;
  if(!String(record.colors||'').split(',').map(v=>v.trim()).includes(color))throw Error('Select a valid product color');
  const configured=new Set(String(record.sizes||'').split(',').map(v=>v.trim()).filter(Boolean));
  const priorSizes=own(previous.pos_plus_size_codes,color)?previous.pos_plus_size_codes[color]:{};
  for(const size of Object.keys(update.sizes))if(!configured.has(size)&&!own(priorSizes,size))throw Error('Select a valid product size');
  next.pos_plus_codes={...(previous.pos_plus_codes||{}),[color]:update.unassigned};
  next.pos_plus_size_codes={...(previous.pos_plus_size_codes||{}),[color]:{...priorSizes,...update.sizes}};
 }
 const seen=new Set();
 if(own(next,'pos_plus_codes'))next.pos_plus_codes=normalizePosCodes(next.pos_plus_codes,seen);
 if(own(next,'pos_plus_size_codes'))next.pos_plus_size_codes=normalizeSizeCodes(next.pos_plus_size_codes,seen);
 return next;
}
export function publicProduct(p){const {pos_plus_codes,pos_plus_size_codes,...safe}=p;return safe}
