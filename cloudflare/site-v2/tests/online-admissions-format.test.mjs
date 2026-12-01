import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {ATTRIBUTION_POLICY} from "../../analytics/attribution-policy.mjs";
const source=readFileSync(new URL("../site.js",import.meta.url),"utf8");
function scenario(search,stored=null){
 const handlers={},drafts=[];
 const option=(value,textContent)=>({value,textContent,disabled:false,getAttribute(){return ""}});
 function select(values,initial){
  const options=values.map(x=>option(...x));
  return {options,value:initial,get selectedOptions(){return options.filter(x=>x.value===this.value)}};
 }
 const program=select([["","Choose"],["general-english","General English"],["online-individual-zoom","Private online"]],"");
 const format=select([["campus","In person"],["online","Google Meet"]],"campus");
 const time=select([["flexible","Flexible"],["morning","Morning"]],"flexible");
 const link={href:"/fa/admissions/",getAttribute(){return this.href},setAttribute(key,value){if(key==="href")this.href=value}};
 const form={querySelector(s){return {"#v2-program":program,"#v2-format":format,"#v2-when":time}[s]||null},addEventListener(type,fn){(handlers[type]??=[]).push(fn)},getAttribute(n){return n==="data-locale"?"en":n==="data-number"?"93794357509":null},checkValidity(){return true}};
 const location={search,hash:"",pathname:"/admissions/",href:"https://toeflhouse.pages.dev/admissions/"+search,origin:"https://toeflhouse.pages.dev"};
 const document={getElementById(id){return id==="v2-enquiry-form"?form:null},querySelector(){return null},querySelectorAll(){return [link]},createElement(){return {style:{},setAttribute(){},click(){drafts.push(new URL(this.href))},remove(){}}},body:{appendChild(){}}};
 let memory=stored;
 const sessionStorage={getItem(){return memory},setItem(k,v){memory=v},removeItem(){memory=null}};
 runInNewContext(source,{document,location,URLSearchParams,URL,sessionStorage,TH_ATTRIBUTION_POLICY:ATTRIBUTION_POLICY,console});
 return {program,format,time,link,drafts,get stored(){return memory},change(){for(const fn of handlers.change)fn({})},submit(){for(const fn of handlers.submit)fn({preventDefault(){}})}};
}
test("online-only program corrects conflicting direct link and language state",()=>{
 const x=scenario("?program=online-individual-zoom&format=campus&when=morning");
 assert.equal(x.format.value,"online");
 assert.equal(x.format.options[0].disabled,true);
 assert.match(x.link.href,/program=online-individual-zoom&format=online&when=morning/);
 x.format.value="campus";x.submit();
 assert.match(x.drafts[0].searchParams.get("text"),/Learning format: Google Meet/);
});
test("switching out of private online restores earlier format without restricting other programs",()=>{
 const x=scenario("?program=general-english&format=campus");
 x.program.value="online-individual-zoom";x.change();
 assert.equal(x.format.value,"online");
 assert.equal(x.format.options[0].disabled,true);
 x.program.value="general-english";x.change();
 assert.equal(x.format.value,"campus");
 assert.equal(x.format.options[0].disabled,false);
 x.format.value="online";x.change();
 x.program.value="online-individual-zoom";x.change();
 x.program.value="general-english";x.change();
 assert.equal(x.format.value,"online");
});

test("unrecognised attribution is not persisted or copied into language links or WhatsApp drafts",()=>{
 const x=scenario("?program=general-english&utm_source=0700123456&utm_campaign=synthetic-person-name",JSON.stringify({source:"0700123456",campaign:"synthetic-person-name"}));
 assert.equal(x.stored,null);assert.doesNotMatch(x.link.href,/0700123456|synthetic-person-name/);
 x.submit();assert.doesNotMatch(x.drafts[0].searchParams.get("text"),/0700123456|synthetic-person-name/);
});
test("old unclassified session values are removed before use",()=>{
 const x=scenario("?program=general-english",JSON.stringify({source:"0700123456",campaign:"synthetic-person-name"}));
 assert.equal(x.stored,null);x.submit();assert.doesNotMatch(x.drafts[0].searchParams.get("text"),/0700123456|synthetic-person-name/);
});
test("fixed campaign categories remain in session, language links and unsent draft",()=>{
 const x=scenario("?program=general-english&utm_source=facebook&utm_campaign=qaws_1405_semester");
 assert.deepEqual(JSON.parse(x.stored),{source:"facebook",campaign:"qaws_1405_semester"});
 assert.match(x.link.href,/utm_source=facebook/);assert.match(x.link.href,/utm_campaign=qaws_1405_semester/);
 x.submit();assert.match(x.drafts[0].searchParams.get("text"),/qaws_1405_semester/);
});
