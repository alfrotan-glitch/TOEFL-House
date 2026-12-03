import test from "node:test";
import assert from "node:assert/strict";
import {waitForPreview,previewRobotsDenyAll} from "../pages-preview-readiness.mjs";
const base="https://abcd1234.toeflhouse.pages.dev";
const sitemap="<urlset>"+Array.from({length:81},(_,i)=>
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
