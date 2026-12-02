import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/_worker.js';

// Fixed current public route inventory: changes require explicit review, not an
// auto-generated expected list that could bless accidental sitemap shrinkage.
const courses=['general-english','academic-english','toefl-preparation','special-speaking','professional-writing','teacher-training','online-individual-zoom'];
const guides=['english-courses-kabul','toefl-ibt-2026','speaking-practice','english-for-beginners','learn-english-online','daily-english-study-plan','english-grammar-practice','english-vocabulary-practice','english-pronunciation-practice','academic-reading-writing','english-listening-practice','english-job-interview','everyday-english-conversation','got-it-series','active-skills-for-reading','longman-academic-writing','contemporary-topics'];
const suffixes=['','admissions/',...courses.map(x=>'courses/'+x+'/'),'guides/',...guides.map(x=>'guides/'+x+'/')];
const locales=[['en','/'],['fa-AF','/fa/'],['ps-AF','/ps/']];
const origin='https://toeflhouse.com';
const env={};

function expectedLinks(suffix){return [...locales,['x-default','/']].map(([lang,prefix])=>({lang,href:origin+prefix+suffix}));}

test('all 81 public pages preserve canonical and reciprocal language alternates',async()=>{
 assert.equal(suffixes.length,27);
 for(const suffix of suffixes)for(const [,prefix] of locales){
  const path=prefix+suffix,response=await worker.fetch(new Request(origin+path),env);
  assert.equal(response.status,200,path);assert.doesNotMatch(response.headers.get('x-robots-tag')||'',/noindex/i);
  const html=await response.text();assert.doesNotMatch(html,/(?:toeflhouse\.pages\.dev|the-toefl-house\.pages\.dev)/i,path+' exposes an old public host');assert.doesNotMatch(html,/<meta\s+name=["']robots["'][^>]*noindex/i,path);
  const canonical=[...html.matchAll(/<link\s+rel="canonical"\s+href="([^"]+)"\s*\/?\s*>/g)].map(x=>x[1]);
  assert.deepEqual(canonical,[origin+path],path);
  const alternates=[...html.matchAll(/<link\s+rel="alternate"\s+hreflang="([^"]+)"\s+href="([^"]+)"\s*\/?\s*>/g)].map(x=>({lang:x[1],href:x[2]}));
  assert.deepEqual(alternates,expectedLinks(suffix),path);
 }
});

test('sitemap XML and text enumerate exactly 81 canonical pages with reciprocal alternates',async()=>{
 const response=await worker.fetch(new Request(origin+'/sitemap.xml'),env);
 assert.equal(response.status,200);assert.match(response.headers.get('content-type')||'',/application\/xml/);
 let expected='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">';
 const urls=[];
 for(const suffix of suffixes){
  const links=expectedLinks(suffix).map(({lang,href})=>'<xhtml:link rel="alternate" hreflang="'+lang+'" href="'+href+'"/>').join('');
  for(const [,prefix] of locales){const url=origin+prefix+suffix;urls.push(url);expected+='<url><loc>'+url+'</loc>'+links+'</url>';}
 }
 expected+='</urlset>';
 assert.equal(urls.length,81);assert.equal(new Set(urls).size,81);assert.equal(await response.text(),expected);
 const text=await worker.fetch(new Request(origin+'/sitemap.txt'),env);
 assert.equal(await text.text(),urls.join('\n')+'\n');
 const head=await worker.fetch(new Request(origin+'/sitemap.xml',{method:'HEAD'}),env);
 assert.equal(head.status,200);assert.equal(await head.text(),'');
});

test('robots policy keeps public paths crawlable, private paths excluded and canonical sitemap',async()=>{
 const response=await worker.fetch(new Request(origin+'/robots.txt'),env);
 assert.equal(response.status,200);assert.equal(await response.text(),['User-agent: *','Allow: /','Disallow: /admin/','Disallow: /cms/','Disallow: /login','Disallow: /logout','Disallow: /dashboard/','Disallow: /api/','Sitemap: '+origin+'/sitemap.xml',''].join('\n'));
 const head=await worker.fetch(new Request(origin+'/robots.txt',{method:'HEAD'}),env);assert.equal(head.status,200);assert.equal(await head.text(),'');
});

test('all 324 alias GET and HEAD redirects preserve path and legitimate campaign query',async()=>{
 let checked=0;
 for(const host of ['toeflhouse.pages.dev','www.toeflhouse.com'])for(const suffix of suffixes)for(const [,prefix] of locales)for(const method of ['GET','HEAD']){
  const path=prefix+suffix+'?utm_source=facebook&utm_campaign=qaws_1405_semester';
  const response=await worker.fetch(new Request('https://'+host+path,{method}),env);
  assert.equal(response.status,301,method+' '+host+path);assert.equal(response.headers.get('location'),origin+path);checked++;
 }
 assert.equal(checked,324);
});

test('compiled site redirects retired tools to working same-language guides',async()=>{
 const fail=()=>{throw Error('Retired tools must not access old asset or CMS services');};
 for(const [,prefix] of locales){
  const r=await worker.fetch(new Request(origin+prefix+'tools/'),{ASSETS:{fetch:fail},LEGACY_CMS:{fetch:fail}});
  assert.equal(r.status,302);
  assert.equal(r.headers.get('location'),prefix+'guides/#pathway-advisor');
  const target=await worker.fetch(new Request(new URL(r.headers.get('location'),origin)),env);
  assert.equal(target.status,200);
  assert.match(await target.text(),/id="pathway-advisor"/);
 }
});

test('historical HTML documents never load old application assets',async()=>{
 const reject=()=>{throw Error('Historical HTML must not access static or CMS bindings');};
 const bindings={ASSETS:{fetch:reject},LEGACY_CMS:{fetch:reject}};
 for(const [,prefix] of locales){
  for(const method of ['GET','HEAD']){
   const index=await worker.fetch(new Request(origin+prefix+'index.html?discard=1',{method}),bindings);
   assert.equal(index.status,302);
   assert.equal(index.headers.get('location'),prefix);
   assert.equal(index.headers.get('cache-control'),'no-store');
   assert.equal(await index.text(),'');
   const missing=await worker.fetch(new Request(origin+prefix+'404.html',{method}),bindings);
   assert.equal(missing.status,404);
   assert.match(missing.headers.get('x-robots-tag')||'',/noindex/);
   if(method==='HEAD')assert.equal(await missing.text(),'');
  }
  const home=await worker.fetch(new Request(origin+prefix),env);
  assert.equal(home.status,200);
 }
});
