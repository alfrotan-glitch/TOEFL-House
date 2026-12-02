import assert from "node:assert/strict";
import test from "node:test";
import {origin,routes,verifyPublicPages} from "./smoke.mjs";
function fixture(change=()=>null){
 const calls=[];
 const request=async(url,opts)=>{
  calls.push(url);assert.equal(opts.redirect,"manual");
  const row=routes.find(x=>origin+x.path===url);
  if(url===origin+"/sitemap.xml"){
   const urls=[...routes.map(x=>origin+x.path),...Array.from({length:72},(_,i)=>origin+"/fixture-"+i+"/")];
   return new Response("<urlset>"+urls.map(u=>"<url><loc>"+u+"</loc></url>").join("")+"</urlset>");
  }
  assert.ok(row,"Unexpected network request");
  const html='<html lang="'+row.lang+'" dir="'+row.dir+'"><head><title>Fixture</title><link rel="canonical" href="'+url+'"></head><body><h1>Fixture</h1></body></html>';
  return change(row,html)||new Response(html,{headers:{"content-type":"text/html"}});
 };
 return {calls,request};
}
test("canonical nine-page smoke and sitemap never fetch CMS",async()=>{
 const {calls,request}=fixture();const result=await verifyPublicPages(request);
 assert.equal(result.results.length,9);assert.equal(result.sitemapUrls,81);
 assert.equal(result.publicCms.status,"BLOCKED");
 assert.equal(calls.length,10);assert.ok(calls.every(u=>u.startsWith(origin+"/")&&!u.includes("/api/")));
});
test("rejects redirect, incorrect locale and accidental noindex",async()=>{
 for(const bad of [()=>new Response(null,{status:301}),(_,h)=>new Response(h.replace('lang="en"','lang="fa-AF"'),{headers:{"content-type":"text/html"}}),(_,h)=>new Response(h,{headers:{"content-type":"text/html","x-robots-tag":"noindex"}})]){
  await assert.rejects(verifyPublicPages(fixture(bad).request));
 }
});
