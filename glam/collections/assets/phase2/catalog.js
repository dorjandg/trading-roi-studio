(() => {
  'use strict';

  const assetRoot = '/collections/assets/phase2/';
  const editorial = {
    lingerie: {
      labels: ['Lingerie', 'Të brendshme', 'Lingerie'],
      types: ['bra', 'brief', 'slip'],
      children: {
        bras: [['Bras', 'Sutjena', 'Reggiseni'], ['bra']],
        'briefs-sets': [['Briefs & Sets', 'Mbathje dhe komplete', 'Slip e completi'], ['brief', 'slip']],
        'fine-lingerie': [['Fine Lingerie', 'Të brendshme fine', 'Lingerie raffinata'], ['fine lingerie']]
      }
    },
    bodywear: {
      labels: ['Bodywear', 'Veshje trupi', 'Abbigliamento intimo'],
      types: ['body', 'bodysuit', 'cardigan', 'dress', 'esentials', 'everyday', 'leggings', 'long sleeves', 'loungewear', 'nightgown', 'pants', 'pyjama', 'ready to wear', 'robe kimonos', 'robes kimonos', 'seamless', 'skirt', 'sock', 'socks', 'sweater', 'tights', 'top'],
      children: {
        bodysuits: [['Bodysuits', 'Body', 'Body'], ['body', 'bodysuit']],
        underwear: [['Underwear', 'Veshje të brendshme', 'Intimo'], ['sock', 'socks', 'tights', 'seamless']],
        loungewear: [['Loungewear', 'Veshje për shtëpi', 'Abbigliamento da casa'], ['loungewear', 'nightgown', 'pyjama', 'robe kimonos', 'robes kimonos']]
      }
    },
    home: {
      labels: ['Home', 'Shtëpi', 'Casa'],
      types: ['bath spa', 'bed linen', 'bedspread', 'board games', 'cushions', 'home accessories', 'throw', 'tray', 'vase'],
      children: {
        'home-textiles': [['Home Textiles', 'Tekstile shtëpie', 'Tessili per la casa'], ['bed linen', 'bedspread', 'cushions', 'throw']],
        'home-accessories': [['Home Accessories', 'Aksesorë shtëpie', 'Accessori per la casa'], ['bath spa', 'board games', 'home accessories', 'tray', 'vase']]
      }
    },
    scents: {
      labels: ['Scents', 'Aroma', 'Fragranze'],
      types: ['fragrance', 'home fragrance', 'perfume', 'scent', 'scented candle', 'diffuser'],
      children: {
        fragrance: [['Fragrance', 'Parfume', 'Profumi'], ['fragrance', 'perfume', 'scent']],
        'home-fragrance': [['Home Fragrance', 'Aroma për shtëpi', 'Fragranze per la casa'], ['home fragrance', 'scented candle', 'diffuser']]
      }
    },
    accessories: {
      labels: ['Accessories', 'Aksesorë', 'Accessori'],
      types: ['hair accessories', 'hair acessories', 'scarf', 'scarves', 'beauty case', 'footwear'],
      children: {
        'hair-accessories': [['Hair Accessories', 'Aksesorë flokësh', 'Accessori per capelli'], ['hair accessories', 'hair acessories']],
        scarves: [['Scarves', 'Shalle', 'Sciarpe'], ['scarf', 'scarves']],
        'beauty-cases': [['Beauty Cases', 'Çanta kozmetike', 'Beauty case'], ['beauty case']],
        footwear: [['Footwear', 'Këpucë', 'Calzature'], ['footwear']]
      }
    },
    solutions: {
      labels: ['Solutions', 'Zgjidhje', 'Soluzioni'],
      types: ['shapewear', 'shpewear', 'solutions', 'breast tape', 'backless bra'],
      children: {
        shapewear: [['Shapewear', 'Veshje modeluese', 'Intimo modellante'], ['shapewear', 'shpewear']],
        'breast-tape': [['Breast Tape', 'Shirit për gjoks', 'Nastro per il seno'], ['breast tape']],
        'backless-bras': [['Backless Bras', 'Sutjena me shpinë të zbuluar', 'Reggiseni senza schiena'], ['backless bra']]
      }
    }
  };

  const text = {
    coming: ['Coming Soon', 'Së shpejti', 'In arrivo'],
    sold: ['Out of Stock', 'Pa stok', 'Esaurito'],
    unavailable: ['Collections are temporarily unavailable. Please try again.', 'Koleksionet përkohësisht nuk janë të disponueshme. Ju lutemi provoni përsëri.', 'Le collezioni sono temporaneamente indisponibili. Riprova.'],
    loading: ['Loading collections…', 'Po ngarkohen koleksionet…', 'Caricamento delle collezioni…'],
    discover: ['Discover ↗', 'Zbulo ↗', 'Scopri ↗'],
    title: ['Our collections.', 'Koleksionet tona.', 'Le nostre collezioni.'],
    overviewLabel: ['GLAM · The curated edit', 'GLAM · Përzgjedhja jonë', 'GLAM · La nostra selezione'],
    lead: ['Explore the worlds of GLAM. Each collection has its own character, selected with care and discretion.', 'Zbuloni botët e GLAM. Çdo koleksion ka karakterin e vet dhe është zgjedhur me kujdes.', 'Esplora i mondi di GLAM. Ogni collezione ha un carattere unico ed è selezionata con cura.'],
    home: ['← Home', '← Kryefaqja', '← Home'],
    allCollections: ['← All collections', '← Të gjitha koleksionet', '← Tutte le collezioni'],
    enquire: ['Enquire ↗', 'Na pyet ↗', 'Chiedi informazioni ↗'],
    edit: ['Explore the edit', 'Zbulo përzgjedhjen', 'Esplora la selezione'],
    all: ['All', 'Të gjitha', 'Tutti'],
    brands: ['All brands', 'Të gjitha markat', 'Tutti i marchi'],
    loadingProducts: ['Loading products…', 'Po ngarkohen produktet…', 'Caricamento dei prodotti…'],
    noProducts: ['No products currently listed in this collection.', 'Ky koleksion nuk ka ende produkte të listuara.', 'In questa collezione non sono ancora presenti prodotti.'],
    noMatches: ['No matching products. Try a different search or filter.', 'Nuk u gjet asnjë produkt. Provoni një kërkim ose filtër tjetër.', 'Nessun prodotto corrisponde. Prova un’altra ricerca o un altro filtro.'],
    piece: ['piece', 'produkt', 'articolo'],
    pieces: ['pieces', 'produkte', 'articoli'],
    search: ['Search products', 'Kërko produkte', 'Cerca prodotti'],
    reset: ['Reset filters', 'Rivendos filtrat', 'Azzera filtri'],
    language: ["Language", "Gjuha", "Lingua"],
    details: ["View details for", "Shiko hollësitë për", "Vedi i dettagli di"],
    unavailablePhoto: ["Photo unavailable", "Fotoja nuk është e disponueshme", "Foto non disponibile"],
    productColors: ["Product colors", "Ngjyrat e produktit", "Colori del prodotto"],
    preview: ["Preview", "Parapamje", "Anteprima"],
    reference: ["Manufacturer reference", "Referencë e prodhuesit", "Riferimento del produttore"],
    product: ["Product", "Produkt", "Prodotto"],
    manufacturer: ["Manufacturer details", "Hollësitë e prodhuesit", "Dettagli del produttore"],
    productInfo: ["Product information", "Informacion mbi produktin", "Informazioni sul prodotto"],
    closeInfo: ["Close product information", "Mbyll informacionin mbi produktin", "Chiudi le informazioni sul prodotto"],
    photos: ["Product photos", "Fotot e produktit", "Foto del prodotto"],
    browsePhotos: ["Product image. Swipe or use left and right arrow keys to browse photos.", "Foto e produktit. Rrëshqitni ose përdorni shigjetat majtas dhe djathtas për të shfletuar fotot.", "Immagine del prodotto. Scorri o usa le frecce sinistra e destra per sfogliare le foto."],
    viewPhoto: ["View photo", "Shiko foton", "Vedi foto"],
    description: ["Description", "Përshkrimi", "Descrizione"],
    available: ["Available", "I disponueshëm", "Disponibile"],
    selected: ["Selected", "Zgjedhur", "Selezionato"],
    selectSize: ["Select an available size", "Zgjidhni një masë të disponueshme", "Seleziona una taglia disponibile"],
    soldColor: ["Out of stock in this color", "Kjo ngjyrë nuk është në gjendje", "Questo colore è esaurito"],
    sizeLegend: ["Slashed sizes are out of stock", "Masat e shënuara me vijë nuk janë në gjendje", "Le taglie barrate sono esaurite"],
    color: ["Color", "Ngjyra", "Colore"],
    size: ["Size / availability", "Masa / disponueshmëria", "Taglia e disponibilità"],
    oneSize: ["One size", "Masë universale", "Taglia unica"],
    collection: ["Collection", "Koleksioni", "Collezione"],
    availability: ["Availability", "Disponueshmëria", "Disponibilità"],
    materials: ["Material & Care", "Materiali dhe kujdesi", "Materiali e cura"],
    care: ["Care instructions", "Udhëzime për kujdesin", "Istruzioni per la cura"],
    referenceOnly: ["Manufacturer reference only. Availability at GLAM has not been confirmed.", "Vetëm referencë e prodhuesit. Disponueshmëria në GLAM nuk është konfirmuar.", "Solo riferimento del produttore. La disponibilità presso GLAM non è confermata."],
    askProduct: ["Ask GLAM about this product ↗", "Pyet GLAM për këtë produkt ↗", "Chiedi a GLAM di questo prodotto ↗"],
    filterBrand: ["Filter products by brand", "Filtro produktet sipas markës", "Filtra i prodotti per marchio"]
  };

  const languageIndex = lang => ({ en: 0, sq: 1, it: 2 })[lang] ?? 0;
  const lang = () => document.documentElement.lang;
  const localize = values => values[languageIndex(lang())];
  const label = (key, fallback) => {
    const [root, child] = key.split('/');
    const names = child ? editorial[root]?.children[child]?.[0] : editorial[root]?.labels;
    return names ? localize(names) : fallback;
  };
  const t = key => localize(text[key]);
  const cover = id => editorial[id.split('/')[0]] ? assetRoot + id.split('/')[0] + '.webp' : '';
  const normalize = value => String(value || '').trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  function isSoldOut(product) {
    if (product.catalog_status === 'sold_out' || product.availability === 'out_of_stock') return true;
    const values = list => [...new Set(String(list || '').split(',').map(value => value.trim()).filter(Boolean))];
    const colors = values(product.colors);
    const sizes = values(product.sizes);
    if (!colors.length && !sizes.length) return false;
    return (colors.length ? colors : ['']).every(color =>
      (sizes.length ? sizes : ['One size']).every(size =>
        product.variant_stock?.[JSON.stringify([color, size])] === 'out_of_stock'));
  }

  function matches(product, id, directory) {
    const category = String(product.category || '');
    const parent = directory.get(category)?.parent;
    const [root, child] = id.split('/');
    const group = editorial[root];
    if (!group) {
      if (directory.get(id)?.parent || child) return category === id;
      const direct = parent || category.split('/')[0];
      return direct === id || (id === 'glam' && !directory.has(direct) && !editorial[direct]);
    }
    if (category === id || parent === id) return true;
    const explicitRoot = parent || category.split('/')[0];
    if (editorial[explicitRoot] && explicitRoot !== root) return false;
    const type = normalize(product.product_type);
    if (child) return group.children[child]?.[1].includes(type) ?? false;
    return explicitRoot === root || group.types.includes(type);
  }

  function classify(products, id, directory) {
    const rows = products.filter(product => matches(product, id, directory));
    if (!rows.length) return 'empty';
    return rows.every(isSoldOut) ? 'sold' : 'available';
  }

  function order(entries, products, directory) {
    const rank = { available: 0, sold: 1, empty: 2 };
    return entries.map(entry => ({ ...entry, state: classify(products, entry.id, directory) }))
      .sort((a, b) => rank[a.state] - rank[b.state]);
  }

  let request;
  function load() {
    request ||= fetch('/api/catalog', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error('Catalog unavailable');
      const data = await response.json();
      // Only the dedicated preview build opts in. Never contact an editor from production.
      const status=document.querySelector('[data-r20-preview]');
      if(status&&(/^(?:[a-f0-9]{8}|glam-email-r20-isolated)\.glam-studio-preview\.pages\.dev$/.test(location.hostname)||location.hostname==='127.0.0.1')){
        try{
          const r=await fetch('https://glam-r20-edit.dorjan-gjoni-dg.workers.dev/selection',{
            credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4500)
          });
          if(!r.ok)throw Error();
          const {revision,featured,priorities}=await r.json();
          if(!Number.isSafeInteger(revision)||!Array.isArray(featured)||featured.length!==8||
             !Array.isArray(priorities)||priorities.length>8||
             ![featured,priorities].every(list=>new Set(list.map(i=>i.id)).size===list.length&&list.every(i=>data.products.some(p=>p.id===i.id))))throw Error();
          Object.assign(data,{featured,priorities});
          status.textContent=revision?'Staff selection · '+revision:'Sample selection · 0';
        }catch{status.textContent='Offline · sample selection'}
      }
      if (!Array.isArray(data.products) || !Array.isArray(data.categories) ||
          data.products.some(p => !p || typeof p.id !== 'string' || typeof p.catalog_status !== 'string') ||
          data.categories.some(c => !c || typeof c.id !== 'string' || typeof c.name !== 'string')) {
        throw new Error('Invalid catalog response');
      }
      const clean=v=>String(v||'').trim().replace(/hair acessories/ig,'Hair Accessories').replace(/home acessories/ig,'Home Accessories').replace(/shpewear/ig,'Shapewear');
      const products=data.products.filter(p=>['published','sold_out'].includes(p.catalog_status)&&p.visible!==false&&p.visible!==0&&!p.coming_soon)
        .map(p=>({...p,brand:clean(p.brand),product_type:clean(p.product_type)}));
      return {...data,products,categories:data.categories.map(c=>({...c,name:clean(c.name)}))};
    });
    return request;
  }

  function comingSoon(grid) {
    const details = document.createElement('details');
    details.className = 'glam-coming-soon';
    const summary = document.createElement('summary');
    summary.textContent = t('coming');
    const inner = document.createElement('div');
    inner.className = grid.className;
    details.append(summary, inner);
    return { details, inner };
  }

  function message(root, key) {
    const p = document.createElement('p');
    p.dataset.catalogText = key;
    p.setAttribute('role', 'status');
    p.textContent = t(key);
    root.replaceChildren(p);
  }

  function money(p,color='',size=''){
    const raw=p.variant_prices?.[JSON.stringify([color,size])]??p.color_prices?.[color]??p.price;
    if(raw==null||raw==='')return '';
    const n=Number(raw);
    return (Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):String(raw))+' '+(p.currency||'ALL');
  }
  window.glamCatalog = { money, editorial, label, t, cover, matches, order, isSoldOut, load, comingSoon, message };
})();
