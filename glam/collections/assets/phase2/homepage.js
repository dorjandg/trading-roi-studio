(() => {
  'use strict';

  const catalog = window.glamCatalog;
  const grid = document.querySelector('#collections .collection-grid');
  if (!grid) return;
  const cards = [...grid.querySelectorAll('.collection-card')].map(card => ({
    id: card.dataset.filter, card
  }));
  let data;
  let failed = false;
  let open = false;

  function render() {
    if (!data) {
      catalog.message(grid, failed ? 'unavailable' : 'loading');
      return;
    }
    open = grid.querySelector('details')?.open ?? open;
    const coming = catalog.comingSoon(grid);
    coming.details.open = open;
    grid.replaceChildren();
    const directory = new Map(data.categories.map(category => [category.id, category]));
    for (const { id, card, state } of catalog.order(cards, data.products, directory)) {
      card.dataset.stock = state;
      const heading = card.querySelector('h3');
      heading.textContent = catalog.label(id, heading.textContent);
      const status = card.querySelector('small');
      status.hidden = state !== 'sold';
      status.textContent = state === 'sold' ? catalog.t('sold') : '';
      if (state === 'empty') coming.inner.append(card);
      else grid.append(card);
    }
    if (coming.inner.childElementCount) grid.append(coming.details);
  }

  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();
  catalog.load().then(result => {
    data = result;
    render();
  }).catch(() => {
    failed = true;
    render();
  });
})();

(async()=>{
  const c=window.glamCatalog;
  const data=await c.load().catch(()=>null);
  if(!data)return;
  const picks=data.products.filter(p=>!c.isSoldOut(p)&&p.availability==='in_stock'&&(p.image_url||p.images?.[0]))
    .sort((a,b)=>(a.featured_rank??Infinity)-(b.featured_rank??Infinity)).slice(0,8);
  if(!picks.length)return;
  const section=document.createElement('section');
  section.className='r20-featured';
  const title=document.createElement('h2'),list=document.createElement('div'),more=document.createElement('a');
  more.className='r20-more';more.href='/collections/?category=glam';
  function translate(){
    const lang=document.documentElement.lang;
    title.textContent=({it:'Selezione GLAM',sq:'Përzgjedhja GLAM'})[lang]||'The GLAM Edit';
    more.textContent=({it:'Scopri di più',sq:'Shiko më shumë'})[lang]||'See More';
  }
  translate();new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  for(const p of picks){
    const link=document.createElement('a'),img=new Image(),name=document.createElement('span'),price=document.createElement('b');
    link.href=more.href+'&product='+encodeURIComponent(p.id);
    img.loading='lazy';img.alt=p.name;img.src=p.image_url||p.images[0];
    name.textContent=p.name;price.textContent=c.money(p);
    link.append(img,name,price);list.append(link);
  }
  section.append(title,list,more);document.querySelector('#collections').before(section);
})();
