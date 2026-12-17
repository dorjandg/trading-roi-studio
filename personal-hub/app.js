(() => {
  "use strict";
  const library = window.PERSONAL_HUB_DATA;
  if (!library || !Array.isArray(library.categories) || !Array.isArray(library.links)) {
    document.getElementById("mainContent").textContent = "Link library could not be loaded.";
    return;
  }
  const $ = (selector) => document.querySelector(selector);
  const store = {
    get(key, fallback) { try { const raw = localStorage.getItem("personal-hub:"+key); return raw === null ? fallback : JSON.parse(raw); } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem("personal-hub:"+key, JSON.stringify(value)); } catch {} }
  };
  const organizer = window.HubOrganization.model(library);
  let organization = organizer.normalize(store.get("organization-v1",null));
  let categories, links, byId, byCategory;
  let sync=null,syncMessage="Cloud sync checking…";
  let undoOrganization = null, managerQuery = "", managerFilter = "", managerSelected = new Set(), managerMessage = "", pendingDelete = null;
  function refreshOrganization() {
    ({categories,links}=organizer.materialize(organization));
    byId=new Map(links.map(l=>[l.id,l]));byCategory=new Map(categories.map(c=>[c.id,c]));
    if(managerFilter&&!byCategory.has(managerFilter))managerFilter="";
    if(pendingDelete&&!byCategory.has(pendingDelete))pendingDelete=null;
  }
  refreshOrganization();
  const persistedFavorites = store.get("favorites", []);
  const persistedRecents = store.get("recent", []);
  const state = {
    view:"overview", category:null, query:"",
    favorites:new Set((Array.isArray(persistedFavorites)?persistedFavorites:[]).filter(id => byId.has(id))),
    recents:(Array.isArray(persistedRecents)?persistedRecents:[]).filter(id => byId.has(id)).slice(0,12),
    theme:store.get("theme","dark")==="light"?"light":"dark"
  };
  const iconPaths = {
    home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
    grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    star:'<path d="m12 2 3.1 6.4 7 1-5 4.9 1.2 7-6.3-3.3-6.3 3.3 1.2-7-5-4.9 7-1z"/>',
    clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    book:'<path d="M4 4.5C8 3 11 4 12 5v15c-2-1.5-5-2.2-8-1.5zM20 4.5c-4-1.5-7-.5-8 .5v15c2-1.5 5-2.2 8-1.5z"/>',
    chart:'<path d="M3 20h18M5 17l5-6 4 3 5-8"/>',
    play:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m10 8 6 4-6 4z"/>',
    file:'<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h4M9 12h6M9 16h6"/>',
    heart:'<path d="M20 8c0 5-8 11-8 11S4 13 4 8a4 4 0 0 1 8-1 4 4 0 0 1 8 1z"/>',
    layers:'<path d="m12 2 9 5-9 5-9-5zM3 12l9 5 9-5M3 17l9 5 9-5"/>',
    external:'<path d="M14 4h6v6M20 4l-9 9"/><path d="M19 14v5H5V5h6"/>',
    search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon:'<path d="M20.5 14.5A9 9 0 0 1 9.5 3.5a9 9 0 1 0 11 11z"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',
    trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    arrow:'<path d="M5 12h14m-7-7 7 7-7 7"/>'
  };
  function svg(name) { return '<svg viewBox="0 0 24 24" aria-hidden="true">'+(iconPaths[name]||iconPaths.grid)+'</svg>'; }
  function escapeHTML(x) { return String(x==null?"":x).replace(/[&<>"']/g,c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
  function categoryName(id) { return byCategory.get(id)?.name || "Other"; }
  // The original ownership tabs show only designated website collections.
  // General resources remain in their collections until explicitly assigned.
  const overviewDefaults = {
    my:["trading","finance","automation","education"],
    guest:["pizza","glam","jp-realty","gerti","vocal-mastery","pavin"]
  };
  const originalCategories = new Map(library.links.map(l=>[l.id,l.category]));
  const defaultCategoryOrder = organizer.normalize(null).categoryOrder;
  function overviewGroup(link) {
    if(Object.hasOwn(organization.groups,link.id))return organization.groups[link.id];
    const original=originalCategories.get(link.id);
    return overviewDefaults.my.includes(original)?"my":overviewDefaults.guest.includes(original)?"guest":null;
  }
  function categoryCount(id, group=null) { return links.filter(l => l.category===id && (!group || overviewGroup(l)===group)).length; }
  function overviewCategories(group) {
    const visible=categories.filter(c=>categoryCount(c.id,group)>0);
    // Preserve legacy tab order for the default arrangement; honor saved reordering.
    const defaultOrder=[...defaultCategoryOrder,...organization.custom.map(c=>c.id)].filter(id=>byCategory.has(id));
    if(defaultOrder.some((id,i)=>id!==categories[i]?.id))return visible;
    const legacy=overviewDefaults[group];
    return [...visible.filter(c=>legacy.includes(c.id)).sort((a,b)=>legacy.indexOf(a.id)-legacy.indexOf(b.id)),...visible.filter(c=>!legacy.includes(c.id))];
  }
  function safeColor(color) { return /^(blue|purple|green|emerald|red)$/.test(color) ? color : "blue"; }
  function logoMarkup(link, className) {
    const rawLogo = link.logoUrl || link.logo;
    const logoUrl = typeof rawLogo === "string" && /^\/(?!\/)/.test(rawLogo) ? rawLogo : "";
    const mark = logoUrl
      ? '<img src="' + escapeHTML(logoUrl) + '" alt="" loading="lazy" decoding="async">'
      : escapeHTML(link.symbol || link.title[0]);
    return '<span class="' + className + '" aria-hidden="true">' + mark + '</span>';
  }
  function catButton(cat, group=null) {
    return '<button class="collection-card" type="button" data-category="'+escapeHTML(cat.id)+'"'+(group?' data-group="'+group+'"':'')+'>'+
      '<div class="collection-head"><span class="collection-icon">'+svg(cat.icon)+'</span><span class="collection-count">'+categoryCount(cat.id,group)+' links</span></div>'+
      '<div><h3>'+escapeHTML(cat.name)+'</h3><p>'+escapeHTML(cat.description)+'</p></div></button>';
  }
  function card(link, featured=false) {
    const favorite = state.favorites.has(link.id);
    const url = escapeHTML(link.url);
    return '<article class="'+(featured?"featured-card":"link-card")+' accent-'+safeColor(link.accent)+'">'+
      '<a class="card-main-link" href="'+url+'" target="_blank" rel="noopener noreferrer" data-open-id="'+escapeHTML(link.id)+'" aria-label="Open '+escapeHTML(link.title)+' in a new tab"></a>'+
      '<div class="card-header">'+logoMarkup(link,"card-logo")+
      '<div class="card-actions"><button type="button" class="card-action '+(favorite?"favorite":"")+'" data-fav="'+escapeHTML(link.id)+'" aria-label="'+(favorite?"Remove ":"Add ")+escapeHTML(link.title)+(favorite?" from":" to")+' favorites" title="'+(favorite?"Remove favorite":"Add to favorites")+'">'+svg("star")+'</button></div></div>'+
      '<div class="card-title">'+escapeHTML(link.title)+'</div><p class="card-desc">'+escapeHTML(link.description)+'</p>'+
      '<div class="card-foot"><span class="type-pill">'+escapeHTML(link.type||categoryName(link.category))+'</span>'+
      '<span class="card-open">Open website '+svg("external")+'</span></div></article>';
  }
  function empty(title, description) {
    return '<div class="empty-state"><span class="empty-illustration">'+svg("plus")+'</span><h3>'+escapeHTML(title)+'</h3><p>'+escapeHTML(description)+'</p><button class="add-button" data-request type="button">+ Request a link</button></div>';
  }
  function navButton(type,label,icon,count) {
    const active=state.view===type;
    return '<button type="button" class="side-link '+(active?"active":"")+'" data-nav="'+type+'" aria-current="'+(active?"page":"false")+'">'+svg(icon)+'<span>'+escapeHTML(label)+'</span>'+(count==null?"":'<span class="nav-count">'+count+'</span>')+'</button>';
  }
  function renderNav() {
    $("#topNavigation").innerHTML =
      navButton("overview","Overview","home")+
      navButton("personal","My Websites","grid")+
      navButton("guests","Guest Websites","grid")+
      navButton("all","All links","grid",links.length)+
      navButton("manage","Manage websites","layers")+
      navButton("favorites","Favorites","star",state.favorites.size)+
      navButton("recent","Recently opened","clock",state.recents.length);
    $("#categoryNavigation").innerHTML = categories.map(cat => {
      const active=state.view==="category" && state.category===cat.id;
      return '<button type="button" class="side-link '+(active?"active":"")+'" data-category="'+escapeHTML(cat.id)+'" aria-current="'+(active?"page":"false")+'">'+svg(cat.icon)+'<span>'+escapeHTML(cat.name)+'</span><span class="nav-count">'+categoryCount(cat.id)+'</span></button>';
    }).join("");
    $("#collectionCount").textContent=categories.length;
  }
  function scores(link,q) {
    const name=link.title.toLowerCase(), tags=(link.tags||[]).join(" ").toLowerCase();
    const body=[link.description,categoryName(link.category),link.type,link.url].join(" ").toLowerCase();
    if (name===q) return 100;
    if (name.startsWith(q)) return 90;
    if (name.includes(q)) return 80;
    if (tags.includes(q)) return 65;
    if (body.includes(q)) return 35;
    const words=q.split(/\s+/).filter(Boolean);
    return words.length>1 && words.every(w=>(name+" "+tags+" "+body).includes(w)) ? 20 : 0;
  }
  function searchResults(query) {
    const q=query.trim().toLowerCase();
    if (!q) return [...links];
    return links.map(link=>({link,score:scores(link,q)})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.link.title.localeCompare(b.link.title)).map(x=>x.link);
  }
  function renderSuggestions() {
    const q=state.query.trim(), pane=$("#searchSuggestions");
    if(!q || document.activeElement!==$("#globalSearch")){pane.hidden=true;pane.innerHTML="";return;}
    const matched=searchResults(q).slice(0,5);
    const matchedCats=categories.filter(cat=>cat.name.toLowerCase().includes(q.toLowerCase())).slice(0,2);
    let html='<div class="suggest-label">'+(matched.length?"MATCHING LINKS":"NO MATCHING LINKS")+'</div>';
    html+=matched.map(l=>'<button class="suggestion" type="button" data-suggest="'+escapeHTML(l.id)+'">'+logoMarkup(l,"suggestion-icon")+'<span><strong>'+escapeHTML(l.title)+'</strong><small>'+escapeHTML(categoryName(l.category))+'</small></span></button>').join("");
    if(matchedCats.length){
      html+='<div class="suggest-label">COLLECTIONS</div>'+matchedCats.map(c=>'<button class="suggestion" type="button" data-category="'+escapeHTML(c.id)+'"><span class="suggestion-icon">'+svg(c.icon)+'</span><span><strong>'+escapeHTML(c.name)+'</strong><small>Browse this collection</small></span></button>').join("");
    }
    if (!matched.length && !matchedCats.length) html+='<div class="suggest-label">Try trading, study, WHOOP or sheets</div>';
    pane.innerHTML=html;pane.hidden=false;
  }
  function shortcut(link) {
    if (!link) return "";
    return '<a class="shortcut-card accent-'+safeColor(link.accent)+'" href="'+escapeHTML(link.url)+'" target="_blank" rel="noopener noreferrer" data-open-id="'+escapeHTML(link.id)+'" aria-label="Open '+escapeHTML(link.title)+' in a new tab">'+
      logoMarkup(link,"shortcut-logo")+
      '<span class="shortcut-copy"><strong>'+escapeHTML(link.title)+'</strong><small>'+escapeHTML(link.type||categoryName(link.category))+'</small></span>'+
      '<span class="shortcut-arrow" aria-hidden="true">'+svg("external")+'</span></a>';
  }
  function disclosureSection(id, title, subtitle, count, content, actionText="", actionAttr="") {
    const countLabel = count === 1 ? "1 link" : count + " " + (id === "collections" ? "collections" : "links");
    return '<details class="section section-disclosure" data-section="'+escapeHTML(id)+'">'+
      '<summary class="disclosure-summary">'+
      '<span class="disclosure-label"><span class="disclosure-title">'+escapeHTML(title)+'</span>'+
      '<span class="disclosure-subtitle">'+escapeHTML(subtitle)+'</span></span>'+
      '<span class="disclosure-count">'+escapeHTML(countLabel)+'</span>'+
      '<span class="disclosure-chevron" aria-hidden="true">'+svg("arrow")+'</span></summary>'+
      '<div class="disclosure-content">'+
      (actionText && actionAttr ? '<div class="disclosure-actions"><button type="button" class="section-action" '+actionAttr+'>'+escapeHTML(actionText)+' →</button></div>' : '')+
      content+'</div></details>';
  }
  function renderOverview() {
    
    const workIds=["colab-jj-transcription","github-trading-studio","github-jj-knowledge","github-personal-hub","github-mt5-controller","cloudflare-dashboard","google-drive","google-apps-script"];
    const jjIds=["jj-dashboard","discord","whop","zoom","skool","circle"];
    const quickIds=["tradingview","gemini-notebook","google-sheets","whoop","youtube","ftmo"];
    const work=workIds.map(id=>byId.get(id)).filter(Boolean);
    const jj=jjIds.map(id=>byId.get(id)).filter(Boolean);
    const quick=quickIds.map(id=>byId.get(id)).filter(Boolean);
    const recents=state.recents.map(id=>byId.get(id)).filter(Boolean).slice(0,3);
    return '<section class="hero"><div><div class="eyebrow">WELCOME TO YOUR WORKSPACE</div><h1 class="hero-title">Everything in <span>one place.</span></h1>'+
      '<p class="hero-subtitle">Your websites, study material, dashboards and everyday resources — organized, searchable and always easy to reach.</p></div>'+
      '<div class="hero-stats"><div class="stat"><b>'+links.length+'</b><small>Saved links</small></div><div class="stat"><b>'+categories.length+'</b><small>Collections</small></div><div class="stat"><b>'+state.favorites.size+'</b><small>Favorites</small></div></div></section>'+
      '<div class="disclosure-toolbar"><span>Collections are collapsed by default</span><div><button type="button" class="toggle-sections" data-sections="expand">Expand all</button><button type="button" class="toggle-sections" data-sections="collapse">Collapse all</button></div></div>'+
      '<section class="section"><div class="website-tabs" role="group" aria-label="Website ownership"><button type="button" class="filter-chip '+(state.guest?'':'active')+'" aria-pressed="'+!state.guest+'" data-nav="personal">My Websites</button><button type="button" class="filter-chip '+(state.guest?'active':'')+'" aria-pressed="'+!!state.guest+'" data-nav="guests">Guest Websites</button></div>'+
      '<div class="website-category-row">'+overviewCategories(state.guest?"guest":"my").map(c=>catButton(c,state.guest?"guest":"my")).join("")+'</div></section>'+
      disclosureSection("work","Work & Development","Colab, GitHub projects, Cloudflare and Google tools",work.length,
        '<div class="shortcut-grid">'+work.map(shortcut).join("")+'</div>',
        "All work tools",byCategory.has("worktools")?'data-category="worktools"':'data-nav="all"')+
      disclosureSection("study","Study & Communities","Learning platforms, dashboards, memberships and calls",jj.length,
        '<div class="shortcut-grid">'+jj.map(shortcut).join("")+'</div>',
        "All communities",byCategory.has("community")?'data-category="community"':'data-nav="all"')+
      disclosureSection("collections","Browse collections","Everything has a place",categories.length,
        '<div class="collection-grid">'+categories.map(c=>catButton(c)).join("")+'</div>')+
      (recents.length?disclosureSection("recent","Recently opened","Your recently visited links",recents.length,
        '<div class="shortcut-grid">'+recents.map(shortcut).join("")+'</div>',
        "See all",'data-nav="recent"'):"")+
      disclosureSection("quick","Quick access","Other useful places you regularly use",quick.length,
        '<div class="shortcut-grid">'+quick.map(shortcut).join("")+'</div>',
        "All links",'data-nav="all"')+
      '<div class="notice-card"><span class="notice-symbol">✦</span><div><b>Your library can grow without limits</b><span>Add a website, Google Sheet, YouTube video or category whenever you need it.</span></div><button type="button" data-request>Add a link →</button></div>';
  }
  function renderListing(title,subtitle,items,emptyHeading,emptyText,showFilters=false) {
    return '<div class="section-top"><div><div class="eyebrow">YOUR LIBRARY</div><h1>'+escapeHTML(title)+'</h1><p>'+escapeHTML(subtitle)+'</p></div>'+
      '<div class="section-top-right"><span class="count-pill">'+items.length+' '+(items.length===1?"link":"links")+'</span><button class="add-button" type="button" data-request>+ Add</button></div></div>'+
      (showFilters?'<div class="filter-row"><button type="button" class="filter-chip active" data-nav="all">All</button>'+categories.map(cat=>'<button type="button" class="filter-chip" data-category="'+escapeHTML(cat.id)+'">'+escapeHTML(cat.name)+'</button>').join("")+'</div>':"")+
      (items.length?'<div class="link-grid">'+items.map(l=>card(l)).join("")+'</div>':empty(emptyHeading,emptyText));
  }
  function categoryOptions(selected) {
    return categories.map(c=>'<option value="'+escapeHTML(c.id)+'"'+(c.id===selected?' selected':'')+'>'+escapeHTML(c.name)+'</option>').join("");
  }
  function groupOptions(selected) {
    return (selected===null?'<option value="" selected disabled>General collection</option>':"")+'<option value="my"'+(selected==="my"?" selected":"")+'>My Websites</option><option value="guest"'+(selected==="guest"?" selected":"")+'>Guest Websites</option>';
  }
  function managerItems() {
    const q=managerQuery.trim().toLowerCase();
    return links.filter(l=>(!managerFilter||l.category===managerFilter)&&(!q||[l.title,l.url,categoryName(l.category)].join(" ").toLowerCase().includes(q)));
  }
  function orgButton(action,label,id="",disabled=false,aria=label) {
    return '<button type="button" data-org-action="'+action+'" data-id="'+escapeHTML(id)+'" aria-label="'+escapeHTML(aria)+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
  }
  function renderManagerRows() {
    return managerItems().map(l=>{
      const group=links.filter(x=>x.category===l.category), i=group.findIndex(x=>x.id===l.id);
      return '<div class="org-row"><div class="org-website"><span class="org-mobile-label">Website</span><div class="org-name"><input type="checkbox" data-org-select="'+escapeHTML(l.id)+'" aria-label="Select '+escapeHTML(l.title)+'"'+(managerSelected.has(l.id)?' checked':'')+'>'+logoMarkup(l,"suggestion-icon")+'<strong>'+escapeHTML(l.title)+'</strong></div></div><div class="org-controls"><label class="org-field"><span class="org-mobile-label">Category</span><select data-org-move="'+escapeHTML(l.id)+'" aria-label="Category for '+escapeHTML(l.title)+'">'+categoryOptions(l.category)+'</select></label><label class="org-field"><span class="org-mobile-label">Ownership</span><select data-org-group="'+escapeHTML(l.id)+'" aria-label="Group for '+escapeHTML(l.title)+'">'+groupOptions(overviewGroup(l))+'</select></label><div class="org-order">'+orgButton("link-up","↑",l.id,i===0,"Move "+l.title+" up")+orgButton("link-down","↓",l.id,i===group.length-1,"Move "+l.title+" down")+'</div></div></div>';
    }).join("")||'<p>No matching websites.</p>';
  }
  function deletePanel(c) {
    if(pendingDelete!==c.id)return "";
    const count=categoryCount(c.id);
    return '<div class="org-delete-panel"><p>Delete '+escapeHTML(c.name)+'? '+(count?count+' website'+(count===1?'':'s')+' will move to the selected category.':'This category is empty.')+' No websites will be deleted.</p>'+
      (count?'<select id="orgDeleteDestination" aria-label="Move websites to"><option value="">Choose destination…</option>'+categories.filter(x=>x.id!==c.id).map(x=>'<option value="'+escapeHTML(x.id)+'">'+escapeHTML(x.name)+'</option>').join("")+'</select>':'')+
      orgButton("delete-cancel","Cancel",c.id)+orgButton("delete-confirm","Delete category",c.id)+'</div>';
  }
  function renderManager() {
    return '<section class="org-manager"><div class="section-top"><div><h1>Manage websites</h1><p>Move and organize your saved links.</p></div>'+orgButton("undo","Undo","",!undoOrganization)+'</div><p id="orgStatus" role="status">'+escapeHTML(managerMessage||"Saved on this device. Transfer settings to another device using Export / Import.")+'</p><div class="org-toolbar"><span id="orgCloudStatus" role="status">'+escapeHTML(syncMessage)+'</span>'+orgButton("sync","Sync now")+orgButton("cloud","Use cloud")+orgButton("local","Keep this device")+'</div>'+
      '<details class="org-panel"><summary>Manage categories · '+categories.length+'</summary><div class="org-create"><input id="orgNewName" maxlength="80" placeholder="New category name" aria-label="New category name">'+orgButton("create","Create")+'</div>'+
      categories.map((c,i)=>'<div class="org-cat-row"><input data-org-name="'+escapeHTML(c.id)+'" aria-label="Name of '+escapeHTML(c.name)+'" maxlength="80" value="'+escapeHTML(c.name)+'">'+orgButton("rename","Rename",c.id)+orgButton("cat-up","↑",c.id,i===0,"Move "+c.name+" up")+orgButton("cat-down","↓",c.id,i===categories.length-1,"Move "+c.name+" down")+orgButton("delete-start",svg("trash"),c.id,categories.length<=1,"Delete "+c.name)+'</div>'+deletePanel(c)).join("")+'</details>'+
      '<div class="org-toolbar"><input id="orgSearch" type="search" placeholder="Find a website…" aria-label="Find a website" value="'+escapeHTML(managerQuery)+'"><select id="orgFilter" aria-label="Filter by category"><option value=""'+(!managerFilter?' selected':'')+'>All categories</option>'+categoryOptions(managerFilter)+'</select></div>'+
      '<div class="org-panel org-bulk"><span id="orgSelected">'+managerSelected.size+' selected</span>'+orgButton("select-visible","Select visible")+orgButton("clear","Clear")+'<select id="orgBulkCategory" aria-label="Bulk destination category">'+categoryOptions("")+'</select>'+orgButton("bulk-move","Move selected")+'<select id="orgBulkGroup" aria-label="Bulk destination group">'+groupOptions("my")+'</select>'+orgButton("bulk-group","Change group")+'</div><div class="org-list-head" aria-hidden="true"><span>Website</span><div class="org-controls"><span>Category</span><span>Ownership</span><span>Order</span></div></div><div id="orgRows">'+renderManagerRows()+'</div>'+
      '<details class="org-panel"><summary>Export / Import organization</summary><p>Copy the exported settings to your other device. Import replaces organization only, not links or favorites; Undo restores the previous arrangement.</p><textarea id="orgTransfer" aria-label="Organization settings" rows="4"></textarea><div class="org-toolbar">'+orgButton("export","Export settings")+orgButton("import","Import settings")+'</div></details></section>';
  }
  function latestOrganization() { return organizer.normalize(store.get("organization-v1",null)); }
  function saveOrganization(next, undo=true) {
    const latest=latestOrganization();
    if(JSON.stringify(latest)!==JSON.stringify(organization)){
      organization=latest;undoOrganization=null;pendingDelete=null;refreshOrganization();throw Error("Organization changed in another tab. Review and retry.");
    }
    if(JSON.stringify(next)===JSON.stringify(organization))return;
    // Do not silently show an arrangement that could not be saved.
    localStorage.setItem(organizer.key,JSON.stringify(next));
    undoOrganization=undo?organizer.clone(organization):null;
    organization=next;refreshOrganization();managerMessage="Organization saved.";if(sync)void sync.cycle();
  }
  function changeOrganization(action) { saveOrganization(organizer.edit(organization,action)); }
  function managerAction(button) {
    const action=button.dataset.orgAction,id=button.dataset.id;
    const details=[...document.querySelectorAll(".org-manager details")].map(x=>x.open);
    try {
      if(["sync","cloud","local"].includes(action)){if(sync&&(action==="sync"||window.confirm(action==="cloud"?"Replace local organization with cloud?":"Replace cloud organization with this device?")))void sync.cycle(action==="sync"?"auto":action);return;}
      if(action==="select-visible"){managerItems().forEach(l=>managerSelected.add(l.id));}
      else if(action==="clear"){managerSelected.clear();}
      else if(action==="create")changeOrganization({type:"create",id:"custom-"+crypto.randomUUID(),name:$("#orgNewName").value});
      else if(action==="rename")changeOrganization({type:"rename",id,name:[...document.querySelectorAll("[data-org-name]")].find(x=>x.dataset.orgName===id).value});
      else if(action==="delete-start"){pendingDelete=id;}
      else if(action==="delete-cancel"){pendingDelete=null;}
      else if(action==="delete-confirm"&&pendingDelete===id){
        changeOrganization({type:"delete",id,category:$("#orgDeleteDestination")?.value||""});
        pendingDelete=null;managerMessage="Category deleted. All websites preserved.";
      }
      else if(action==="cat-up"||action==="cat-down")changeOrganization({type:"categoryOrder",id,delta:action.endsWith("up")?-1:1});
      else if(action==="link-up"||action==="link-down")changeOrganization({type:"linkOrder",id,delta:action.endsWith("up")?-1:1});
      else if(action==="bulk-move")changeOrganization({type:"move",ids:[...managerSelected],category:$("#orgBulkCategory").value});
      else if(action==="bulk-group")changeOrganization({type:"group",ids:[...managerSelected],group:$("#orgBulkGroup").value});
      else if(action==="undo"&&undoOrganization){saveOrganization(undoOrganization,false);managerMessage="Previous organization restored.";}
      else if(action==="export"){$("#orgTransfer").value=JSON.stringify(organization);$("#orgTransfer").select();$("#orgStatus").textContent="Settings ready to copy.";return;}
      else if(action==="import"){if(!window.confirm("Replace your current organization with these settings?"))return;saveOrganization(organizer.importText($("#orgTransfer").value));}
    } catch(e){managerMessage=e.message||"Could not save organization.";}
    renderMain();document.querySelectorAll(".org-manager details").forEach((x,i)=>x.open=!!details[i]);
  }
  document.addEventListener("change",event=>{
    const el=event.target;
    if(!el.closest(".org-manager"))return;
    if(el.id==="orgFilter"){managerFilter=el.value;$("#orgRows").innerHTML=renderManagerRows();return;}
    if(el.dataset.orgSelect){el.checked?managerSelected.add(el.dataset.orgSelect):managerSelected.delete(el.dataset.orgSelect);$("#orgSelected").textContent=managerSelected.size+" selected";return;}
    try {
      if(el.dataset.orgMove)changeOrganization({type:"move",ids:[el.dataset.orgMove],category:el.value});
      else if(el.dataset.orgGroup)changeOrganization({type:"group",ids:[el.dataset.orgGroup],group:el.value});
      else return;
    }catch(e){managerMessage=e.message||"Could not save organization.";}
    renderMain();
  });
  document.addEventListener("input",event=>{if(event.target.id==="orgSearch"){managerQuery=event.target.value;$("#orgRows").innerHTML=renderManagerRows();}});
  window.addEventListener("storage",event=>{
    if(event.key===organizer.key||event.key===null){organization=latestOrganization();undoOrganization=null;pendingDelete=null;refreshOrganization();managerMessage="Organization updated from another tab.";renderMain();}
  });
  function renderMain() {
    let current="Overview", html="";
    if (state.query.trim()) {
      current="Search";
      const result=searchResults(state.query);
      html=renderListing('Search results','Results matching “'+state.query+'”',result,'Nothing found','Try a different word, or request a new link to add to this library.');
    } else if(state.view==="manage") {
      current="Manage websites";html=renderManager();
    } else if(state.view==="all") {
      current="All links";
      html=renderListing("All links","Every saved destination in your workspace",links,"No links yet","Add your first link.",true);
    } else if(state.view==="favorites") {
      current="Favorites";
      html=renderListing("Favorites","Your starred links, saved on this device",links.filter(l=>state.favorites.has(l.id)),"No favorites yet","Tap the star on any website card to keep it here.");
    } else if(state.view==="recent") {
      current="Recently opened";
      html=renderListing("Recently opened","A short history stored on this device",state.recents.map(id=>byId.get(id)).filter(Boolean),"Nothing opened yet","Open any website from this hub and it will appear here.");
    } else if(state.view==="category") {
      const cat=byCategory.get(state.category);
      if(cat){current=cat.name;html=renderListing(cat.name,cat.description,links.filter(l=>l.category===cat.id && (!state.categoryGroup || overviewGroup(l)===state.categoryGroup)),"This collection is ready","Send a link to ChatGPT to add it to this category.");}
      else{state.view="overview";html=renderOverview();}
    } else {state.view="overview";html=renderOverview();}
    $("#mainContent").innerHTML=html;
    $("#breadcrumbCurrent").textContent=current;
    renderNav();
  }
  function navigate(view,category=null,group=null) {
    if(view==="personal" || view==="guests"){state.guest=view==="guests";view="overview";}
    state.view=view;state.category=category;state.categoryGroup=group;state.query="";$("#globalSearch").value="";
    $("#searchSuggestions").hidden=true;closeMenu();renderMain();window.scrollTo({top:0,behavior:"instant"});
  }
  function toggleFavorite(id) {
    if(!byId.has(id))return;
    if(state.favorites.has(id))state.favorites.delete(id);else state.favorites.add(id);
    store.set("favorites",[...state.favorites]);renderMain();
    if(state.query)renderSuggestions();
  }
  function trackRecent(id) {
    if(!byId.has(id))return;
    state.recents=[id,...state.recents.filter(x=>x!==id)].slice(0,12);
    store.set("recent",state.recents);
    renderNav();
  }
  function applyTheme() {
    document.body.classList.toggle("light",state.theme==="light");
    document.querySelector('meta[name="theme-color"]').content=state.theme==="light"?"#f5f7fb":"#0b1020";
    $("#themeButton").innerHTML=svg(state.theme==="light"?"moon":"sun");
    $("#themeButton").title=state.theme==="light"?"Switch to dark mode":"Switch to light mode";
  }
  function closeMenu() { $("#sidebar").classList.remove("open");$("#mobileScrim").hidden=true;$("#menuButton").setAttribute("aria-expanded","false"); }
  function openDialog() {
    renderRequestCategories();
    $("#requestForm").reset();$("#requestError").textContent="";
    $("#copyRequestButton").textContent="Copy update request";
    $("#dialogNote").textContent="Your new link will appear after a GitHub update and deployment.";
    $("#requestCategory").value=state.view==="category"?state.category:(byCategory.has("workspaces")?"workspaces":categories[0]?.id||"new");
    $("#requestDialog").showModal();$("#requestName").focus();
    closeMenu();
  }
  function validURL(raw) {try {const url=new URL(raw);return url.protocol==="https:" || url.protocol==="http:";}catch{return false;}}
  async function copyText(text) {
    if(navigator.clipboard && window.isSecureContext) {await navigator.clipboard.writeText(text);return;}
    const area=document.createElement("textarea");area.value=text;area.style.position="fixed";area.style.opacity="0";document.body.append(area);area.select();
    const ok=document.execCommand("copy");area.remove();if(!ok)throw new Error("Clipboard unavailable");
  }
  document.addEventListener("click",(event)=>{
    const action=event.target.closest("[data-org-action]");if(action){managerAction(action);return;}
    const open=event.target.closest("[data-open-id]");if(open){trackRecent(open.dataset.openId);return;}
    const fav=event.target.closest("[data-fav]");if(fav){toggleFavorite(fav.dataset.fav);return;}
    const request=event.target.closest("[data-request]");if(request){openDialog();return;}
    const sectionsToggle=event.target.closest("[data-sections]");
    if(sectionsToggle){
      const show=sectionsToggle.dataset.sections==="expand";
      document.querySelectorAll("#mainContent details.section-disclosure").forEach(section=>{section.open=show;});
      return;
    }
    const nav=event.target.closest("[data-nav]");if(nav){navigate(nav.dataset.nav);return;}
    const cat=event.target.closest("[data-category]");if(cat){navigate("category",cat.dataset.category,cat.dataset.group||null);return;}
    const suggest=event.target.closest("[data-suggest]");
    if(suggest){const l=byId.get(suggest.dataset.suggest);if(l){state.query=l.title;$("#globalSearch").value=state.query;renderMain();$("#searchSuggestions").hidden=true;$("#globalSearch").blur();}return;}
    if(!event.target.closest("#searchShell"))$("#searchSuggestions").hidden=true;
  });
  $("#globalSearch").addEventListener("input",(event)=>{
    state.query=event.target.value.trimStart();
    if(state.query){state.view="search";state.category=null;}
    else{state.view="overview";}
    renderMain();renderSuggestions();
  });
  $("#globalSearch").addEventListener("focus",renderSuggestions);
  $("#globalSearch").addEventListener("keydown",(event)=>{
    if(event.key==="Escape"){$("#searchSuggestions").hidden=true;event.currentTarget.blur();return;}
    if(event.key==="Enter"){event.preventDefault();$("#searchSuggestions").hidden=true;event.currentTarget.blur();renderMain();}
  });
  document.addEventListener("keydown",(event)=>{
    if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==="k"){event.preventDefault();$("#globalSearch").focus();$("#globalSearch").select();}
    if(event.key==="Escape")closeMenu();
  });
  $("#themeButton").addEventListener("click",()=>{state.theme=state.theme==="light"?"dark":"light";store.set("theme",state.theme);applyTheme();});
  $("#menuButton").addEventListener("click",()=>{
    const isOpen=$("#sidebar").classList.toggle("open");
    $("#mobileScrim").hidden=!isOpen;$("#menuButton").setAttribute("aria-expanded",String(isOpen));
  });
  $("#mobileScrim").addEventListener("click",closeMenu);
  $("#closeDialog").addEventListener("click",()=>$("#requestDialog").close());
  $("#requestDialog").addEventListener("click",(e)=>{if(e.target===$("#requestDialog"))$("#requestDialog").close();});
  $("#requestForm").addEventListener("submit",async(event)=>{
    event.preventDefault();
    const name=$("#requestName").value.trim(),url=$("#requestUrl").value.trim(),
          category=$("#requestCategory").value, description=$("#requestDescription").value.trim();
    if(!name){$("#requestError").textContent="Please enter the name of the link or category.";return;}
    if(url && !validURL(url)){$("#requestError").textContent="Use a full website address beginning with https:// or http://.";return;}
    $("#requestError").textContent="";
    const label=category==="new"?"New category":categoryName(category);
    const request="Please update my Personal Hub website on GitHub (branch: personal-hub, folder: personal-hub).\n"+
      (url?"Add or update this link:":"Add this new category or item:")+"\nName: "+name+"\nURL: "+(url||"(none)")+
      "\nCollection: "+label+"\nDescription / tags: "+(description||"(not provided)")+
      "\nKeep the current layout and all other links unchanged. Please publish the update.";
    try{await copyText(request);$("#copyRequestButton").textContent="Copied! Paste into ChatGPT";$("#dialogNote").textContent="Ready — paste the message into our chat and I can update the website.";}
    catch{$("#requestError").textContent="Clipboard permission was blocked. Please copy the details manually into ChatGPT.";}
  });
  function renderRequestCategories(){ $("#requestCategory").innerHTML=categoryOptions("")+'<option value="new">+ New collection</option>'; }
  renderRequestCategories();
  $("#searchHint").textContent=/Mac|iPhone|iPad/.test(navigator.platform)?"⌘ K":"Ctrl K";
  applyTheme();renderMain();
  if(window.HubOrganizationSync && typeof window.fetch==="function"){
    sync=window.HubOrganizationSync.create({
      getLocal:latestOrganization,normalize:organizer.normalize,
      isDefault:value=>JSON.stringify(value)===JSON.stringify(organizer.normalize(null)),
      readMeta:()=>store.get("organization-sync-meta-v1",null),
      writeMeta:meta=>localStorage.setItem("personal-hub:organization-sync-meta-v1",JSON.stringify(meta)),
      applyLocal:next=>{localStorage.setItem(organizer.key,JSON.stringify(next));organization=next;undoOrganization=null;pendingDelete=null;refreshOrganization();renderMain();},
      status:message=>{syncMessage=message;const el=$("#orgCloudStatus");if(el)el.textContent=message;},
      request:async(method,body)=>{const response=await window.fetch("/_hub-organization",{method,credentials:"same-origin",cache:"no-store",...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});if(!response.ok){const error=Error("sync");error.status=response.status;throw error;}return response.json();}
    });
    void sync.cycle();window.addEventListener("focus",()=>void sync.cycle());window.addEventListener("online",()=>void sync.cycle());
    window.setInterval(()=>{if(!document.hidden)void sync.cycle();},60000);
  }
})();