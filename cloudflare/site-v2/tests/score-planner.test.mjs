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
  assert.match(html,/<noscript>/);
  assert.match(html,/www\.ets\.org\/toefl/);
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
