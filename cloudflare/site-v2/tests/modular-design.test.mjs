import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import worker from "../dist/_worker.js";
const read=name=>readFile(new URL("../"+name,import.meta.url),"utf8");
const names=["01-foundation.css","02-home-hero.css","03-program-catalog.css","04-editorial-responsive.css","05-motion.css"];
const compact=src=>src.replace(/\/\*[\s\S]*?\*\//g,"").split("\n").map(line=>line.trim()).join("");
test("Modular design builds in deterministic cascade order and preserves the public CSS contracts",async()=>{
 const editorial=compact([await read("editorial.css"),...await Promise.all(names.map(name=>read("design/"+name)))].join("\n"));
 const css=compact(await read("site.css"))+editorial;
 for(const [path,expected] of [["site.css",css],["editorial.css",editorial]]){
  const res=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/"+path),{});
  assert.equal(res.status,200);
  assert.equal(await res.text(),expected);
 }
 assert.ok(css.indexOf("--th-motion-fast:160ms")<css.indexOf("@keyframes th-v3-rise"));
});
test("V5 complementary program rows retain responsive spans and mobile admissions reservation",async()=>{
 const catalog=await read("design/03-program-catalog.css");
 assert.match(catalog,/@media\(min-width:1000px\)/);
 assert.match(catalog,/grid-column:1\/-1;grid-template-columns:48px minmax/);
 assert.match(await read("design/04-editorial-responsive.css"),/\.course-card\{grid-column:span 12/);
 assert.doesNotMatch(await read("design/04-editorial-responsive.css"),/\.admissions-formbox\{min-height:0/);
});
