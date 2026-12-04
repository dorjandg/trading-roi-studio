const origin="https://www.pavincaffe.al";
const pages={
 "/":["Pavin Caffè Albania | The Art of Espresso","Discover Italian coffee tradition since 1950, espresso collections and solutions for homes and businesses.","WebSite"],
 "/collections":["Coffee Collections | Pavin Caffè Albania","Explore Pavin Caffè coffee collections and Italian espresso.","CollectionPage"],
 "/world":["The World of Pavin Caffè | Italian Coffee Culture","Discover Pavin Caffè heritage, coffee culture and the art of espresso.","WebPage"],
 "/professional":["Professional Coffee Solutions | Pavin Caffè Albania","Explore Pavin Caffè coffee solutions for professional businesses.","WebPage"],
 "/albania":["Pavin Caffè Albania | Contact","Discover Pavin Caffè in Albania and contact the local team.","ContactPage"]
};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function createPavinSeoWorker(base){
 if(!base||typeof base.fetch!=="function")throw new TypeError("Existing Pavin Worker required");
 return {async fetch(request,env,ctx){
  const response=await base.fetch(request,env,ctx),u=new URL(request.url);
  const path=u.pathname.replace(/\/+$/,"")||"/",page=pages[path];
  if(!["pavincaffe.al","www.pavincaffe.al"].includes(u.hostname)||request.method!=="GET"||!page||u.search||response.status!==200||!(response.headers.get("content-type")||"").includes("text/html"))return response;
  const [title,description,type]=page,canonical=origin+path;
  const html=await response.text();
  const organization={"@type":"Organization",name:"Pavin Caffè Albania",url:origin+"/"};
  const graph={"@context":"https://schema.org","@graph":[organization,{"@type":type,name:title,url:canonical,description,publisher:{"@type":"Organization",name:organization.name,url:organization.url}}]};
  const tags='<meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+esc(canonical)+'"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(description)+'"><meta property="og:url" content="'+esc(canonical)+'"><meta name="twitter:title" content="'+esc(title)+'"><meta name="twitter:description" content="'+esc(description)+'"><script type="application/ld+json" id="pavin-public-seo">'+JSON.stringify(graph).replace(/</g,"\\u003c")+'</script>';
  const updated=html.replace(/<head(?:\s[^>]*)?>[\s\S]*?<\/head>/i,head=>head.replace(/<title[^>]*>[\s\S]*?<\/title>/i,'<title>'+esc(title)+'</title>').replace(/<meta\s[^>]*(?:name=["']description["']|property=["']og:(?:title|description|url)["']|name=["']twitter:(?:title|description)["'])[^>]*>/gi,"").replace(/<link\s[^>]*rel=["']canonical["'][^>]*>/gi,"").replace(/<script[^>]*id=["']pavin-public-seo["'][^>]*>[\s\S]*?<\/script>/gi,"").replace(/<\/head>/i,tags+"</head>"));
  const headers=new Headers(response.headers);for(const k of ["content-length","content-encoding","etag"])headers.delete(k);
  return new Response(updated,{status:response.status,statusText:response.statusText,headers});
 }};
}
