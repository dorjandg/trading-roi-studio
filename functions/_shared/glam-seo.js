// DG Global SEO V1. Public routes only; existing authentication remains authoritative.
const config = {
  "brand": "GLAM Lingerie & Scents",
  "origin": "https://glam-lingerie.com",
  "hosts": [
    "glam-lingerie.com",
    "www.glam-lingerie.com"
  ],
  "pages": {
    "/": {
      "title": "GLAM Lingerie & Scents | Boutique in Tirana, Albania",
      "description": "Discover GLAM Lingerie & Scents, a curated luxury boutique in Tirana, Albania. Explore lingerie, bodywear and scents.",
      "type": "ClothingStore"
    },
    "/collections/": {
      "title": "Collections | GLAM Lingerie & Scents",
      "description": "Explore the GLAM Lingerie & Scents collections and discover curated lingerie and bodywear in Tirana.",
      "type": "CollectionPage"
    }
  },
  "private": [
    "/staff",
    "/api"
  ]
};
const esc = s => String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const route = p => p === "/" ? "/" : p.replace(/\/+$/, "") + "/";
const privatePath = p => config.private.some(x=>p===x||p.startsWith(x+"/")||p===x+".html");
const validHost = u => config.hosts.includes(u.hostname.toLowerCase());
const isDocument = r => r.status===200&&(r.headers.get("content-type")||"").includes("text/html");
const xml = () => '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+Object.keys(config.pages).map(p=>'<url><loc>'+esc(config.origin+p)+'</loc></url>').join("")+'</urlset>\n';
const robots = () => 'User-agent: *\n'+config.private.map(p=>'Disallow: '+p+'\n').join("")+'Sitemap: '+config.origin+'/sitemap.xml\n';
export function seoEndpoint(request){
 const u=new URL(request.url);
 if(!validHost(u)||!["GET","HEAD"].includes(request.method))return null;
 const body=u.pathname==="/robots.txt"?robots():u.pathname==="/sitemap.xml"?xml():null;
 return body===null?null:new Response(request.method==="HEAD"?null:body,{headers:{"content-type":u.pathname.endsWith(".xml")?"application/xml; charset=utf-8":"text/plain; charset=utf-8","cache-control":"public, max-age=300","x-content-type-options":"nosniff"}});
}
export async function seoResponse(request,response){
 const u=new URL(request.url);
 if(privatePath(u.pathname)){
  const headers=new Headers(response.headers);headers.set("X-Robots-Tag","noindex, nofollow");
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
 }
 const path=route(u.pathname),page=config.pages[path];
 // Do not miscanonicalize property/product/filter query URLs or embed views.
 if(!validHost(u)||request.method!=="GET"||!isDocument(response)||!page||[...u.searchParams.keys()].some(k=>!/^utm_|^gclid$|^fbclid$/.test(k)))return response;
 const html=await response.text(),canonical=config.origin+path;
 const json={"@context":"https://schema.org","@type":page.type,name:page.type==="WebPage"||page.type==="CollectionPage"?page.title:config.brand,url:canonical,description:page.description};
 const tags='<meta name="description" content="'+esc(page.description)+'"><link rel="canonical" href="'+esc(canonical)+'"><meta property="og:type" content="website"><meta property="og:title" content="'+esc(page.title)+'"><meta property="og:description" content="'+esc(page.description)+'"><meta property="og:url" content="'+esc(canonical)+'"><meta name="twitter:card" content="summary"><meta name="twitter:title" content="'+esc(page.title)+'"><meta name="twitter:description" content="'+esc(page.description)+'"><script type="application/ld+json" id="dg-public-seo">'+JSON.stringify(json).replace(/</g,"\\u003c")+'</script>';
 const updated=html.replace(/<head(?:\s[^>]*)?>[\s\S]*?<\/head>/i,head=>head.replace(/<title[^>]*>[\s\S]*?<\/title>/i,'<title>'+esc(page.title)+'</title>').replace(/<meta\s[^>]*(?:name=["']description["']|property=["']og:[^"']+["']|name=["']twitter:[^"']+["'])[^>]*>/gi,"").replace(/<link\s[^>]*rel=["']canonical["'][^>]*>/gi,"").replace(/<script[^>]*id=["']dg-public-seo["'][^>]*>[\s\S]*?<\/script>/gi,"").replace(/<\/head>/i,tags+'</head>'));
 const headers=new Headers(response.headers);for(const k of ["content-length","content-encoding","etag"])headers.delete(k);
 return new Response(updated,{status:response.status,statusText:response.statusText,headers});
}
