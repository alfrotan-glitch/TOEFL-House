// Public V2 routes return a Response when handled and null to preserve legacy
// edge routing. The build composes this module at the explicit edge hook.
async function v2Route(request,env,url){
 if(noindex(url.hostname)&&!["GET","HEAD","OPTIONS"].includes(request.method))return new Response("Preview is read-only",{status:403,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
 if(url.pathname==="/api/content")return v2PublicContent(request,env);
 if(url.pathname==="/sitemap.xml"&&["GET","HEAD"].includes(request.method)){
  const cms=await v2Cms(env);
  // When availability cannot be established, do not advertise a stale catalog.
  if(cms.cmsStatus==="fallback")return new Response(request.method==="HEAD"?null:"Sitemap temporarily unavailable",{status:503,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","Retry-After":"300","X-Robots-Tag":"noindex"}});
  const response=v2PublicSitemap(request,cms);
  response.headers.set("Cache-Control","no-cache, no-store, must-revalidate");
  return response;
 }
 // Pages canonicalizes index.html to its directory; do not discard that
 // redirect from an ASSETS lookup or return a misleading branded 404.
 const indexTarget={"/index.html":"/","/fa/index.html":"/fa/","/ps/index.html":"/ps/"}[url.pathname];
 if(indexTarget&&["GET","HEAD"].includes(request.method)){
  const headers={"Location":indexTarget+url.search,"Cache-Control":"no-store"};
  if(noindex(url.hostname))headers["X-Robots-Tag"]="noindex, nofollow, noarchive";
  return new Response(null,{status:308,headers});
 }
 const homeLocale=url.pathname==="/"?"en":url.pathname==="/fa/"?"fa":url.pathname==="/ps/"?"ps":null;
 if(homeLocale){
  const page=await v2Home(request,env,homeLocale);
  if(page)return page;
 }
 const parts=url.pathname.split("/").filter(Boolean);
 const routeLocale=["fa","ps"].includes(parts[0])?parts.shift():"en";
 if(parts[0]==="courses"&&parts.length===2&&V2_PUBLIC_COURSES.includes(parts[1])){
  const page=await v2Detail(request,env,routeLocale,"course",parts[1]);
  if(page)return page;
 }
 if(parts[0]==="guides"&&(parts.length===1||(parts.length===2&&V2_GUIDE_SLUGS.includes(parts[1])))){
  const page=await v2Guides(request,env,routeLocale,parts[1]||null);
  if(page)return page;
 }
 if(parts[0]==="admissions"&&parts.length===1){
  const page=await v2Detail(request,env,routeLocale,"admissions",null);
  if(page)return page;
 }
 if(url.pathname==="/__th/v2/brand.webp"){
  const image=staticResponse(request,Uint8Array.from(atob(V2_LOGO_DATA),c=>c.charCodeAt(0)),"image/webp",V2_LOGO_REV);
  if(!noindex(url.hostname))image.headers.delete("X-Robots-Tag");
  return image;
 }
 // Incomplete planner prototype: only enabled deliberately on a noindex host.
 // This flag does not prove CMS/binding isolation and is not release approval.
 if(env?.TOOLS_PLANNER_PREVIEW==="1"&&url.hostname.endsWith(".toeflhouse.pages.dev")&&noindex(url.hostname)&&["/tools","/tools/","/fa/tools","/fa/tools/","/ps/tools","/ps/tools/"].includes(url.pathname))return v2ScorePlanner(request,env,routeLocale);
 if(url.pathname==="/__th/v2/score-planner.js")return staticResponse(request,V2_SCORE_JS,"application/javascript; charset=utf-8",V2_SCORE_REV);
 if(url.pathname==="/__th/v2/editorial.css")return staticResponse(request,V2_EDITION_CSS,"text/css; charset=utf-8",V2_EDITION_REV);
 if(url.pathname==="/__th/v2/site.css")return staticResponse(request,V2_CSS,"text/css; charset=utf-8",V2_REV);
 if(url.pathname==="/__th/v2/site.js")return staticResponse(request,V2_JS,"application/javascript; charset=utf-8",V2_REV);
 if(["/tools","/tools/","/fa/tools","/fa/tools/","/ps/tools","/ps/tools/"].includes(url.pathname)&&!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
 return null;
}
