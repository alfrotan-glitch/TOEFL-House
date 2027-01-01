import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.mjs";
import {runInNewContext} from "node:vm";

const canonical="https://toeflhouse.com";
const preview="https://f3d23a88.toeflhouse.pages.dev";

const nativeFetch=globalThis.fetch;
const nativeRewriter=globalThis.HTMLRewriter;
class FakeRewriter {
  constructor(){this.hooks=[];}
  on(selector,handler){this.hooks.push({selector,handler});return this;}
  transform(response){
    const hooks=this.hooks;
    const stream=new ReadableStream({async start(controller){
      let html=await response.text();
      for(const {selector,handler} of hooks){
        const injected=[];
        handler.element({append(str){injected.push(str);}});
        html=html.replace("</"+selector+">",injected.join("")+"</"+selector+">");
      }
      controller.enqueue(new TextEncoder().encode(html));
      controller.close();
    }});
    return new Response(stream,{status:200,headers:response.headers});
  }
}
async function withMocks(fn){
  let called=[];
  globalThis.fetch=async request=>{
    called.push({url:request.url,method:request.method,body:!["GET","HEAD"].includes(request.method)?await request.text():null});
    const h={"Content-Type":"text/html; charset=utf-8",
      "Content-Security-Policy":"default-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'",
      "X-Robots-Tag":"noindex, nofollow, noarchive",
      "Content-Length":"97","ETag":'"old-version"'};
    return new Response('<html><head><title>Original</title></head><body><h1>Preserved</h1></body></html>',{headers:h});
  };
  globalThis.HTMLRewriter=FakeRewriter;
  try{return await fn(called);}
  finally{globalThis.fetch=nativeFetch;globalThis.HTMLRewriter=nativeRewriter;}
}

test("health endpoint is public but does not touch upstream",async()=>{
  await withMocks(async called=>{
    const resp=await worker.fetch(new Request(canonical+"/__th/health"),{});
    assert.equal(resp.status,200);
    assert.equal((await resp.json()).pinned,"2026-11-09");
    assert.equal(called.length,0);
  });
});

test("the same-origin event script avoids PII and supports click types",async()=>{
  await withMocks(async()=>{
    const r=await worker.fetch(new Request(canonical+"/__th/engagement-v1.js"),{});
    const s=await r.text();
    assert.equal(r.status,200);
    assert.match(s,/sendBeacon/);
    assert.match(s,/querySelector\(\"#v2-program\"\)/);
    assert.match(s,/fromForm=selected&&selected.value/);
    assert.match(s,/fromQuery=new URLSearchParams/);
    assert.match(s,/\"whatsapp\"/);
    assert.match(s,/\"phone\"/);
    assert.match(s,/\"admissions\"/);
    assert.match(s,/location\.hostname!==\"toeflhouse\.com\"/);
    assert.doesNotMatch(s,/form\.elements|formData|localStorage/i);
  });
});

test("unhandled homepage path returns a local 404 without contacting the retired origin",async()=>{
  await withMocks(async called=>{
    const r=await worker.fetch(new Request(canonical+"/"),{});
    assert.equal(r.status,404);
    assert.equal(called.length,0);
    assert.match(r.headers.get("X-Robots-Tag"),/noindex/);
    assert.match(await r.text(),/Not found/);
  });
});

test("preview health response is noindex",async()=>{
  await withMocks(async()=>{
    const r=await worker.fetch(new Request(preview+"/__th/health"),{});
    assert.equal(r.status,200);
    assert.match(r.headers.get("X-Robots-Tag"),/noindex/);
    assert.match(await r.text(),/toefl-house-edge-upgrade/);
  });
});

test("preview is read-only: no production CMS mutation",async()=>{
  await withMocks(async called=>{
    const r=await worker.fetch(new Request(preview+"/api/admin/content",{
      method:"POST",headers:{"Content-Type":"application/json"},body:'{"name":"should-never-be-written"}'
    }),{});
    assert.equal(r.status,403);
    assert.equal(called.length,0);
  });
});

test("unknown production API paths fail locally instead of proxying to a deleted origin",async()=>{
  await withMocks(async called=>{
    const payload='{"test":true}';
    const r=await worker.fetch(new Request(canonical+"/api/private/action",{
      method:"POST",headers:{"Content-Type":"application/json"},body:payload
    }),{});
    assert.equal(r.status,404);
    assert.equal(called.length,0);
    assert.match(r.headers.get("X-Robots-Tag"),/noindex/);
  });
});

test("unknown legacy paths return a local 404 without weakening or fetching CSP",async()=>{
  await withMocks(async called=>{
    const r=await worker.fetch(new Request(canonical+"/legacy-retired-page/"),{});
    assert.equal(r.status,404);
    assert.equal(called.length,0);
    assert.match(r.headers.get("X-Robots-Tag"),/noindex/);
    assert.equal(r.headers.get("Content-Security-Policy"),null);
  });
});

test("preserved static assets use local ASSETS storage",async()=>{
  await withMocks(async called=>{
    const assets=[];
    const env={ASSETS:{fetch:async r=>{assets.push(r.url);return new Response("original font",{status:200})}}};
    const r=await worker.fetch(new Request(canonical+"/assets/fonts/NotoSansArabic-400.woff2"),env);
    assert.equal(await r.text(),"original font");
    assert.equal(assets.length,1);
    assert.equal(called.length,0);
  });
});

test("preview robots always noindex even for JSON",async()=>{
  await withMocks(async()=>{
    const r=await worker.fetch(new Request(preview+"/api/content"),{});
    assert.match(r.headers.get("X-Robots-Tag"),/noindex/);
  });
});


test("Legacy tools brand correction is scoped and does not touch data entry",async()=>{
 await withMocks(async()=>{
  const r=await worker.fetch(new Request(canonical+"/__th/tools-brand-v1.js"),{});
  assert.equal(r.status,200);
  const script=await r.text();
  assert.ok(script.includes("خانه موفقیت"));
  assert.ok(script.includes("document.createTreeWalker"));
  assert.ok(script.includes("MutationObserver"));
  assert.ok(script.includes("script,style,noscript,textarea,option"));
  for(const forbidden of ["fetch(","XMLHttpRequest","sendBeacon","localStorage","sessionStorage"])assert.ok(!script.includes(forbidden));
  const tools=await worker.fetch(new Request(canonical+"/fa/tools/"),{
   ASSETS:{fetch:async request=>new Response('<html><head><title>Student tools</title></head><body><main>Tools app</main></body></html>',{headers:{"Content-Type":"text/html; charset=utf-8"}})}
  });
  assert.equal(tools.status,200);
  assert.ok((await tools.text()).includes("tools-brand-v1.js"));
  const home=await worker.fetch(new Request(canonical+"/fa/"),{});
  assert.ok(!(await home.text()).includes("tools-brand-v1.js"));
 });
});

test("IndexNow verification is exact-host, read-only and not a search landing page",async()=>{
 const key="031eae0168934a01bd08407a30b4a739",path="/"+key+".txt";
 for(const method of ["GET","HEAD"]){
  const r=await worker.fetch(new Request(canonical+path,{method}),{});
  assert.equal(r.status,200);assert.equal(r.headers.get("Content-Type"),"text/plain; charset=utf-8");
  assert.match(r.headers.get("X-Robots-Tag"),/noindex/);
  assert.equal(await r.text(),method==="GET"?key:"");
 }
 for(const host of [preview,"https://lookalike.example"]){
  const r=await worker.fetch(new Request(host+path),{});assert.equal(r.status,404);
 }
 // www/legacy key-file requests permanently redirect to the canonical apex key file (OpenSEO www check).
 for(const host of ["https://www.toeflhouse.com","https://toeflhouse.pages.dev"]){
  const r=await worker.fetch(new Request(host+path),{});assert.equal(r.status,301,host);assert.equal(r.headers.get("Location"),canonical+path);
 }
 assert.equal((await worker.fetch(new Request(canonical+path,{method:"POST"}),{})).status,405);
 const robots=await worker.fetch(new Request(canonical+"/robots.txt"),{});
 const rules=await robots.text();
 assert.match(rules,/User-agent: \*/);assert.match(rules,/Allow: \//);
 assert.match(rules,/Disallow: \/admin\//);assert.match(rules,/Disallow: \/api\//);
 assert.doesNotMatch(rules,/^Disallow: \/$/m);
});

test("AI referral classification is exact-host and preserves campaign attribution without sending events",async()=>{
 const script=await (await worker.fetch(new Request(canonical+"/__th/engagement-v1.js"),{})).text();
 assert.ok(script.includes("var recent={};"));
 const probe=script.replace("var recent={};","globalThis.observedSource=source;var recent={};");
 const cases=[
 ["https://chatgpt.com/","", "chatgpt"],["https://chat.openai.com/","", "chatgpt"],
 ["https://gemini.google.com/","", "gemini"],["https://www.perplexity.ai/","", "perplexity"],
 ["https://copilot.microsoft.com/","", "copilot"],["https://claude.ai/","", "claude"],
 ["https://chatgpt.com.evil.example/","", "website"],["https://fakefacebook.com/","", "website"],
 ["https://www.google.com/","", "google"],["https://bing.com/","", "website"],
 ["https://chatgpt.com/","?utm_source=partner","partner"],["","?utm_source=chatgpt.com","chatgpt"],["","?utm_source=perplexity.ai","perplexity"],["","?utm_source=chatgpt.com.evil.example","website"],["","", "website"]
 ];
 for(const [referrer,search,want] of cases){
  const context={URL,URLSearchParams,location:{hostname:"toeflhouse.com",search,pathname:"/"},document:{referrer,addEventListener(){}},sessionStorage:{getItem(){return null},setItem(){}}};
  runInNewContext(probe,context);
  assert.equal(context.observedSource,want,referrer+" "+search);
 }
});


test("immutable preview robots are private, uncached and deny all crawling",async()=>{
 for(const host of [preview,"https://preview-qual-test.toeflhouse.pages.dev"]){
  for(const method of ["GET","HEAD"]){
   const response=await worker.fetch(new Request(host+"/robots.txt",{method}),{});
   assert.equal(response.status,200);
   assert.equal(response.headers.get("cache-control"),"private, no-store");
   assert.match(response.headers.get("x-robots-tag"),/\bnoindex\b/);
   assert.equal(await response.text(),method==="HEAD"?"":"User-agent: *\nDisallow: /\n");
  }
 }
 const live=await worker.fetch(new Request(canonical+"/robots.txt"),{});
 assert.equal(live.headers.get("x-robots-tag"),null);
 assert.match(await live.text(),/^Allow: \/$/m);
});

test("canonical short links redirect and /links serves the all-links asset",async()=>{
  const expected={
    "/wa":"https://wa.me/93794357509",
    "/fb":"https://www.facebook.com/toeflhouse",
    "/ig":"https://www.instagram.com/toeflhouse/",
    "/map":"https://www.google.com/maps/search/?api=1&query=TOEFL+House%2C+Maghaza+Station%2C+Dasht-e-Barchi%2C+Kabul"
  };
  for(const [path,target] of Object.entries(expected)){
    for(const variant of [path,path+"/"]){
      const r=await worker.fetch(new Request(canonical+variant),{});
      assert.equal(r.status,302,variant);
      assert.equal(r.headers.get("location"),target,variant);
    }
  }
  const env={ASSETS:{fetch:async request=>{
    assert.equal(new URL(request.url).pathname,"/links.html");
    return new Response("<html><title>ارتباط با تافل هوس</title>links</html>",{headers:{"Content-Type":"text/html; charset=utf-8"}});
  }}};
  for(const variant of ["/links","/links/"]){
    const r=await worker.fetch(new Request(canonical+variant),env);
    assert.equal(r.status,200,variant);
    const body=await r.text();assert.ok(body.includes("links"));assert.ok(body.includes("تافل هاوس"));assert.ok(!body.includes("تافل هوس"));
  }
});
