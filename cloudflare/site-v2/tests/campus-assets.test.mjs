import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {createHash} from "node:crypto";
test("Owner campus assets retain verified exact bytes",async()=>{
 for(const [name,size,hash] of [
 ["toefl-campus-1536.webp",171346,"4047738117299f7102f9faee0242f0e3a2b1fe459a429797c762a055ae57f17f"],
 ["toefl-campus-640.webp",70286,"2e4d83b3f39f44cce6e5e0ec921fcaa69f132d77496b33a7447290a714388464"]]){
  const b=await readFile(new URL("../campus-assets/"+name,import.meta.url));assert.equal(b.length,size);assert.equal(b.toString("ascii",8,12),"WEBP");assert.equal(createHash("sha256").update(b).digest("hex"),hash);
 }
});
