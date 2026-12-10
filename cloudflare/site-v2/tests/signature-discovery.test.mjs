import test from "node:test";
import assert from "node:assert/strict";
import worker from "../dist/_worker.js";
import {selectChangedUrls} from "../indexnow-notify.mjs";
const origin="https://toeflhouse.com";
const env={CAMPUS_ASSETS:{async fetch(){return new Response(null,{status:404})}}};
const get=(url,method="GET")=>worker.fetch(new Request(url,{method}),env);
const locs=async()=>[...(await (await get(origin+"/sitemap.xml")).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
test("all canonical pages have a complete linked identity, reciprocal languages, and indexable SSR",async()=>{
 const urls=await locs(); const pages=new Map();
 for(const url of urls){
  const res=await get(url);assert.equal(res.status,200,url);
  assert.doesNotMatch(res.headers.get("X-Robots-Tag")||"",/noindex/i,url);
  const html=await res.text();
  assert.match(html,/<main\b/);assert.match(html,/<h1\b/);
  const nodes=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(x=>JSON.parse(x[1]));
  const org=nodes.filter(n=>n["@id"]===origin+"/#organization");
  assert.equal(org.length,1,url);assert.ok(org[0]["@type"].includes("LocalBusiness"));
  assert.equal(org[0].address.addressLocality,"Kabul");assert.equal(org[0].address.addressCountry,"AF");
  assert.equal(nodes.filter(n=>n["@id"]===origin+"/#website").length,1,url);
  const page=nodes.filter(n=>n["@id"]===url+"#webpage");
  assert.equal(page.length,1,url);assert.equal(page[0].isPartOf["@id"],origin+"/#website");
  assert.equal(page[0].about["@id"],origin+"/#organization");
  const article=nodes.find(n=>n["@type"]==="Article");
  if(article)assert.equal(article.mainEntityOfPage["@id"],page[0]["@id"]);
  const course=nodes.find(n=>n["@type"]==="Course");
  if(course)assert.equal(course["@id"],url+"#course");
  const alt=Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(x=>[x[1],x[2]]));
  assert.deepEqual(Object.keys(alt).sort(),["en","fa-AF","ps-AF","x-default"]);
  pages.set(url,alt);
 }
 for(const [url,alt] of pages)for(const other of Object.values(alt)){
  assert.ok(pages.has(other),other);
  assert.deepEqual(pages.get(other),alt,url+" reciprocity");
 }
});
test("slashless canonical and legacy URLs redirect directly, preserving queries",async()=>{
 for(const url of await locs()){
  if(url===origin+"/")continue;
  const path=new URL(url).pathname.slice(0,-1);
  for(const base of [origin,"https://www.toeflhouse.com","https://toeflhouse.pages.dev"]){
   const r=await get(base+path+"?utm_source=check","HEAD");
   assert.equal(r.status,301,base+path);
   assert.equal(r.headers.get("Location"),url+"?utm_source=check");
  }
 }
});
test("sitemap and machine reference directory use identical URL inventory",async()=>{
 const sitemap=await locs();
 const text=(await (await get(origin+"/llms-full.txt")).text()).split("## Complete Canonical Route Directory")[1];
 const urls=text.trim().split("\n").map(x=>x.replace(/^- /,""));
 assert.deepEqual(urls.sort(),sitemap.sort());
});
test("IndexNow accepts only explicit canonical URLs already present in the live sitemap",()=>{
 const changed=origin+"/fa/guides/english-for-beginners/";
 const xml=`<urlset><url><loc>${origin}/</loc></url><url><loc>${changed}</loc></url></urlset>`;
 assert.deepEqual(selectChangedUrls([changed,changed],xml),[changed]);
 for(const bad of ["https://example.com/","https://toeflhouse.com/?foo=1","https://toeflhouse.com/#hash","https://toeflhouse.com/not-in-sitemap/"]){
  assert.throws(()=>selectChangedUrls([bad],xml));
 }
});
test("preview remains noindex and disallows crawling",async()=>{
 const base="https://preview.toeflhouse.pages.dev";
 assert.match((await get(base+"/fa/")).headers.get("X-Robots-Tag"),/noindex/);
 assert.match(await (await get(base+"/robots.txt")).text(),/Disallow: \/$/m);
});

test("lastmod only accepts actual editorial evidence, known routes and valid dates",async()=>{
 const {reviewedRevisions}=await import("../seo-revisions.mjs");
 const routes=["/","/fa/"],today="2026-12-05";
 assert.deepEqual(reviewedRevisions({},routes,today),{});
 assert.deepEqual(reviewedRevisions({"/fa/":{date:"2026-12-04",evidence:"review record"}},routes,today),{"/fa/":"2026-12-04"});
 for(const bad of [{"/":{date:"2026-12-06",evidence:"review"}},{"/":{date:"2026-02-30",evidence:"review"}},{"/":{date:today}},{"/unknown/":{date:today,evidence:"review"}}])assert.throws(()=>reviewedRevisions(bad,routes,today));
});
