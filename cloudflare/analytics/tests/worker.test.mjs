import test from "node:test";
import assert from "node:assert/strict";
import worker from "../worker.mjs";

function testContext() {
  const written = [];
  const pending = [];
  const env = {
    EVENTS: {
      prepare(sql) {
        assert.match(sql, /INSERT INTO conversion_clicks/);
        return {
          bind(...args) {
            return {
              async run() { written.push(args); return { success: true }; }
            };
          }
        };
      }
    }
  };
  const ctx = { waitUntil(promise) { pending.push(promise); } };
  return { env, ctx, written, pending };
}
const base = "https://toefl-house-conversions.alfrotan2.workers.dev";

test("health check responds without storing a conversion", async () => {
  const x = testContext();
  const r = await worker.fetch(new Request(base + "/health"), x.env, x.ctx);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).ok, true);
  assert.deepEqual(x.written, []);
});

test("admissions link redirects and records date, campaign, source and course", async () => {
  const x = testContext();
  const r = await worker.fetch(new Request(base + "/apply?s=facebook&c=launch2026&p=toefl-preparation"), x.env, x.ctx);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("Location"), "https://toeflhouse.com/admissions/");
  await Promise.all(x.pending);
  assert.equal(x.written.length, 1);
  assert.equal(x.written[0][1], "admissions");
  assert.equal(x.written[0][2], "facebook");
  assert.equal(x.written[0][3], "other");
  assert.equal(x.written[0][4], "toefl-preparation");
});

test("HEAD redirects without inflating click counts", async () => {
  const x = testContext();
  const r = await worker.fetch(new Request(base + "/wa", {method:"HEAD"}), x.env, x.ctx);
  assert.equal(r.status, 302);
  assert.equal(x.pending.length, 0);
  assert.deepEqual(x.written, []);
});

test("telephone link retains official destination", async () => {
  const x = testContext();
  const r = await worker.fetch(new Request(base + "/call"), x.env, x.ctx);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("Location"), "tel:+93745651844");
  await Promise.all(x.pending);
  assert.equal(x.written[0][1], "phone");
});

test("unknown campaign labels are grouped without preserving their contents", async () => {
  const x = testContext();
  await worker.fetch(new Request(base + "/wa?s=x%20y&c=bad%3Bdrop&p=ok"), x.env, x.ctx);
  await Promise.all(x.pending);
  assert.equal(x.written[0][2], "other");
  assert.equal(x.written[0][3], "other");
  assert.equal(x.written[0][4], "other");
});

test("in-page event endpoint blocks other origins", async () => {
  const x = testContext();
  const r = await worker.fetch(new Request(base + "/e", {
    method:"POST",headers:{"Origin":"https://evil.example","Content-Type":"application/json"},
    body:JSON.stringify({action:"whatsapp"})
  }), x.env, x.ctx);
  assert.equal(r.status,403);
  assert.equal(x.written.length,0);
});

test("in-page event from website may count a click", async () => {
  const x = testContext();
  const r = await worker.fetch(new Request(base + "/e", {
    method:"POST",headers:{"Origin":"https://toeflhouse.pages.dev","Content-Type":"application/json"},
    body:JSON.stringify({action:"whatsapp",source:"website",campaign:"homepage",course:"all"})
  }), x.env, x.ctx);
  assert.equal(r.status,204);
  assert.equal(x.written[0][1],"whatsapp");
});


test("new official domain and existing domain have exact, reflected CORS access", async () => {
  for (const origin of ["https://toeflhouse.com", "https://toeflhouse.pages.dev"]) {
    const x = testContext();
    const preflight = await worker.fetch(new Request(base + "/e", {
      method: "OPTIONS", headers: {"Origin": origin, "Access-Control-Request-Method": "POST"}
    }), x.env, x.ctx);
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), origin);
    assert.equal(preflight.headers.get("Vary"), "Origin");
    assert.equal(x.written.length, 0);
    const event = await worker.fetch(new Request(base + "/e", {
      method: "POST", headers: {"Origin": origin, "Content-Type": "application/json"},
      body: JSON.stringify({action: "admissions"})
    }), x.env, x.ctx);
    assert.equal(event.status, 204);
    assert.equal(event.headers.get("Access-Control-Allow-Origin"), origin);
    assert.equal(event.headers.get("Vary"), "Origin");
    assert.equal(x.written.length, 1);
  }
});

test("preview, lookalike, insecure, null and missing origins cannot record events", async () => {
  for (const origin of ["https://preview.toeflhouse.pages.dev", "https://toeflhouse.com.evil.example", "http://toeflhouse.com", "https://www.toeflhouse.com", "null", null]) {
    const x = testContext();
    for (const method of ["OPTIONS", "POST"]) {
      const headers = {"Content-Type": "application/json"};
      if (origin !== null) headers.Origin = origin;
      const r = await worker.fetch(new Request(base + "/e", {
        method, headers, ...(method === "POST" ? {body: JSON.stringify({action: "admissions"})} : {})
      }), x.env, x.ctx);
      assert.equal(r.status, 403, String(origin) + " " + method);
      assert.equal(r.headers.get("Access-Control-Allow-Origin"), null);
      assert.equal(x.written.length, 0);
    }
  }
});


test("admissions HEAD goes directly to official domain without recording a click", async () => {
  const x = testContext();
  const r = await worker.fetch(new Request(base + "/apply?s=facebook&next=https%3A%2F%2Fevil.example", {method:"HEAD"}), x.env, x.ctx);
  assert.equal(r.status, 302);
  assert.equal(r.headers.get("Location"), "https://toeflhouse.com/admissions/");
  assert.equal(x.pending.length, 0);
  assert.deepEqual(x.written, []);
});


test("all conversion endpoints aggregate only fixed categories, not arbitrary identifiers", async () => {
  const values=["0700123456","synthetic-person-name","x@example.invalid","", "qaws_1405_semester"];
  for(const value of values) {
    for(const path of ["/wa","/call","/apply","/e"]) {
      const x=testContext();
      const query=new URLSearchParams({s:value,c:value,p:value});
      const request=path==="/e"?new Request(base+path,{method:"POST",headers:{Origin:"https://toeflhouse.com","Content-Type":"application/json"},body:JSON.stringify({action:"whatsapp",source:value,campaign:value,course:value})}):new Request(base+path+"?"+query);
      const response=await worker.fetch(request,x.env,x.ctx);await Promise.all(x.pending);
      assert.equal(response.status,path==="/e"?204:302);
      assert.equal(x.written.length,1);
      const expected=value===""?["website","site_cta","all"]:value==="qaws_1405_semester"?["other",value,"other"]:["other","other","other"];
      assert.deepEqual(x.written[0].slice(2,5),expected);
    }
  }
});

test("recognised categories and all seven courses remain distinct",async()=>{
 for(const course of ["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training","online-individual-zoom"]){
  const x=testContext();await worker.fetch(new Request(base+"/apply?s=facebook&c=qaws_1405_semester&p="+course),x.env,x.ctx);await Promise.all(x.pending);
  assert.deepEqual(x.written[0].slice(2,5),["facebook","qaws_1405_semester",course]);
 }
});

test("storage exceptions do not leak synthetic sensitive details into application logs",async()=>{
  const original=console.error,logs=[];
  console.error=(...args)=>logs.push(args.join(' '));
  try{
    const env={EVENTS:{prepare(){throw Error('PRIVATE_SYNTHETIC_IDENTIFIER_0700123456')}}};
    const pending=[],ctx={waitUntil(p){pending.push(p)}};
    const post=await worker.fetch(new Request(base+'/e',{method:'POST',headers:{Origin:'https://toeflhouse.com','Content-Type':'application/json'},body:JSON.stringify({action:'whatsapp',source:'0700123456',campaign:'synthetic-person-name'})}),env,ctx);
    assert.equal(post.status,503);
    const redirect=await worker.fetch(new Request(base+'/apply?s=0700123456&c=synthetic-person-name'),env,ctx);
    assert.equal(redirect.status,302);await Promise.all(pending);
    assert.deepEqual(logs,['Conversion storage failed','Conversion storage failed']);
  }finally{console.error=original;}
});
