import test from "node:test";
import assert from "node:assert/strict";
import worker from "../dist/_worker.js";

const books=["got-it-series","active-skills-for-reading","contemporary-topics","longman-academic-writing"];
const canonical="https://toeflhouse.pages.dev";
const fixture={programs:["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training","online-individual-zoom"].map(id=>({id,title:id,summary:"Example course",duration:"2 months"}))};
const env={CMS_DB:{prepare(sql){return {async first(){return {
 body:JSON.stringify(sql.includes("pashto_content")?fixture:{locales:{en:fixture,fa:fixture},media:{},timetable:{}}),revision:1
};}};}}};

for(const prefix of ["/","/fa/","/ps/"]){
 test("book guides, course links, semantics and exercises at "+prefix,async()=>{
  const get=async path=>(await worker.fetch(new Request(canonical+prefix+path),env)).text();
  const hub=await get("guides/");
  assert.equal(hub.split('id="book-library-title"').length-1,1);
  const courses=await Promise.all(["general-english","academic-english"].map(id=>get("courses/"+id+"/")));
  for(const [index,slug] of books.entries()){
   const path="guides/"+slug+"/",href=prefix+path;
   assert.ok(hub.includes('href="'+href+'"'));
   assert.ok(courses[index===0?0:1].includes('href="'+href+'"'));
   const html=await get(path);
   assert.ok(html.includes('rel="canonical" href="'+canonical+href+'"'));
   assert.ok(html.includes('id="book-notes"')&&html.includes('for="book-notes"'));
   assert.ok(html.includes('<details class="book-feedback">'));
   assert.ok(!html.includes('name="book-notes"'));
   assert.ok(html.includes('href="'+prefix+'admissions/?program='+ (index===0?'general-english':'academic-english') +'"'));
   const head=await worker.fetch(new Request(canonical+href,{method:"HEAD"}),env);
   assert.equal(head.status,200);
   assert.equal(await head.text(),"");
  }
 });
}
