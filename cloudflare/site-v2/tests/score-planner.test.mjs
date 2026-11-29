import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/_worker.js';

for(const [path,lang,dir] of [['/tools/','en','ltr'],['/fa/tools/','fa-AF','rtl'],['/ps/tools/','ps-AF','rtl']]){
 test(`score planner is an opt-in, noindex preview only: ${path}`,async()=>{
  const origin='https://candidate.toeflhouse.pages.dev';
  let response=await worker.fetch(new Request(origin+path),{});
  assert.equal(response.status,503);
  response=await worker.fetch(new Request('https://toeflhouse.pages.dev'+path),{TOOLS_PLANNER_PREVIEW:'1'});
  assert.equal(response.status,503,'flag must not override official production route');
  response=await worker.fetch(new Request('https://custom.example'+path),{TOOLS_PLANNER_PREVIEW:'1'});
  assert.equal(response.status,503,'flag must not enable the prototype on a custom domain');
  response=await worker.fetch(new Request(origin+path),{TOOLS_PLANNER_PREVIEW:'1'});
  assert.equal(response.status,200);
  assert.match(response.headers.get('x-robots-tag'),/noindex/);
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.equal(response.headers.get('content-language'),lang);
  const html=await response.text();
  assert.match(html,new RegExp('<html lang="'+lang+'" dir="'+dir+'">'));
  assert.equal((html.match(/data-skill/g)||[]).length,4);
  assert.match(html,/data-score-planner hidden/);
  assert.match(html,/<select id="advisor-speaking" required>/);
  assert.match(html,/<select id="advisor-reading" required>/);
  assert.match(html,/<noscript>/);
  assert.match(html,/www\.ets\.org\/toefl\/test-takers\/ibt\/scores\/understand-scores\.html/);
  assert.doesNotMatch(html,/engagement-v1\.js/);
  response=await worker.fetch(new Request(origin+path,{method:'HEAD'}),{TOOLS_PLANNER_PREVIEW:'1'});
  assert.equal(response.status,200);assert.equal(await response.text(),'');
  response=await worker.fetch(new Request(origin+path,{method:'POST'}),{TOOLS_PLANNER_PREVIEW:'1'});
  assert.equal(response.status,403);
 });
}
test('score planner JS is a versioned, method-limited same-origin asset',async()=>{
 let response=await worker.fetch(new Request('https://candidate.toeflhouse.pages.dev/__th/v2/score-planner.js'),{});
 assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/javascript/);
 assert.match(await response.text(),/data-score-result/);
 response=await worker.fetch(new Request('https://toeflhouse.pages.dev/__th/v2/score-planner.js',{method:'POST'}),{});
 assert.equal(response.status,405);
});


test('advisor offers only current locale programs and falls back safely on CMS outage',async()=>{
 const ids=['general-english','toefl-preparation','special-speaking'];
 const programs=ids.map(id=>({id,title:id,summary:'Synthetic',duration:'2 months'}));
 const main={locales:{en:{programs},fa:{programs:programs.filter(p=>p.id!=='toefl-preparation')}},media:{},timetable:{}};
 const ps={programs};
 const env={TOOLS_PLANNER_PREVIEW:'1',CMS_DB:{prepare(sql){return {async first(){return {body:JSON.stringify(sql.includes('pashto_content')?ps:main),revision:1};}}}}};
 for(const [path,hasToefl] of [['/tools/',true],['/fa/tools/',false],['/ps/tools/',true]]){
  const html=await (await worker.fetch(new Request('https://candidate.toeflhouse.pages.dev'+path),env)).text();
  assert.equal(html.includes('<option value="toefl-preparation" data-name='),hasToefl,path);
  assert.doesNotMatch(html,/<option value="academic-english" data-name=/);
  assert.match(html,/<option value="undecided">/);
 }
 const html=await (await worker.fetch(new Request('https://candidate.toeflhouse.pages.dev/tools/'),{TOOLS_PLANNER_PREVIEW:'1'})).text();
 assert.doesNotMatch(html,/<option value="general-english" data-name=/);
 assert.match(html,/<option value="undecided">/);
});


test('target handoff form is restricted to opted-in preview admissions',async()=>{
 for(const [host,flag,expected] of [['candidate.toeflhouse.pages.dev','1',true],['candidate.toeflhouse.pages.dev','0',false],['toeflhouse.pages.dev','1',false],['custom.example','1',false]]){
  const html=await (await worker.fetch(new Request('https://'+host+'/admissions/'),{TOOLS_PLANNER_PREVIEW:flag})).text();
  assert.equal(html.includes('data-score-handoff'),expected,host+' '+flag);
  assert.equal(html.includes('/__th/v2/score-planner.js'),expected);
 }
});
