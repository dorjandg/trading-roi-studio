'use strict';
const $=s=>document.querySelector(s),el=t=>document.createElement(t);
let data,mode='featured',dirty=false,busy=false,stale=false;
const t=(en,sq,it)=>({sq,it}[$('#lang').value]||en);
const say=v=>$('[role=status]').textContent=v;
function change(){dirty=true;say(t('Unsaved','Pa ruajtur','Non salvato'));draw()}
function button(label,title,action,disabled=false){
 const b=el('button');b.textContent=label;b.title=title;b.setAttribute('aria-label',title);b.disabled=disabled;b.onclick=action;return b;
}
function row(p,i){
 const a=el('article'),img=new Image(),name=el('span'),list=data[mode],item=list[i];
 img.src=p.photo;img.alt='';img.loading='lazy';name.textContent=[p.brand,p.name,p.sku].filter(Boolean).join(' · ');a.append(img,name);
 if(i<0){
  a.append(button('+',t('Add','Shto','Aggiungi')+' '+p.name,()=>{list.push({id:p.id});change()},list.length>=8));
 }else{
  const select=el('select');select.setAttribute('aria-label',t('Colour','Ngjyra','Colore')+' '+p.name);
  select.append(new Option(t('Model','Modeli','Modello'),''),...p.colors.map(c=>new Option(c,c)));
  select.value=item.color||'';
  select.onchange=()=>{if(select.value)item.color=select.value;else delete item.color;change()};
  const move=j=>{[list[i],list[j]]=[list[j],item];change()};
  a.append(select,button('↑',t('Up','Lart','Su'),()=>move(i-1),i===0),button('↓',t('Down','Poshtë','Giù'),()=>move(i+1),i===list.length-1),button('×',t('Remove','Hiq','Rimuovi'),()=>{list.splice(i,1);change()}));
 }
 return a;
}
function results(){
 const q=$('#search').value.toLowerCase().trim();
 $('#results').replaceChildren(...data.items.filter(p=>![...data[mode]].some(x=>x.id===p.id)&&[p.brand,p.name,p.sku,...p.colors].join(' ').toLowerCase().includes(q)).map(p=>row(p,-1)));
}
function draw(){
 if(!data)return;
 document.documentElement.lang=$('#lang').value;
 $('h1').textContent=t('Product selection','Përzgjedhja e produkteve','Selezione prodotti');
 $('#intro').textContent=t('Choose exactly 8 for the homepage and up to 8 for the catalogue. Changes apply only to this preview.','Zgjidhni 8 për faqen kryesore dhe deri në 8 për katalogun. Vetëm për pamjen paraprake.','Scegli 8 prodotti per la home e fino a 8 per il catalogo. Solo per questa anteprima.');
 for(const k of ['featured','priorities']){
  const b=$('#'+k);b.textContent=(k==='featured'?t('Homepage','Kryefaqja','Home'):t('Catalogue priority','Prioriteti në katalog','Priorità catalogo'))+' '+data[k].length+'/8';
  b.setAttribute('aria-pressed',String(mode===k));b.onclick=()=>{mode=k;$('#search').value='';draw()};
 }
 $('#chosen').replaceChildren(...data[mode].map((v,i)=>row(data.items.find(p=>p.id===v.id),i)));
 $('#search').placeholder=t('Search by name, SKU, brand or colour','Kërko sipas emrit, SKU, markës ose ngjyrës','Cerca nome, SKU, marchio o colore');
 $('#search').setAttribute('aria-label',$('#search').placeholder);
 $('#save').textContent=t('Save preview','Ruaj pamjen','Salva anteprima');
 $('#reload').textContent=t('Reload','Ringarko','Ricarica');
 $('#save').disabled=busy||stale||!dirty||data.featured.length!==8||data.priorities.length>8;
 results();
}
$('#lang').onchange=draw;$('#search').oninput=results;
$('#reload').onclick=()=>{if(!dirty||confirm(t('Discard unsaved changes?','Të anulohen ndryshimet?','Annullare le modifiche?')))location.reload()};
$('#save').onclick=async()=>{
 if(busy||stale||!dirty)return;
 busy=true;document.querySelectorAll('main> :not(footer)').forEach(n=>n.inert=true);$('#reload').disabled=true;$('#save').disabled=true;
 const {revision,featured,priorities}=data;
 try{
  const r=await fetch('/staff/edit',{method:'PUT',redirect:'error',headers:{'content-type':'application/json','x-glam-edit':'1'},body:JSON.stringify({revision,featured,priorities})});
  if(r.status===409){stale=true;say(t('Another edit was saved. Reload.','Ka ndryshime të tjera. Ringarko.','Modifiche presenti. Ricarica.'));return}
  if(!r.ok||(await r.json()).revision!==revision+1)throw Error();
  data.revision++;dirty=false;say(t('Preview saved','U ruajt','Anteprima salvata')+' · '+data.revision);
 }catch{stale=true;say(t('Save unconfirmed. Reload to verify.','Ruajtja e pakonfirmuar. Ringarko.','Salvataggio non confermato. Ricarica.'))}
 finally{busy=false;document.querySelectorAll('main> :not(footer)').forEach(n=>n.inert=false);$('#reload').disabled=false;draw()}
};
fetch('/staff/edit',{redirect:'error'}).then(r=>r.json()).then(d=>{data=d;draw();say('R20 · '+data.revision)}).catch(()=>say('Staff access required. Reload to sign in.'));
