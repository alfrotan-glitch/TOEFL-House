import test from "node:test";
import assert from "node:assert/strict";
import {waitForPreview,previewRobotsDenyAll,waitForPreviewRoutes,waitForProductionRoutes} from "../pages-preview-readiness.mjs";
import {PUBLIC_PATHS} from "../public-route-contract.mjs";
const base="https://abcd1234.toeflhouse.pages.dev";
const sitemap="<urlset>"+Array.from({length:108},(_,i)=>
 "<url><loc>https://toeflhouse.com/route-"+i+"/</loc></url>").join("")+"</urlset>";
const xml=()=>new Response(sitemap,{headers:{"content-type":"application/xml"}});
const robots=()=>new Response("User-agent: *\nDisallow: /\n");
function opts(fetchImpl){return {fetchImpl,attempts:3,intervalMs:0,sleep:async()=>{},report:()=>{}};}
test("retries temporary 404 on the exact immutable preview",async()=>{
 const calls=[];
 await waitForPreview(base,opts(async(url,init)=>{
  calls.push(url);assert.equal(init.redirect,"manual");
  if(calls.length===1)return new Response(null,{status:404});
  return url.endsWith("/sitemap.xml")?xml():robots();
 }));
 assert.deepEqual(calls,[base+"/sitemap.xml",base+"/sitemap.xml",base+"/robots.txt"]);
});
test("persistent 404 refuses",async()=>{
 let n=0;
 await assert.rejects(waitForPreview(base,opts(async()=>{n++;return new Response(null,{status:404});})),/not ready.*404/);
 assert.equal(n,3);
});
test("redirect or auth failure refuses immediately",async()=>{
 for(const status of [301,401,403]){
  let n=0;await assert.rejects(waitForPreview(base,opts(async()=>{n++;return new Response(null,{status});})),/readiness refused/);
  assert.equal(n,1);
 }
});
test("wrong canonical or route count cannot pass",async()=>{
 for(const body of [sitemap.replaceAll("toeflhouse.com","toeflhouse.pages.dev"),"<urlset/>"])
  await assert.rejects(waitForPreview(base,opts(async()=>new Response(body,{headers:{"content-type":"application/xml"}}))),/sitemap identity/);
});
test("indexable preview refuses",async()=>{
 await assert.rejects(waitForPreview(base,opts(async(url)=>url.endsWith("/sitemap.xml")?xml():new Response("User-agent: *\nAllow: /"))),/indexing/);
});
test("live or foreign or branch-alias origin refuses",async()=>{
 for(const origin of ["https://toeflhouse.com","https://toeflhouse.pages.dev","https://abcd.example.com","https://preview-qual.toeflhouse.pages.dev"])
  await assert.rejects(waitForPreview(origin,opts(async()=>{throw Error("must not fetch");})),/Invalid immutable/);
});

test("robots policy must deny all bots, with no Allow exceptions",()=>{
 assert.equal(previewRobotsDenyAll("User-agent: *\r\nDisallow: / \r\n"),true);
 assert.equal(previewRobotsDenyAll("User-agent: SpecialBot\nDisallow: /\nUser-agent: *\nAllow: /"),false);
 assert.equal(previewRobotsDenyAll("User-agent: *\nDisallow: /\nAllow: /guides/"),false);
});
test("temporary wrong robots policy retries without bypassing the gate",async()=>{
 let robotsCalls=0;
 await waitForPreview(base,opts(async(url)=>{
  if(url.endsWith("/sitemap.xml"))return xml();
  return ++robotsCalls===1?new Response("User-agent: *\nAllow: /"):robots();
 }));
 assert.equal(robotsCalls,2);
});


function routeResponse(url,{status=200,noindex=true,wrongCanonical=false}={}){
 const p=new URL(url).pathname;
 if(status!==200)return new Response(null,{status});
 return new Response('<link rel="canonical" href="https://toeflhouse.com'+
  (wrongCanonical?"/wrong/":p)+'"><link href="/__th/v2/site.css">',
  {headers:{"content-type":"text/html","x-robots-tag":noindex?"noindex":""}});
}
test("all 108 exact routes must pass two consecutive sweeps after a partial 404",async()=>{
 const visits=new Map();
 await waitForPreviewRoutes(base,{...opts(async(url,init)=>{
  assert.equal(new URL(url).origin,base);
  assert.equal(init.redirect,"manual");
  if(url.endsWith("/sitemap.xml"))return xml();
  if(url.endsWith("/robots.txt"))return robots();
  const n=(visits.get(url)||0)+1;visits.set(url,n);
  return routeResponse(url,{status:url.endsWith("/route-0/")&&n===1?404:200});
 })});
 assert.equal(visits.size,108);
 assert.ok([...visits.values()].every(n=>n===3));
});
test("persistent route 404 refuses rather than publishing",async()=>{
 await assert.rejects(waitForPreviewRoutes(base,opts(async url=>
  url.endsWith("/sitemap.xml")?xml():url.endsWith("/robots.txt")?robots():routeResponse(url,{status:url.endsWith("/route-0/")?404:200}))),
  /not consistently ready/);
});
test("200 without canonical or noindex cannot pass route readiness",async()=>{
 for(const wrong of [{wrongCanonical:true},{noindex:false}]){
  await assert.rejects(waitForPreviewRoutes(base,opts(async url=>
   url.endsWith("/sitemap.xml")?xml():url.endsWith("/robots.txt")?robots():routeResponse(url,wrong))),/not consistently ready/);
 }
});
test("route readiness refuses untrusted origins and sitemap query strings",async()=>{
 await assert.rejects(waitForPreviewRoutes("https://toeflhouse.com",opts(async()=>xml())),/Invalid immutable/);
 await assert.rejects(waitForPreviewRoutes(base,opts(async()=>new Response(
  sitemap.replace("/route-0/","/route-0/?unexpected=1")))),/Invalid route readiness sitemap/);
});

test("transient discovery 404 after prior readiness resets the full sweep",async()=>{
 let scans=0,html=0;
 await waitForPreviewRoutes(base,{...opts(async url=>{
  if(url.endsWith("/sitemap.xml"))return ++scans===2?new Response(null,{status:404}):xml();
  if(url.endsWith("/robots.txt"))return robots();
  html++;return routeResponse(url);
 }),attempts:4});
 assert.equal(scans,4);assert.equal(html,324);
});
test("persistent discovery failures never reach a successful sweep",async()=>{
 for(const status of [404,429,503]){
  let calls=0;
  await assert.rejects(waitForPreviewRoutes(base,opts(async()=>{
   calls++;return new Response(null,{status});
  })),/not consistently ready/);
  assert.equal(calls,3);
 }
});
test("robots becomes unsafe between clean route sweeps",async()=>{
 let scans=0,html=0;
 await waitForPreviewRoutes(base,{...opts(async url=>{
  if(url.endsWith("/sitemap.xml"))return xml();
  if(url.endsWith("/robots.txt"))return ++scans===2?new Response("User-agent: *\nAllow: /"):robots();
  html++;return routeResponse(url);
 }),attempts:4});
 assert.equal(scans,4);assert.equal(html,324);
});

const production="https://toeflhouse.com",revision="abcdef123456";
const prodSitemap="<urlset>"+PUBLIC_PATHS.map(path=>"<url><loc>"+production+path+"</loc></url>").join("")+"</urlset>";
const prodXml=()=>new Response(prodSitemap,{headers:{"content-type":"application/xml"}});
const prodRobots=()=>new Response("User-agent: *\nAllow: /\nDisallow: /admin/\n");
function prodRoute(url,{status=200,stale=false,noindex=false}={}){
 if(status!==200)return new Response(null,{status});
 return new Response('<link rel="canonical" href="'+url+'"><link href="/__th/v2/site.css?v='+(stale?"old":revision)+'">',{headers:{"content-type":"text/html","x-robots-tag":noindex?"noindex":""}});
}
test("Production waits for two clean exact-inventory sweeps after temporary new-route 404",async()=>{
 const visits=new Map();
 await waitForProductionRoutes(production,revision,opts(async(url,init)=>{
  assert.equal(new URL(url).origin,production);assert.equal(init.redirect,"manual");
  if(url.endsWith("/sitemap.xml"))return prodXml();
  if(url.endsWith("/robots.txt"))return prodRobots();
  const n=(visits.get(url)||0)+1;visits.set(url,n);
  return prodRoute(url,{status:url.endsWith("/programs/")&&n===1?404:200});
 }));
 assert.equal(visits.size,PUBLIC_PATHS.length);assert.ok([...visits.values()].every(n=>n===3));
});
test("Persistent public 404, stale revision and noindex cannot pass production readiness",async()=>{
 for(const bad of [{status:404},{stale:true},{noindex:true}]){
  await assert.rejects(waitForProductionRoutes(production,revision,opts(async url=>url.endsWith("/sitemap.xml")?prodXml():url.endsWith("/robots.txt")?prodRobots():prodRoute(url,url.endsWith("/programs/")?bad:{}))),/not consistently ready/);
 }
});
test("Production readiness rejects foreign origins and malformed revision",async()=>{
 await assert.rejects(waitForProductionRoutes(base,revision,opts(async()=>{throw Error("must not fetch")})),/Invalid production/);
 await assert.rejects(waitForProductionRoutes(production,"old",opts(async()=>{throw Error("must not fetch")})),/Invalid production asset revision/);
});
