import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import worker from "../dist/_worker.js";
const css=await (await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),{})).text();
const source=await readFile(new URL("../landing.mjs",import.meta.url),"utf8");
test("V3 design uses distinct editorial hero and keeps the official red palette",()=>{
 assert.match(css,/\.home-editorial \.hero-copy\{background:transparent;color:var\(--th-ink\)/);
 assert.match(css,/\.home-editorial \.hero-actions \.button-primary\{background:var\(--red-dark\);color:#fff/);
 assert.match(css,/\.home-editorial #course-general-english\{background:var\(--red-dark\)/);
});
test("V3 catalog has large primary paths and responsive secondary cards",()=>{
 assert.match(css,/\.home-editorial \.courses-grid\{grid-template-columns:repeat\(12,minmax\(0,1fr\)\)/);
 assert.match(css,/\.home-editorial #course-general-english,\.home-editorial #course-academic-english\{grid-column:span 6/);
 assert.match(css,/\.home-editorial \.course-card\{grid-column:span 12/);
});
test("V3 respects reduced motion and does not force content opacity to zero",()=>{
 assert.match(css,/@media\(prefers-reduced-motion:no-preference\)\{[^@]*@keyframes th-v3-rise/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{[^}]*\.hero h1[^}]*animation:none!important/);
 assert.doesNotMatch(css,/@keyframes th-v3-rise\{[^}]*opacity:0/);
});
test("V3 preserves hero CTA and campaign and groups score attribution",()=>{
 const hero=source.slice(source.indexOf("function v2HomeHero("),source.indexOf("function v2HomeOnline("));
 assert.ok(hero.indexOf("<h1>")<hero.indexOf("semester-hero-pill"));
 assert.ok(hero.includes("admissions/")&&hero.includes("#programs")&&hero.includes("#semester-qaws-1405"));
 assert.ok(source.includes('class="result-attribution"'));
});
