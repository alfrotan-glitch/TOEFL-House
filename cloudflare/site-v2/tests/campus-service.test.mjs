import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
import {createCampusAssetWorker} from "../campus-assets/serve.mjs";
test("Internal asset service preserves bytes and serves only GET/HEAD on two exact paths",async()=>{
 const images={};for(const w of [640,1536]){
  const name="toefl-campus-"+w+".webp";
  images["/assets/campus/"+name]=await readFile(new URL("../campus-assets/"+name,import.meta.url));
 }
 const worker=createCampusAssetWorker(images);
 for(const [path,bytes] of Object.entries(images)){
  const url="https://toeflhouse.com"+path;
  const r=await worker.fetch(new Request(url));assert.equal(r.status,200);assert.equal(r.headers.get("Content-Type"),"image/webp");
  assert.equal(createHash("sha256").update(Buffer.from(await r.arrayBuffer())).digest("hex"),createHash("sha256").update(bytes).digest("hex"));
  const h=await worker.fetch(new Request(url,{method:"HEAD"}));assert.equal(h.status,200);assert.equal(h.headers.get("Content-Length"),String(bytes.length));assert.equal(await h.text(),"");
  assert.equal((await worker.fetch(new Request(url,{method:"POST"}))).status,405);
 }
 assert.equal((await worker.fetch(new Request("https://toeflhouse.com/admin/"))).status,404);
});
