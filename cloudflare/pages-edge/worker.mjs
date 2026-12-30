// The TOEFL House — non-destructive edge upgrade, 18 Nov 2026.
// Proxy the immutable approved Nov 9 deployment and add only lightweight
// anonymous aggregate CTA click tracking on permitted public HTML pages.
// Do not introduce a second CMS or change staff auth/business API semantics.
const CANONICAL="toeflhouse.com";
// Public IndexNow host-ownership key, not an API credential.
const INDEXNOW_KEY="031eae0168934a01bd08407a30b4a739";
const INDEXNOW_PATH="/"+INDEXNOW_KEY+".txt";
// Exact production hosts during cutover. Keep legacy public and authenticated routes operational until verified redirect release.
const LEGACY_PUBLIC_HOST="toeflhouse.pages.dev";
function isProductionHost(host){return host===CANONICAL||host===LEGACY_PUBLIC_HOST;}
const JS_PATH="/__th/engagement-v1.js";
const CSS_PATH="/__th/engagement-v1.css";
// Self-origin font endpoint. The file itself is pinned, checksum-verified and
// cached at Cloudflare's edge; original CMS assets and D1 are untouched.
const DARI_FONT_PATH="/__th/v2/font/vazirmatn-33.003.woff2";
const DARI_FONT_SOURCE="https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/fonts/webfonts/Vazirmatn%5Bwght%5D.woff2";
const DARI_FONT_SHA256="4e3fa217d38fdafc1fea4414ceb58ca5e662cf0ab5fa735a8c8c20e8b42cad92";
const DARI_FONT_ETAG='"4e3fa217d38fdafc"';
let cachedDariFont=null,cachedFontFetcher=null;
async function serveDariFont(request){
 if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
 const fontHeaders={"Content-Type":"font/woff2","Cache-Control":"public,max-age=31536000,immutable","ETag":DARI_FONT_ETAG,"Cross-Origin-Resource-Policy":"same-origin","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex"};
 if(cachedDariFont&&cachedFontFetcher===globalThis.fetch){
  if(request.headers.get("if-none-match")===DARI_FONT_ETAG)return new Response(null,{status:304,headers:fontHeaders});
  return new Response(request.method==="HEAD"?null:cachedDariFont,{status:200,headers:fontHeaders});
 }
 try{
  const file=await fetch(DARI_FONT_SOURCE,{cf:{cacheEverything:true,cacheTtl:31536000}});
  if(!file.ok)return new Response("Font temporarily unavailable",{status:503});
  const bytes=await file.arrayBuffer();
  if(bytes.byteLength<80000||bytes.byteLength>160000)return new Response("Font size check failed",{status:502});
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  const sha=Array.from(digest,b=>b.toString(16).padStart(2,"0")).join("");
  if(sha!==DARI_FONT_SHA256)return new Response("Font integrity check failed",{status:502});
  cachedDariFont=bytes;cachedFontFetcher=globalThis.fetch;
  return new Response(request.method==="HEAD"?null:bytes,{status:200,headers:fontHeaders});
 }catch(error){console.error("Pinned Dari font unavailable",String(error));return new Response("Font temporarily unavailable",{status:503,headers:{"Cache-Control":"no-store"}});}
}

const TOOLS_BRAND_PATH="/__th/tools-brand-v1.js";
const TOOLS_BRAND_JS="(function(){\n\"use strict\";\nvar p=location.pathname;\nif(![\"/tools\",\"/tools/\",\"/fa/tools\",\"/fa/tools/\",\"/ps/tools\",\"/ps/tools/\"].includes(p))return;\nvar former=\"خانه موفقیت\",current=\"تافل هاوس\";\nfunction cleanText(node){\n if(!node||node.nodeType!==3||!node.nodeValue||!node.nodeValue.includes(former))return;\n var parent=node.parentElement;\n if(parent&&parent.closest(\"script,style,noscript,textarea,option,[contenteditable]\"))return;\n node.nodeValue=node.nodeValue.split(former).join(current);\n}\nfunction scan(node){\n if(!node)return;\n if(node.nodeType===3){cleanText(node);return;}\n if(node.nodeType!==1)return;\n if(node.matches(\"script,style,noscript,textarea,option,[contenteditable]\"))return;\n var walk=document.createTreeWalker(node,NodeFilter.SHOW_TEXT),item;\n while((item=walk.nextNode()))cleanText(item);\n}\nfunction fixTitle(){\n if(document.title.includes(former))document.title=document.title.split(former).join(current);\n}\nfunction start(){\n fixTitle();scan(document.body);\n var watcher=new MutationObserver(function(changes){\n  for(var change of changes){\n   if(change.type===\"characterData\")cleanText(change.target);\n   if(change.type===\"childList\")for(var node of change.addedNodes)scan(node);\n  }\n  fixTitle();\n });\n watcher.observe(document.body,{subtree:true,childList:true,characterData:true});\n}\nif(document.readyState===\"loading\")document.addEventListener(\"DOMContentLoaded\",start,{once:true});\nelse start();\n})();";
const CLIENT_JS="(function(){\n\"use strict\";\nif(location.hostname!==\"toeflhouse.com\"&&location.hostname!==\"toeflhouse.pages.dev\") return;\nvar endpoint=\"https://toefl-house-conversions.alfrotan2.workers.dev/e\";\nfunction clean(v,d,max){return /^[a-z0-9][a-z0-9_-]*$/.test(v||\"\")&&v.length<=max?v:d;}\nvar params=new URLSearchParams(location.search);\nvar refer=\"\";\ntry{refer=new URL(document.referrer).hostname;}catch(_){}\nvar aiHosts={\"chatgpt.com\":\"chatgpt\",\"www.chatgpt.com\":\"chatgpt\",\"chat.openai.com\":\"chatgpt\",\"gemini.google.com\":\"gemini\",\"perplexity.ai\":\"perplexity\",\"www.perplexity.ai\":\"perplexity\",\"copilot.microsoft.com\":\"copilot\",\"claude.ai\":\"claude\",\"www.claude.ai\":\"claude\"};\nvar aiSource=Object.prototype.hasOwnProperty.call(aiHosts,refer)?aiHosts[refer]:\"\";\nvar fallback=aiSource||(/(^|\\.)facebook\\.com$/.test(refer)?\"facebook\":/(^|\\.)instagram\\.com$/.test(refer)?\"instagram\":/(^|\\.)google\\./.test(refer)?\"google\":\"website\");\nvar sourceParam=params.get(\"utm_source\")||params.get(\"s\");\nvar sourceAlias=Object.prototype.hasOwnProperty.call(aiHosts,(sourceParam||\"\").toLowerCase())?aiHosts[sourceParam.toLowerCase()]:sourceParam;\nvar source=clean(sourceAlias,fallback,32);\nvar campaign=clean(params.get(\"utm_campaign\")||params.get(\"c\"),\"organic_site\",48);\ntry{\n  if(params.has(\"utm_source\")||params.has(\"utm_campaign\")||params.has(\"s\")||params.has(\"c\")){\n    sessionStorage.setItem(\"th_campaign\",JSON.stringify({source:source,campaign:campaign}));\n  }else{\n    var old=JSON.parse(sessionStorage.getItem(\"th_campaign\")||\"null\");\n    if(old){source=clean(old.source,fallback,32);campaign=clean(old.campaign,\"organic_site\",48);}\n  }\n}catch(_){}\nfunction course(){\n  var match=location.pathname.match(/\\/courses\\/([a-z0-9-]+)\\/?$/);\n  var selected=document.querySelector(\"#v2-program\");\n  var fromForm=selected&&selected.value;\n  var fromQuery=new URLSearchParams(location.search).get(\"program\");\n  return clean((match&&match[1])||fromForm||fromQuery,\"all\",48);\n}\nvar recent={};\nfunction record(action,identity){\n  var now=Date.now(),key=action+\":\"+identity;\n  if(now-(recent[key]||0)<1100)return;\n  recent[key]=now;\n  var body=JSON.stringify({action:action,source:source,campaign:campaign,course:course()});\n  try{\n    if(navigator.sendBeacon){\n      if(navigator.sendBeacon(endpoint,new Blob([body],{type:\"text/plain\"})))return;\n    }\n  }catch(_){}\n  try{fetch(endpoint,{method:\"POST\",mode:\"cors\",keepalive:true,headers:{\"Content-Type\":\"text/plain\"},body:body}).catch(function(){});}catch(_){}\n}\ndocument.addEventListener(\"click\",function(event){\n  var el=event.target instanceof Element?event.target.closest(\"a[href]\"):null;\n  if(!el)return;\n  var href=el.getAttribute(\"href\")||\"\";\n  if(!href)return;\n  if(/^tel:/i.test(href)){record(\"phone\",href);return;}\n  try{\n    var url=new URL(href,location.href);\n    if((/^(?:www\\.)?wa\\.me$/.test(url.hostname)||url.hostname===\"api.whatsapp.com\")&&url.protocol===\"https:\"){\n      record(\"whatsapp\",url.pathname);return;\n    }\n    if(url.origin===location.origin){\n      var p=url.pathname;\n      if(p===\"/go/whatsapp\"){record(\"whatsapp\",p);return;}\n      if(p.endsWith(\"/admissions/\")||p.endsWith(\"/admissions\")||[\"#start\",\"#advisor\"].includes(url.hash)){\n        // Switching languages inside admissions is navigation, not a fresh lead.\n        if((p.endsWith(\"/admissions/\")||p.endsWith(\"/admissions\"))&&(location.pathname.endsWith(\"/admissions/\")||location.pathname.endsWith(\"/admissions\")))return;\n        record(\"admissions\",p+url.hash);\n      }\n    }\n  }catch(_){}\n},true);\ndocument.addEventListener(\"submit\",function(event){\n  var form=event.target;\n  if(form&&form.tagName===\"FORM\"&&typeof form.checkValidity===\"function\"&&form.checkValidity()){\n    record(\"admissions\",\"form:\"+location.pathname);\n  }\n},true);\n})();";
const STYLE=":where(a,button,input,select,textarea,[role=\"button\"]):focus-visible{outline:3px solid #D51F3E;outline-offset:3px}\n:target{scroll-margin-top:6.5rem}\n@media(prefers-reduced-motion:reduce){html:focus-within{scroll-behavior:auto!important}*,*:before,*:after{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}\n";

const GUIDE_A11Y_STYLE='a[href="#content"][style*="-9999px"]{left:0!important;top:0!important;width:1px!important;height:1px!important;overflow:hidden!important;clip-path:inset(50%)!important}a[href="#content"][style*="-9999px"]:focus{position:fixed!important;left:16px!important;top:16px!important;width:auto!important;height:auto!important;clip-path:none!important;overflow:visible!important;z-index:9999!important;padding:12px 18px!important;background:#fff!important;color:#112c35!important}';
function noindex(host){return !isProductionHost(host);}
const V2_PUBLIC_COURSES=["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training","online-individual-zoom"];
const V2_PUBLIC_BOOK_GUIDES=["got-it-series","active-skills-for-reading","longman-academic-writing","contemporary-topics"];
const V2_PUBLIC_GUIDES=["english-courses-kabul","intensive-english-course","toefl-ibt-2026","speaking-practice","why-learners-cannot-speak-english","grammar-before-speaking","how-long-to-speak-english-fluently","english-for-beginners","learn-english-online","daily-english-study-plan","english-grammar-practice","english-vocabulary-practice","english-pronunciation-practice","academic-reading-writing","diploma-vs-eap-toefl","english-listening-practice","english-job-interview","everyday-english-conversation",...V2_PUBLIC_BOOK_GUIDES];
const V2_PUBLIC_FACULTY=["mohammad-zia-jubran-arifi","hussaindad-ahmadi"];
const V2_PUBLIC_ROUTES=["/","/admissions/","/guides/","/faculty/","/students/","/programs/","/about/","/contact/","/fees/","/timetable/","/placement-test/",...V2_PUBLIC_COURSES.map(id=>"/courses/"+id+"/"),...V2_PUBLIC_GUIDES.map(id=>"/guides/"+id+"/"),...V2_PUBLIC_FACULTY.map(id=>"/faculty/"+id+"/")];
// Only published public URLs migrate; previews never redirect.
function publicMigrationRedirect(request,url){
  if(!["GET","HEAD"].includes(request.method))return null;
  if(![CANONICAL,LEGACY_PUBLIC_HOST,"www.toeflhouse.com"].includes(url.hostname))return null;
  const path=url.pathname;
  const normalized=path.endsWith("/")?path:path+"/";
  const isPublic=["","/fa","/ps"].some(prefix=>V2_PUBLIC_ROUTES.some(route=>normalized===prefix+route));
  if(url.hostname===CANONICAL&&(!isPublic||path===normalized))return null;
  const isDiscovery=["/sitemap.xml","/sitemap.txt","/llms.txt","/llms-full.txt"].includes(path)||(url.hostname==="www.toeflhouse.com"&&path==="/robots.txt")||/^\/[\da-f]{32}\.txt$/.test(path);
  if(!isPublic&&!isDiscovery)return null;
  // Concatenate only fixed trusted origin with an allowlisted path and its query.
  return new Response(null,{status:301,headers:{"Location":CANONICAL_ORIGIN+(isPublic?normalized:path)+url.search,"Cache-Control":"public, max-age=300","X-Content-Type-Options":"nosniff"}});
}
const CAMPUS_PUBLIC_PATHS=new Set(["toefl-campus-640","toefl-campus-1536","intensive-announcement-540","intensive-announcement-1080"].map(n=>"/assets/campus/"+n+".webp"));
// Exact public assets only.
async function campusPublicAsset(request,env){
 const url=new URL(request.url);
 if(!CAMPUS_PUBLIC_PATHS.has(url.pathname))return null;
 if(!["GET","HEAD"].includes(request.method))return new Response(null,{status:405,headers:{"Allow":"GET, HEAD","Cache-Control":"no-store"}});
 const clean=new Request(new URL(url.pathname,url.origin),{method:request.method});
 for(const store of [env?.CAMPUS_ASSETS,env?.ASSETS]){
  if(!store)continue;
  try{
   const r=await store.fetch(clean);
   if(!r.ok||!/^image\/webp(?:;|$)/i.test(r.headers.get("Content-Type")||""))continue;
   const headers=new Headers(r.headers);
   headers.set("Cache-Control","public,max-age=31536000,immutable");
   headers.set("Cross-Origin-Resource-Policy","same-origin");
   headers.set("X-Content-Type-Options","nosniff");
   if(noindex(url.hostname))headers.set("X-Robots-Tag","noindex");
   return new Response(request.method==="HEAD"?null:r.body,{status:200,headers});
  }catch(error){console.error("Campus image unavailable",String(error));}
 }
 if(typeof v2InvalidateCampusCache==="function")v2InvalidateCampusCache(env);
 return new Response(null,{status:404,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
}
function v2PublicSitemap(request,format="xml"){
  // Use the same canonical locale URLs for every alternate, including self.
  // Do not claim a modification date merely because an unrelated build ran.
  const routes=V2_PUBLIC_ROUTES;
  const locales=[["en",""],["fa-AF","/fa"],["ps-AF","/ps"]];
  // Alternate diagnostic format supported by Google. Both formats use exactly the same routes.
  if(format==="text"){
    const headers={"Content-Type":"text/plain; charset=utf-8","Cache-Control":"public, max-age=3600","X-Content-Type-Options":"nosniff"};
    if(noindex(new URL(request.url).hostname))headers["X-Robots-Tag"]="noindex, nofollow, noarchive";
    const body=routes.flatMap(route=>locales.map(([,prefix])=>CANONICAL_ORIGIN+prefix+route)).join("\n")+"\n";
    return new Response(request.method==="HEAD"?null:body,{status:200,headers});
  }
  // Only editorially reviewed, route-specific substantive revision dates are emitted.
  const xml='<?xml version="1.0" encoding="UTF-8"?>'+'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'+routes.flatMap(route=>{
    const links=[...locales,["x-default",""]].map(([lang,prefix])=>'<xhtml:link rel="alternate" hreflang="'+lang+'" href="'+CANONICAL_ORIGIN+prefix+route+'"/>').join("");
    return locales.map(([,prefix])=>{const path=prefix+route,date=typeof V2_REVIEWED_DATES==="undefined"?null:V2_REVIEWED_DATES[path];return '<url><loc>'+CANONICAL_ORIGIN+path+'</loc>'+(date?'<lastmod>'+date+'</lastmod>':'')+links+'</url>';});
  }).join("")+'</urlset>';
  const headers={"Content-Type":"application/xml; charset=utf-8","Cache-Control":"public, max-age=3600","X-Content-Type-Options":"nosniff"};
  if(noindex(new URL(request.url).hostname))headers["X-Robots-Tag"]="noindex, nofollow, noarchive";
  return new Response(request.method==="HEAD"?null:xml,{status:200,headers});
}
function v2PublicRobots(request){
  const preview=noindex(new URL(request.url).hostname);
  const rules=preview?"User-agent: *\nDisallow: /\n":"User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /cms/\nDisallow: /login\nDisallow: /logout\nDisallow: /dashboard/\nDisallow: /api/\nDisallow: /tools/\nDisallow: /fa/tools/\nDisallow: /ps/tools/\nSitemap: "+CANONICAL_ORIGIN+"/sitemap.xml\n";
  const headers={"Content-Type":"text/plain; charset=utf-8","Cache-Control":preview?"private, no-store":"public, max-age=3600","X-Content-Type-Options":"nosniff"};
  if(preview)headers["X-Robots-Tag"]="noindex, nofollow, noarchive";
  return new Response(request.method==="HEAD"?null:rules,{status:200,headers});
}
async function v2ServeLegacyTools(request,env){
  if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{Allow:"GET, HEAD"}});
  if(!env?.ASSETS)return new Response("Student tools are temporarily unavailable.",{status:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow, noarchive"}});
  const url=new URL(request.url);
  const assetPath=url.pathname.startsWith("/fa/")?"/fa/index.html":url.pathname.startsWith("/ps/")?"/ps/index.html":"/index.html";
  try{
    const asset=await env.ASSETS.fetch(new Request(new URL(assetPath,url.origin),request));
    if(!asset.ok)return new Response("Student tools are temporarily unavailable.",{status:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow, noarchive"}});
    const headers=new Headers(asset.headers);
    headers.set("X-Robots-Tag","noindex, nofollow, noarchive");
    headers.set("Cache-Control","no-store");
    headers.set("X-Content-Type-Options","nosniff");
    const shell=new Response(request.method==="HEAD"?null:asset.body,{status:asset.status,statusText:asset.statusText,headers});
    return new HTMLRewriter()
      .on("head",{element(element){element.append('<link rel="stylesheet" href="'+CSS_PATH+'">',{html:true});}})
      .on("body",{element(element){element.append('<script defer src="'+JS_PATH+'"></script><script defer src="'+TOOLS_BRAND_PATH+'"></script>',{html:true});}})
      .transform(shell);
  }catch(error){
    console.error("Local student tools asset unavailable",String(error));
    return new Response("Student tools are temporarily unavailable.",{status:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow, noarchive"}});
  }
}
const CANONICAL_ORIGIN="https://"+CANONICAL;

function staticResponse(request,content,type,revision){
  if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{Allow:"GET, HEAD"}});
  return new Response(request.method==="HEAD"?null:content,{status:200,headers:{
    "Content-Type":type,
    "Cache-Control":revision&&new URL(request.url).searchParams.get("v")===revision?"public, max-age=31536000, immutable":"public, max-age=3600",
    "X-Content-Type-Options":"nosniff",
    "Cross-Origin-Resource-Policy":"same-origin",
    "X-Robots-Tag":"noindex, nofollow, noarchive"
  }});
}

function thHarden(request,response){
 if(response.status<200||response.webSocket||["opaque","opaqueredirect"].includes(response.type))return response;
 const url=new URL(request.url),h=new Headers(response.headers);
 let path;
 try{path=decodeURIComponent(url.pathname).toLowerCase().replace(/\/+/g,"/").replace(/^\/(?:en|fa|ps)(?=\/|$)/,"")||"/"}catch{path="/api"}
 const sensitive=/^\/(?:api|admin|cms|owner|login|logout|register|registration|admissions|placement-test|account|dashboard|students?|tools|media)(?:\/|$)/.test(path);
 const versioned=/^\/__th\/(?:v2\/(?:site\.css|site\.js|editorial\.css|mini-practice\.js|study-tools\.js|brand\.webp)|engagement-v1\.js)$/.test(path)&&/^\?v=[a-zA-Z0-9_-]{1,64}$/.test(url.search);
 const publicCampus=CAMPUS_PUBLIC_PATHS.has(url.pathname)&&response.status===200&&/^image\/webp\b/i.test(h.get("Content-Type")||"");
 if(!h.has("X-Content-Type-Options"))h.set("X-Content-Type-Options","nosniff");
 if(!h.has("Referrer-Policy"))h.set("Referrer-Policy","strict-origin-when-cross-origin");
 if(sensitive||!["GET","HEAD"].includes(request.method)||(!publicCampus&&(request.headers.has("Authorization")||request.headers.has("Cookie")))||h.has("Set-Cookie")||response.status>=400||(url.search&&!versioned&&!publicCampus)){
  const cc=h.get("Cache-Control")||"";
  if(!/\bno-store\b/i.test(cc)||/\b(?:public|s-maxage)\b/i.test(cc))h.set("Cache-Control","private, no-store");
  for(const n of ["CDN-Cache-Control","Cloudflare-CDN-Cache-Control","Surrogate-Control","Expires"])h.delete(n);
 }
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers:h});
}
const thEdgeHandler = {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    const migration=publicMigrationRedirect(request,url);
    if(migration)return migration;
    // Preview deployments are strictly read-only; enforce before every route, including internal CMS.
    if(noindex(url.hostname)&&!["GET","HEAD","OPTIONS"].includes(request.method)){
      return new Response("Preview is read-only",{status:403,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
    }
    if(url.pathname===INDEXNOW_PATH){
      if(!["GET","HEAD"].includes(request.method))return new Response(null,{status:405,headers:{Allow:"GET, HEAD","X-Robots-Tag":"noindex"}});
      if(url.hostname!==CANONICAL)return new Response(null,{status:404,headers:{"X-Robots-Tag":"noindex","Cache-Control":"no-store"}});
      return new Response(request.method==="HEAD"?null:INDEXNOW_KEY,{status:200,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"public, max-age=3600","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex"}});
    }
    if(url.pathname==="/robots.txt"&&["GET","HEAD"].includes(request.method))return v2PublicRobots(request);
    if(url.pathname==="/sitemap.xml"&&["GET","HEAD"].includes(request.method))return v2PublicSitemap(request);
    if(url.pathname==="/sitemap.txt"&&["GET","HEAD"].includes(request.method))return v2PublicSitemap(request,"text");
    if(["/tools","/tools/","/fa/tools","/fa/tools/","/ps/tools","/ps/tools/"].includes(url.pathname))return v2ServeLegacyTools(request,env);
    const legacyCmsPath=/^\/(?:admin|api\/admin|api\/owner\/setup|owner\/setup|owner\/setup\.js)(?:\/|$)/i.test(url.pathname);
    const legacyMediaPath=url.pathname.startsWith("/media/");
    if(CAMPUS_PUBLIC_PATHS.has(url.pathname))return campusPublicAsset(request,env);
    const legacyAssetPath=url.pathname.startsWith("/assets/");
    if(legacyAssetPath&&["GET","HEAD"].includes(request.method)&&env?.ASSETS){
      try{
        const asset=await env.ASSETS.fetch(request);
        if(asset.ok){
          const headers=new Headers(asset.headers);
          headers.set("Cache-Control","public, max-age=31536000, immutable");
          headers.set("X-Content-Type-Options","nosniff");
          headers.set("Cross-Origin-Resource-Policy","same-origin");
          headers.delete("X-Robots-Tag");
          return new Response(request.method==="HEAD"?null:asset.body,{status:asset.status,statusText:asset.statusText,headers});
        }
      }catch(error){console.error("Pages static asset lookup failed",String(error));}
    }
    if(legacyCmsPath||legacyMediaPath||legacyAssetPath){
      if(!env.LEGACY_CMS)return new Response("The CMS service is temporarily unavailable.",{status:503,headers:{"Cache-Control":"no-store","Retry-After":"300","X-Robots-Tag":"noindex, nofollow, noarchive","X-Content-Type-Options":"nosniff","Content-Type":"text/plain; charset=utf-8"}});
      const legacyResponse=await env.LEGACY_CMS.fetch(request);
      const headers=new Headers(legacyResponse.headers);
      if(legacyCmsPath){headers.set("Cache-Control","private, no-store");headers.set("X-Robots-Tag","noindex, nofollow, noarchive");}
      if(legacyAssetPath){if(legacyResponse.ok){headers.set("Cache-Control","public, max-age=31536000, immutable");headers.delete("X-Robots-Tag");}else headers.set("Cache-Control","no-store");}
      headers.set("X-Content-Type-Options","nosniff");
      return new Response(legacyResponse.body,{status:legacyResponse.status,statusText:legacyResponse.statusText,headers});
    }

    if(url.pathname===DARI_FONT_PATH)return serveDariFont(request);
    if(url.pathname===JS_PATH)return staticResponse(request,CLIENT_JS,"application/javascript; charset=utf-8");
    if(url.pathname===CSS_PATH)return staticResponse(request,STYLE+GUIDE_A11Y_STYLE,"text/css; charset=utf-8");
    if(url.pathname===TOOLS_BRAND_PATH)return staticResponse(request,TOOLS_BRAND_JS,"application/javascript; charset=utf-8");
    if(url.pathname==="/__th/health")return staticResponse(request,JSON.stringify({service:"toefl-house-edge-upgrade",version:1,pinned:"2026-11-09"}),"application/json; charset=utf-8");
    // Serve unchanged hashed static files locally; never proxy binary/font assets unnecessarily.
    if(["GET","HEAD"].includes(request.method)&&env&&env.ASSETS&&(
      url.pathname.startsWith("/assets/")||url.pathname==="/default-content.json"||
      /^\/(?:fa\/|ps\/)?(?:index|404)\.html$/.test(url.pathname)
    )){
      const asset=await env.ASSETS.fetch(request);
      if(asset.ok)return asset;
    }
    // Never proxy to the retired Pages origin. Unknown paths now fail locally and predictably.
    // In the composed worker, browser requests get the branded 404 page; API and
    // non-GET requests, and the raw edge worker, keep the plain local 404.
    if(["GET","HEAD"].includes(request.method)&&typeof v2NotFound==="function")return v2NotFound(request);
    return new Response("Not found",{status:404,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex","Content-Type":"text/plain; charset=utf-8"}});
  }
};

export default {async fetch(request,env,ctx){return thHarden(request,await thEdgeHandler.fetch(request,env,ctx));}};
