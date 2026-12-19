/* Public, zero-cost catalogue concierge. Uses published catalogue only, never staff APIs or a language model. */
(() => {
'use strict';
const norm = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const values = x => [...new Set(String(x||'').split(',').map(s=>s.trim()).filter(Boolean))];
const langOf = l => ['en','sq','it'].includes(l)?l:'en';
const copy = {
 en:{welcome:'Explore GLAM’s catalogue. Ask about products, colours, prices or available sizes.',placeholder:'Ask about a product…',collection:'Collections',brands:'Brands',prices:'Prices',sizes:'Available sizes',colors:'Colours',similar:'Similar products',material:'Material & care',browse:'Browse all products',results:'Matching products',more:'Show more',none:'No matching products. Try a product name, brand, collection or SKU.',unable:'I can help with catalogue information. For other questions, please contact GLAM on WhatsApp.',unavailable:'The catalogue could not be loaded. Please try again or contact GLAM on WhatsApp.',visit:'Visit us',contact:'For boutique details, directions, orders or delivery, contact GLAM directly.',price:'Price',stock:'Availability',available:'Available',sold:'Out of stock',unknown:'Not confirmed',category:'Collection',name:'Product',size:'Sizes',color:'Colours',care:'Care',description:'Description',selected:'Selected',notListed:'Not listed',reference:'Manufacturer reference — check with GLAM',all:'All products',view:'View product',clear:'Clear product',context:'Asking about'},
 sq:{welcome:'Zbuloni katalogun GLAM. Pyetni për produktet, ngjyrat, çmimet ose masat.',placeholder:'Pyetni për një produkt…',collection:'Koleksionet',brands:'Markat',prices:'Çmimet',sizes:'Masat e disponueshme',colors:'Ngjyrat',similar:'Produkte të ngjashme',material:'Materiali dhe kujdesi',browse:'Shfleto të gjitha produktet',results:'Produktet e gjetura',more:'Shfaq më shumë',none:'Nuk u gjetën produkte. Provoni emrin, markën, koleksionin ose SKU.',unable:'Mund t’ju ndihmoj me katalogun. Për pyetje të tjera, kontaktoni GLAM në WhatsApp.',unavailable:'Katalogu nuk u ngarkua. Provoni përsëri ose kontaktoni GLAM në WhatsApp.',visit:'Na vizitoni',contact:'Për adresën, porositë ose dërgesat, kontaktoni GLAM drejtpërdrejt.',price:'Çmimi',stock:'Disponueshmëria',available:'Në stok',sold:'Jashtë stokut',unknown:'E pakonfirmuar',category:'Koleksioni',name:'Produkti',size:'Masat',color:'Ngjyrat',care:'Kujdesi',description:'Përshkrimi',selected:'Përzgjedhur',notListed:'Nuk është shënuar',reference:'Referencë e prodhuesit — konfirmoni me GLAM',all:'Të gjitha produktet',view:'Shiko produktin',clear:'Hiq produktin',context:'Pyetje për'},
 it:{welcome:'Esplora il catalogo GLAM. Chiedi informazioni su prodotti, colori, prezzi o taglie disponibili.',placeholder:'Chiedi informazioni su un prodotto…',collection:'Collezioni',brands:'Marchi',prices:'Prezzi',sizes:'Taglie disponibili',colors:'Colori',similar:'Prodotti simili',material:'Materiale e cura',browse:'Sfoglia tutti i prodotti',results:'Prodotti trovati',more:'Mostra altro',none:'Nessun prodotto trovato. Prova nome, marchio, collezione o SKU.',unable:'Posso aiutarti con il catalogo. Per altre domande, contatta GLAM su WhatsApp.',unavailable:'Impossibile caricare il catalogo. Riprova o contatta GLAM su WhatsApp.',visit:'Vieni a trovarci',contact:'Per indirizzo, ordini o consegna, contatta direttamente GLAM.',price:'Prezzo',stock:'Disponibilità',available:'Disponibile',sold:'Esaurito',unknown:'Non confermato',category:'Collezione',name:'Prodotto',size:'Taglie',color:'Colori',care:'Cura',description:'Descrizione',selected:'Selezionato',notListed:'Non indicato',reference:'Riferimento del produttore — verifica con GLAM',all:'Tutti i prodotti',view:'Vedi prodotto',clear:'Rimuovi prodotto',context:'Domanda su'}
};
Object.assign(copy.en,{moreQuestions:'More questions',lessQuestions:'Fewer questions',less:'Show less',question:'Question',overview:'Product details',noAvailable:'No available sizes confirmed',otherSizes:'Other sizes',priceMenu:'Browse prices',sizeFor:'For colour',noPrice:'Price not listed'});
Object.assign(copy.sq,{moreQuestions:'Më shumë pyetje',lessQuestions:'Më pak pyetje',less:'Shfaq më pak',question:'Pyetja',overview:'Detajet e produktit',noAvailable:'Nuk ka masa të konfirmuara në stok',otherSizes:'Masa të tjera',priceMenu:'Shfleto çmimet',sizeFor:'Për ngjyrën',noPrice:'Çmimi nuk është shënuar'});
Object.assign(copy.it,{moreQuestions:'Altre domande',lessQuestions:'Meno domande',less:'Mostra meno',question:'Domanda',overview:'Dettagli prodotto',noAvailable:'Nessuna taglia disponibile confermata',otherSizes:'Altre taglie',priceMenu:'Sfoglia i prezzi',sizeFor:'Per il colore',noPrice:'Prezzo non indicato'});
function publicRows(data){return (Array.isArray(data?.products)?data.products:[]).filter(p=>p&&typeof p.id==='string'&&['published','sold_out'].includes(p.catalog_status))}
function stock(p,color,size){
 if(p.reference_only)return 'unknown';
 if(p.catalog_status==='sold_out'||p.availability==='out_of_stock')return 'sold';
 if(color&&size&&p.variant_stock?.[JSON.stringify([color,size])]==='out_of_stock')return 'sold';
 if(color&&size&&p.variant_stock?.[JSON.stringify([color,size])]==='in_stock')return 'available';
 const cs=values(p.colors),ss=values(p.sizes);
 if(!color&&!size&&(cs.length||ss.length)&&(cs.length?cs:['']).every(c=>(ss.length?ss:['One size']).every(z=>p.variant_stock?.[JSON.stringify([c,z])]==='out_of_stock')))return 'sold';
 if(p.availability==='in_stock'||p.catalog_status==='published')return 'available';
 return 'unknown';
}
function sizesFor(p,color){
 const sizes=values(p.sizes);
 return sizes.map(size=>({size,status:stock(p,color,size)}));
}
function price(p,t){return p.price!==undefined&&p.price!==null&&String(p.price).trim()!==''?String(p.price)+(p.currency?' '+p.currency:''):t.notListed}
function query(data,question,context={},language='en'){
 const t=copy[langOf(language)],rows=publicRows(data),cats=Array.isArray(data?.categories)?data.categories:[],q=norm(question),p=rows.find(x=>x.id===context.productId);
 const categoryName=id=>cats.find(c=>c.id===id)?.name||id||t.notListed;
 const detail=/\b(price|prices|cost|cmim|cmimi|cmimet|kushton|prezzo|prezzi|costa|sizes?|taglie?|masat?|masa|ngjyra|ngjyrat|colors?|colours?|colori?|available|availability|stock|stok|disponibil\w*|material\w*|care|kujdes\w*|cura|description|details|detajet|dettagli|pershkrim\w*|descrizion\w*|category|collection|koleksion\w*|collezion\w*|sku)\b/.test(q);
 const similar=/similar|ngjash|simili/.test(q);
 if(/^(collections?|categories|show categories|show collections|show me your collections|what are your collections|koleksionet?|kategorite|collezioni|categorie|tell me about your collections|me tregoni per koleksionet|parlami delle vostre collezioni)$/.test(q))return {text:t.collection,categories:cats.filter(c=>typeof c.id==='string'&&!c.parent).map(c=>({id:c.id,name:c.name,count:rows.filter(r=>r.category===c.id||cats.some(s=>s.id===r.category&&s.parent===c.id)).length}))};
 if(/^(brands?|show brands|what brands do you have|markat?|marchi|which brands do you carry|cilat marka keni|quali marchi avete)$/.test(q))return {text:t.brands,brands:[...new Set(rows.map(r=>r.brand).filter(Boolean))].sort()};
 if(/\b(visit|where|address|boutique|delivery|shipping|order|hours|vizitoni|trovarci|adres\w*|transport\w*|porosi\w*|dove|indirizz\w*|consegn\w*|orari)\b/.test(q))return {text:t.contact,contact:true};
 if(p&&similar)return {text:t.similar,products:rows.filter(r=>r.id!==p.id&&(r.product_type===p.product_type||r.category===p.category))};
 if(p&&detail&&!/\b(show|find|search|kerko|gjej|mostra|cerca|under|below|less|nen|sotto)\b/.test(q)){
  const selected=values(p.colors).includes(context.color)?context.color:'';
  const sizes=selected?sizesFor(p,selected):values(p.sizes).map(size=>({size,status:values(p.colors).length?((values(p.colors).some(c=>stock(p,c,size)==='available'))?'available':(values(p.colors).every(c=>stock(p,c,size)==='sold')?'sold':'unknown')):stock(p,'',size)}));
  const selectedLine=selected?t.sizeFor+': '+selected:'';
  const label=(name,val)=>name+': '+(val||t.notListed);
  const stockLine=label(t.stock,t[stock(p,selected,context.size)]);
  const available=sizes.filter(x=>x.status==='available').map(x=>x.size);
  const other=sizes.filter(x=>x.status!=='available').map(x=>x.size+' ('+t[x.status]+')');
  const sizeLine=label(t.sizes,available.join(', ')||t.noAvailable);
  const colorsLine=label(t.color,values(p.colors).join(', '));
  const priceLine=label(t.price,price(p,t));
  const short=(v,limit=150)=>String(v||'').length>limit?String(v).slice(0,limit).trimEnd()+'…':String(v||'');
  const extra=[label(t.name,p.name),p.brand||'',label(t.category,categoryName(p.category)),priceLine,colorsLine,selectedLine,sizeLine,other.length?label(t.otherSizes,other.join(', ')):'',stockLine,label('SKU',p.sku),p.materials?label(t.material,p.materials):'',p.care?label(t.care,p.care):'',p.description?label(t.description,p.description):'',p.reference_only?t.reference:''].filter(Boolean).join('\n');
  let answer;
  if(/\b(price|prices|cost|cmim\w*|kushton|prezzo|prezzi|costa)\b/.test(q))answer=priceLine;
  else if(/\b(sizes?|taglie?|masat?|masa)\b/.test(q))answer=[selectedLine,sizeLine].filter(Boolean).join('\n');
  else if(/\b(ngjyra|ngjyrat|colors?|colours?|colori?)\b/.test(q))answer=[colorsLine,selected?t.selected+': '+selected:''].filter(Boolean).join('\n');
  else if(/\b(material\w*|care|kujdes\w*|cura)\b/.test(q))answer=[p.materials?label(t.material,short(p.materials)):'',p.care?label(t.care,short(p.care)):''].filter(Boolean).join('\n')||t.notListed;
  else if(/\b(description|pershkrim\w*|descrizion\w*)\b/.test(q))answer=short(p.description)||t.notListed;
  else if(/\bsku\b/.test(q))answer=label('SKU',p.sku);
  else if(/\b(category|collection|koleksion\w*|collezion\w*)\b/.test(q))answer=label(t.category,categoryName(p.category));
  else if(/\b(details|detajet|dettagli)\b/.test(q))answer=[priceLine,colorsLine,stockLine].join('\n');
  else answer=stockLine;
  if(p.reference_only)answer+='\n'+t.reference;
  return {text:answer,details:extra,product:p};
 }
 const browse=/^(browse all products|all products|all|products|available|available products|what products do you have|show me all products|show me products|shfleto te gjitha produktet|te gjitha produktet|sfoglia tutti i prodotti|tutti i prodotti|prices|cmimet|prezzi)$/.test(q);
 const amount=q.match(/\b(?:under|below|less than|nen|me pak se|sotto|meno di)\s+(\d+)\b/);
 const currency=/\b(?:eur|euro)\b/.test(q)?'EUR':/\b(?:usd|dollar)\b/.test(q)?'USD':'ALL';
 const queryWords=q.replace(/\b(?:under|below|less than|nen|me pak se|sotto|meno di)\s+\d+\b/g,'').split(' ').filter(w=>w&&!['show','find','search','me','please','the','a','an','of','for','about','what','which','how','much','is','are','do','you','have','can','i','see','tell','your','products','product','price','prices','brand','brands','category','collection','with','in','available','stock','all','eur','euro','usd','dollar','kerko','gjej','me','trego','produktet','nga','ne','cmimet','mostra','cerca','prodotti','di','con','prezzi'].includes(w));
 const alias={bras:'bra',sutjena:'bra',reggiseni:'bra',sutjene:'bra',briefs:'brief',mbathje:'brief',slip:'slip',lingerie:'lingerie',brendshme:'lingerie',black:'black',zeze:'black',nero:'black'};
 const matches=browse||amount||queryWords.length?rows.filter(r=>{
  if(amount&&(!(Number(r.price)<Number(amount[1]))||String(r.price??'').trim()===''||String(r.currency||'ALL').toUpperCase()!==currency))return false;
  if(/\bavailable\b/.test(q)&&stock(r)!=='available')return false;
  const cat=cats.find(c=>c.id===r.category),parent=cat&&cats.find(c=>c.id===cat.parent);
  const hay=norm([r.name,r.brand,r.sku,r.category,cat?.name,parent?.name,r.product_type,r.colors,r.sizes].join(' '));
  return browse||queryWords.every(w=>hay.includes(alias[w]||w));
 }):[];
 return matches.length?{text:t.results+' · '+matches.length,products:matches}:{text:queryWords.length?t.none:t.unable,contact:true};
}
const api={query,publicRows,stock,sizesFor,copy};
if(typeof module==='object'&&module.exports)module.exports=api;
if(typeof document==='undefined')return;
const $=id=>document.getElementById(id),panel=$('glamAiPanel'),launch=$('glamAiLaunch'),close=$('glamAiClose'),messages=$('glamAiMessages'),input=$('glamAiInput'),form=$('glamAiForm'),quick=$('glamAiQuick');
if(!panel||!launch||!close||!messages||!input||!form||!quick)return;
let context={},busy=false,generation=0,lastLang='',menuExpanded=false;
const lang=()=>langOf(document.documentElement.lang),t=()=>copy[lang()];
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const btn=(label,fn)=>{const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b};
const contextBar=el('div',undefined,'glam-assistant-context');contextBar.hidden=true;messages.before(contextBar);
const latest=el('div',undefined,'glam-assistant-question');latest.hidden=true;latest.setAttribute('aria-live','polite');messages.before(latest);
function contextView(p){contextBar.replaceChildren();contextBar.hidden=!p;if(p){contextBar.append(el('span',t().context+': '+p.name+(context.color?' · '+context.color:'')+(context.size?' · '+context.size:'')));contextBar.append(btn(t().clear,()=>{context={};menuExpanded=false;contextView(null);prompts()}))}}
const questions={en:{prices:'What is the price?',sizes:'What sizes are available?',colors:'What colours are available?',similar:'Show similar products',material:'Material & care',collection:'Collections',brands:'Brands',browse:'Browse all products',visit:'Visit us'},sq:{prices:'Sa kushton?',sizes:'Cilat masa janë të disponueshme?',colors:'Cilat ngjyra janë të disponueshme?',similar:'Produkte të ngjashme',material:'Materiali dhe kujdesi',collection:'Koleksionet',brands:'Markat',browse:'Shfleto të gjitha produktet',visit:'Na vizitoni'},it:{prices:'Qual è il prezzo?',sizes:'Quali taglie sono disponibili?',colors:'Quali colori sono disponibili?',similar:'Prodotti simili',material:'Materiale e cura',collection:'Collezioni',brands:'Marchi',browse:'Sfoglia tutti i prodotti',visit:'Vieni a trovarci'}};
const overviewQuestion={en:'Product details',sq:'Detajet e produktit',it:'Dettagli prodotto'};
function prompts(){quick.hidden=false;quick.replaceChildren();const product=Boolean(context.productId);const keys=product?['prices','sizes','colors','similar','material','overview']:['collection','brands','browse','prices','visit'];for(const k of (menuExpanded?keys:keys.slice(0,3))){const q=k==='overview'?overviewQuestion[lang()]:product?questions[lang()][k]:k==='prices'?t().prices:questions[lang()][k];const b=btn(k==='overview'?t().overview:!product&&k==='prices'?t().priceMenu:t()[k],()=>send(q));b.setAttribute('aria-label',q);b.title=q;quick.append(b)}const toggle=btn(menuExpanded?t().lessQuestions:t().moreQuestions,()=>{menuExpanded=!menuExpanded;prompts()});toggle.className='glam-assistant-disclosure glam-assistant-menu-toggle';toggle.setAttribute('aria-expanded',String(menuExpanded));quick.append(toggle)}

function translate(){const l=lang();if(l===lastLang)return;lastLang=l;const welcome=$('glamAiWelcome');if(welcome)welcome.textContent=t().welcome;input.placeholder=t().placeholder;prompts()}
function open(){translate();panel.hidden=false;launch.setAttribute('aria-expanded','true');input.focus()}
function hide(){panel.hidden=true;launch.setAttribute('aria-expanded','false');launch.focus()}
launch.addEventListener('click',()=>panel.hidden?open():hide());close.addEventListener('click',hide);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();hide()}});
new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
function line(kind,text){const n=el('div',text,'glam-ai-bubble '+(kind==='user'?'user':'bot'));messages.append(n);messages.scrollTop=messages.scrollHeight;return n}
function link(text,url){const a=el('a',text);a.href=url;return a}
function productHref(p){return '/collections/?category='+encodeURIComponent(p.category||'glam')+'&product='+encodeURIComponent(p.id)}
function productPhoto(p,color=''){
 const urls=v=>(Array.isArray(v)?v:[v]).filter(x=>typeof x==='string'&&x.trim());
 const same=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
 const preferred=color?[...Object.entries(p.color_gallery||{}),...Object.entries(p.color_images||{})].filter(([k])=>same(k,color)).flatMap(([,v])=>urls(v)):[];
 const base=[...urls(p.images),...urls(p.image_url),...Object.values(p.color_gallery||{}).flatMap(urls),...Object.values(p.color_images||{}).flatMap(urls)];
 for(const candidate of [...new Set([...preferred,...base])])try{
  const u=new URL(candidate,location.origin);
  if(u.origin===location.origin&&/^\/(images\/catalog\/|api\/product-image\/|collections\/assets\/)/.test(u.pathname))return {src:u.pathname+u.search,matched:preferred.includes(candidate)};
 }catch{}
 return {src:'',matched:false};
}
function productCard(p,color='',compact=false){
 const a=link('',productHref(p));a.className='glam-assistant-product'+(compact?' glam-assistant-answer-product':'');
 const photo=productPhoto(p,color);
 if(photo.src){const img=el('img');img.src=photo.src;img.alt='';img.loading='lazy';img.addEventListener('error',()=>img.remove());a.append(img)}
 const info=el('div');info.append(el('small',p.brand||'GLAM'),el('strong',p.name||t().name));
 if(compact){
  if(photo.matched)info.append(el('span',color));
  info.append(el('span',t().view+' ↗','glam-assistant-product-view'));
 }else info.append(el('span',price(p,t())+' · '+t()[stock(p)]));
 a.append(info);return a;
}
function disclosure(label,action){const b=btn(label,action);b.className='glam-assistant-disclosure';return b}
function extraDetails(result){
 const displayed=new Set(result.text.split('\n'));
 // Keep the expanded information distinct from the concise reply and product identity card.
 const rows=result.details.split('\n').filter(s=>s&&!displayed.has(s)&&s!==t().name+': '+result.product.name&&s!==result.product.brand);
 const details=el('div',undefined,'glam-assistant-extra');details.hidden=true;
 for(const row of rows){const n=el('div',undefined,'glam-assistant-extra-row'),i=row.indexOf(': ');if(i>0)n.append(el('strong',row.slice(0,i)),el('span',row.slice(i+2)));else n.append(el('span',row));details.append(n)}
 return details;
}
function showChoices(parent,items,make){const list=el('div',undefined,'glam-assistant-links');parent.append(list);let n=0;const more=disclosure(t().more,append);function append(){for(const item of items.slice(n,n+6))list.append(make(item));n+=6;more.hidden=n>=items.length}append();parent.append(more)}
function showProducts(parent,products){const list=el('div',undefined,'glam-assistant-results');parent.append(list);let n=0;const more=disclosure(t().more,append);
 function append(){const next=products.slice(n,n+3);for(const p of next)list.append(productCard(p));n+=next.length;more.hidden=n>=products.length}
 append();parent.append(more);
}
async function send(question){question=String(question||'').trim().slice(0,700);if(!question||busy)return;busy=true;const g=generation;latest.textContent=t().question+': '+question;latest.hidden=false;line('user',question);input.value='';const pending=line('bot','…');try{const data=await window.glamCatalog.load();if(g!==generation){pending.remove();return}const result=query(data,question,context,lang());pending.textContent=result.text;
 if(result.product)pending.append(productCard(result.product,context.color,true))
 if(result.details){const details=extraDetails(result);if(details.children.length){const more=disclosure(t().more,()=>{details.hidden=!details.hidden;more.textContent=details.hidden?t().more:t().less;more.setAttribute('aria-expanded',String(!details.hidden))});more.setAttribute('aria-expanded','false');pending.append(more,details)}}
 if(result.categories)showChoices(pending,result.categories,c=>link(c.name+' · '+c.count,'/collections/?category='+encodeURIComponent(c.id)));
 if(result.brands)showChoices(pending,result.brands,brand=>btn(brand,()=>send(brand)));
 if(result.products?.length)showProducts(pending,result.products);
 if(result.contact){const a=link('WhatsApp ↗','https://wa.me/355694009617');a.target='_blank';a.rel='noopener noreferrer';pending.append(a)}
 }catch{pending.textContent=t().unavailable}finally{busy=false;if(typeof pending.getBoundingClientRect==='function')messages.scrollTop+=pending.getBoundingClientRect().top-messages.getBoundingClientRect().top;prompts()}}
form.addEventListener('submit',e=>{e.preventDefault();send(input.value)});
window.glamConciergeOpen=async c=>{generation++;menuExpanded=false;latest.hidden=true;latest.textContent='';context={productId:String(c?.productId||''),color:String(c?.color||''),size:String(c?.size||'')};contextView(null);messages.replaceChildren();line('bot',t().welcome);open();prompts();const g=generation;try{const data=await window.glamCatalog.load();if(g===generation)contextView(publicRows(data).find(p=>p.id===context.productId))}catch{contextView(null)}};
translate();
})();
