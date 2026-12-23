import test from "node:test";
import assert from "node:assert/strict";
import worker from "../dist/_worker.js";
const origin="https://toeflhouse.com";
const env={CAMPUS_ASSETS:{async fetch(){return new Response(null,{status:404})}}};
test("private-online-lessons redirects to canonical trilingual Private Online page",async()=>{
 for(const prefix of ["","fa/","ps/"]){
  const r=await worker.fetch(new Request(`${origin}/${prefix}courses/private-online-lessons/?utm_source=gbp`),env);
  assert.equal(r.status,301,prefix);
  assert.equal(r.headers.get("Location"),`${origin}/${prefix}courses/online-individual-zoom/?utm_source=gbp`);
  const page=await worker.fetch(new Request(`${origin}/${prefix}courses/online-individual-zoom/`),env);
  assert.equal(page.status,200,prefix);
  assert.match(await page.text(),/Google Meet/);
 }
});

// Retrigger preview after failure check.
// Retrigger production publish.
