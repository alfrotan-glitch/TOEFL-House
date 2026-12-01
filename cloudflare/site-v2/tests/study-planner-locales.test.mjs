import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/_worker.js';

for(const [prefix,unit,label] of [
 ['/','hrs / wk','Suggested self-study'],
 ['/fa/','ساعت در هفته','مطالعهٔ مستقل پیشنهادی'],
 ['/ps/','ساعته په اوونۍ کې','وړاندیز شوې اونیزه ځاني مطالعه']
]){
 test('TOEFL planner renders localized suggested hours and isolated numbers for '+prefix,async()=>{
  for(const path of [prefix+'courses/toefl-preparation/',prefix+'guides/toefl-ibt-2026/']){
   const res=await worker.fetch(new Request('https://toeflhouse.com'+path),{});
   assert.equal(res.status,200,path);
   const html=await res.text();
   const planner=html.match(/<section class="study-tool-card" id="toefl-band-planner"[\s\S]*?<\/section>/)?.[0];
   assert.ok(planner,path);
   assert.ok(planner.includes('data-study-label="'+label+'"'));
   assert.ok(planner.includes('data-hours-unit="'+unit+'"'));
   assert.match(planner,/data-toefl-fallback/);
   assert.match(planner,/data-toefl-result hidden/);
   assert.equal((planner.match(/data-toefl-skill dir="ltr" disabled/g)||[]).length,4);
   assert.equal((planner.match(/data-toefl-preset="[^"]+" aria-pressed="(?:true|false)" disabled/g)||[]).length,5);
   assert.match(planner,/href="https:\/\/www\.ets\.org\/toefl\/institutions\/ibt\/score-scale-update\.html"/);
   assert.ok(planner.includes('<bdi dir="ltr">B2</bdi> · '+label+': <bdi dir="ltr">6–8</bdi> '+unit));
   assert.equal((planner.match(/<tbody>[\s\S]*?<\/tbody>/)?.[0].match(/<tr>/g)||[]).length,6);
   for(const hours of ['10–12','8–10','6–8','5–7','5–6']){
    assert.ok(planner.includes('<bdi dir="ltr">'+hours+'</bdi> '+unit),path+' '+hours);
   }
   if(prefix!=='/')assert.doesNotMatch(planner,/hrs \/ wk/);
  }
 });
}

for(const [prefix,explanation] of [
 ['/','Interactive suggestions need JavaScript'],
 ['/fa/','پیشنهاد تعاملی به جاواسکریپت نیاز دارد'],
 ['/ps/','تعاملي وړاندیزونه جاواسکرېپټ ته اړتیا لري']
]){
 test('pathway advisor has a localized, usable non-script fallback for '+prefix,async()=>{
  for(const path of [prefix+'guides/',prefix+'admissions/']){
   const res=await worker.fetch(new Request('https://toeflhouse.com'+path),{});
   assert.equal(res.status,200,path);
   const html=await res.text();
   const advisor=html.match(/<section class="study-tool-card" id="pathway-advisor"[\s\S]*?<\/section>/)?.[0];
   assert.ok(advisor,path);assert.ok(advisor.includes(explanation));
   assert.ok(advisor.includes('<a class="text-link" href="'+prefix+'admissions/">'));
   for(const field of ['comfort','goal','format'])assert.match(advisor,new RegExp('data-advisor-'+field+' disabled'));
   assert.match(advisor,/data-advisor-result hidden/);
  }
 });
}
