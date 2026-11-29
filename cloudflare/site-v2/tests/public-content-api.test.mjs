import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../dist/_worker.js';

// Synthetic content only; presence of a binding does not prove its values public.
const program=()=>({id:'general-english',title:'Example',summary:'Example summary',duration:'2 months',highlights:['Practice']});
const locale=()=>({programs:[program()],faq:{items:[{q:'Question?',a:'Answer.'}]},contact:{title:'Reception',address:'Example',hours:'Example'},stats:{graduates:42,graduatesLabel:'Learners'},statistics:[{value:4,label:'Example'}]});
const fixture=()=>({main:{locales:{en:locale(),fa:locale()},media:{},timetable:[{id:'am',timeEn:'Morning',timeFa:'صبح',open:true,popular:false}]},ps:locale()});
function environment(data=fixture()){
 const queries=[];
 const PUBLIC_CONTENT_DB={prepare(sql){queries.push(sql);return {async first(){return {body:JSON.stringify(sql.includes('pashto_content')?data.ps:data.main),revision:2,updated_at:'2026-01-01'};}}}};
 return {queries,env:{PUBLIC_CONTENT_DB,CMS_DB:{prepare(){throw Error('private CMS must not be read');}}}};
}
async function request(env,method='GET'){return worker.fetch(new Request('https://toeflhouse.pages.dev/api/content',{method}),env);}
async function quiet(fn){const before=console.error;console.error=()=>{};try{return await fn();}finally{console.error=before;}}

test('reviewed public binding projects historical envelope without consulting private CMS',async()=>{
 const data=fixture(),before=JSON.stringify(data),{env,queries}=environment(data);
 const get=await request(env);assert.equal(get.status,200);assert.equal(get.headers.get('cache-control'),'no-store');
 const value=await get.json();assert.deepEqual(Object.keys(value).sort(),['cmsStatus','locales','media','psRevision','revision','timetable','updatedAt'].sort());
 assert.equal(value.cmsStatus,'connected');assert.deepEqual(value.locales,{en:data.main.locales.en,fa:data.main.locales.fa,ps:data.ps});
 assert.deepEqual(value.timetable,data.main.timetable);assert.deepEqual(value.media,{});assert.equal(value.revision,2);assert.equal(value.psRevision,2);
 const head=await request(env,'HEAD');assert.equal(head.status,200);assert.equal(await head.text(),'');assert.deepEqual([...head.headers],[...get.headers]);
 assert.equal(queries.length,4);assert.ok(queries.every(q=>/^SELECT body,revision,updated_at FROM (?:content|pashto_content) WHERE id='main'$/.test(q)));
 assert.equal(JSON.stringify(data),before,'source is not modified');
 for(const method of ['POST','PUT','DELETE']){const beforeCount=queries.length,r=await request(env,method);assert.equal(r.status,405);assert.equal(r.headers.get('allow'),'GET, HEAD');assert.equal(queries.length,beforeCount);}
});

test('missing reviewed binding never reads the private CMS',async()=>{
 let reads=0;const env={CMS_DB:{prepare(){reads++;throw Error('private data');}}};
 assert.equal((await request(env)).status,503);const head=await request(env,'HEAD');assert.equal(head.status,503);assert.equal(await head.text(),'');assert.equal(reads,0);
});

test('unknown fields, unreviewed media, bad types, duplicate IDs and excessive size fail closed without leaking data',async()=>quiet(async()=>{
 const sentinel='SECRET_TEST_VALUE_1920';
 const damages=[
  d=>{d.main.internal_note=sentinel;},d=>{d.main.locales.en.programs[0].internal_note=sentinel;},
  d=>{d.ps.faq.items[0].note=sentinel;},d=>{d.main.locales.fa.contact.private=sentinel;},
  d=>{d.main.timetable[0].private=sentinel;},d=>{d.main.media.image=sentinel;},
  d=>{d.main.locales.en.programs.push(program());},d=>{d.ps.programs[0].id='';},
  d=>{d.main.locales.fa.programs[0].highlights=[{text:sentinel}];},d=>{d.main.timetable[0].open='yes';},
  d=>{d.main.locales.en.programs[0].summary='x'.repeat(3_000_001);}
 ];
 for(const damage of damages){
  const data=fixture();damage(data);const {env}=environment(data),r=await request(env);
  assert.equal(r.status,503);assert.doesNotMatch(await r.text(),new RegExp(sentinel));
  const head=await request(env,'HEAD');assert.equal(head.status,503);assert.equal(await head.text(),'');
 }
}));

test('malformed data and storage errors never appear in response or diagnostic log',async()=>{
 const sentinel='RECORD_FRAGMENT_PRIVATE_721',before=console.error,logs=[];
 console.error=(...items)=>logs.push(items);
 try{
  for(const first of [async()=>({body:sentinel,revision:2}),async()=>{throw Error(sentinel);}]){
   const env={PUBLIC_CONTENT_DB:{prepare(){return {first};}}};
   const response=await request(env);assert.equal(response.status,503);assert.doesNotMatch(await response.text(),new RegExp(sentinel));
  }
  assert.deepEqual(logs,[["Reviewed public content unavailable"],["Reviewed public content unavailable"]]);
 }finally{console.error=before;}
});

test('empty program collections and valid omission remain empty; no invented program is returned',async()=>{
 const data=fixture();data.main.locales.en.programs=[];data.ps.programs=[];
 const {env}=environment(data);const r=await request(env);assert.equal(r.status,200);const body=await r.json();
 assert.deepEqual(body.locales.en.programs,[]);assert.deepEqual(body.locales.ps.programs,[]);assert.equal(body.locales.fa.programs.length,1);
});

test('online subtitle uses approved Google Meet wording in all locales without rewriting unrelated programs or URLs',async()=>{
 const data=fixture();
 for(const lang of [data.main.locales.en,data.main.locales.fa,data.ps]){
  lang.programs[0].subtitle='Zoom for a camera lens';
  lang.programs.push({id:'online-individual-zoom',title:'Private Zoom classes',subtitle:'Zoom lessons; info at https://example.org/Zoom',highlights:['زوم practice']});
 }
 const before=JSON.stringify(data),{env}=environment(data),response=await request(env);
 assert.equal(response.status,200);
 const payload=await response.json();
 for(const lang of ['en','fa','ps']){
  const [other,online]=payload.locales[lang].programs;
  assert.equal(other.subtitle,'Zoom for a camera lens');
  assert.equal(online.id,'online-individual-zoom');
  assert.equal(online.title,'Private Google Meet classes');
  assert.equal(online.subtitle,'Google Meet lessons; info at https://example.org/Zoom');
  assert.deepEqual(online.highlights,['Google Meet practice']);
 }
 assert.equal(JSON.stringify(data),before,'editorial presentation does not change source records');
});
