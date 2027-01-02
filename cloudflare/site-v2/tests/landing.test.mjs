import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import worker from "../dist/_worker.js";
const allIds=["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training","online-individual-zoom"];
const main={
 locales:{
  en:{programs:allIds.map((id,i)=>({id,title:"English program "+i,summary:"Program details",duration:id==="toefl-preparation"?"4 months":"2 months"})),stats:{graduates:"6,000+",graduatesLabel:"Graduates",toeflTakers:"500+",toeflLabel:"Candidates",universityAdmissions:"100+",universityLabel:"Admissions"},faq:{items:[{q:"Is placement free?",a:"Yes"},{q:"Email required?",a:"No"},{q:"Online available?",a:"By arrangement"}]}},
  fa:{programs:allIds.map((id,i)=>({id,title:"کورس "+i,summary:"معلومات کورس",duration:id==="toefl-preparation"?"۴ ماه":"۲ ماه"})),stats:{graduates:"۶۰۰۰+",graduatesLabel:"فارغان",toeflTakers:"۵۰۰+",toeflLabel:"شاگردان",universityAdmissions:"۱۰۰+",universityLabel:"پذیرش"},faq:{items:[{q:"آیا تعیین سطح رایگان است؟",a:"بلی"},{q:"آیا ایمیل ضروری است؟",a:"نخیر"},{q:"آیا صنف آنلاین است؟",a:"با هماهنگی"}]}}
 }
};
const ps={programs:allIds.map((id,i)=>({id,title:"پروګرام "+i,summary:"زده کړې",duration:id==="toefl-preparation"?"څلور میاشتې":"دوه میاشتې"})),statistics:[{value:"۶۰۰۰+",label:"فارغان"},{value:"۵۰۰+",label:"شاګردان"},{value:"۱۰۰+",label:"منل شوي"}],faq:{items:[{q:"آیا سویې معلومول وړیا دي؟",a:"هو"},{q:"آیا ایمیل پکار دی؟",a:"نه"},{q:"آنلاین زده‌کړه",a:"هو"}]}};
const reads=[];
function env(testMain=main,testPs=ps){
 return{CMS_DB:{prepare(sql){
  assert.match(sql,/SELECT body,revision/);
  reads.push(sql);
  return{async first(){return {body:JSON.stringify(sql.includes("pashto_content")?testPs:testMain),revision:40}}};
 }}};
}
for(const [route,lang,dir] of [["/","en","ltr"],["/fa/","fa-AF","rtl"],["/ps/","ps-AF","rtl"]]){
 test("full trilingual V2 SSR "+route,async()=>{
  const r=await worker.fetch(new Request("https://toeflhouse.com"+route),env());
  assert.equal(r.status,200);
  assert.match(r.headers.get("Content-Type"),/text\/html/);
  assert.equal(r.headers.get("Content-Language"),lang);
  assert.equal(r.headers.get("X-Robots-Tag"),null);
  const html=await r.text();
  assert.match(html,new RegExp('<html lang="'+lang+'" dir="'+dir+'">'));
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  assert.equal((html.match(/class="course-card /g)||[]).length,7);
  const eapCard=html.match(/<article id="course-academic-english" class="course-card [^"]*">([\s\S]*?)<\/article>/);
  assert.ok(eapCard,"EAP catalog card must exist");
  assert.match(eapCard[1],/<bdi class="course-full-name" lang="en" dir="ltr">EAP \(English for Academic Purposes\)<\/bdi>/);
  assert.ok(eapCard[1].includes('href="'+(route==="/"?"/":route)+'courses/academic-english/"'),"EAP link must retain locale");
  assert.match(html,/4 months|۴ ماه|څلور میاشتې/);
  assert.match(html,/v2\/site\.css/);
  assert.match(html,/v2\/site\.js/);
  assert.match(html,/engagement-v1\.js/);
  assert.match(html,/<link rel="canonical"/);
  assert.match(html,/https:\/\/toeflhouse\.com/);
  assert.match(html,/footer-cta/);
  assert.doesNotMatch(html,/صنف‌های آموزشی دارای فیس|درسی ټولګي فیس لري|Tuition applies to courses|course tuition is separate|It does not make course tuition free/i);
  assert.doesNotMatch(html,/href="\/(?:fa\/|ps\/)?tools\/"/);
  assert.match(html,/href="\/(?:fa\/|ps\/)?admissions\/"/);
  assert.match(html,/<script type="application\/ld\+json">/);
  assert.doesNotMatch(html,/500 Internal Server Error/);
  assert.doesNotMatch(html,/the-toefl-house\\.pages\\.dev/);
  assert.doesNotMatch(html,/Figures reported by TOEFL House|آمار منتشرشده توسط تافل هاوس|د خانه موفقیت خپاره کړي شمېرې|The course itself is not free|01:01/,"No editorial/design leftovers in public content");
 });
}
test("Preview home is noindex but visible",async()=>{
 const r=await worker.fetch(new Request("https://v2.toeflhouse.pages.dev/fa/"),env());
 assert.equal(r.status,200);assert.match(r.headers.get("X-Robots-Tag"),/noindex/);
});
test("HEAD home does not download HTML",async()=>{
 const r=await worker.fetch(new Request("https://toeflhouse.com/ps/",{method:"HEAD"}),env());
 assert.equal(r.status,200);assert.equal(await r.text(),"");
});
test("new CSS, JS are local, security-hardened assets",async()=>{
 for(const [p,type] of [["site.css","text/css"],["site.js","javascript"]]){
  const r=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/"+p),env());
  assert.equal(r.status,200);assert.match(r.headers.get("Content-Type"),new RegExp(type));
  assert.match(r.headers.get("X-Robots-Tag"),/noindex/);
  assert.ok((await r.text()).length>400);
 }
});
test("CMS DB failure keeps the standalone homepage available without an upstream proxy",async()=>{
 const orig=globalThis.fetch;let calls=0;
 globalThis.fetch=async()=>{calls++;return new Response("retired origin must not be contacted",{status:500});};
 try{
  const r=await worker.fetch(new Request("https://toeflhouse.com/"),{});
  assert.equal(r.status,200);
  assert.match(await r.text(),/<h1>/);
  assert.equal(calls,0);
 }finally{globalThis.fetch=orig;}
});
test("V2 home does not reveal user data from CMS",async()=>{
 const r=await worker.fetch(new Request("https://toeflhouse.com/"),env());
 const html=await r.text();
 assert.ok(!html.includes("password_hash"));
 assert.ok(!html.includes("session_token"));
 assert.ok(!html.includes("admin_secret"));
});


for(const [prefix,lang] of [["/","en"],["/fa/","fa-AF"],["/ps/","ps-AF"]]){
 test("Course details preserve four-month TOEFL and semantic SEO in "+prefix,async()=>{
  const req=new Request("https://toeflhouse.com"+prefix+"courses/toefl-preparation/");
  const r=await worker.fetch(req,env());
  assert.equal(r.status,200);
  assert.equal(r.headers.get("Content-Language"),lang);
  assert.equal(r.headers.get("X-Robots-Tag"),null);
  const html=await r.text();
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  assert.match(html,/TOEFL/);
  assert.match(html,/4 months|۴ ماه|څلور میاشتې/);
  assert.match(html,/<link rel="canonical"/);
  assert.match(html,/application\/ld\+json/);
  assert.match(html,/"@type":"Course"/);
  assert.match(html,/v2\/site\.css/);
  assert.match(html,new RegExp('href="'+prefix+'admissions/'));
 });
 test("Admissions page offers no-email WhatsApp only funnel in "+prefix,async()=>{
  const req=new Request("https://toeflhouse.com"+prefix+"admissions/?program=special-speaking");
  const r=await worker.fetch(req,env());
  assert.equal(r.status,200);
  const html=await r.text();
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  assert.match(html,/id="v2-enquiry-form"/);
  for(const action of ["desktop-apply","mobile-quick-apply","mobile-apply","footer-cta"]){
   assert.ok(html.includes(action+'" href="#assessment-form"'),action+" should keep the form state");
  }
  assert.match(html,/id="assessment-form" tabindex="-1"/);
  assert.match(html,/id="assessment-fields" hidden><form/);
  assert.match(html,/id="assessment-contact"><a[^>]+href="https:\/\/wa\.me\/93794357509"/);
  assert.doesNotMatch(html,/Tuition is charged separately|فیس صنف‌های آموزشی جداگانه است|درسي ټولګي فیس لري|tuition is payable for courses|صنف‌ها فیس دارند|درسي ټولګي فیس لري/);
  if(prefix==="fa/")assert.ok(html.includes("Grammar (۱۶ درس)"),"Dari Special Speaking book details");
  if(prefix==="ps/")assert.ok(html.includes("Grammar ۱۶ درسي کتاب"),"Pashto Special Speaking book details");
  if(prefix==="")assert.ok(html.includes("16-lesson Grammar book"),"English Special Speaking book details");
  assert.match(html,/name="program"/);
  assert.match(html,/name="format"/);
  assert.match(html,/name="when"/);
  assert.match(html,/wa\.me\/93794357509/);
  assert.doesNotMatch(html,/<input[^>]+type="email"/);
  assert.doesNotMatch(html,/<input[^>]+type="password"/);
  assert.match(html,/<link rel="canonical"/);
 });
 test("Legacy tools route is safely disabled and noindexed in "+prefix,async()=>{
  const route=prefix+"tools/";
  const r=await worker.fetch(new Request("https://toeflhouse.com"+route),{});
  assert.equal(r.status,503);
  assert.match(await r.text(),/temporarily unavailable/i);
  assert.match(r.headers.get("X-Robots-Tag")||"",/noindex/);
 });
}

test("Course language switcher retains current program, and all subpage menu links target existing home anchors",async()=>{
 const r=await worker.fetch(new Request("https://toeflhouse.com/fa/courses/toefl-preparation/"),env());
 const html=await r.text();
 assert.match(html,/href="\/courses\/toefl-preparation\/"/);
 assert.match(html,/href="\/fa\/courses\/toefl-preparation\/"/);
 assert.match(html,/href="\/ps\/courses\/toefl-preparation\/"/);
 assert.match(html,/href="\/fa\/programs\//);
 assert.match(html,/href="\/fa\/about\//);
 assert.match(html,/href="\/fa\/#online"/);
 assert.match(html,/href="\/fa\/#faq"/);
});
test("Admissions language switcher retains admissions context",async()=>{
 const r=await worker.fetch(new Request("https://toeflhouse.com/ps/admissions/"),env());
 const html=await r.text();
 assert.match(html,/href="\/admissions\/"/);
 assert.match(html,/href="\/fa\/admissions\/"/);
 assert.match(html,/href="\/ps\/admissions\/"/);
 assert.match(html,/href="\/ps\/programs\/"/);
});

test("Public editor changes to address and hours appear in V2 footer without source rebuild",async()=>{
 const custom=structuredClone(main);
 custom.locales.fa.contact={title:"آدرس جدید کورس",address:"CMS_DYNAMIC_ADDRESS_QA",operatingHours:"CMS_DYNAMIC_HOURS_QA"};
 const r=await worker.fetch(new Request("https://toeflhouse.com/fa/"),env(custom));
 const html=await r.text();
 assert.match(html,/CMS_DYNAMIC_ADDRESS_QA/);
 assert.match(html,/CMS_DYNAMIC_HOURS_QA/);
 const d=await worker.fetch(new Request("https://toeflhouse.com/fa/courses/toefl-preparation/"),env(custom));
 const page=await d.text();
 assert.match(page,/CMS_DYNAMIC_ADDRESS_QA/);
 assert.match(page,/CMS_DYNAMIC_HOURS_QA/);
});
test("Both marketing assets use fingerprinted URLs so old CSS and JS cannot persist after release",async()=>{
 const r=await worker.fetch(new Request("https://toeflhouse.com/"),env());
 const html=await r.text();
 const css=html.match(/\/__th\/v2\/site\.css\?v=([a-f0-9]{12})/);
 const js=html.match(/\/__th\/v2\/site\.js\?v=([a-f0-9]{12})/);
 assert.ok(css,"Missing content-hash CSS");
 assert.ok(js,"Missing content-hash JS");
 assert.equal(css[1],js[1]);
 const file=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css?v="+css[1]),env());
 assert.equal(file.status,200);
 assert.match(file.headers.get("Cache-Control")||"",/immutable/);
});
test("Learning guides are reachable from main header and footer in all languages",async()=>{
 for(const prefix of ["/","/fa/","/ps/"]){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+prefix),env());
  const html=await r.text();
  assert.ok(html.includes('href="'+prefix+'guides/"'),"Missing guides: "+prefix);
 }
});


test("Afghan Dari V2 public marketing uses the current TOEFL House name",async()=>{
 const home=await worker.fetch(new Request("https://toeflhouse.com/fa/"),env());
 const html=await home.text();
 assert.match(html,/<title>کورس زبان انگلیسی و آمادگی تافل در برچی، کابل \| تافل هاوس<\/title>/);
 assert.match(html,/تافل هاوس/);
 const admissions=await worker.fetch(new Request("https://toeflhouse.com/fa/admissions/"),env());
 assert.match(await admissions.text(),/تافل هاوس/);
});

test("Malformed URL hash does not crash the student menu or enrolment script",async()=>{
 const {runInNewContext}=await import("node:vm");
 const client=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.js"),env());
 const source=await client.text();
 const handlers=[];
 const menu={querySelectorAll(){return []},open:false,contains(){return true}};
 runInNewContext(source,{
  location:{hash:"#%not-valid",pathname:"/fa/",search:"",replace(){throw Error("Unexpected redirect")}},
  document:{
   querySelector(selector){return selector===".mobile-menu"?menu:null},
   getElementById(){return null},
   addEventListener(type){handlers.push(type)}
  },
  URLSearchParams,decodeURIComponent,sessionStorage:{setItem(){},getItem(){return null}}
 });
 assert.ok(handlers.includes("keydown"),"Mobile navigation handlers must still initialize");
});


test("General English exposes five school levels, realistic AFN tuition and Oxford book-level distinction in EN/FA/PS",async()=>{
 const cases=[
  {path:"/courses/general-english/",two:"2 instructors",monthly:"500 AFN",semester:"1,000 AFN",total:"4,500 AFN",free:"Free"},
  {path:"/fa/courses/general-english/",two:"۲ استاد",monthly:"۵۰۰ افغانی",semester:"۱٬۰۰۰ افغانی",total:"۴٬۵۰۰ افغانی",free:"رایگان"},
  {path:"/ps/courses/general-english/",two:"۲ ښوونکي",monthly:"۵۰۰ افغانۍ",semester:"۱٬۰۰۰ افغانۍ",total:"۴٬۵۰۰ افغانۍ",free:"وړیا"}
 ];
 for(const c of cases){
  const res=await worker.fetch(new Request("https://toeflhouse.com"+c.path),env());
  assert.equal(res.status,200,c.path);
  const html=await res.text();
  assert.match(html,/id="general-english-details"/,c.path);
  assert.match(html,/id="ge-fees-title"/,c.path);
  assert.match(html,/Got it!/);
  assert.match(html,/Oxford University Press/);
  assert.ok(html.includes(c.two),c.path+" two instructors");
  assert.ok(html.includes(c.monthly),c.path+" monthly AFN 500");
  assert.ok(html.includes(c.semester),c.path+" semester AFN 1000");
  assert.ok(html.includes(c.total),c.path+" optional complete path AFN 4500");
  assert.ok(html.includes(c.free),c.path+" free assessment");
  for(const level of ["Pre-Starter","Starter","Prep One","Prep Two","Prep Three"]){
   assert.ok(html.includes('>'+level+'</h4>'),c.path+" "+level);
  }
  assert.equal((html.match(/class="ge-stage"/g)||[]).length,5,"Exactly five stages");
  assert.equal((html.match(/class="ge-faq"/g)||[]).length,3,"Three useful FAQs");
  assert.ok(html.includes("Got it! Level 3"),"Four publisher book levels explained");
  assert.doesNotMatch(html,/class="ge-references"/,"Internal bibliography not displayed to visitors");
  assert.ok(html.includes("Speaking"),"Dedicated Speaking chapter");
  assert.match(html,/admissions\/\?program=general-english/,"GE placement CTA");
  assert.doesNotMatch(html,/<img[^>]+(?:got-it|gotit|oxford-cover)/i,"No unlicensed Oxford images");
 }
});

test("General English editorial is localized, coherent and preserves the CMS schedule without mutation",async()=>{
 const edited=structuredClone(main),p=structuredClone(ps);
 for(const lang of ["en","fa"]){const x=edited.locales[lang].programs[0];Object.assign(x,{summary:"STALE_GE_SUMMARY",details:"STALE_GE_DETAILS",duration:"STALE_GE_DURATION",levels:"STALE_GE_LEVELS",schedule:"GE_CMS_SCHEDULE"});}
 Object.assign(p.programs[0],{summary:"STALE_GE_SUMMARY",details:"STALE_GE_DETAILS",duration:"STALE_GE_DURATION",levels:"STALE_GE_LEVELS",schedule:"GE_CMS_SCHEDULE"});
 const cases=[
  ["/courses/general-english/","General English","1–2 months per stage","A practical foundation for your next step","Listen with understanding","General English Courses in Kabul"],
  ["/fa/courses/general-english/","انگلیسی عمومی","۱ تا ۲ ماه برای هر سطح","بنیادی استوار برای گام بعدی شما","شنیدن و درک بهتر پیام‌ها","کورس انگلیسی عمومی در کابل"],
  ["/ps/courses/general-english/","عمومي انګلیسي","د هرې کچې لپاره ۱ تر ۲ میاشتو","د راتلونکي ګام لپاره پیاوړی بنسټ","د پیغامونو ښه اورېدل او درک","په کابل کې د عمومي انګلیسي کورس"]
 ];
 for(const [path,title,duration,overview,skill,seo] of cases){
  const res=await worker.fetch(new Request("https://toeflhouse.com"+path),env(edited,p));
  assert.equal(res.status,200);
  const html=await res.text();
  assert.ok(html.includes("<h1>"+title+"</h1>"),path);
  for(const value of [duration,overview,skill,seo,"GE_CMS_SCHEDULE"])assert.ok(html.includes(value),path+" "+value);
  assert.doesNotMatch(html,/STALE_GE_(SUMMARY|DETAILS|DURATION|LEVELS)/);
  assert.equal((html.match(/class="ge-stage"/g)||[]).length,5);
  assert.equal((html.match(/class="ge-faq"/g)||[]).length,3);
 }
 assert.equal(edited.locales.en.programs[0].summary,"STALE_GE_SUMMARY");
 assert.equal(p.programs[0].details,"STALE_GE_DETAILS");
});

test("General English premium introduction and five distinct learning focuses are visible in each locale",async()=>{
 const cases=[
  ["/courses/general-english/","English for life. A foundation for what comes next.",["Discover the basics","Connect in everyday English","Express connected ideas","Communicate more independently","Prepare for your next challenge"]],
  ["/fa/courses/general-english/","انگلیسی برای زندگی؛ بنیادی برای آینده.",["آشنایی با پایه‌های زبان","ارتباط در موقعیت‌های روزمره","بیان افکار با جمله‌های مرتبط","مکالمهٔ مستقل‌تر","آمادگی برای گام بعدی"]],
  ["/ps/courses/general-english/","د ژوند لپاره انګلیسي؛ د راتلونکي لپاره بنسټ.",["د ژبې له بنسټ سره اشنايي","په ورځنیو حالاتو کې خبرې","د تړلو نظریو بیان","لا خپلواکې خبرې","راتلونکي ګام ته چمتووالی"]]
 ];
 for(const [path,tagline,focuses] of cases){
  const response=await worker.fetch(new Request("https://toeflhouse.com"+path),env());
  assert.equal(response.status,200);
  const html=await response.text();
  assert.ok(html.includes('<p class="ge-hero-tagline"><strong>'+tagline+"</strong>"),path);
  assert.equal((html.match(/id="ge-pathway"/g)||[]).length,1,path);
  assert.match(html,/href="#ge-pathway"/,path);
  assert.match(html,/class="ge-cta"/,path);
  for(const focus of focuses)assert.ok(html.includes("<strong>"+focus+"</strong>"),path+" "+focus);
  assert.equal((html.match(/<h1>/g)||[]).length,1,path);
 }
});

test("General English presents all four distinct skills in a localized accessible section",async()=>{
 const cases=[
  ["/courses/general-english/",["Listening","Speaking","Reading","Writing"]],
  ["/fa/courses/general-english/",["شنیدن (Listening)","مکالمه (Speaking)","خواندن (Reading)","نوشتن (Writing)"]],
  ["/ps/courses/general-english/",["اورېدل (Listening)","خبرې کول (Speaking)","لوستل (Reading)","لیکل (Writing)"]]
 ];
 for(const [path,skills] of cases){
  const res=await worker.fetch(new Request("https://toeflhouse.com"+path),env());
  assert.equal(res.status,200);
  const html=await res.text();
  assert.equal((html.match(/id="ge-skills-title"/g)||[]).length,1,path);
  const section=html.match(/<section class="ge-stages-block" aria-labelledby="ge-skills-title">([\s\S]*?)<\/section>/);
  assert.ok(section,path);
  assert.equal((section[1].match(/<article class="ge-fact">/g)||[]).length,4,path);
  for(const skill of skills)assert.ok(section[1].includes("<h4>"+skill+"</h4>"),path+" "+skill);
 }
});

test("General English supplement is exclusive to General English; other courses unchanged",async()=>{
 for(const route of ["/courses/toefl-preparation/","/fa/courses/academic-english/","/ps/courses/special-speaking/"]){
  const res=await worker.fetch(new Request("https://toeflhouse.com"+route),env());
  assert.equal(res.status,200);
  const html=await res.text();
  assert.doesNotMatch(html,/id="general-english-details"/,route);
 }
});
test("General English course preview remains noindex and HEAD has no body",async()=>{
 const q=await worker.fetch(new Request("https://abc12345.toeflhouse.pages.dev/fa/courses/general-english/"),env());
 assert.equal(q.status,200);
 assert.match(q.headers.get("X-Robots-Tag"),/noindex/);
 const h=await worker.fetch(new Request("https://toeflhouse.com/ps/courses/general-english/",{method:"HEAD"}),env());
 assert.equal(h.status,200);
 assert.equal(await h.text(),"");
});

test("Published CMS historical name uses visitor brand without modifying saved data",async()=>{
 const fa=structuredClone(main);
 fa.locales.fa.faq.items[0].a="بلی، در خانه موفقیت تعیین سطح رایگان است.";
 const pashto=structuredClone(ps);
 pashto.faq.items[0].a="په خانه موفقیت کې د سویې معلومول وړیا دي.";
 const [faResponse,psResponse]=await Promise.all([
  worker.fetch(new Request("https://toeflhouse.com/fa/"),env(fa,pashto)),
  worker.fetch(new Request("https://toeflhouse.com/ps/"),env(fa,pashto))
 ]);
 assert.match(await faResponse.text(),/در تافل هاوس تعیین سطح رایگان است/);
 assert.match(await psResponse.text(),/په تافل هاوس کې د سویې معلومول وړیا دي/);
 assert.equal(fa.locales.fa.faq.items[0].a,"بلی، در خانه موفقیت تعیین سطح رایگان است.");
});

test("Public course and admissions pages remove legacy branding and internal-version wording",async()=>{
 const updated=structuredClone(main);
 updated.locales.fa.programs[0].details="در خانه موفقیت معلومات داخلی مرکز";
 const pashto=structuredClone(ps);
 pashto.programs[0].details="په خانه موفقیت کې د کورس معلومات";
 for(const [path,site] of [
  ["/fa/courses/general-english/",updated],
  ["/ps/courses/general-english/",updated],
  ["/ps/admissions/",updated],
  ["/fa/admissions/",updated],
  ["/admissions/",updated]
 ]){
  const response=await worker.fetch(new Request("https://toeflhouse.com"+path),env(updated,pashto));
  assert.equal(response.status,200,path);
  const html=await response.text();
  assert.doesNotMatch(html,/خانه موفقیت|View original student form|فورم قبلی|پخوانی فورم/,path);
  assert.match(html,/TOEFL HOUSE/,path);
 }
 assert.ok(updated.locales.fa.programs[0].details.includes("خانه موفقیت"),"Original CMS remains unchanged");
});

test("Legacy published timetable blurbs use a consistent, verifiable public schedule",async()=>{
 const e=structuredClone(main),p=structuredClone(ps);
 e.locales.en.contact={operatingHours:"Teaching: Saturday–Thursday · Men: 6:20 AM–5:50 PM · Women: 6:30 AM–5:40 PM · Friday: Closed"};
 e.locales.fa.contact={operatingHours:"جلسات درسی: شنبه الی پنج‌شنبه · برادران: ۶:۲۰ صبح تا ۵:۵۰ شام · خواهران: ۶:۳۰ صبح تا ۵:۴۰ شام · جمعه: رخصت"};
 p.contact={hours:"شنبه تر پنجشنبې: سهار ۶:۲۰ تر ماښام ۶:۰۰؛ جمعه رخصتي، ځانګړي پروګرامونه جلا اعلانېږي"};
 for(const path of ["/","/fa/","/ps/"]){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+path),env(e,p));
  const html=await r.text();
  assert.equal(r.status,200,path);
  assert.doesNotMatch(html,/6:20 AM–5:50 PM|۶:۲۰ صبح تا ۵:۵۰ شام|سهار ۶:۲۰ تر ماښام ۶:۰۰/);
  assert.match(html,/[Tt]ea break 7:50–8:10 AM|وقفهٔ چای ۷:۵۰ تا ۸:۱۰ صبح|د چای دمه سهار ۷:۵۰ تر ۸:۱۰/);
  assert.doesNotMatch(html,/6:30 AM–5:10 PM|۶:۳۰ صبح تا ۵:۱۰|سهار ۶:۳۰ تر ماښام ۵:۱۰|\"opens\":\"06:30\"|\"closes\":\"17:10\"/);
 }
 p.contact.hours="د نوې دورې مهالوېش CMS_EDITED_HOURS";
 const page=await worker.fetch(new Request("https://toeflhouse.com/ps/"),env(e,p));
 assert.match(await page.text(),/CMS_EDITED_HOURS/);
});

test("Homepage renders the published seven-shift timetable from CMS in all languages",async()=>{
 const shifts=[
  {id:"shift-1",timeEn:"Men 6:20 – 7:30 AM · Women 6:30 – 7:40 AM",timeFa:"برادران: ۶:۲۰ – ۷:۳۰ صبح · خواهران: ۶:۳۰ – ۷:۴۰ صبح",open:true,popular:true},
  {id:"shift-2",timeEn:"Men 7:50 – 9:00 AM · Women 8:00 – 9:10 AM",timeFa:"برادران: ۷:۵۰ – ۹:۰۰ صبح · خواهران: ۸:۰۰ – ۹:۱۰ صبح",open:true,popular:true},
  {id:"shift-3",timeEn:"Men 9:10 – 10:20 AM · Women 9:20 – 10:30 AM",timeFa:"برادران: ۹:۱۰ – ۱۰:۲۰ قبل از ظهر · خواهران: ۹:۲۰ – ۱۰:۳۰ قبل از ظهر",open:true,popular:false},
  {id:"shift-4",timeEn:"Men 10:30 – 11:40 AM · Women 10:40 – 11:50 AM",timeFa:"برادران: ۱۰:۳۰ – ۱۱:۴۰ قبل از ظهر · خواهران: ۱۰:۴۰ – ۱۱:۵۰ قبل از ظهر",open:true,popular:false},
  {id:"shift-5",timeEn:"Men 2:00 – 3:10 PM · Women 1:50 – 3:00 PM",timeFa:"برادران: ۲:۰۰ – ۳:۱۰ بعد از ظهر · خواهران: ۱:۵۰ – ۳:۰۰ بعد از ظهر",open:true,popular:true},
  {id:"shift-6",timeEn:"Men 3:20 – 4:30 PM · Women 3:10 – 4:20 PM",timeFa:"برادران: ۳:۲۰ – ۴:۳۰ عصر · خواهران: ۳:۱۰ – ۴:۲۰ عصر",open:true,popular:true},
  {id:"shift-7",timeEn:"Men 4:40 – 5:50 PM · Women 4:30 – 5:40 PM",timeFa:"برادران: ۴:۴۰ – ۵:۵۰ شام · خواهران: ۴:۳۰ – ۵:۴۰ شام",open:false,popular:true}
 ];
 const e=structuredClone(main);e.timetable=shifts;
 const cases=[
  ["/",["6:40 – 7:50 AM","8:10 – 9:20 AM","9:20 – 10:30 AM","10:30 – 11:40 AM","1:30 – 2:40 PM","2:40 – 3:50 PM","3:50 – 5:00 PM","tea break 7:50–8:10 AM","Shift 1","Shift 7"]],
  ["/fa/",["۶:۴۰ – ۷:۵۰ صبح","۸:۱۰ – ۹:۲۰ صبح","۹:۲۰ – ۱۰:۳۰ قبل از ظهر","۱۰:۳۰ – ۱۱:۴۰ قبل از ظهر","۱:۳۰ – ۲:۴۰ بعد از ظهر","۲:۴۰ – ۳:۵۰ بعد از ظهر","۳:۵۰ – ۵:۰۰ عصر","وقفهٔ چای ۷:۵۰ تا ۸:۱۰ صبح","شیفت ۱","شیفت ۷"]],
  ["/ps/",["۶:۴۰ – ۷:۵۰ سهار","۸:۱۰ – ۹:۲۰ سهار","۹:۲۰ – ۱۰:۳۰ سهار","۱۰:۳۰ – ۱۱:۴۰ سهار","۱:۳۰ – ۲:۴۰ ماسپښین","۲:۴۰ – ۳:۵۰ ماسپښین","۳:۵۰ – ۵:۰۰ ماسپښین","د چای دمه سهار ۷:۵۰ تر ۸:۱۰","شفټ ۱","شفټ ۷"]]
 ];
 for(const [path,terms] of cases){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+path),env(e,ps));
  assert.equal(r.status,200,path);
  const html=await r.text();
  assert.equal((html.match(/id="schedule"/g)||[]).length,1,path+" needs exactly one timetable section");
  assert.equal((html.match(/class="schedule-row/g)||[]).length,7,path+" needs seven shifts");
  assert.equal((html.match(/class="schedule-popular"/g)||[]).length,0,path+" must not display unverified demand badges");
  assert.equal((html.match(/<bdi dir="auto">/g)||[]).length>=14,true,path+" needs isolated schedule times");
  assert.match(html,/id="course-general-english" class="course-card course-foundation"/);
  assert.ok(html.indexOf('class="stats-wrap"')<html.indexOf('id="programs"'),path+" trust section should precede programs");
  assert.equal((html.match(/class="schedule-full"/g)||[]).length,1,path+" needs one closed shift");
  for(const term of terms)assert.ok(html.includes(term),path+" missing "+term);
 }
 const approved=[{"id":"shift-1","timeEn":"Men 6:40 – 7:50 AM · Women 6:40 – 7:50 AM","timeFa":"برادران: ۶:۴۰ – ۷:۵۰ صبح · خواهران: ۶:۴۰ – ۷:۵۰ صبح"},{"id":"shift-2","timeEn":"Men 8:10 – 9:20 AM · Women 8:10 – 9:20 AM","timeFa":"برادران: ۸:۱۰ – ۹:۲۰ صبح · خواهران: ۸:۱۰ – ۹:۲۰ صبح"},{"id":"shift-3","timeEn":"Men 9:20 – 10:30 AM · Women 9:20 – 10:30 AM","timeFa":"برادران: ۹:۲۰ – ۱۰:۳۰ قبل از ظهر · خواهران: ۹:۲۰ – ۱۰:۳۰ قبل از ظهر"},{"id":"shift-4","timeEn":"Men 10:30 – 11:40 AM · Women 10:30 – 11:40 AM","timeFa":"برادران: ۱۰:۳۰ – ۱۱:۴۰ قبل از ظهر · خواهران: ۱۰:۳۰ – ۱۱:۴۰ قبل از ظهر"},{"id":"shift-5","timeEn":"Men 1:30 – 2:40 PM · Women 1:30 – 2:40 PM","timeFa":"برادران: ۱:۳۰ – ۲:۴۰ بعد از ظهر · خواهران: ۱:۳۰ – ۲:۴۰ بعد از ظهر"},{"id":"shift-6","timeEn":"Men 2:40 – 3:50 PM · Women 2:40 – 3:50 PM","timeFa":"برادران: ۲:۴۰ – ۳:۵۰ بعد از ظهر · خواهران: ۲:۴۰ – ۳:۵۰ بعد از ظهر"},{"id":"shift-7","timeEn":"Men 3:50 – 5:00 PM · Women 3:50 – 5:00 PM","timeFa":"برادران: ۳:۵۰ – ۵:۰۰ عصر · خواهران: ۳:۵۰ – ۵:۰۰ عصر"}];
 const response=await worker.fetch(new Request("https://toeflhouse.com/api/content"),env(e,ps));
 const payload=await response.json();
 assert.deepEqual(payload.timetable,shifts.map((row,i)=>({...row,...approved[i]})));
 const edited=structuredClone(e);
 edited.timetable[0].timeEn="Men 7:00 – 8:10 AM · Women 7:10 – 8:20 AM";
 const editedApi=await worker.fetch(new Request("https://toeflhouse.com/api/content"),env(edited,ps));
 assert.deepEqual((await editedApi.json()).timetable[0],edited.timetable[0],"Later CMS edits must win");
 const editedHome=await worker.fetch(new Request("https://toeflhouse.com/"),env(edited,ps));
 assert.match(await editedHome.text(),/7:00 – 8:10 AM/);
 const absent=await worker.fetch(new Request("https://toeflhouse.com/"),env());
 assert.doesNotMatch(await absent.text(),/id="schedule"/,"No timetable section without CMS timetable data");
});

test("Semester Qaws 1405 video announcement is visible, accessible and localised without autoplay",async()=>{
 for(const [path,lang,teaser] of [["/","en","New semester"],["/fa/","fa","سمستر قوس ۱۴۰۵"],["/ps/","ps","قوس ۱۴۰۵"]]){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+path),env());
  const html=await r.text();
  assert.equal(r.status,200,path);
  assert.equal((html.match(/id="semester-qaws-1405"/g)||[]).length,1,path);
  assert.ok(html.includes(teaser),path+" does not show new semester offer");
  assert.match(html,/class="semester-video" controls playsinline preload="none" poster="\/assets\/aistudio\/campus-640_c222a08a\.webp/);
  assert.match(html,/type="video\/mp4"/);
  assert.match(html,/src="https:\/\/d2ol7oe51mr4n9\.cloudfront\.net\/user_[^"]+\.mp4"/);
  assert.doesNotMatch(html,/utm_source=website/);
  assert.match(html,/href="#programs"/);
  assert.doesNotMatch(html,/<video[^>]+autoplay/);
  assert.match(r.headers.get("Content-Security-Policy"),/media-src 'self' https:\/\/d2ol7oe51mr4n9\.cloudfront\.net/);
  assert.match(html,/تعیین سطح رایگان|placement assessment|سویې معلومول/);
 }
});

test("Semester campaign has a keyboard-accessible poster play control with native video fallback",async()=>{
 const r=await worker.fetch(new Request("https://toeflhouse.com/fa/"),env());
 assert.equal(r.status,200);
 const html=await r.text();
 assert.match(html,/<button class="semester-video-cover" type="button" hidden aria-label="ویدیو را تماشا کنید — پخش ویدیوی معرفی سمستر جدید"/);
 assert.match(html,/class="semester-play-circle"/);
 const client=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.js"),env());
 const code=await client.text();
 assert.match(code,/semesterCover\.addEventListener\("click"/);
 assert.match(code,/semesterVideo\.play\(\)/);
 assert.match(code,/if\(restoreFocus\)semesterVideo\.focus\(\)/);
 assert.doesNotMatch(code,/semesterVideo\.autoplay\s*=\s*true/);
});


test("EAP is a complete, stand-alone multilingual academic guide with owner-confirmed tuition",async()=>{
 const cases=[
  ["/courses/academic-english/","en","AFN 1,000","AFN 2,000"],
  ["/fa/courses/academic-english/","fa-AF","۱٬۰۰۰ افغانی","۲٬۰۰۰ افغانی"],
  ["/ps/courses/academic-english/","ps-AF","۱٬۰۰۰ افغانۍ","۲٬۰۰۰ افغانۍ"]
 ];
 for(const [path,lang,monthly,semester] of cases){
  const result=await worker.fetch(new Request("https://toeflhouse.com"+path),env());
  assert.equal(result.status,200,path);
  const html=await result.text();
  assert.match(html,new RegExp('<html lang="'+lang+'" dir="'));
  assert.equal((html.match(/<h1>/g)||[]).length,1,path);
  assert.match(html,/<meta name="description"/,path);
  assert.match(html,/<script type="application\/ld\+json">/,path);
  assert.match(html,/id="eap-levels"/,path);
  assert.match(html,/id="eap-books"/,path);
  assert.match(html,/id="eap-fees"/,path);
  assert.equal((html.match(/<li class="eap-level">/g)||[]).length,4,path);
  assert.equal((html.match(/<article class="eap-book">/g)||[]).length,3,path);
  assert.equal((html.match(/<article class="eap-goal">/g)||[]).length,4,path);
  for(const book of ["ACTIVE Skills for Reading","Contemporary Topics","Longman Academic Writing Series"]){
   assert.ok(html.toLowerCase().includes(book.toLowerCase()),path+" missing "+book);
  }
  for(const level of ["EAP 1","EAP 2","EAP 3","EAP 4"]){
   assert.ok(html.includes(level),path+" missing "+level);
  }
  assert.ok(html.includes(monthly),path+" monthly fee missing");
  assert.ok(html.includes(semester),path+" two-month level fee missing");
  assert.match(html,/Cengage/);
  assert.match(html,/Pearson/);
   assert.ok(html.includes('href="'+path.replace("courses/academic-english/","admissions/")+'?program=academic-english"'),path+" EAP admissions CTA missing");
  assert.doesNotMatch(html,/خانه موفقیت|EAP 1 uses Active Skills for Reading 1|EAP 4 uses Contemporary Topics 4/);
 }
});
test("EAP preview remains unindexed, HEAD returns no body and no CMS records are mutated",async()=>{
 const before=JSON.stringify(main)+JSON.stringify(ps);
 const preview=await worker.fetch(new Request("https://preview.toeflhouse.pages.dev/fa/courses/academic-english/"),env());
 assert.equal(preview.status,200);
 assert.match(preview.headers.get("X-Robots-Tag"),/noindex/);
 const h=await worker.fetch(new Request("https://toeflhouse.com/ps/courses/academic-english/",{method:"HEAD"}),env());
 assert.equal(h.status,200);
 assert.equal(await h.text(),"");
 assert.equal(JSON.stringify(main)+JSON.stringify(ps),before,"published CMS object must not be changed");
});
test("New semester billboard promotes the EAP page directly on all three homepages",async()=>{
 for(const path of ["/","/fa/","/ps/"]){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+path),env());
  assert.equal(r.status,200);
  const html=await r.text();
  assert.match(html,/class="semester-eap-spotlight"/);
  assert.match(html,new RegExp('href="'+path+'courses/academic-english/"'));
  assert.ok(html.includes("EAP"));
  assert.ok(html.includes("2,000")||html.includes("۲٬۰۰۰"));
  assert.match(html,/id="semester-qaws-1405"/);
  assert.match(html,/class="semester-video" controls playsinline preload="none"/);
  assert.doesNotMatch(html,/utm_source=website/);
 }
});

test("EAP four levels retain three series while distinguishing publisher editions and book numbers",async()=>{
 for(const lang of ["/","/fa/","/ps/"]){
  const response=await worker.fetch(new Request("https://toeflhouse.com"+lang+"courses/academic-english/"),env());
  assert.equal(response.status,200);
  const html=await response.text();
  const sections=[...html.matchAll(/<li class="eap-level">([\s\S]*?)(?=<li class="eap-level">|<\/ol>)/g)];
  assert.equal(sections.length,4,lang+" needs four distinct curriculum levels");
  for(let i=1;i<=4;i++){
   const block=sections[i-1][1];
   assert.match(block,new RegExp('EAP '+i));
   for(const name of ["ACTIVE Skills for Reading","Longman Academic Writing"]){
    assert.ok(block.includes(name+" "+i),lang+" "+name+" does not match EAP "+i);
   }
   assert.ok(block.includes("Third Edition"),lang+" needs Cengage verified third edition");
   assert.ok(block.includes("Updated release"),lang+" needs Longman updated release");
   assert.ok(block.includes(["2nd Edition","3rd Edition","4th Edition","5th Edition"][i-1]),lang+" must show current Longman edition for EAP "+i);
   assert.ok(block.includes("Contemporary Topics"),lang+" needs Contemporary Topics series");
   assert.ok(block.includes("Fourth Edition"),lang+" needs Pearson fourth edition");
   if(i<=3)assert.ok(block.includes("Contemporary Topics "+i),lang+" Pearson published books 1 to 3");
   else {
    assert.ok(!block.includes("Contemporary Topics 4"),lang+" must not invent a publisher book 4");
    assert.ok(block.includes('class="eap-fourth-note"'),lang+" must explain EAP4 book selection in the page language");
   }
   assert.equal((block.match(/<li dir="ltr" lang="en">/g)||[]).length,3,lang+" must show precisely three assigned books per EAP level");
  }
  assert.match(html,/Reading|خواندن|لوستل/);
  assert.match(html,/Vocabulary|واژگان|لغات|لغتونو/);
  assert.match(html,/Listening|شنیدن|اورېدو|اورېدل/);
  assert.match(html,/Speaking|مکالمه|خبرې/);
  assert.match(html,/Academic Writing|نگارش|لیکنه/);
  assert.match(html,/Longman Academic Writing 4: Essays/);
  assert.match(html,/۲٬۰۰۰ افغانی|AFN 2,000|۲٬۰۰۰ افغانۍ/);
 }
});

test("Published read-only API restores the exact public CMS contract in all languages",async()=>{
 const response=await worker.fetch(new Request("https://toeflhouse.com/api/content"),env());
 assert.equal(response.status,200);
 assert.match(response.headers.get("Content-Type"),/application\/json/);
 assert.match(response.headers.get("X-Robots-Tag"),/noindex/);
 const publicContent=await response.json();
 assert.deepEqual(Object.keys(publicContent).sort(),["locales","media","timetable","revision","psRevision","updatedAt","cmsStatus"].sort());
 assert.equal(publicContent.cmsStatus,"connected");
 assert.equal(publicContent.revision,40);
 assert.equal(publicContent.psRevision,40);
 for(const l of ["en","fa","ps"])assert.equal(publicContent.locales[l].programs.length,7);
 assert.deepEqual(publicContent.locales.en.programs.map(p=>p.id),allIds);
 const head=await worker.fetch(new Request("https://toeflhouse.com/api/content",{method:"HEAD"}),env());
 assert.equal(head.status,200);
 assert.equal(await head.text(),"");
});
test("Public CMS endpoint rejects protected fields and never leaks drafts",async()=>{
 const unsafe={...main,locales:{...main.locales,en:{...main.locales.en, password_hash:"secret-do-not-publish"}}};
 const bad=await worker.fetch(new Request("https://toeflhouse.com/api/content"),env(unsafe,ps));
 assert.equal(bad.status,200);
 const safe=await bad.text();
 assert.ok(safe.includes('"cmsStatus":"connected"'));
 assert.ok(!safe.includes("secret-do-not-publish"));
 const missing=await worker.fetch(new Request("https://toeflhouse.com/api/content"),{});
 assert.equal(missing.status,503);
 const before=JSON.stringify(main)+JSON.stringify(ps);
 const normal=await worker.fetch(new Request("https://toeflhouse.com/api/content"),env());
 assert.equal(normal.status,200);
 assert.equal(JSON.stringify(main)+JSON.stringify(ps),before,"GET may not mutate CMS fixtures");
});

test("Language selector labels and textbook pronunciation are accessible in all three languages",async()=>{
 for(const [path,label] of [["/","Choose language"],["/fa/","انتخاب زبان"],["/ps/","ژبه وټاکئ"]]){
  const home=await worker.fetch(new Request("https://toeflhouse.com"+path),env());
  assert.equal(home.status,200);
  const html=await home.text();
  assert.ok(html.includes('class="language-links" role="group" aria-label="'+label+'">'),path+" chooser has invalid accessible label");
  const academic=await worker.fetch(new Request("https://toeflhouse.com"+path+"courses/academic-english/"),env());
  assert.equal(academic.status,200);
  const eapHtml=await academic.text();
  assert.match(eapHtml,/<li dir="ltr" lang="en">ACTIVE Skills for Reading 1/);
  assert.match(eapHtml,/<h3 dir="ltr" lang="en">ACTIVE Skills for Reading/);
 }
});

test("Public pages expose canonical branded social previews in EN, Dari and Pashto",async()=>{
 for(const root of ["/","/fa/","/ps/"]){
  for(const route of ["","courses/academic-english/","admissions/"]){
   const path=root+route,source="https://toeflhouse.com"+path;
   const res=await worker.fetch(new Request(source),env());
   assert.equal(res.status,200,path);
   const html=await res.text();
   assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'),path+" needs large preview card");
   assert.ok(html.includes('<meta property="og:site_name" content="TOEFL House">'),path+" missing brand metadata");
   assert.match(html,/<meta property="og:image:alt" content="[^"]+">/);
   assert.ok(html.includes('<meta property="og:url" content="'+source+'">'),path+" missing canonical share URL");
  }
 }
});

test("Known retired anchors use current admissions, while unknown fragments never hijack visitors",async()=>{
 const {runInNewContext}=await import("node:vm");
 const client=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.js"),env());
 const source=await client.text();
 function visit(pathname,hash,hasTarget=false){
  const redirects=[];
  const location={pathname,hash,search:"",replace(value){redirects.push(value)}};
  const menu={querySelectorAll(){return []},open:false,contains(){return true}};
  const document={
   querySelector(selector){return selector===".mobile-menu"?menu:null},
   getElementById(id){return hasTarget&&id===hash.slice(1)?{}:null},
   addEventListener(){}
  };
  runInNewContext(source,{location,document,URLSearchParams,decodeURIComponent,sessionStorage:{setItem(){},getItem(){return null}}});
  return redirects;
 }
 for(const root of ["/","/fa/","/ps/"]){
  assert.deepEqual(visit(root,"#start"),[root+"admissions/"],root+" should restore admissions");
  assert.deepEqual(visit(root,"#advisor"),[root+"admissions/"],root+" should restore advisor");
  assert.deepEqual(visit(root,"#th-pathways"),[root+"#programs"],root+" should restore program list");
  assert.deepEqual(visit(root,"#new-campaign"),[],root+" unknown anchor must remain");
  assert.deepEqual(visit(root,"#start",true),[],root+" existing section must remain");
  assert.deepEqual(visit(root+"courses/academic-english/","#start"),[],root+" subpage fragment must remain");
 }
});

test("Dari and Pashto course breadcrumbs announce a localized navigation name",async()=>{
 for(const [prefix,label] of [["/","Breadcrumb"],["/fa/","مسیر دسترسی به صفحه"],["/ps/","د پاڼې د لاسرسي لاره"]]){
  for(const section of ["courses/academic-english/","courses/toefl-preparation/"]){
   const response=await worker.fetch(new Request("https://toeflhouse.com"+prefix+section),env());
   assert.equal(response.status,200);
   const html=await response.text();
   assert.ok(html.includes('class="breadcrumbs" aria-label="'+label+'"'),prefix+section+" breadcrumb not translated");
  }
 }
});

test("Program tiles expose a full tap target, and EAP level order is stable in RTL",async()=>{
 const cssResponse=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env());
 assert.equal(cssResponse.status,200);
 const css=await cssResponse.text();
 assert.ok(css.includes('.course-card{position:relative}.course-bottom a::after{content:"";position:absolute;inset:0}'));
 for(const root of ["/","/fa/","/ps/"]){
  const response=await worker.fetch(new Request("https://toeflhouse.com"+root+"courses/academic-english/"),env());
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/<span class="eap-visual-number" dir="ltr">01 — 04<\/span>/);
 }
});

test("Special Speaking course pages use verified two-month curriculum and semester fee in all languages",async()=>{
 const langs=[["/","en","AFN 2,000"],["/fa/","fa-AF","۲٬۰۰۰ افغانی"],["/ps/","ps-AF","۲٬۰۰۰ افغانۍ"]];
 for(const [prefix,lang,tuition] of langs){
  const url="https://toeflhouse.com"+prefix+"courses/special-speaking/";
  const res=await worker.fetch(new Request(url),env());
  assert.equal(res.status,200,prefix);
  assert.equal(res.headers.get("Content-Language"),lang,prefix);
  const html=await res.text();
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  assert.ok(html.includes(tuition),prefix+" must disclose full-semester fee");
  assert.ok(html.includes("Master Speaking")&&html.includes("Grammar for Special Speaking"),prefix+" missing both school books");
  assert.ok(html.includes("16")||html.includes("۱۶"),prefix+" must document 16 grammar lessons");
  assert.match(html,/P2M/);
  assert.match(html,/"price":"2000","priceCurrency":"AFN"/);
  assert.match(html,/v2\/site.css\?v=/);
  assert.match(html,/class="eap-faq-list"/);
  assert.ok(html.includes('href="'+prefix+'admissions/?program=special-speaking"'));
  assert.ok(html.includes('<meta property="og:url" content="'+url+'">'));
  const head=await worker.fetch(new Request(url,{method:"HEAD"}),env());
  assert.equal(head.status,200);
  assert.equal(await head.text(),"");
 }
});

test("TOEFL 2026 course describes all current ETS tasks, four months, and 1–6 scores, not old exam",async()=>{
 const categories=["Complete the Words","Read in Daily Life","Read an Academic Passage",
 "Listen and Choose a Response","Listen to a Conversation","Listen to an Announcement","Listen to an Academic Talk",
 "Build a Sentence","Write an Email","Write for an Academic Discussion",
 "Listen and Repeat","Take an Interview"];
 for(const root of ["/","/fa/","/ps/"]){
  const url="https://toeflhouse.com"+root+"courses/toefl-preparation/";
  const response=await worker.fetch(new Request(url),env());
  assert.equal(response.status,200,root);
  const html=await response.text();
  assert.equal((html.match(/<h1>/g)||[]).length,1);
  for(const category of categories)assert.ok(html.includes(category),root+" missing "+category);
  assert.match(html,/P4M/);
  assert.match(html,/2026|۲۰۲۶/);
  assert.match(html,/1–6|۱ تا ۶|۱ تر ۶/);
  assert.ok(html.includes("ets.org/toefl/test-takers/ibt/about/content.html"),"must link to primary ETS source");
  assert.doesNotMatch(html,/"price":"2000"/,root+" must not invent TOEFL Preparation tuition");
  assert.ok(html.includes('href="'+root+'admissions/?program=toefl-preparation"'));
  assert.ok(html.includes('<meta property="og:url" content="'+url+'">'));
  assert.equal((html.match(/class="eap-faq-plus"/g)||[]).length,5,"must answer five current exam questions");
 }
});

test("Home programme cards disclose the owner-approved speaking semester fee and updated TOEFL",async()=>{
 for(const root of ["/","/fa/","/ps/"]){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+root),env());
  assert.equal(r.status,200);
  const html=await r.text();
  assert.ok(html.includes("Master Speaking"),root+" card missing authentic school text");
  assert.ok(html.includes("2026")||html.includes("۲۰۲۶"),root+" card missing 2026 TOEFL update");
  assert.match(html,/2,000|۲٬۰۰۰/);
  assert.ok(html.includes('href="'+root+'courses/special-speaking/"'));
  assert.ok(html.includes('href="'+root+'courses/toefl-preparation/"'));
 }
});

test("High-visibility mobile admissions action exists on every language and preserves the selected course",async()=>{
 const cases=[["/","Free assessment"],["/fa/","تعیین سطح"],["/ps/","وړیا ارزونه"]];
 for(const [root,label] of cases){
  const home=await worker.fetch(new Request("https://toeflhouse.com"+root),env());
  assert.equal(home.status,200);
  const html=await home.text();
  assert.match(html,new RegExp('class="mobile-quick-apply" href="'+root+'admissions/"'));
  assert.ok(html.includes('>'+label+'</a>'),root+" missing localized mobile CTA");
  for(const id of ["special-speaking","toefl-preparation","academic-english"]){
   const course=await worker.fetch(new Request("https://toeflhouse.com"+root+"courses/"+id+"/"),env());
   assert.equal(course.status,200,root+id);
   const page=await course.text();
   assert.ok(page.includes('class="mobile-quick-apply" href="'+root+'admissions/?program='+id+'"'),root+id+" mobile context lost");
   assert.ok(page.includes('class="button button-primary desktop-apply" href="'+root+'admissions/?program='+id+'"'),root+id+" desktop context lost");
  }
 }
});

test("Premium header uses CSS sticky layout and maintains usable mobile touch targets",async()=>{
 const r=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env());
 assert.equal(r.status,200);
 const css=await r.text();
 assert.ok(css.includes('.site-header{position:sticky;'),"header must stay available when navigating long course pages");
 assert.ok(css.includes('.mobile-quick-apply{display:inline-flex;'),"mobile CTA must not be hidden");
 assert.ok(css.includes('.mobile-menu nav{max-height:'),"long translated navigation needs bounded height");
 assert.ok(css.includes('@media(forced-colors:active)'),"respect Windows high-contrast users");
});

test("One localized goal finder links four direct academic pathways without duplicate menus",async()=>{
 const goals=["general-english","special-speaking","academic-english","toefl-preparation"];
 for(const root of ["/","/fa/","/ps/"]){
  const response=await worker.fetch(new Request("https://toeflhouse.com"+root),env());
  assert.equal(response.status,200,root);
  const html=await response.text();
  const nav=html.match(/<div class="shell home-paths">([\s\S]*?)<\/nav><\/div>/)?.[1]||"";
  assert.equal((html.match(/class="goal-finder" aria-label=/g)||[]).length,1,root);
  for(const id of goals){
   assert.ok(nav.includes('href="'+root+'courses/'+id+'/"'),root+id);
   assert.ok(html.includes('id="course-'+id+'" class="course-card '),root+id);
  }
  assert.equal((nav.match(/<a href=/g)||[]).length,4,root);
  assert.equal((html.match(/class="course-card /g)||[]).length,7,root);
 }
});

test("Sticky navigation offsets preserve focused anchors and goal controls have touch targets",async()=>{
 const response=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env());
 assert.equal(response.status,200);
 const css=await response.text();
 assert.ok(css.includes("html{scroll-padding-top:112px}"));
 assert.ok(css.includes(".course-card[id]:target{outline:3px"),"target card must visibly respond to navigation");
 assert.ok(css.includes(".goal-finder-links a{min-height:44px"),"quick goals need large targets");
 assert.ok(css.includes(".goal-finder-links{display:grid;grid-template-columns:"),"mobile goals must reflow responsively");
});

test("International SEO declares the English fallback on every trilingual course and admissions page",async()=>{
 for(const root of ["/","/fa/","/ps/"]){
  for(const path of ["courses/special-speaking/","courses/toefl-preparation/","courses/academic-english/","admissions/"]){
   const url="https://toeflhouse.com"+root+path;
   const response=await worker.fetch(new Request(url),env());
   assert.equal(response.status,200,root+path);
   const html=await response.text();
   assert.ok(html.includes('<link rel="canonical" href="'+url+'">'),url+" canonical");
   assert.ok(html.includes('<link rel="alternate" hreflang="x-default" href="https://toeflhouse.com/'+path+'">'),url+" default international alternate");
   for(const [tag,prefix] of [["en","/"],["fa-AF","/fa/"],["ps-AF","/ps/"]]){
    assert.ok(html.includes('<link rel="alternate" hreflang="'+tag+'" href="https://toeflhouse.com'+prefix+path+'">'),url+" locale "+tag);
   }
  }
 }
});

test("Home publishes seven genuine localized courses in valid search structured data",async()=>{
 const expected=["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training","ielts-preparation"];
 for(const prefix of ["/","/fa/","/ps/"]){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+prefix),env());
  assert.equal(r.status,200);
  const html=await r.text();
  const match=html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match,prefix+" lacks structured data");
  const nodes=JSON.parse(match[1]);
  assert.ok(Array.isArray(nodes),prefix+" must expose Organization and ItemList");
  assert.deepEqual(nodes[0]["@type"],["EducationalOrganization","LocalBusiness"]);
  const org=nodes[0],id="https://toeflhouse.com/#organization",maps="https://maps.google.com/maps?cid=13523662540834377854";
  assert.equal(org["@id"],id);
  assert.equal(org.location.hasMap,maps);
  assert.ok(html.includes('href="'+maps+'"'));
  assert.ok(!html.includes('https://www.google.com/maps/search/?'));
  assert.equal(org.telephone,"+93794357509");
  assert.deepEqual(org.contactPoint.map(x=>x.telephone),["+93794357509","+93745651844","+93747994244"]);
  assert.ok(org.sameAs.includes(maps));
  assert.deepEqual(org.alternateName,["The TOEFL House","تافل هوس","تافل هاوس"]); // legacy name kept as alternateName after 2026-12-16 rename to TOEFL House
  assert.ok(org.sameAs.includes("https://www.facebook.com/toeflhouse"));
  const footer=html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
  assert.ok(footer,"localized footer missing");
  for(const href of ["https://www.facebook.com/toeflhouse","https://www.instagram.com/toeflhouse/","tel:+93794357509","tel:+93745651844","tel:+93747994244"])assert.ok(footer.includes('href="'+href+'"'),href);
  assert.ok(footer.includes('<bdi dir="ltr">+93 79 435 7509</bdi>'));
  assert.ok(footer.includes('<bdi dir="ltr">0745 651 844</bdi>'));
  assert.ok(footer.includes('<bdi dir="ltr">0747 994 244</bdi>'));
  assert.ok(org.logo.startsWith("https://toeflhouse.com/__th/v2/brand.webp"));
  assert.ok(org.image.startsWith("https://toeflhouse.com/assets/"));

  const list=nodes.find(x=>x["@type"]==="ItemList");
  assert.ok(list,"course list missing");
  assert.equal(list.itemListElement.length,7);
  for(let i=0;i<expected.length;i++){
   const row=list.itemListElement[i],url="https://toeflhouse.com"+prefix+"courses/"+expected[i]+"/";
   assert.equal(row.position,i+1);
   assert.equal(row.url,url);
   assert.equal(row.item["@type"],"Course");
   assert.equal(row.item.url,url);
   assert.ok(row.item.name.length>=3);
   assert.ok(row.item.description.length>=10);
   assert.equal(row.item.provider.name,"TOEFL House");
   assert.equal(row.item.provider["@id"],id);
  }
  assert.equal(list.itemListElement.some(x=>x.url.includes("online-individual-zoom")),false,"online is a format not a seventh course");
 }
});

test("Admissions displays the actual verified fee and states the published TOEFL tuition",async()=>{
 const checks=[
  ["/",["AFN 500","AFN 1,000","AFN 2,000","Four-month preparation"]],
  ["/fa/",["۵۰۰ افغانی","۱٬۰۰۰ افغانی","۲٬۰۰۰ افغانی","چهارماهه"]],
  ["/ps/",["۵۰۰ افغانۍ","۱٬۰۰۰ افغانۍ","۲٬۰۰۰ افغانۍ","څلور میاشتنی"]]
 ];
 for(const [root,terms] of checks){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+root+"admissions/"),env());
  assert.equal(r.status,200);
  const body=await r.text();
  assert.ok(body.includes('id="v2-program-preview" role="status" aria-live="polite" hidden'),root+" missing accessible summary");
  for(const term of terms)assert.ok(body.includes(term),root+" missing "+term);
  const toe=body.match(/<option value="toefl-preparation" data-summary="([^"]+)"/);
  assert.ok(toe,root+" missing TOEFL program");
  assert.ok(/AFN 7,000|۷٬۰۰۰/.test(toe[1]),root+" must state the published TOEFL tuition");
  assert.ok(body.includes('value="special-speaking" data-summary="'),root+" speaking facts missing");
 }
});

test("Course cards use concise localized headings, whole-card native hit areas, and descriptive campus images",async()=>{
 const expected=[
  ["/","en_US","Exterior of TOEFL House campus in Dasht-e-Barchi, Kabul","Special Speaking"],
  ["/fa/","fa_AF","نمای ساختمان تافل هاوس در دشت برچی، کابل","مکالمهٔ ویژه"],
  ["/ps/","ps_AF","د کابل په دشت برچي کې د تافل هاوس د ودانۍ بڼه","ځانګړې خبرې"]
 ];
 for(const [root,ogLocale,photoAlt,speakingTitle] of expected){
  const response=await worker.fetch(new Request("https://toeflhouse.com"+root),env());
  assert.equal(response.status,200);
  const page=await response.text();
  assert.ok(page.includes('<meta property="og:locale" content="'+ogLocale+'">'),root+" missing correct OpenGraph locale");
  assert.ok(page.includes('alt="'+photoAlt+'" loading="eager" fetchpriority="high"'),root+" campus image requires meaningful native language alt");
  const card=page.match(/<article id="course-special-speaking" class="course-card [^"]*">([\s\S]*?)<\/article>/);
  assert.ok(card,root+" missing Special Speaking card");
  assert.ok(card[1].includes("<h3>"+speakingTitle+"</h3>"),root+" course card title too verbose");
  assert.ok(card[1].includes('href="'+root+'courses/special-speaking/"'),root+" card must keep direct navigation without scripts");
  const admissions=await worker.fetch(new Request("https://toeflhouse.com"+root+"admissions/"),env());
  assert.equal(admissions.status,200);
  const form=await admissions.text();
  assert.ok(form.includes('<meta property="og:locale" content="'+ogLocale+'">'),root+" admissions OG locale");
  assert.ok(form.includes('alt="'+photoAlt+'" loading="lazy"'),root+" admissions campus photo needs descriptive alt");
 }
 const cssResponse=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env());
 assert.equal(cssResponse.status,200);
 const css=await cssResponse.text();
 assert.ok(css.includes(".course-card{position:relative;cursor:pointer"),"whole-card click needs positioned card");
 assert.ok(css.includes('.course-bottom a::after{content:"";position:absolute;inset:0;z-index:1'),"native link must have a full-card hit area");
 assert.ok(css.includes(".course-card:focus-within"),"keyboard focus must reveal the selected card");
});

test("Dari editorial keeps standard Peh and says university; Pashto remains unchanged",async()=>{
 const d=structuredClone(main);
 d.locales.fa.faq.items[0].a="برای محصلان پوهنتونی و تحصیل در پوهنتون‌های جهان.";
 d.locales.fa.stats.universityLabel="پذیرش پوهنتونی";
 const dari=await worker.fetch(new Request("https://toeflhouse.com/fa/"),env(d,ps));
 assert.equal(dari.status,200);
 const html=await dari.text();
 assert.ok(html.includes("دانشگاه‌های جهان"),"CMS Dari output must use edited university term");
 assert.ok(html.includes("پذیرش دانشگاهی"),"Dari compound form should be grammatically correct");
 assert.ok(html.includes("روبه‌روی مرکز جلیلی"),"Dari campus address uses standard spelling");
 assert.equal(html.includes("روبروی مرکز جلیلی"),false,"legacy address spelling is normalized");
 assert.ok(html.includes("انگلیسی اکادمیک برای دانشگاه"),"unified Dari discovery choice");
 assert.equal(html.includes("پوهنتون"),false,"no Pashto university noun in Dari HTML");
 assert.equal("پرسش‌های".codePointAt(0),0x067e,"Peh must remain U+067E");
 const pashto=await worker.fetch(new Request("https://toeflhouse.com/ps/"),env(d,ps));
 assert.equal(pashto.status,200);
 assert.match(await pashto.text(),/پوهنتون/,"Pashto vocabulary must not be changed");
 const academic=await worker.fetch(new Request("https://toeflhouse.com/fa/courses/academic-english/"),env(d,ps));
 assert.equal(academic.status,200);
 const academicHtml=await academic.text();
 assert.equal(academicHtml.includes("پوهنتون"),false);
 assert.ok(academicHtml.includes("دانشگاه"));
});
test("RTL fonts use the coverage-verified variable face and mobile FAQ stays compact",async()=>{
 const r=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env());
 assert.equal(r.status,200);
 const css=await r.text();
 assert.match(css,/font-family:THDari;src:url\("\/__th\/v2\/font\/vazirmatn-33\.003\.woff2"\)/);
 assert.ok(css.includes("html[lang=fa-AF] body{font-family:THDari"),"Dari-specific line height is retained");
 assert.ok(css.includes('html[dir=rtl] body{font-family:THDari,THDariFallback,Tahoma,"Noto Sans Arabic",Arial,sans-serif'),"Pashto uses the coverage-verified Arabic-script face and metric-matched fallback before platform fallbacks");
 assert.ok(css.includes(".faq-section.section{padding:54px 0 64px}"),"FAQ section compact on phones");
});

test("Unknown paths return a branded trilingual 404 page, not bare text",async()=>{
 const cases=[["/no-such-page/","en","Page not found","Back to the homepage","/"],["/fa/no-such-page/","fa-AF","صفحه پیدا نشد","بازگشت به صفحهٔ اصلی","/fa/"],["/ps/no-such-page/","ps-AF","پاڼه ونه موندل شوه","کورپاڼې ته لاړ شئ","/ps/"]];
 for(const [path,lang,title,home,homeHref] of cases){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+path),env());
  assert.equal(r.status,404,path);
  assert.match(r.headers.get("Content-Type"),/text\/html/);
  assert.equal(r.headers.get("Content-Language"),lang,path);
  assert.match(r.headers.get("X-Robots-Tag"),/noindex/);
  const html=await r.text();
  assert.ok(html.length>2000,path+" 404 must be a full page, not bare text");
  assert.equal((html.match(/<h1>/g)||[]).length,1,path+" must have exactly one h1");
  assert.ok(html.includes(title),path+" missing localized title");
  assert.ok(html.includes('class="site-header"'),path+" missing branded header");
  assert.ok(html.includes('href="'+homeHref+'"'),path+" missing home link");
  assert.ok(html.includes(home),path+" missing home button label");
  assert.ok(html.includes('class="notfound-code"'),path+" missing 404 mark");
  assert.ok(html.includes('href="/404/"')&&html.includes('href="/fa/404/"')&&html.includes('href="/ps/404/"'),path+" language switcher must stay on the 404 page");
  assert.doesNotMatch(html,/<link rel="canonical"/,path+" 404 must not carry a canonical URL");
  assert.doesNotMatch(html,/the-toefl-house\\.pages\\.dev/,path+" 404 must not reference the retired address");
 }
});

test("HEAD and non-GET unknown paths still fail safely",async()=>{
 const head=await worker.fetch(new Request("https://toeflhouse.com/no-such-page/",{method:"HEAD"}),env());
 assert.equal(head.status,404);
 assert.equal(await head.text(),"");
 const post=await worker.fetch(new Request("https://toeflhouse.com/api/private/action",{method:"POST",headers:{"Content-Type":"application/json"},body:'{"test":true}'}),env());
 assert.equal(post.status,404);
 assert.equal(await post.text(),"Not found");
});

test("Retired anchor-only routes show the branded 404",async()=>{
 for(const path of ["/online/","/faq/"]){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+path),env());
  assert.equal(r.status,404,path);
  const html=await r.text();
  assert.ok(html.includes('class="site-header"'),path+" must show the branded 404");
  assert.ok(html.includes("Page not found"),path+" must carry the 404 heading");
 }
});

test("Sitemap lists canonical URLs, reciprocal language alternates without invented modification dates",async()=>{
 const origin="https://toeflhouse.com";
 const r=await worker.fetch(new Request(origin+"/sitemap.xml"),env());
 assert.equal(r.status,200);
 assert.match(r.headers.get("Content-Type"),/application\/xml/);
 const xml=await r.text();
 assert.match(xml,/xmlns:xhtml="http:\/\/www.w3.org\/1999\/xhtml"/);
 const {readFile}=await import("node:fs/promises");
 const revisions=JSON.parse(await readFile(new URL("../content/seo-revisions.json",import.meta.url),"utf8"));
 const actualDates=Object.fromEntries([...xml.matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([^<]+)<\/lastmod>/g)].map(([,loc,date])=>[new URL(loc).pathname,date]));
 assert.deepEqual(actualDates,Object.fromEntries(Object.entries(revisions).map(([path,record])=>[path,record.date])),"Only reviewed editorial dates may appear");
 assert.equal([...xml.matchAll(/<lastmod>/g)].length,Object.keys(revisions).length,"No extra or duplicate lastmod tags");
 assert.doesNotMatch(xml,/<changefreq>/);
 const entries=[...xml.matchAll(/<url><loc>(.*?)<\/loc>(.*?)<\/url>/g)];
 assert.equal(entries.length,132);
 assert.equal(new Set(entries.map(m=>m[1])).size,132);
 for(const [,loc,links] of entries){
  const path=new URL(loc).pathname.replace(/^\/(?:fa|ps)(?=\/)/,"");
  const expected=[["en",""],["fa-AF","/fa"],["ps-AF","/ps"],["x-default",""]];
  const actual=[...links.matchAll(/<xhtml:link rel="alternate" hreflang="([^"]+)" href="([^"]+)"\/>/g)].map(m=>[m[1],m[2]]);
  assert.deepEqual(actual,expected.map(([lang,prefix])=>[lang,origin+prefix+path]));
  for(const [,url] of actual)assert.ok(entries.some(m=>m[1]===url),url);
 }
 const robots=await worker.fetch(new Request(origin+"/robots.txt"),env());
 assert.equal(robots.status,200);
 assert.match(await robots.text(),/Sitemap: https:\/\/toeflhouse\.com\/sitemap\.xml/);
 const preview=await worker.fetch(new Request("https://preview.toeflhouse.pages.dev/robots.txt"),env());
 assert.match(await preview.text(),/Disallow: \//);
});

test("TOEFL Listening tasks render as separate lines in English; FA/PS bilingual lines unchanged",async()=>{
 const en=await worker.fetch(new Request("https://toeflhouse.com/courses/toefl-preparation/"),env());
 assert.equal(en.status,200);
 const enHtml=await en.text();
 assert.ok(enHtml.includes("<li>Listen to an Announcement</li>"),"Announcement must be its own list item");
 assert.ok(enHtml.includes("<li>Listen to an Academic Talk</li>"),"Academic Talk must be its own list item");
 assert.doesNotMatch(enHtml,/Listen to an Announcement; Listen to an Academic Talk/,"the semicolon join must be gone");
 const fa=await worker.fetch(new Request("https://toeflhouse.com/fa/courses/toefl-preparation/"),env());
 assert.ok((await fa.text()).includes("Listen to an Announcement و Listen to an Academic Talk"),"FA bilingual line must be untouched");
 const ps=await worker.fetch(new Request("https://toeflhouse.com/ps/courses/toefl-preparation/"),env());
 assert.ok((await ps.text()).includes("Listen to an Announcement او Listen to an Academic Talk"),"PS bilingual line must be untouched");
});


test("Google Meet copy across three languages preserves legacy online routes and identifiers",async()=>{
 const m=structuredClone(main),p=structuredClone(ps);
 for(const locale of [m.locales.en,m.locales.fa,p]){
  const program=locale.programs.find(x=>x.id==="online-individual-zoom");
  program.title="Private Zoom classes";program.summary="Live Zoom lessons";program.details="Live Zoom lessons";program.highlights=["Zoom practice"];
 }
 for(const prefix of ["/","/fa/","/ps/"]){
  for(const path of [prefix,prefix+"admissions/?program=online-individual-zoom",prefix+"courses/online-individual-zoom/"]){
   const r=await worker.fetch(new Request("https://toeflhouse.com"+path),env(m,p));
   assert.equal(r.status,200,path);
   const h=await r.text();
   assert.match(h,/Google Meet/,path);
   assert.doesNotMatch(h,/(?<![\w-])Zoom(?![\w-])/i,path);
   if(path.endsWith("online-individual-zoom/"))assert.match(h,/online-individual-zoom/);
  }
 }
 const r=await worker.fetch(new Request("https://toeflhouse.com/api/content"),env(m,p));
 assert.equal(r.status,200);
 const data=await r.json();
 for(const locale of Object.values(data.locales)){
  const item=locale.programs.find(x=>x.id==="online-individual-zoom");
  assert.equal(item.title,"Private Google Meet classes");assert.equal(item.highlights[0],"Google Meet practice");
 }
});

test("Hero image preload and revision-qualified cache lifetime",async()=>{
 const root=await worker.fetch(new Request("https://toeflhouse.com/"),env());
 const html=await root.text();
 assert.match(html,/<link rel="preload" href="[^"]+" as="image" fetchpriority="high"/);
 const rev=html.match(/site\.css\?v=([a-f0-9]{12})/)[1];
 for(const path of ["site.css","site.js"]){
  const versioned=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/"+path+"?v="+rev),env());
  assert.match(versioned.headers.get("Cache-Control"),/max-age=31536000/);
  for(const suffix of ["","?v=outdated"]){
   const stale=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/"+path+suffix),env());
   assert.match(stale.headers.get("Cache-Control"),/max-age=3600/);
  }
 }
});


test("Public design system uses only approved red, white and neutral colors",async()=>{
 const r=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env());
 assert.equal(r.status,200);
 const css=await r.text();
 const allowed=new Set(["ffffff","faf9f8","f4f2f1","e5e1e1","d0cacc","bcb4b9","a6a0a2","817b7d","6a6568","55555b","424247","292629","242427","171719","fff3f3","fde8e9","f8d7dc","ffb3bf","e85c6f","e30613","c00818","980616","690912","f5f5f7","e8e8ed","d2d2d7","1d1d1f","6e6e73","424245","d6d6da","ff5c73","7a0a18","fbfbfd","86868b","000000"]);
 for(const match of css.matchAll(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-f])/gi)){
  const hex=match[1].toLowerCase();
  const base=hex.length===3?hex.split("").map(c=>c+c).join(""):hex.slice(0,6);
  assert.ok(allowed.has(base),"Unapproved public UI color: "+match[0]);
 }
 assert.match(css,/\.detail-summary\{background:#fff;color:var\(--ink\);border:1px solid var\(--line\);border-inline-start:4px solid var\(--red\)/);
 assert.match(css,/\.detail-summary li::before\{[^}]*background:var\(--red\);color:#fff/);
 assert.match(css,/\.footer\{background:#f5f5f7/);
 assert.match(css,/\.site-header\{position:sticky/);
});

test("Shared logo preserves exact artwork, versioned caching and preview indexing rules",async()=>{
 const url="https://toeflhouse.com/__th/v2/brand.webp?v=55d0d63aa329";
 for(const root of ["/","/fa/","/ps/"])for(const route of [root,root+"admissions/"]){
  const response=await worker.fetch(new Request("https://toeflhouse.com"+route),env());
  const html=await response.text();
  assert.ok(html.includes('rel="icon" href="/__th/v2/brand.webp?v=55d0d63aa329"'),route);
  assert.ok(html.includes('src="/__th/v2/brand.webp?v=55d0d63aa329"'),route);
  assert.ok(!html.includes("data:image/webp;base64,"),route);
 }
 const logo=await worker.fetch(new Request(url),env());
 assert.equal(logo.status,200);
 assert.equal(logo.headers.get("content-type"),"image/webp");
 assert.match(logo.headers.get("cache-control"),/max-age=31536000/);
 assert.equal(logo.headers.get("x-robots-tag"),null);
 const bytes=Buffer.from(await logo.arrayBuffer());
 assert.equal(bytes.length,2780); // 168px-wide re-encode of the same artwork (displayed at 44px); frees worker bytes for reviewed content
 assert.equal(createHash("sha256").update(bytes).digest("hex"),"55d0d63aa329af9aebed8e938a30c7f81d2969de5e4fa05d5829bc9b61cdf8ee");
 const head=await worker.fetch(new Request(url,{method:"HEAD"}),env());
 assert.equal(head.status,200);assert.equal((await head.arrayBuffer()).byteLength,0);
 const old=await worker.fetch(new Request(url.replace("55d0d63aa329","stale")),env());
 assert.match(old.headers.get("cache-control"),/max-age=3600/);
 const preview=await worker.fetch(new Request(url.replace("https://toeflhouse.com","https://test-preview.toeflhouse.pages.dev")),env());
 assert.match(preview.headers.get("x-robots-tag"),/noindex/);
});

test("Catalog text and narrow links can wrap without hiding content",async()=>{
 const response=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env());
 assert.equal(response.status,200);
 const css=await response.text();
 assert.match(css,/\.course-card\{[^}]*min-width:0;overflow-wrap:anywhere/);
 assert.match(css,/\.course-bottom a\{align-self:flex-start;max-width:100%;flex-wrap:wrap\}/);
});

test("Signature editorial hero preserves accessible actions, true photography and reduced-motion preference",async()=>{
 const cssResponse=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env());
 const css=await cssResponse.text();
 assert.match(css,/\.hero\{background:#fbfbfd/);
 assert.match(css,/\.button-primary,[^}]*background:#c00818;color:#fff/);
 assert.match(css,/\.hero a:focus-visible\{outline-color:#fff\}/);
 assert.match(css,/\.home-editorial \.hero-grid\{border-radius:32px/);
 assert.match(css,/\.course-card,[^}]*border-radius:28px/);
 assert.match(css,/\.course-foundation\{border-block-start-color:var\(--red\);background:var\(--paper\)\}/);
 assert.doesNotMatch(css,/\.course-featured\{/);
 assert.match(css,/\.button-primary:active\{transform:translateY\(2px\)/);
 assert.doesNotMatch(css,/animation:hero-caption/);
 for(const root of ["/","/fa/","/ps/"]){
  const html=await (await worker.fetch(new Request("https://toeflhouse.com"+root),env())).text();
  assert.match(html,/<div class="photo-frame"><img[^>]*alt="[^"]+"/);
  assert.equal((html.match(/<span class="course-number"><svg[^>]*aria-hidden="true" focusable="false"/g)||[]).length,7,root+" must have six decorative course illustrations");
  assert.match(html,/<div class="photo-side"><span>/);
  assert.doesNotMatch(html,/<div class="photo-accent"/);
  assert.ok(html.includes('href="'+root+'admissions/"'));
 }
});

test("Mobile language style must not terminate the responsive media query prematurely",async()=>{
 const response=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env());
 const css=await response.text();
 assert.match(css,/\.mobile-language a\.is-active\{background:var\(--red\);color:#fff\}/);
 let depth=0;
 for(const ch of css){if(ch==="{")depth++;if(ch==="}")assert.ok(--depth>=0,"CSS closing brace must have a matching opening brace");}
 assert.equal(depth,0,"CSS blocks must be balanced");
});

test("Signature hero keeps compact mobile spacing and fluid trilingual typography",async()=>{
 const css=await (await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env())).text();
 assert.match(css,/\.hero-grid\{display:flex;flex-direction:column;gap:0;margin-block:16px 20px\}/);
 assert.match(css,/html\[dir=rtl\] \.hero h1\{font-size:clamp\(30px,8\.7vw,35px\)\}/);
 assert.match(css,/\.hero-actions \.button\{font-size:12px;min-height:52px/);
});

test("Dari and Pashto homepages discover their pinned font early without preloading it in English",async()=>{
 for(const root of ["/","/fa/","/ps/"]){
  const html=await (await worker.fetch(new Request("https://toeflhouse.com"+root),env())).text();
  const marker='<link rel="preload" href="/__th/v2/font/vazirmatn-33.003.woff2" as="font" type="font/woff2" crossorigin>';
  if(root!=="/"){
   assert.ok(html.includes(marker));
   assert.ok(html.indexOf('rel="stylesheet"')<html.indexOf(marker));
  }else assert.ok(!html.includes(marker));
 }
});

test("All three homepages eagerly discover the now-visible LCP campus image",async()=>{
 for(const root of ["/","/fa/","/ps/"]){
  const html=await (await worker.fetch(new Request("https://toeflhouse.com"+root),env())).text();
  const hero=html.match(/<div class="photo-frame">(<img[^>]+>)/)?.[1];
  assert.ok(hero);
  assert.match(hero,/loading="eager" fetchpriority="high"/);
  const imagePreload=html.match(/<link rel="preload"[^>]*as="image"[^>]*>/)?.[0];
  assert.ok(imagePreload);
  assert.match(imagePreload,/fetchpriority="high"/);assert.doesNotMatch(imagePreload,/\bmedia=/);
  assert.ok(html.indexOf('rel="stylesheet"')<html.indexOf(imagePreload));
 }
});

test("Campus photo describes only a real asset in responsive image markup",async()=>{
 for(const prefix of ["/","/fa/","/ps/"]){
  const response=await worker.fetch(new Request("https://toeflhouse.com"+prefix),env());
  assert.equal(response.status,200,prefix);
  const html=await response.text();
  const image=html.match(/<div class="photo-frame"><img\b[^>]*>/);
  assert.ok(image,"Campus hero image missing: "+prefix);
  assert.match(image[0],/src="\/assets\/aistudio\/campus-640_c222a08a\.webp"/);
  assert.match(image[0],/srcset="\/assets\/aistudio\/campus-640_c222a08a\.webp 640w"/);
  const srcset=image[0].match(/srcset="([^"]+)"/)[1],sizes=image[0].match(/sizes="([^"]+)"/)[1];
  assert.ok(html.includes('imagesrcset="'+srcset+'" imagesizes="'+sizes+'"'),"preload and rendered candidates must match");
  assert.match(image[0],/width="640" height="480"/);
  assert.ok(html.includes('poster="/assets/aistudio/campus-640_c222a08a.webp"'),"Semester poster must reuse the preloaded campus image");
  assert.match(html,/<img src="\/assets\/aistudio\/campus-640_c222a08a\.webp" width="640" height="480" loading="lazy" fetchpriority="low"/);
  assert.match(image[0],/loading="eager" fetchpriority="high"/);
 }
});


test("homepage learner habits and original localized learning guides are discoverable",async()=>{
 const variants=[["/","Make English part of your everyday life.","Free learning guides"],["/fa/","انگلیسی را بخشی از زندگی روزمرهٔ خود بسازید.","رهنمودهای رایگان یادگیری"],["/ps/","انګلیسي د خپل ورځني ژوند برخه وګرځوئ.","د زده‌کړې وړیا لارښودونه"]];
 for(const [prefix,title,resources] of variants){
  const res=await worker.fetch(new Request("https://toeflhouse.com"+prefix),env());
  assert.equal(res.status,200);
  const html=await res.text();
  assert.equal((html.match(/id="learning-habits"/g)||[]).length,1);
  const section=html.match(/<section class="journey-section section" id="learning-habits" aria-labelledby="learning-habits-title">([\s\S]*?)<\/section>/);
  assert.ok(section,prefix);
  assert.ok(section[1].includes(title),prefix);
  assert.ok(section[1].includes(resources),prefix);
  assert.equal((section[1].match(/class="journey-step"/g)||[]).length,3);
  assert.equal((section[1].match(/class="growth-card"/g)||[]).length,3);
  for(const slug of ["speaking-practice","english-courses-kabul","toefl-ibt-2026"]){
   const link=prefix+"guides/"+slug+"/";
   assert.ok(section[1].includes('href="'+link+'"'),prefix+" "+slug);
   const guide=await worker.fetch(new Request("https://toeflhouse.com"+link),env());
   assert.equal(guide.status,200,link);
  }
  assert.ok(section[1].includes('href="'+prefix+'guides/"'));
  assert.doesNotMatch(section[1],/zabanshenas\.com|<script|<iframe/);
 }
});


test("Editorial homepage exposes four localized course paths immediately after the hero",async()=>{
 for(const prefix of ["/","/fa/","/ps/"]){
  const res=await worker.fetch(new Request("https://toeflhouse.com"+prefix),env());assert.equal(res.status,200);
  const html=await res.text();assert.match(html,/<body class="home-editorial">/);
  const paths=html.match(/<div class="shell home-paths">([\s\S]*?)<\/nav><\/div>/)?.[1];assert.ok(paths,prefix);
  assert.equal((paths.match(/<a href=/g)||[]).length,4);
  for(const id of ["general-english","special-speaking","academic-english","toefl-preparation"])assert.ok(paths.includes('href="'+prefix+'courses/'+id+'/"'),prefix+id);
  assert.ok(html.indexOf('class="shell home-paths"')>html.indexOf('class="hero"'));
 }
});


test("Homepage prioritizes course discovery over campaign and shares guide card styling",async()=>{
 const css=await (await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env())).text();
 assert.match(css,/\.growth-card-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(css,/\.growth-card\{display:flex;flex-direction:column/);
 assert.match(css,/\.hero-actions \.button-primary\{background:#fff;color:#1d1d1f/);
 for(const prefix of ["/","/fa/","/ps/"]){
  const html=await (await worker.fetch(new Request("https://toeflhouse.com"+prefix),env())).text();
  const program=html.indexOf('id="programs"'),campaign=html.indexOf('id="semester-qaws-1405"');
  assert.ok(program>0&&campaign>program,prefix+" course discovery should precede campaign");
  assert.ok(html.includes('class="growth-card-grid"'),prefix);
 }
});


test("Signature course entry cards identify four academic pathways without modifying the approved palette",async()=>{
 for(const prefix of ["/","/fa/","/ps/"]){
  const html=await (await worker.fetch(new Request("https://toeflhouse.com"+prefix),env())).text();
  const nav=html.match(/<div class="shell home-paths">([\s\S]*?)<\/nav><\/div>/)?.[1];assert.ok(nav,prefix);
  for(const code of ["GENERAL ENGLISH","SPEAKING","EAP","TOEFL iBT"])assert.ok(nav.includes('lang="en" dir="ltr">'+code+'</small>'),prefix+code);
  assert.equal((nav.match(/class="home-path-label"/g)||[]).length,4);
 }
});


test("General English local-only practice is localized, progressively enhanced and scoped",async()=>{
 for(const [prefix,title] of [["/","Try a little English right now"],["/fa/","همین حالا کمی انگلیسی تمرین کنید"],["/ps/","همدا اوس لږ انګلیسي تمرین کړئ"]]){
  const res=await worker.fetch(new Request("https://toeflhouse.com"+prefix+"courses/general-english/"),env());
  assert.equal(res.status,200);const html=await res.text();
  assert.ok(html.includes(title));assert.equal((html.match(/id="ge-mini-practice"/g)||[]).length,1);
  assert.equal((html.match(/data-ge-question data-correct=/g)||[]).length,3);
  assert.equal((html.match(/<details data-ge-answer>/g)||[]).length,3);
  assert.equal((html.match(/type="radio" name="ge-practice-/g)||[]).length,9);
  assert.match(html,/mini-practice\.js\?v=[a-f0-9]{12}/);
  assert.doesNotMatch(await (await worker.fetch(new Request("https://toeflhouse.com"+prefix),env())).text(),/ge-mini-practice|mini-practice\.js/);
 }
 const res=await worker.fetch(new Request("https://toeflhouse.com/__th/v2/mini-practice.js"),env());
 assert.equal(res.status,200);const script=await res.text();assert.match(script,/outcomes\.clear\(\)/);assert.doesNotMatch(script,/fetch\(|localStorage|sessionStorage|sendBeacon|XMLHttpRequest/);
});


test("Web Analytics tracks canonical public pages once and excludes previews and private endpoints",async()=>{
 const token='f63742f84d8c4d899732c8faed7f5f73';
 const beacon='https://static.cloudflareinsights.com/beacon.min.js';
 const canonical='https://toeflhouse.com';
 const preview='https://analytics-preview.toeflhouse.pages.dev';
 const sitemap=await worker.fetch(new Request(canonical+'/sitemap.xml'),env());
 const routes=[...(await sitemap.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
 assert.ok(routes.length>=39);
 for(const path of routes){
  const response=await worker.fetch(new Request(canonical+path),env());
  assert.equal(response.status,200,path);
  const csp=response.headers.get('Content-Security-Policy');
  assert.match(csp,/script-src[^;]*https:\/\/static\.cloudflareinsights\.com/);
  assert.match(csp,/connect-src[^;]*https:\/\/cloudflareinsights\.com/);
  assert.match(csp,/script-src[^;]*https:\/\/www\.googletagmanager\.com/);
  const html=await response.text();
  assert.equal(html.split(beacon).length-1,1,path);
  assert.equal(html.split(token).length-1,1,path);
  assert.match(html,/data-cf-beacon=/);
  // GA4 direct gtag, owner-approved 2026-12-30: once per canonical page, no GTM container.
  assert.equal(html.split('https://www.googletagmanager.com/gtag/js?id=G-6P10S2QEQ7').length-1,1,path);
  assert.equal(html.split("gtag('config','G-6P10S2QEQ7')").length-1,1,path);
  assert.doesNotMatch(html,/GTM-[A-Z0-9]+/,path);
 }
 for(const path of ['/', '/fa/', '/ps/', '/admissions/']){
  const response=await worker.fetch(new Request(preview+path),env());
  assert.equal(response.status,200,path);
  const previewHtml=await response.text();
  assert.ok(!previewHtml.includes(token),path);
  assert.ok(!previewHtml.includes('G-6P10S2QEQ7'),path);
 }
 for(const path of ['/api/content','/sitemap.xml','/__th/v2/site.js','/not-a-real-route/']){
  const response=await worker.fetch(new Request(canonical+path),env());
  assert.ok(!(await response.text()).includes(token),path);
 }
 const head=await worker.fetch(new Request(canonical+'/',{method:'HEAD'}),env());
 assert.equal(await head.text(),'');
});


test("Google ownership verification is present exactly once in canonical homepage head only",async()=>{
 const tag='<meta name="google-site-verification" content="7VpVk0oXF52ka_rLJz8o3fd-W4lEyYgDW86t4HMrL7I">';
 const origin="https://toeflhouse.com";
 const response=await worker.fetch(new Request(origin+"/"),env());
 assert.equal(response.status,200);
 const html=await response.text();
 assert.equal(html.split(tag).length-1,1);
 assert.ok(html.slice(0,html.indexOf("</head>")).includes(tag));
 for(const url of [origin+"/fa/",origin+"/ps/",origin+"/admissions/","https://preview.toeflhouse.pages.dev/"]){
  const other=await worker.fetch(new Request(url),env());
  assert.doesNotMatch(await other.text(),/google-site-verification/);
 }
});


test("Facebook domain verification is present exactly once in canonical homepage head only",async()=>{
 const tag='<meta name="facebook-domain-verification" content="mr17w2rf5s71kjcmdhgoq4bu5dut0r">';
 const origin="https://toeflhouse.com";
 const response=await worker.fetch(new Request(origin+"/"),env());
 assert.equal(response.status,200);
 const html=await response.text();
 assert.equal(html.split(tag).length-1,1);
 assert.ok(html.slice(0,html.indexOf("</head>")).includes(tag));
 for(const url of [origin+"/fa/",origin+"/ps/",origin+"/admissions/","https://preview.toeflhouse.pages.dev/"]){
  const other=await worker.fetch(new Request(url),env());
  assert.doesNotMatch(await other.text(),/facebook-domain-verification/);
 }
 for(const path of ["/","/fa/","/ps/"]){
  const home=await (await worker.fetch(new Request(origin+path),env())).text();
  assert.ok(home.includes('class="ifacts"'),path+" intensive fact panel must use stylesheet classes");
  assert.doesNotMatch(home,/<(?:figure|a|img)[^>]*style=/,path+" poster inline styles violate CSP and break aspect ratio");
 }
});


test("Every public course detail and learning guide references the same verified institution",async()=>{
 for(const root of ["/","/fa/","/ps/"]){
  for(const slug of allIds){
   const r=await worker.fetch(new Request("https://toeflhouse.com"+root+"courses/"+slug+"/"),env());
   assert.equal(r.status,200);
   const html=await r.text();
   const nodes=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m=>JSON.parse(m[1]));
   assert.equal(nodes.find(x=>x["@type"]==="Course")?.provider?.["@id"],"https://toeflhouse.com/#organization",root+slug);
  }
  const r=await worker.fetch(new Request("https://toeflhouse.com"+root+"guides/english-courses-kabul/"),env());
  assert.equal(r.status,200);
  const nodes=[...(await r.text()).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m=>JSON.parse(m[1]));
  assert.equal(nodes.find(x=>x.publisher)?.publisher?.["@id"],"https://toeflhouse.com/#organization",root);
 }
});


test("Editorial search snippets are unique, localized and review access is voluntary",async()=>{
 const r=await worker.fetch(new Request("https://toeflhouse.com/sitemap.xml"),env());
 assert.equal(r.status,200);
 const xml=await r.text(),urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
 assert.equal(urls.length,132);
 const seen=new Set();
 for(const url of urls){
  const r=await worker.fetch(new Request(url),env());assert.equal(r.status,200,url);
  const html=await r.text(),title=html.match(/<title>([^<]+)<\/title>/)?.[1],description=html.match(/<meta name="description" content="([^"]+)">/)?.[1];
  assert.ok(title&&description,url);assert.ok(!seen.has(title),"duplicate title: "+title);seen.add(title);
  assert.ok(html.includes('href="https://search.google.com/local/writereview?placeid=ChIJz2j3G4xn0TgRfpCw8G2zrbs"'),url);
  if(/\/(admissions|academic-english|online-individual-zoom|special-speaking|toefl-preparation|active-skills-for-reading|contemporary-topics|got-it-series|longman-academic-writing|english-courses-kabul|speaking-practice|toefl-ibt-2026)\/$/.test(url))assert.ok(title.length<=70,url+" "+title);
 }
});


test("Diagnostic plain-text sitemap matches XML exactly, including HEAD and preview safety",async()=>{
 const origin="https://toeflhouse.com";
 const xml=await (await worker.fetch(new Request(origin+"/sitemap.xml"),env())).text();
 const urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
 const r=await worker.fetch(new Request(origin+"/sitemap.txt"),env());assert.equal(r.status,200);assert.match(r.headers.get("Content-Type"),/^text\/plain; charset=utf-8$/i);assert.equal(r.headers.get("X-Robots-Tag"),null);const body=await r.text();assert.equal(body,urls.join("\n")+"\n");assert.equal(new Set(urls).size,132);
 const h=await worker.fetch(new Request(origin+"/sitemap.txt",{method:"HEAD"}),env());assert.equal(h.status,200);assert.equal(await h.text(),"");assert.equal(h.headers.get("Content-Type"),r.headers.get("Content-Type"));
 const preview=await worker.fetch(new Request("https://preview.toeflhouse.pages.dev/sitemap.txt"),env());assert.equal(preview.status,200);assert.match(preview.headers.get("X-Robots-Tag"),/noindex/);assert.equal(await preview.text(),body);
});


test("Academic identity is integrated into the existing hero and why-us sections; online mission is consolidated",async()=>{
 for(const [root,title,accent,why] of [["/","TOEFL House —","Where ability begins","Academic English. The heart of our mission."],["/fa/","تافل هاوس؛","آغاز توانایی","انگلیسی اکادمیک؛ محور رسالت آموزشی ما."],["/ps/","تافل هاوس؛","د وړتیا پیل","اکاډمیکه انګلیسي؛ زموږ د ښوونیز رسالت محور."]]){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+root),env());assert.equal(r.status,200);
  const html=await r.text();assert.ok(html.includes("<h1>"+title+" <span>"+accent+"</span></h1>"),root+" brand slogan");assert.ok(html.includes(title+" "+accent+" · "),root+" footer slogan");assert.ok(html.includes(why),root);
  assert.equal((html.match(/id="academic-identity"/g)||[]).length,1,root);
  assert.doesNotMatch(html,/<section[^>]*id="academic-identity"/);
  assert.equal((html.match(/id="why-us"/g)||[]).length,1,root);
  assert.equal((html.match(/id="online"/g)||[]).length,1,root);
  assert.doesNotMatch(html,/<section class="beyond-borders section"|<div class="tools-strip">/);
  const online=html.match(/<section class="online-section section" id="online">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(online?.includes('<details class="beyond-borders-card">'),root);
  assert.ok(html.indexOf('id="programs"')<html.indexOf('id="why-us"'),root);
  assert.ok(html.indexOf('id="schedule"')<html.indexOf('id="learning-habits"'),root);
  assert.ok(html.includes('href="'+root+'courses/academic-english/"'),root);
  assert.doesNotMatch(html,/first (?:in|institute in) Afghanistan to introduce Academic English/i);
 }
});


test("Admissions copy is independent of the homepage and every course CTA retains program context",async()=>{
 for(const [root,heading,brand] of [["/","How to enroll","Academic English. The heart of our mission."],["/fa/","مراحل ثبت‌نام","انگلیسی اکادمیک؛ محور رسالت آموزشی ما."],["/ps/","د نوم‌لیکنې پړاوونه","اکاډمیکه انګلیسي؛ زموږ د ښوونیز رسالت محور."]]){
  const admission=await worker.fetch(new Request("https://toeflhouse.com"+root+"admissions/"),env());assert.equal(admission.status,200);
  const html=await admission.text();const steps=html.match(/<section class="admission-steps section">([\s\S]*?)<\/section>/)?.[1];assert.ok(steps?.includes("<h2>"+heading+"</h2>"),root);assert.ok(!steps.includes(brand),root);
  for(const id of allIds){
   const r=await worker.fetch(new Request("https://toeflhouse.com"+root+"courses/"+id+"/"),env());assert.equal(r.status,200,root+id);const page=await r.text();
   const href=root+"admissions/?program="+id+(id==="online-individual-zoom"?"&amp;format=online":"");
   for(const cls of ["desktop-apply","mobile-quick-apply","mobile-apply","footer-cta"]){const link=[...page.matchAll(/<a class="([^"]+)" href="([^"]+)"/g)].find(m=>m[1].split(" ").includes(cls));assert.equal(link?.[2],href,root+id+" "+cls);}
   const main=page.match(/<main[^>]*>([\s\S]*?)<\/main>/)?.[1];assert.ok(main);const links=[...main.matchAll(/href="([^"]*admissions\/\?program=[^"]*)"/g)].map(m=>m[1]);assert.ok(links.length>=1);assert.ok([...page.matchAll(/href="([^"]*admissions\/\?program=[^"]*)"/g)].length>=2,root+id+" sticky CTA");assert.ok(links.every(x=>x===href),root+id+" context lost");
   if(["professional-writing","teacher-training","online-individual-zoom"].includes(id))assert.equal(links.length,1,root+id+" redundant CTA");
  }
 }
});


test("Every public course and admission option survives unavailable or malformed published CMS",async()=>{
 const invalid=env({locales:{en:{programs:{}},fa:{programs:[]}}},ps);
 for(const fallback of [{},invalid])for(const root of ["/","/fa/","/ps/"]){
  const home=await worker.fetch(new Request("https://toeflhouse.com"+root),fallback);assert.equal(home.status,200,root);
  const admission=await worker.fetch(new Request("https://toeflhouse.com"+root+"admissions/"),fallback);assert.equal(admission.status,200,root);
  const html=await admission.text();
  for(const id of allIds){
   assert.ok(html.includes('value="'+id+'"'),root+" missing "+id);
   const r=await worker.fetch(new Request("https://toeflhouse.com"+root+"courses/"+id+"/"),fallback);assert.equal(r.status,200,root+id);
   const page=await r.text();assert.ok(page.includes('rel="canonical" href="https://toeflhouse.com'+root+'courses/'+id+'/"'),root+id);
   if(id==="online-individual-zoom"){assert.ok(page.includes("Google Meet"));assert.ok(page.includes("program=online-individual-zoom&amp;format=online"));}
  }
  const api=await worker.fetch(new Request("https://toeflhouse.com/api/content"),fallback);assert.equal(api.status,503,"do not present fallback as published CMS");
 }
});
test("Learning library cards are subordinate to their collection headings",async()=>{
 for(const root of ["/","/fa/","/ps/"]){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+root+"guides/"),env());assert.equal(r.status,200);const html=await r.text();
  for(const id of ["book-library-title","practical-guides-title"]){const section=html.match(new RegExp('<section[^>]*aria-labelledby="'+id+'">([\\s\\S]*?)<\\/section>'))?.[1];assert.ok(section,root+id);assert.equal((section.match(/<h2(?:>| )/g)||[]).length,1,root+id);assert.ok(section.includes("<h3>"),root+id);}
 }
});


test("Academic heritage links to the dated newspaper advertisement and current EAP in all locales",async()=>{
 const archive="https://www.etilaatroz.com/wp-content/uploads/2019/02/1679.pdf";
 for(const [root,label] of [["/","Academic English in our public record"],["/fa/","پیشینۀ مستند انگلیسی اکادمیک"],["/ps/","د اکاډمیکې انګلیسي مستند مخینه"]]){
  const r=await worker.fetch(new Request("https://toeflhouse.com"+root+"about/"),env());
  assert.equal(r.status,200);
  const html=await r.text();
  const section=html.match(/<article[^>]*id="academic-archive">([\s\S]*?)<\/article>/)?.[1];
  assert.ok(section,root);
  assert.ok(section.includes(label),root);
  assert.ok(section.includes('href="'+archive+'"'),root);
  assert.ok(section.includes('href="'+root+'courses/academic-english/"'),root);
  assert.equal((html.match(/id="academic-archive"/g)||[]).length,1);
 }
});


test("Home search metadata describes local programs and free assessment in each locale",async()=>{
 for(const [root,area,assessment,brand] of [
  ["/","Dasht-e-Barchi, Kabul","free placement assessment","TOEFL House"],
  ["/fa/","دشت برچی، کابل","تعیین سطح رایگان","تافل هاوس"],
  ["/ps/","دشت برچي، کابل","د سویې د وړیا ارزونې","تافل هاوس"]
 ]){
  const origin="https://toeflhouse.com";
  const response=await worker.fetch(new Request(origin+root),env());
  assert.equal(response.status,200);
  const html=await response.text();
  const title=html.match(/<title>([^<]+)<\/title>/)?.[1];
  const description=html.match(/<meta name="description" content="([^"]+)">/)?.[1];
  assert.ok(title?.includes(brand)&&title.length<=70,root);
  assert.ok(description?.includes(area)&&description.includes("EAP")&&description.includes("TOEFL iBT")&&description.includes(assessment),root);
  assert.ok(description.length<=160,root);
  assert.ok(html.includes('<meta property="og:title" content="'+title+'">'),root);
  assert.ok(html.includes('<meta property="og:description" content="'+description+'">'),root);
  assert.ok(html.includes('<link rel="canonical" href="'+origin+root+'">'),root);
  assert.ok(html.includes('href="'+root+'admissions/"'),root);
 }
});

test("Learning intent guides are indexable, useful and interconnected in all three languages",async()=>{
 const origin="https://toeflhouse.com",slugs=["english-for-beginners","learn-english-online","daily-english-study-plan","english-grammar-practice","english-vocabulary-practice","english-pronunciation-practice","academic-reading-writing","english-listening-practice","english-job-interview","everyday-english-conversation"];
 const sitemap=await (await worker.fetch(new Request(origin+"/sitemap.xml"),env())).text();
 for(const root of ["/","/fa/","/ps/"]){
  const index=await (await worker.fetch(new Request(origin+root+"guides/"),env())).text();
  for(const slug of slugs){
   const path=root+"guides/"+slug+"/",url=origin+path;
   assert.ok(sitemap.includes("<loc>"+url+"</loc>"),path);
   assert.ok(index.includes('href="'+path+'"'),path);
   const r=await worker.fetch(new Request(url),env());assert.equal(r.status,200,path);
   assert.equal(r.headers.get("X-Robots-Tag"),null,path);
   const html=await r.text();
   assert.ok(html.includes('<link rel="canonical" href="'+url+'">'),path);
   assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1,path);
   assert.equal((html.match(/<section id="guide-section-\d+"/g)||[]).length,["daily-english-study-plan","academic-reading-writing"].includes(slug)?4:3,path);
   assert.ok(html.includes('href="'+root+'admissions/'),path);
   assert.ok(html.includes('id="guide-related-title"'),path);
   for(const alternate of ["/","/fa/","/ps/"])assert.ok(html.includes('href="'+origin+alternate+'guides/'+slug+'/"'),path);
  }
 }
});

test("Learning library offers complete, distinct goal pathways without JavaScript",async()=>{
 const origin="https://toeflhouse.com",groups={
  start:["english-for-beginners","english-courses-kabul","intensive-english-course","daily-english-study-plan","learn-english-online"],
  skills:["english-grammar-practice","english-vocabulary-practice","english-pronunciation-practice","english-listening-practice","speaking-practice","why-learners-cannot-speak-english","grammar-before-speaking","how-long-to-speak-english-fluently"],
  academic:["what-is-eap","academic-reading-writing","diploma-vs-eap-toefl","toefl-ibt-2026"],
  life:["everyday-english-conversation","english-job-interview"]
 };
 for(const root of ["/","/fa/","/ps/"]){
  const response=await worker.fetch(new Request(origin+root+"guides/"),env());
  assert.equal(response.status,200);
  const html=await response.text();
  const practical=html.match(/<section aria-labelledby="practical-guides-title">([\s\S]*?)<\/section>/)?.[1];
  assert.ok(practical,root);
  assert.equal((practical.match(/class="growth-card"/g)||[]).length,19,root);
  assert.equal((practical.match(/<h3>/g)||[]).length,4,root);
  assert.equal((practical.match(/<h4>/g)||[]).length,19,root);
  for(const [group,ids] of Object.entries(groups)){
   assert.ok(practical.includes('href="#learning-'+group+'"'),root+group);
   const start=practical.indexOf('id="learning-'+group+'"'),end=practical.indexOf('<div class="learning-path"',start);
   assert.ok(start>=0,root+group);
   const block=practical.slice(start,end<0?undefined:end);
   for(const id of ids){
    const link='href="'+root+'guides/'+id+'/"';
    assert.ok(block.includes(link),root+id);
    assert.equal(practical.split(link).length-1,1,root+id);
   }
  }
  assert.ok(practical.includes('href="#book-library-title"'));
  assert.ok(html.indexOf('id="practical-guides-title"')<html.indexOf('id="book-library-title"'));
 }
});


test("Domain migration: all 132 public pages redirect only from exact aliases and retain query; private routes remain isolated",async()=>{
 const origin="https://toeflhouse.com",legacy="https://toeflhouse.pages.dev",www="https://www.toeflhouse.com";
 const sitemap=await worker.fetch(new Request(origin+"/sitemap.xml"),env());
 assert.equal(sitemap.status,200);
 const xml=await sitemap.text(),urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
 assert.equal(urls.length,132);assert.equal(new Set(urls).size,132);
 assert.ok(urls.every(url=>new URL(url).origin===origin));
 for(const url of urls){
  const path=new URL(url).pathname;
  const canonical=await worker.fetch(new Request(url),env());
  assert.equal(canonical.status,200,url);assert.equal(canonical.headers.get("Location"),null);
  const html=await canonical.text();
  assert.ok(html.includes('rel="canonical" href="'+url+'"'),url);
  assert.equal(html.split('data-cf-beacon=').length-1,1,url);
  for(const host of [legacy,www])for(const method of ["GET","HEAD"]){
   const query="?utm_source=facebook&next=https%3A%2F%2Fevil.example";
   const r=await worker.fetch(new Request(host+path+query,{method}),env());
   assert.equal(r.status,301,host+path+" "+method);
   assert.equal(r.headers.get("Location"),url+query);
   assert.equal(await r.text(),"");
  }
 }
 for(const host of [legacy,www])for(const path of ["/sitemap.xml","/sitemap.txt"]){
  const r=await worker.fetch(new Request(host+path),env());assert.equal(r.status,301);assert.equal(r.headers.get("Location"),origin+path);
 }
 const oldRobots=await worker.fetch(new Request(legacy+"/robots.txt"),env());
 assert.equal(oldRobots.status,200);assert.match(await oldRobots.text(),/Allow: \//);
 const wwwRobots=await worker.fetch(new Request(www+"/robots.txt"),env());
 assert.equal(wwwRobots.status,301);assert.equal(wwwRobots.headers.get("Location"),origin+"/robots.txt");
 const keyPath="/"+("a".repeat(32))+".txt"; // IndexNow key-file shape; value never asserted here
 for(const host of [legacy,www]){const r=await worker.fetch(new Request(host+keyPath),env());assert.equal(r.status,301,host);assert.equal(r.headers.get("Location"),origin+keyPath);}
 for(const host of ["https://preview.toeflhouse.pages.dev","https://toeflhouse.com.evil.example"]){
  const r=await worker.fetch(new Request(host+"/"),env());
  assert.equal(r.status,200);assert.match(r.headers.get("X-Robots-Tag")||"",/noindex/i);
  assert.doesNotMatch(await r.text(),/data-cf-beacon=/);assert.equal(r.headers.get("Location"),null);
 }
 for(const host of [legacy,www]){
  for(const path of ["/api/content","/admin/","/api/admin/revisions","//evil.example/","/unknown/"]){
   const r=await worker.fetch(new Request(host+path),env());assert.notEqual(r.status,301,host+path);assert.equal(r.headers.get("Location"),null);
  }
  const write=await worker.fetch(new Request(host+"/admissions/",{method:"POST"}),env());assert.notEqual(write.status,301);assert.equal(write.headers.get("Location"),null);
 }
 const blocked=await worker.fetch(new Request(www+"/api/content",{method:"POST"}),env());assert.equal(blocked.status,403);
});


test("Actual campus showcase uses responsive owner-supplied AI-enhanced images only when both assets exist",async()=>{
 for(const prefix of ["/","/fa/","/ps/"]){
  const missing=await worker.fetch(new Request("https://toeflhouse.com"+prefix),env());assert.doesNotMatch(await missing.text(),/id="campus-design-title"/);
  const withAssets=env();const requested=[];withAssets.ASSETS={async fetch(req){requested.push(new URL(req.url).pathname);assert.equal(req.method,"HEAD");return new Response(null,{status:200,headers:{"Content-Type":"image/webp"}});}};
  const res=await worker.fetch(new Request("https://toeflhouse.com"+prefix),withAssets);const html=await res.text();assert.match(html,/id="campus-design-title"/);assert.match(html,/srcset="\/assets\/campus\/toefl-campus-640.webp 640w, \/assets\/campus\/toefl-campus-1536.webp 1536w"/);assert.match(html,/width="1536" height="864" loading="lazy"/);assert.equal(requested.length,2);
  const showcase=html.match(/<section class="section campus-showcase"[^>]*>[\s\S]*?<\/section>/)?.[0]||"";
  const title={"/":"Our campus","/fa/":"ساختمان تافل هاوس","/ps/":"زموږ ودانۍ"}[prefix];
  const enhanced={"/":"AI-enhanced image","/fa/":"تصویر بهسازی‌شده با هوش مصنوعی","/ps/":"په مصنوعي ځیرکتیا ښه شوی انځور"}[prefix];
  assert.ok(showcase.includes(title),prefix);assert.ok(showcase.includes(enhanced),prefix);
  assert.doesNotMatch(showcase,/proposed|پیشنهادی|وړاندیز شوې/i,prefix);
 }
});

 test("Campus showcase fails closed if an asset is absent or has the wrong MIME type",async()=>{for(const type of ["text/html","image/webp"]){const e=env();e.ASSETS={async fetch(req){return new Response(null,{status:new URL(req.url).pathname.endsWith("640.webp")&&type==="image/webp"?404:200,headers:{"Content-Type":type}})}};const html=await (await worker.fetch(new Request("https://toeflhouse.com/fa/"),e)).text();assert.doesNotMatch(html,/id="campus-design-title"/);}});


test("Campus internal binding uses sanitized exact image paths and preserves preview isolation",async()=>{
 const e=env();const seen=[];
 e.CAMPUS_ASSETS={async fetch(req){seen.push(req);return new Response(req.method==="HEAD"?null:"webp fixture",{headers:{"Content-Type":"image/webp"}});}};
 const h=await (await worker.fetch(new Request("https://toeflhouse.com/fa/"),e)).text();
 assert.match(h,/id="campus-design-title"/);assert.equal(seen.length,2);
 const p="/assets/campus/toefl-campus-640.webp";
 const r=await worker.fetch(new Request("https://toeflhouse.com"+p+"?private=1",{headers:{Cookie:"private=1",Authorization:"Bearer synthetic"}}),e);
 assert.equal(r.status,200);assert.match(r.headers.get("Cache-Control"),/immutable/);
 assert.equal(seen.at(-1).headers.get("Authorization"),null);assert.equal(seen.at(-1).headers.get("Cookie"),null);assert.equal(new URL(seen.at(-1).url).search,"");
 const count=seen.length;
 const denied=await worker.fetch(new Request("https://toeflhouse.com"+p,{method:"POST"}),e);assert.equal(denied.status,405);assert.equal(seen.length,count);
 const prev=await worker.fetch(new Request("https://candidate.toeflhouse.pages.dev"+p,{method:"HEAD"}),e);assert.equal(prev.status,200);assert.match(prev.headers.get("X-Robots-Tag"),/noindex/);assert.equal(await prev.text(),"");
});

test("redundant admissions defaults redirect to each canonical locale, preserving real choices",async()=>{
 for(const path of ["/admissions/","/fa/admissions/","/ps/admissions/"]){
  for(const method of ["GET","HEAD"]){
   const r=await worker.fetch(new Request("https://toeflhouse.com"+path+"?format=campus&when=flexible",{method}),env());
   assert.equal(r.status,301);assert.equal(r.headers.get("Location"),"https://toeflhouse.com"+path);
  }
  for(const query of ["?format=online&when=flexible","?program=general-english&format=campus&when=flexible","?format=campus&when=flexible&utm_source=facebook","?format=campus&format=online"]){
   const r=await worker.fetch(new Request("https://toeflhouse.com"+path+query),env());
   assert.equal(r.status,200);assert.match(await r.text(),new RegExp('<link rel="canonical" href="https://toeflhouse\\.com'+path+'"'));
  }
 }
});

test("all 132 canonical public pages have parseable linked data and stable institution identity",async()=>{
 const origin="https://toeflhouse.com";
 const xml=await (await worker.fetch(new Request(origin+"/sitemap.xml"),env())).text();
 const urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
 assert.equal(urls.length,132);
 for(const url of urls){
  const response=await worker.fetch(new Request(url),env());assert.equal(response.status,200,url);
  const html=await response.text();
  const nodes=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(x=>JSON.parse(x[1]));
  assert.ok(nodes.length,url);
  const route=new URL(url).pathname;
  if(["/","/fa/","/ps/"].includes(route)){
   const site=nodes.find(x=>x["@type"]==="WebSite"),page=nodes.find(x=>x["@type"]==="WebPage");
   assert.equal(site["@id"],origin+"/#website");
   assert.equal(site.url,origin+"/");assert.deepEqual(site.inLanguage,["en","fa-AF","ps-AF"]);
   assert.equal(page.url,url);assert.equal(page.isPartOf["@id"],site["@id"]);
   assert.equal(page.about["@id"],origin+"/#organization");
  }else if(route.includes("/guides/")&&!route.endsWith("/guides/")){
   const article=nodes.find(x=>x["@type"]==="Article");
   assert.equal(article["@id"],url+"#article");
   assert.equal(article.mainEntityOfPage["@id"],url+"#webpage");
   assert.equal(article.publisher["@id"],origin+"/#organization");
   assert.equal(article.isPartOf["@id"],origin+"/#website");
  }
  // Excellence X: targeted leak/known-copy smoke checks on rendered public routes.
  assert.doesNotMatch(html,/دتیم آموزش|گاهندگان|چطوری با هم کار می‌کنند|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bghp_[A-Za-z0-9]{30,}\b/i,url+" known copy or credential marker");
  const visible=html.replace(/<!--[\s\S]*?-->|<style\b[^>]*>[\s\S]*?<\/style>|<script\b[^>]*>[\s\S]*?<\/script>/gi," ").replace(/<[^>]+>/g," ");
  assert.doesNotMatch(visible,/\b(?:system prompt|developer message|as an ai language model|lorem ipsum|do not publish|internal use only)\b|پرامپت سیستم|دستورالعمل سیستم|برای انتشار نیست/i,url+" internal text marker");
  assert.ok(!JSON.stringify(nodes).includes("the-toefl-house.pages.dev"),url);
 }
});

test("Upgraded trilingual educational guides show the same independent sources that their Article metadata cites",async()=>{
 const expected={
 "english-courses-kabul":["https://www.coe.int/en/web/common-european-framework-reference-languages/table-2-cefr-3.3-common-reference-levels-self-assessment-grid"],
 "english-for-beginners":["https://learnenglish.britishcouncil.org/level","https://www.coe.int/en/web/common-european-framework-reference-languages/table-2-cefr-3.3-common-reference-levels-self-assessment-grid"],
 "english-job-interview":["https://learnenglish.britishcouncil.org/free-resources/business/youre-hired"]
 };
 for(const root of ["/","/fa/","/ps/"])for(const [slug,urls] of Object.entries(expected)){
  const url="https://toeflhouse.com"+root+"guides/"+slug+"/";
  const r=await worker.fetch(new Request(url),env());assert.equal(r.status,200,url);
  const html=await r.text();
  const section=html.match(/<section class="guide-references"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(section,url+" missing independent resources");
  const nodes=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(x=>JSON.parse(x[1]));
  assert.deepEqual(nodes.find(x=>x["@type"]==="Article").citation,urls,url);
  for(const u of urls)assert.ok(section.includes('href="'+u+'"'),url+" invisible citation");
  assert.doesNotMatch(section,/affiliate|sponsored/);
 }
});

test("Teaching team section renders in all three languages with privacy-safe content", async () => {
  const content = {
    en: { label: "Teaching team", title: "Learn with a dedicated teaching team" },
    fa: { label: "تیم آموزشی", title: "آموزش هدفمند با همکاری استادان" },
    ps: { label: "ښوونیز ټیم", title: "د استادانو په همکارۍ هدفمنه زده‌کړه" }
  };
  for (const [locale, expected] of Object.entries(content)) {
    const prefix = locale === "en" ? "" : "/" + locale;
    const url = "https://toeflhouse.com" + prefix + "/";
    const r = await worker.fetch(new Request(url), env());
    assert.equal(r.status, 200, url);
    const html = await r.text();
    // Section exists with correct id
    assert.ok(html.includes('id="teaching-team"'), url + " missing teaching-team section");
    assert.ok(html.includes(expected.label), url + " missing label");
    assert.ok(html.includes(expected.title), url + " missing title");
    // Privacy-safe: no personal names or credentials published
    assert.ok(!/@[a-z0-9.-]+\.[a-z]{2,}/i.test(html.match(/id="teaching-team"[^]*?<\/section>/)?.[0] || ""), url + " teaching team section exposes email");
    const section = html.match(/id="teaching-team"[^]*?<\/section>/)?.[0] || "";
    assert.equal((section.match(/<article class="journey-step">/g)||[]).length,2,url);
    assert.equal((section.match(/class="journey-grid"/g)||[]).length,1,url);
    assert.ok(section.includes('href="'+prefix+'/admissions/"'),url);
    assert.doesNotMatch(section,/دتیم آموزش|گاهندگان|چطوری با هم کار می‌کنند|Qualification and review standard/,url);
  }
});

test("Teaching team section does not fabricate individual faculty names or credentials", async () => {
  // The section must describe team structure and qualification review process
  // without publishing individual names, personal emails, or fabricated credentials.
  for (const prefix of ["/", "/fa/", "/ps/"]) {
    const url = "https://toeflhouse.com" + prefix;
    const r = await worker.fetch(new Request(url), env());
    assert.equal(r.status, 200, url);
    const html = await r.text();
    const section = html.match(/id="teaching-team"[^]*?<\/section>/)?.[0] || "";
    assert.ok(section, url + " no teaching team section");
    // Consent remains an internal publishing requirement; public copy is concise.
    assert.doesNotMatch(section,/explicit written consent|رضایت کتبی|لیکلې موافقې/i,url);
    assert.doesNotMatch(section,/@[a-z0-9.-]+\.[a-z]{2,}/i,url);
    // Must not contain fabricated degree claims like "PhD" or "Master's in" for specific people
    assert.doesNotMatch(section, /PhD|Ph\.D|Doctorate|Master's in [A-Z]/i, url + " fabricated individual credentials");
  }
});

test("Student achievements present selected results in concise first-party language", async () => {
  // Requirement: historical scores of 118 and above must remain unpublished.
  // Preserve the selected scores without adding personal identifiers or unsupported claims.
  for (const prefix of ["/", "/fa/", "/ps/"]) {
    const url = "https://toeflhouse.com" + prefix;
    const r = await worker.fetch(new Request(url), env());
    assert.equal(r.status, 200, url);
    const html = await r.text();
    const section = html.match(/id="student-achievements"[^]*?<\/section>/)?.[0] || "";
    assert.ok(section, url + " no student achievements section");
    // No score of 118 or above published
    const scores = section.match(/\d{2,3}\s*\/\s*120/g) || [];
    for (const score of scores) {
      const num = parseInt(score.match(/\d{2,3}/)?.[0] || "0", 10);
      assert.ok(num < 118, url + " published score " + num + " is >= 118");
    }
    assert.doesNotMatch(section,/score-report excerpts|not been independently verified|منبع:|سرچینه:|حریم خصوصی|محرمیت/i,url);
    assert.doesNotMatch(section,/@[a-z0-9.-]+\.[a-z]{2,}/i,url);
    assert.equal((section.match(/<article class="journey-step /g)||[]).length,2,url);
    const localizedScores=prefix==="/"?["110/120","100/120","90/120","90/120","90/120","110/120","90/120","100/120","90/120","90/120","100/120","90/120","2026"]:prefix==="/fa/"?["۱۱۰ از ۱۲۰","۱۰۰ از ۱۲۰","۹۰ از ۱۲۰","۹۰ از ۱۲۰","۹۰ از ۱۲۰","۱۱۰ از ۱۲۰","۹۰ از ۱۲۰","۱۰۰ از ۱۲۰","۹۰ از ۱۲۰","۹۰ از ۱۲۰","۱۰۰ از ۱۲۰","۹۰ از ۱۲۰","۲۰۲۶"]:["۱۱۰ له ۱۲۰","۱۰۰ له ۱۲۰","۹۰ له ۱۲۰","۹۰ له ۱۲۰","۹۰ له ۱۲۰","۱۱۰ له ۱۲۰","۹۰ له ۱۲۰","۱۰۰ له ۱۲۰","۹۰ له ۱۲۰","۹۰ له ۱۲۰","۱۰۰ له ۱۲۰","۹۰ له ۱۲۰","۲۰۲۶"];
    const localizedNames=prefix==="/"?["Sabahat Jamali","Ali Maisam Khalqi","Qadria Mohammadi","Rahmatullah Ramzi","Setara Qasimi","Sayed Abulfazl Mosawi","Sohaila Behishti","Raouf Negarish","Zahra Mohammadi","Fahima Torabi","Hiley Amiri","Moshtaq Hussain Azimi"]:["صباحت جمالی","علی میثم خالقی","قدریه محمدی","رحمت الله رمزی","ستاره قاسمی","سید ابولفضل موسوی","سهیلا بهشتی","رئوف نگارش","زهرا محمدی","فهیمه ترابی","هیلی امیری","مشتاق حسین عظیمی"];
    assert.deepEqual([...section.matchAll(/<strong>([^<]+)<\/strong><\/p><h3>/g)].map(m=>m[1]),localizedScores.slice(0,2),url);
    const hub=await (await worker.fetch(new Request(url+"students/"),env())).text();
    const full=hub.match(/id="student-achievements"[^]*?<\/section>/)?.[0]||"";
    assert.deepEqual([...full.matchAll(/<strong>([^<]+)<\/strong><\/p><h3>/g)].map(m=>m[1]),localizedScores,url);
    assert.deepEqual([...full.matchAll(/<article class="journey-step [^"]*"><p><span>[^<]+<\/span><strong>[^<]+<\/strong><\/p><h3>([^<]+)<\/h3>/g)].map(m=>m[1]),[...localizedNames,prefix==="/"?"Graduation":prefix==="/fa/"?"جشن فراغت":"د فراغت جشن"],url);
    assert.deepEqual([...full.matchAll(/<time datetime="([^"]+)">/g)].map(m=>m[1]),["2026-12","2026-12","2026-09-26","2026-08-12","2026-08-12","2026-07-04","2026-06-17","2026-06-10","2026-04-25","2026-04-25","2025-12-03","2026-12"],url);
    const fields=prefix==="/" ? ["Overall score","CEFR level","Test date","Skill highlight","Listening 6.0/6","Writing 5.0/6","Speaking 6.0/6","Date not provided"] : prefix==="/fa/" ? ["نمرهٔ کلی","سطح CEFR","تاریخ آزمون","مهارت برجسته","شنیدار ۶٫۰/۶","نوشتار ۵٫۰/۶","گفتار ۶٫۰/۶","تاریخ ارائه نشده است"] : ["ټوله نمره","د CEFR کچه","د ازموینې نېټه","ځانګړی مهارت","اورېدل ۶٫۰/۶","لیکنه ۵٫۰/۶","خبرې ۶٫۰/۶","نېټه نه ده ورکړل شوې"];
    for(const field of fields)assert.ok(full.includes(field),url+" missing standard field "+field);
    assert.equal(new Set(localizedNames).size,12,url+" duplicate named result");
    for(const name of localizedNames)assert.ok(full.includes(name),url+" missing "+name);
    assert.doesNotMatch(section,/class="student-pathways"/,url);
  }
});

test("Measurement indicators framework separates six distinct indicator categories", async () => {
  const { measureTechnicalDiscoverability, measureIndexation, measureOrganicRanking, measureLocalVisibility, measureIndependentAuthority, measureAdmissionsConversions } = await import("../measurement-indicators.mjs");
  // Six distinct categories must be present
  const framework = {
    technicalDiscoverability: await measureTechnicalDiscoverability("http://127.0.0.1:8788"),
    actualIndexation: measureIndexation(),
    organicRanking: measureOrganicRanking(),
    localVisibility: measureLocalVisibility(),
    independentAuthority: measureIndependentAuthority(),
    admissionsConversions: measureAdmissionsConversions()
  };
  for (const [cat, indicators] of Object.entries(framework)) {
    assert.ok(indicators.length > 0, "missing indicator category: " + cat);
  }
  // Technical discoverability must be measured (locally verifiable)
  assert.ok(framework.technicalDiscoverability.length > 0, "technical discoverability has no indicators");
  // External categories must be untested (not fabricated)
  const externalCats = ["actualIndexation", "organicRanking", "localVisibility", "independentAuthority", "admissionsConversions"];
  for (const cat of externalCats) {
    const allUntested = framework[cat].every(i => i.status === "untested");
    assert.ok(allUntested, cat + " should be untested without external access");
  }
});

test("Editorial stylesheet remains exact suffix of bundled asset",async()=>{
 const full=await (await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env())).text();
 const edition=await (await worker.fetch(new Request("https://toeflhouse.com/__th/v2/editorial.css"),env())).text();
 assert.ok(edition.length>1000);
 assert.ok(full.endsWith(edition));
});
test("Localized writing, teacher training and online descriptions are distinct",async()=>{
 for(const prefix of ["/fa/","/ps/"]){
  const values=[];
  for(const id of ["professional-writing","teacher-training","online-individual-zoom"]){
   const response=await worker.fetch(new Request("https://toeflhouse.com"+prefix+"courses/"+id+"/"),env());
   assert.equal(response.status,200);
   const html=await response.text();
   const meta=html.match(/<meta name="description" content="([^"]+)"/);
   assert.ok(meta);
   values.push(meta[1]);
  }
  assert.equal(new Set(values).size,3);
 }
});


test("Expanded trilingual practice renders and compressed site.js preserves exact source",async()=>{
 const {readFile}=await import("node:fs/promises");
 const source=await readFile(new URL("../site.js",import.meta.url),"utf8");
 const content=JSON.parse(await readFile(new URL("../content/guides.json",import.meta.url),"utf8"));
 const origin="https://toeflhouse.com";
 for(const [locale,prefix] of [["en",""],["fa","/fa"],["ps","/ps"]])for(const slug of ["speaking-practice","academic-reading-writing","daily-english-study-plan"]){
  const path=prefix+"/guides/"+slug+"/",res=await worker.fetch(new Request(origin+path),env());
  assert.equal(res.status,200,path);
  const html=await res.text();
  assert.equal((html.match(/<section id="guide-section-\d+"/g)||[]).length,4,path);
  assert.ok(html.includes('href="#guide-section-4"'),path);
  assert.ok(html.includes(content.data[locale][slug].sections[3].heading),path);
 }
 for(let i=0;i<2;i++){
  const res=await worker.fetch(new Request(origin+"/__th/v2/site.js"),env());
  assert.equal(res.status,200);
  assert.equal(await res.text(),source);
 }
});

test("Faculty is reachable from every localized home and guide navigation",async()=>{
 for(const [prefix,label] of [["","Faculty"],["/fa","استادان"],["/ps","استادان"]]){
  const origin="https://toeflhouse.com";
  const home=await (await worker.fetch(new Request(origin+prefix+"/"),env())).text();
  const guide=await (await worker.fetch(new Request(origin+prefix+"/guides/"),env())).text();
  for(const [html,href] of [[home,prefix+"/faculty/"],[guide,prefix+"/faculty/"]]){
   const nav=html.match(/<nav class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||"";
   assert.ok(nav.includes('href="'+href+'">'+label+'</a>'),href);
   const mobile=html.match(/<details class="mobile-menu">([\s\S]*?)<\/header>/)?.[1]||"";
   assert.ok(mobile.includes('href="'+href+'">'+label+'</a>'),href);
  }
  assert.ok(home.includes('id="teaching-team"'));
  assert.ok(home.includes('class="faculty-course" href="'+prefix+'/courses/general-english/"'));
  assert.ok(home.includes('class="faculty-course" href="'+prefix+'/courses/academic-english/"'));
  assert.ok(guide.includes('href="'+prefix+'/#faq"'));
 }
 const css=await (await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env())).text();
 assert.match(css,/@media\(min-width:761px\) and \(max-width:1199px\)\s*\{\s*\.mobile-menu\{display:block/);
});

test("Student and article navigation is localized and resources lead to existing content",async()=>{
 const origin="https://toeflhouse.com";
 for(const [p,students,articles] of [["/","Students","Articles &amp; guides"],["/fa/","شاگردان","مقالات و رهنماها"],["/ps/","زده‌کوونکي","مقالې او لارښودونه"]]){
  const html=await (await worker.fetch(new Request(origin+p),env())).text();
  const nav=html.match(/<nav class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||"";
  assert.ok(nav.includes('href="'+p+'students/">'+students+'</a>'),p);
  assert.ok(nav.includes('href="'+p+'guides/">'+articles+'</a>'),p);
  const hub=await (await worker.fetch(new Request(origin+p+"students/"),env())).text();
  assert.doesNotMatch(html,/class="student-pathways"/,p);
  const resources=hub.match(/<div class="student-pathways"[^>]*>([\s\S]*?)<\/div><\/div>/)?.[1]||"";
  for(const target of [html.includes('id="schedule"')?"#schedule":"admissions/","guides/daily-english-study-plan/","guides/toefl-ibt-2026/","#online"]){
   assert.ok(resources.includes('href="'+p+target+'"'),p+target);
   if(target.startsWith("#"))assert.ok(html.includes('id="'+target.slice(1)+'"'),target);
   else assert.equal((await worker.fetch(new Request(origin+p+target),env())).status,200);
  }
  const guide=await (await worker.fetch(new Request(origin+p+"guides/"),env())).text();
  assert.ok(guide.includes('href="'+p+'students/">'+students+'</a>'),p);
 }
 const {readFile}=await import("node:fs/promises");
 for(const file of ["mini-practice.js","study-tools.js"]){
  const source=await readFile(new URL("../"+file,import.meta.url),"utf8");
  const r=await worker.fetch(new Request(origin+"/__th/v2/"+file),env());
  assert.equal(r.status,200);
  assert.equal(await r.text(),source,file);
 }
});

test("Localized library search is progressive and preserves all 23 resource links",async()=>{
 const origin="https://toeflhouse.com";
 for(const p of ["/","/fa/","/ps/"]){
  const html=await (await worker.fetch(new Request(origin+p+"guides/"),env())).text();
  assert.match(html,/data-library-search hidden/);
  assert.match(html,/<label for="library-query">/);
  assert.match(html,/<label for="library-topic">/);
  assert.match(html,/role="status" aria-live="polite" data-library-status/);
  assert.equal((html.match(/class="growth-card" href=/g)||[]).length,23,p);
  for(const group of ["learning-start","learning-skills","learning-academic","learning-life","book-library-title"])assert.ok(html.includes('value="'+group+'"'),group);
  const article=await (await worker.fetch(new Request(origin+p+"guides/speaking-practice/"),env())).text();
  assert.doesNotMatch(article,/data-library-search/);
 }
});
test("Library search filters localized text, categories and resets without network",async()=>{
 const {readFile}=await import("node:fs/promises");
 const {runInNewContext}=await import("node:vm");
 const source=await readFile(new URL("../study-tools.js",import.meta.url),"utf8");
 function control(extra={}){return {...extra,events:{},addEventListener(k,fn){this.events[k]=fn},focus(){this.focused=true}}}
 const query=control({value:""}),topic=control({value:""}),clear=control(),status={};
 const card=(label,href)=>({textContent:label,getAttribute(){return href},hidden:false});
 const speaking=card("مکالمه انگلیسی","/fa/guides/speaking-practice/"),writing=card("نگارش اکادمیک","/fa/guides/academic-reading-writing/"),book=card("کتاب Longman","/fa/guides/longman-academic-writing/");
 function group(id,title,cards){return {id,hidden:false,querySelector(){return {id:id||"book-library-title",textContent:title}},querySelectorAll(){return cards}}}
 const groups=[group("learning-skills","مهارت‌ها",[speaking]),group("learning-academic","اکادمیک",[writing]),group("","کتاب‌ها",[book])];
 const library={hidden:true,dataset:{countLabel:"منابع",emptyLabel:"موردی پیدا نشد"},querySelector(sel){return {"#library-query":query,"#library-topic":topic,"[data-library-clear]":clear,"[data-library-status]":status}[sel]}};
 const document={documentElement:{lang:"fa-AF"},querySelector(sel){return sel==="[data-library-search]"?library:null},querySelectorAll(sel){return sel===".learning-path,.book-library"?groups:[]}};
 runInNewContext(source,{document});
 assert.equal(library.hidden,false);
 assert.equal(speaking.hidden,false);assert.equal(book.hidden,false);
 query.value="مكالمه";query.events.input();assert.equal(speaking.hidden,false);assert.equal(writing.hidden,true);assert.equal(groups[2].hidden,true);
 query.value="no-match";query.events.input();assert.equal(status.textContent,library.dataset.emptyLabel);
 clear.events.click();assert.equal(query.value,"");assert.equal(query.focused,true);assert.equal(book.hidden,false);
 topic.value="book-library-title";topic.events.change();assert.equal(book.hidden,false);assert.equal(speaking.hidden,true);
});

test("Faculty and student hubs are distinct canonical pages in every language",async()=>{
 const origin="https://toeflhouse.com";
 const sitemap=await(await worker.fetch(new Request(origin+"/sitemap.xml"),env())).text();
 for(const prefix of ["/","/fa/","/ps/"])for(const kind of ["faculty","students"]){
  const path=prefix+kind+"/",url=origin+path;
  assert.ok(sitemap.includes("<loc>"+url+"</loc>"),path);
  const r=await worker.fetch(new Request(url),env());assert.equal(r.status,200,path);
  const html=await r.text();assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1,path);
  assert.ok(html.includes('<link rel="canonical" href="'+url+'">'),path);
  assert.ok(html.includes('id="'+(kind==="faculty"?"teaching-team":"student-achievements")+'"'),path);
  assert.ok(html.includes('class="section hub-next"'),path);
  assert.ok(html.includes('href="'+prefix+'admissions/"'),path);
  for(const alt of ["/","/fa/","/ps/"])assert.ok(html.includes('href="'+origin+alt+kind+'/"'),path);
  const preview=await worker.fetch(new Request("https://preview.toeflhouse.pages.dev"+path),env());assert.match(preview.headers.get("X-Robots-Tag")||"",/noindex/);
 }
});

test("Institutional navigation distinguishes current page from active category",async()=>{
 const origin="https://toeflhouse.com";
 for(const p of ["/","/fa/","/ps/"]){
  for(const kind of ["faculty/","students/","guides/","programs/","about/"]){
   const r=await worker.fetch(new Request(origin+p+kind),env());assert.equal(r.status,200);
   const html=await r.text();
   const mainNav=html.match(/<nav class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||"";
   const mobile=html.match(/<details class="mobile-menu">([\s\S]*?)<\/header>/)?.[1]||"";
   for(const nav of [mainNav,mobile.split('<div class="mobile-language">')[0]])assert.equal((nav.match(new RegExp('<a href="'+p+kind+'" aria-current="page"','g'))||[]).length,1,p+kind);
  }
  for(const [path,href] of [["guides/speaking-practice/",p+"guides/"],["courses/general-english/",p+"programs/"]]){
   const r=await worker.fetch(new Request(origin+p+path),env());assert.equal(r.status,200);
   const html=await r.text();
   assert.ok(html.includes('href="'+href+'" class="nav-section-active"'),p+path);
  }
 }
});

test("Public institution hubs use first-party copy without unnecessary audit language",async()=>{
 for(const [prefix,approach] of [["/","Our approach to teaching"],["/fa/","شیوۀ تدریس ما"],["/ps/","زموږ د تدریس تګلاره"]]){
  const faculty=await worker.fetch(new Request("https://toeflhouse.com"+prefix+"faculty/"),env());
  const students=await worker.fetch(new Request("https://toeflhouse.com"+prefix+"students/"),env());
  assert.equal(faculty.status,200);assert.equal(students.status,200);
  const team=await faculty.text(),learners=await students.text();
  assert.ok(team.includes(approach),prefix);
  assert.doesNotMatch(team,/Questions to ask before choosing a class|پیش از انتخاب صنف چه بپرسیم|د ټولګي له ټاکلو مخکې څه وپوښتئ|explicit written consent/i,prefix);
  assert.doesNotMatch(learners,/score-report excerpts|not been independently verified|منبع:|سرچینه:/i,prefix);
  const section=learners.match(/id="student-achievements"[^]*?<\/section>/)?.[0]||"";
  assert.equal((section.match(/<article class="journey-step /g)||[]).length,13,prefix);
  assert.doesNotMatch(section,/Reading 4\.0|Listening 3\.5|خواندن ۴، شنیدن|لوستل ۴، اورېدل/i,prefix);
 }
});

test("Institution hubs have real local navigation with unique destinations and no fabricated profiles",async()=>{
 for(const prefix of ["/","/fa/","/ps/"])for(const kind of ["faculty","students"]){
  const html=await (await worker.fetch(new Request("https://toeflhouse.com"+prefix+kind+"/"),env())).text();
  const nav=html.match(/<nav class="hub-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||"";
  const links=[...nav.matchAll(/href="#([^"]+)"/g)].map(m=>m[1]);
  assert.ok(links.length>=2,prefix+kind);
  assert.equal(new Set(links).size,links.length);
  for(const id of links)assert.equal(html.split('id="'+id+'"').length,2,id);
 }
});

test("Trilingual navigation exposes all course destinations and knowledge categories without JavaScript",async()=>{
 for(const root of ["/","/fa/","/ps/"]){
  const html=await (await worker.fetch(new Request("https://toeflhouse.com"+root),env())).text();
  const desktop=html.match(/<nav class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1]||"";
  const mobile=html.match(/<details class="mobile-menu">([\s\S]*?)<\/header>/)?.[1]||"";
  for(const nav of [desktop,mobile]){
   assert.equal((nav.match(/<details class="nav-disclosure">/g)||[]).length,2,root);
   for(const id of ["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training","online-individual-zoom"])assert.ok(nav.includes('href="'+root+'courses/'+id+'/"'),root+id);
   const guide=await (await worker.fetch(new Request("https://toeflhouse.com"+root+"guides/"),env())).text();
   for(const id of ["learning-start","learning-skills","learning-academic","learning-life","book-library-title"]){
    assert.ok(nav.includes('href="'+root+'guides/#'+id+'"'),root+id);
    assert.ok(guide.includes('id="'+id+'"'),root+id);
   }
  }
 }
});

test("Programs and About are first-class localized destinations; homepage avoids repeating full comparison and history",async()=>{
 for(const root of ["/","/fa/","/ps/"]){
  const read=async route=>{const r=await worker.fetch(new Request("https://toeflhouse.com"+route),env());assert.equal(r.status,200,route);return r.text();};
  const home=await read(root),programs=await read(root+"programs/"),about=await read(root+"about/");
  assert.doesNotMatch(home,/class="program-compare-table"/);
  assert.ok(home.includes('href="'+root+'programs/#program-comparison"'));
  assert.ok(home.includes('href="'+root+'about/"'));
  assert.equal((programs.match(/class="course-card /g)||[]).length,7);
  assert.ok(programs.includes('id="program-comparison"'));
  assert.match(programs,/class="program-compare-table"/);
  assert.ok(about.includes('id="academic-archive"'));
  assert.match(about,/etilaatroz\.com/);
  assert.doesNotMatch(home,/etilaatroz\.com/);
  for(const [route,html] of [["programs/",programs],["about/",about]]){
   assert.equal((html.match(/<h1(?:\s|>)/g)||[]).length,1,route);
   assert.ok(html.includes('rel="canonical" href="https://toeflhouse.com'+root+route+'"'));
   assert.ok(html.includes('href="'+root+'admissions/"'));
  }
 }
});

test("Document titles carry the localized brand suffix on every Dari and Pashto page",async()=>{
 const origin="https://toeflhouse.com";
 const sitemap=await(await worker.fetch(new Request(origin+"/sitemap.xml"),env())).text();
 const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]).filter(u=>/\/(fa|ps)\//.test(new URL(u).pathname));
 assert.equal(urls.length,88,"expected 88 Dari/Pashto sitemap URLs");
 for(const url of urls){
  const r=await worker.fetch(new Request(url),env());assert.equal(r.status,200,url);
  const html=await r.text(),title=html.match(/<title>([^<]+)<\/title>/)?.[1];
  assert.ok(title,url);
  if(/\/faculty\/[^/]+\/$/.test(new URL(url).pathname)){
   assert.match(title,/\| TOEFL House$/,"Instructor profile title must retain Latin brand suffix: "+url+" => "+title);
  }else{
   assert.doesNotMatch(title,/\| TOEFL House/,"English brand suffix leaked into localized title: "+url+" => "+title);
  }
  assert.doesNotMatch(title,/· Kabul/,"English locale suffix leaked into localized title: "+url+" => "+title);
 }
  const exact={
   "/programs/":"<title>English courses in Kabul | TOEFL House</title>",
   "/about/":"<title>About TOEFL House</title>",
  "/fa/about/":"<title>دربارۀ تافل هاوس</title>",
  "/ps/about/":"<title>د تافل هاوس په اړه</title>",
  "/fa/programs/":"<title>کورس‌های زبان انگلیسی در کابل | تافل هاوس</title>",
  "/ps/programs/":"<title>په کابل کې د انګلیسي کورسونه | تافل هاوس</title>",
  "/fa/faculty/":"<title>استادان و تیم آموزشی تافل هاوس</title>",
  "/ps/faculty/":"<title>د تافل هاوس استادان او ښوونیز ټیم</title>",
  "/fa/students/":"<title>دستاوردها و منابع شاگردان | تافل هاوس</title>",
  "/ps/students/":"<title>د زده‌کوونکو لاسته راوړنې او سرچینې | تافل هاوس</title>",
  "/fa/courses/professional-writing/":"<title>نگارش مسلکی | تافل هاوس</title>",
  "/ps/courses/teacher-training/":"<title>د ښوونکو روزنه | تافل هاوس</title>",
  "/fa/guides/english-grammar-practice/":"<title>آموزش و تمرین گرامر زبان انگلیسی | تافل هاوس</title>",
  "/ps/guides/everyday-english-conversation/":"<title>د سفر او ورځني ژوند لپاره انګلیسي خبرې | تافل هاوس</title>"
 };
 for(const [path,expected] of Object.entries(exact)){
  const html=await(await worker.fetch(new Request(origin+path),env())).text();
  assert.ok(html.includes(expected),path+" expected "+expected);
 }
});

test("About hub publishes AboutPage structured data without a duplicate generic WebPage node",async()=>{
 const origin="https://toeflhouse.com";
 const records=html=>[...html.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m=>[JSON.parse(m[1])].flat());
 for(const root of ["/","/fa/","/ps/"]){
  const about=await(await worker.fetch(new Request(origin+root+"about/"),env())).text();
  const types=records(about).map(x=>x["@type"]);
  assert.ok(types.includes("AboutPage"),root+" missing AboutPage");
  assert.ok(!types.includes("WebPage"),root+" duplicate generic WebPage node");
  const node=records(about).find(x=>x["@type"]==="AboutPage");
  assert.equal(node.url,origin+root+"about/");
  assert.equal(node.about["@id"],origin+"/#organization");
  const programs=await(await worker.fetch(new Request(origin+root+"programs/"),env())).text();
  assert.ok(records(programs).some(x=>x["@type"]==="CollectionPage"),root+" programs hub schema");
 }
});

test("Design system: semester cards keep brand surface, no duplicated intensive guide link, categorized course cards",async()=>{
 const css=await(await worker.fetch(new Request("https://toeflhouse.com/__th/v2/site.css"),env())).text();
 assert.doesNotMatch(css,/\.journey-step,\.semester-card,/,"semester-card must not be forced onto the white card surface (white-on-white regression)");
 assert.match(css,/\.semester-card\{[^}]*background:linear-gradient\(132deg,#c00818/);
 assert.match(css,/\.ccat\{/);
 for(const root of ["/","/fa/","/ps/"]){
  const html=await(await worker.fetch(new Request("https://toeflhouse.com"+root),env())).text();
  assert.equal((html.match(/class="ccat"/g)||[]).length,7,root+" seven categorized course cards");
  assert.equal((html.match(/class="cmeta"/g)||[]).length,7,root+" seven course meta lists");
  assert.ok(!html.includes("intensive-announcement-540"),root+" stale duplicated poster removed");
  assert.ok(html.includes('class="ifacts"'),root+" intensive fact panel present");
  assert.doesNotMatch(html,/utm_/i,root+" no UTM parameters");
 }
 const en=await(await worker.fetch(new Request("https://toeflhouse.com/"),env())).text();
 assert.equal((en.match(/>Intensive course guide /g)||[]).length,1,"visible intensive guide link appears once");
 assert.ok(en.includes("AFN 7,000 total")&&en.includes("Ask admissions"),"known fee shown, unknown fee not invented");
});
