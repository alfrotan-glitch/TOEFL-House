import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {approvalMessage} from '../../cms-readiness/signed-public-snapshot.mjs';
import {DRAFT_SCHEMA_VERSION} from '../../cms-readiness/draft-public-projection.mjs';
const root=join(dirname(fileURLToPath(import.meta.url)),'../../..');
const ids=['general-english','academic-english','toefl-preparation','special-speaking','professional-writing','teacher-training','online-individual-zoom'];
function fixture(){
 const locale=()=>({programs:ids.map(id=>({id,title:'Synthetic public title',summary:'Synthetic approved summary',duration:'Synthetic duration',subtitle:'Synthetic subtitle',details:'Synthetic course details',schedule:'Synthetic schedule'}))});
 return {schemaVersion:DRAFT_SCHEMA_VERSION,locales:{en:locale(),fa:locale(),ps:locale()},revision:42,psRevision:43,updatedAt:'2026-01-01T00:00:00.000Z'};
}
test('signed build isolates public SSR and API from private CMS; untrusted or changed snapshots fail',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'toefl-signed-build-'));
 try{
  for(const part of ['site-v2','pages-edge','analytics','cms-readiness']){
   await cp(join(root,'cloudflare',part),join(dir,'cloudflare',part),{recursive:true,filter:p=>!['dist','tests','node_modules'].includes(p.split(/[\\/]/).pop())});
  }
  const json=JSON.stringify(fixture()),key=generateKeyPairSync('ed25519');
  const sig=sign(null,approvalMessage(DRAFT_SCHEMA_VERSION,createHash('sha256').update(json).digest('hex')),key.privateKey).toString('base64');
  const snapshot=join(dir,'public.json'),signature=join(dir,'public.sig'),output=join(dir,'cloudflare/site-v2/dist/_worker.js');
  await writeFile(snapshot,json);await writeFile(signature,sig);
  const env={...process.env,SOURCE_DATE_EPOCH:'1796083200',TOEFL_PUBLIC_SNAPSHOT_FILE:snapshot,TOEFL_PUBLIC_SNAPSHOT_SIGNATURE_FILE:signature};
  const build=(extra={})=>spawnSync(process.execPath,['cloudflare/site-v2/build.mjs'],{cwd:dir,encoding:'utf8',env:{...env,...extra}});
  let result=build({TOEFL_BUILD_PURPOSE:'release-candidate',TOEFL_PUBLIC_SNAPSHOT_FILE:''});
  assert.notEqual(result.status,0);assert.match(result.stderr,/Release candidate requires signed public snapshot/);
  result=build({TOEFL_BUILD_PURPOSE:'release-candidate',SOURCE_DATE_EPOCH:''});
  assert.notEqual(result.status,0);assert.match(result.stderr,/Release candidate requires signed public snapshot/);
  result=build({TOEFL_BUILD_PURPOSE:'unexpected'});assert.notEqual(result.status,0);assert.match(result.stderr,/Invalid TOEFL_BUILD_PURPOSE/);
  result=build();assert.notEqual(result.status,0);assert.match(result.stderr,/Public snapshot approval rejected/);
  await assert.rejects(readFile(output),{code:'ENOENT'});
  result=build({TOEFL_PUBLIC_SNAPSHOT_SIGNATURE_FILE:''});assert.notEqual(result.status,0);assert.match(result.stderr,/Both public snapshot/);
  // Trust is injected only into a disposable test copy, never via a request or snapshot.
  const trust=join(dir,'cloudflare/cms-readiness/signed-public-snapshot.mjs');
  const source=await readFile(trust,'utf8'),anchor='export const TRUSTED_PUBLICATION_KEYS=Object.freeze([]);';
  assert.ok(source.includes(anchor));
  await writeFile(trust,source.replace(anchor,'export const TRUSTED_PUBLICATION_KEYS=Object.freeze('+JSON.stringify([key.publicKey.export({type:'spki',format:'pem'})])+');'));
  await writeFile(snapshot,json.replace('Synthetic approved summary','Changed after signature'));
  result=build();assert.notEqual(result.status,0);assert.match(result.stderr,/Public snapshot approval rejected/);
  await assert.rejects(readFile(output),{code:'ENOENT'});
  await writeFile(snapshot,json);result=build({TOEFL_BUILD_PURPOSE:'release-candidate'});assert.equal(result.status,0,result.stderr);
  assert.equal(JSON.parse(result.stdout).publicContentMode,'signed-snapshot');assert.equal(JSON.parse(result.stdout).buildPurpose,'release-candidate');
  const {default:worker}=await import(pathToFileURL(output).href);
  let reads=0;const bindings={CMS_DB:{prepare(){reads++;throw Error('PRIVATE_DB_MUST_NOT_BE_READ');}}};
  const origin='https://toeflhouse.com';
  const sitemap=await worker.fetch(new Request(origin+'/sitemap.xml'),bindings);
  const urls=[...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
  assert.equal(urls.length,81);
  for(const url of urls){const response=await worker.fetch(new Request(url),bindings);assert.equal(response.status,200,url);assert.doesNotMatch(await response.text(),/PRIVATE_DB_MUST_NOT_BE_READ/);}
  const api=await worker.fetch(new Request(origin+'/api/content'),bindings);assert.equal(api.status,200);
  const body=await api.json();assert.equal(body.revision,42);assert.equal(body.psRevision,43);assert.equal(body.locales.en.programs[0].summary,'Synthetic approved summary');assert.deepEqual(body.media,{});assert.equal(body.locales.en.programs[0].details,'Synthetic course details');assert.equal(body.locales.ps.programs[0].schedule,'Synthetic schedule');
  const head=await worker.fetch(new Request(origin+'/api/content',{method:'HEAD'}),bindings);assert.equal(head.status,200);assert.equal(await head.text(),'');
  let assetReads=0;
  const oldAssets={ASSETS:{fetch(){assetReads++;return new Response('historical private fixture');}},LEGACY_CMS:{fetch(){assetReads++;throw Error('Legacy service must not be called');}}};
  for(const host of [origin,'https://preview.invalid','https://toeflhouse.pages.dev']){
   for(const method of ['GET','HEAD']){
    const res=await worker.fetch(new Request(host+'/default-content.json?old=1',{method}),oldAssets);
    assert.equal(res.status,410);assert.equal(res.headers.get('cache-control'),'no-store');assert.equal(await res.text(),'');
   }
  }
  assert.equal(assetReads,0);
  assert.equal(reads,0);
 }finally{await rm(dir,{recursive:true,force:true});}
});
