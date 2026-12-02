import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {draftProjectCuratedContent,DRAFT_SCHEMA_VERSION} from '../../cms-readiness/draft-public-projection.mjs';

const ids=['general-english','academic-english','toefl-preparation','special-speaking','professional-writing','teacher-training','online-individual-zoom'];
function fixture(){
 const locale=()=>({programs:ids.map(id=>({id,title:'Synthetic title',summary:'Synthetic summary',duration:'Synthetic duration',highlights:['Synthetic highlight']})),faq:{items:[{q:'Synthetic question?',a:'Synthetic answer.'}]}});
 return {schemaVersion:DRAFT_SCHEMA_VERSION,locales:{en:locale(),fa:locale(),ps:locale()},revision:1,psRevision:2,updatedAt:'2026-01-01T00:00:00.000Z'};
}
const encode=JSON.stringify;
const ok=async()=>true;

test('only a digest-bound approval verifier permits a valid trilingual synthetic snapshot',async()=>{
 const obj=fixture(),json=encode(obj);let checked;
 const result=await draftProjectCuratedContent(json,async request=>{checked=request;return true;});
 assert.equal(result.status,'approved-by-verifier');assert.deepEqual(result.payload,obj);
 assert.deepEqual(checked,{schemaVersion:DRAFT_SCHEMA_VERSION,sha256:createHash('sha256').update(json).digest('hex')});
 assert.ok(Object.isFrozen(checked));
});

test('missing, denied, throwing, non-boolean and stale approvals fail closed',async()=>{
 const original=encode(fixture());const originalHash=createHash('sha256').update(original).digest('hex');
 const changed=fixture();changed.locales.fa.programs[0].title='Different synthetic title';
 for(const [input,verifier] of [[original,undefined],[original,async()=>false],[original,async()=>1],[original,async()=>{throw Error('PRIVATE_CANARY')}],[encode(changed),async ({sha256})=>sha256===originalHash]]){
  const result=await draftProjectCuratedContent(input,verifier);
  assert.deepEqual(result,{status:'not-published'});assert.doesNotMatch(encode(result),/PRIVATE_CANARY/);
 }
});

test('unknown or private keys at any depth are rejected, never projected or echoed',async()=>{
 for(const mutate of [
  x=>x.private_canary='PRIVATE_VALUE',x=>x.locales.secret='PRIVATE_VALUE',
  x=>x.locales.en.private_canary='PRIVATE_VALUE',x=>x.locales.fa.programs[2].private_canary='PRIVATE_VALUE',
  x=>x.locales.ps.faq.items[0].private_canary='PRIVATE_VALUE',x=>x.locales.en.faq.private_canary='PRIVATE_VALUE',
  x=>x.media={private_canary:'PRIVATE_VALUE'},x=>x.timetable=[{timeEn:'synthetic',private_canary:'PRIVATE_VALUE'}],
  x=>x.locales.fa.contact={title:'synthetic',private_canary:'PRIVATE_VALUE'}
 ]){
  const x=fixture();mutate(x);let called=false;
  const result=await draftProjectCuratedContent(encode(x),async()=>{called=true;return true});
  assert.deepEqual(result,{status:'not-published'});assert.equal(called,false);assert.doesNotMatch(encode(result),/PRIVATE/);
 }
});

test('strict nested schema rejects invalid values, missing locales, mixed arrays and duplicates',async()=>{
 for(const mutate of [
  x=>delete x.locales.ps,x=>delete x.locales.en.programs[0].summary,
  x=>x.locales.fa.programs[0].summary='<script>synthetic</script>',
  x=>x.locales.fa.programs[0].title='\u0000synthetic',x=>x.locales.ps.programs.push({}),
  x=>x.locales.en.programs[1].id=x.locales.en.programs[0].id,
  x=>x.locales.en.programs[0].highlights=['ok',3],x=>x.locales.en.faq.items=[{q:'ok',a:2}],
  x=>x.locales.fa.stats={graduates:'ok'},x=>x.locales.ps.statistics=[{value:'ok',label:'ok',secret:'no'}],
  x=>x.timetable=[{timeEn:'synthetic',open:'true'}],x=>x.timetable=[{open:true}],
  x=>x.locales.en.contact={address:3},x=>x.locales.ps.contact={},
  x=>x.revision=-1,x=>x.psRevision=1.5,x=>x.updatedAt='2026-02-30T00:00:00.000Z',x=>x.schemaVersion='v999'
 ]){
  const x=fixture();mutate(x);assert.deepEqual(await draftProjectCuratedContent(encode(x),ok),{status:'not-published'});
 }
});

test('canonical bytes, bounds and malformed input are enforced without logging or networking',async()=>{
 const json=encode(fixture());let requests=0;const old=globalThis.fetch;globalThis.fetch=()=>{requests++;throw Error('unexpected');};
 try{
  for(const input of [null,'{PRIVATE_CANARY',json+' ',json.replace('{"schemaVersion":','{"schemaVersion":"duplicate","schemaVersion":'), ' '.repeat(500_001),encode({a:{b:'PRIVATE_CANARY'}})]){
   const result=await draftProjectCuratedContent(input,ok);assert.deepEqual(result,{status:'not-published'});assert.doesNotMatch(encode(result),/PRIVATE_CANARY/);
  }
  assert.equal(requests,0);
 }finally{globalThis.fetch=old;}
});

test('approved field names do not prove that their values are safe',async()=>{
 const x=fixture();x.locales.en.programs[0].summary='UNCLASSIFIED_SYNTHETIC_VALUE';
 const output=await draftProjectCuratedContent(encode(x),ok);
 assert.equal(output.status,'approved-by-verifier');
 assert.equal(output.payload.locales.en.programs[0].summary,'UNCLASSIFIED_SYNTHETIC_VALUE');
});

test('draft fields preserve representative SSR and legacy API behavior for synthetic fixtures only',async()=>{
 const {default:worker}=await import('../dist/_worker.js');
 const x=fixture();
 const stats={graduates:'11+',graduatesLabel:'Synthetic graduates',toeflTakers:'22+',toeflLabel:'Synthetic candidates',universityAdmissions:'33+',universityLabel:'Synthetic admissions'};
 x.locales.en.stats={...stats};x.locales.fa.stats={...stats};
 x.locales.ps.statistics=[{value:'11+',label:'Synthetic one'},{value:'22+',label:'Synthetic two'},{value:'33+',label:'Synthetic three'}];
 x.timetable=[{timeEn:'Men 8 AM · Women 9 AM',timeFa:'Synthetic Dari schedule',open:true,popular:false}];
 for(const locale of Object.values(x.locales))locale.contact={title:'Synthetic location',address:'Synthetic address',operatingHours:'Synthetic hours'};
 const result=await draftProjectCuratedContent(encode(x),ok);assert.equal(result.status,'approved-by-verifier');
 function binding(snapshot){
  const main={locales:{en:snapshot.locales.en,fa:snapshot.locales.fa},timetable:snapshot.timetable};
  return {CMS_DB:{prepare(sql){return {async first(){return {body:encode(sql.includes('pashto_content')?snapshot.locales.ps:main),revision:sql.includes('pashto_content')?snapshot.psRevision:snapshot.revision,updated_at:snapshot.updatedAt}}}}}};
 }
 const reference=binding(x),candidate=binding(result.payload);
 for(const prefix of ['/','/fa/','/ps/']){
  for(const suffix of ['', 'admissions/',...ids.map(id=>'courses/'+id+'/')]){
   const url='https://toeflhouse.com'+prefix+suffix;
   const before=await worker.fetch(new Request(url),reference),after=await worker.fetch(new Request(url),candidate);
   assert.equal(before.status,200,url);assert.equal(after.status,200,url);assert.equal(await before.text(),await after.text(),url);
  }
 }
 const before=await worker.fetch(new Request('https://toeflhouse.com/api/content'),reference);
 const after=await worker.fetch(new Request('https://toeflhouse.com/api/content'),candidate);
 assert.deepEqual(await after.json(),await before.json());
});

test('explicitly curated extended course fields survive approval without permitting unknown nested fields',async()=>{
 const x=fixture();
 const fields={subtitle:'Synthetic subtitle',details:'Synthetic course details',footer:'Synthetic footer',group:'Synthetic group',levels:'Synthetic levels',recommendedFor:'Synthetic audience',schedule:'Synthetic schedule'};
 for(const locale of ['en','fa'])Object.assign(x.locales[locale].programs[0],fields);
 Object.assign(x.locales.ps.programs[0],{subtitle:'Synthetic subtitle',recommended:'Synthetic audience'});
 const output=await draftProjectCuratedContent(encode(x),ok);
 assert.equal(output.status,'approved-by-verifier');assert.deepEqual(output.payload,x);
 for(const bad of [{details:{text:'fixture'}},{schedule:'<script>fixture</script>'},{recommended:42},{footer:'x'.repeat(1001)},{privateNote:'not public'}]){
  const changed=fixture();Object.assign(changed.locales.en.programs[0],bad);
  assert.deepEqual(await draftProjectCuratedContent(encode(changed),ok),{status:'not-published'});
 }
 const previous=fixture();previous.schemaVersion='toefl-public-content-draft-2';
 assert.deepEqual(await draftProjectCuratedContent(encode(previous),ok),{status:'not-published'});
});
