import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,cp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const root=join(dirname(fileURLToPath(import.meta.url)),'../../..');
async function workspace(){
 const dir=await mkdtemp(join(tmpdir(),'toefl-build-test-'));
 for(const part of ['site-v2','pages-edge','analytics']){
  await cp(join(root,'cloudflare',part),join(dir,'cloudflare',part),{
   recursive:true,filter:path=>!['dist','tests','node_modules'].includes(path.split(/[\\/]/).pop())
  });
 }
 return dir;
}
function build(dir,epoch,tz){
 return spawnSync(process.execPath,['cloudflare/site-v2/build.mjs'],{cwd:dir,env:{...process.env,SOURCE_DATE_EPOCH:epoch,TZ:tz},encoding:'utf8'});
}

test('pinned UTC epoch reproduces the Worker byte for byte in independent builds',async()=>{
 const one=await workspace(),two=await workspace();
 try{
  const a=build(one,'1796083200','UTC'),b=build(two,'1796083200','Asia/Kabul');
  assert.equal(a.status,0,a.stderr);assert.equal(b.status,0,b.stderr);
  const aMeta=JSON.parse(a.stdout),bMeta=JSON.parse(b.stdout);
  assert.deepEqual(aMeta,bMeta);assert.equal(aMeta.buildDate,'2026-12-01');
  const left=await readFile(join(one,'cloudflare/site-v2/dist/_worker.js'));
  const right=await readFile(join(two,'cloudflare/site-v2/dist/_worker.js'));
  assert.deepEqual(left,right);
  assert.equal(createHash('sha256').update(left).digest('hex'),createHash('sha256').update(right).digest('hex'));
 }finally{await Promise.all([rm(one,{recursive:true,force:true}),rm(two,{recursive:true,force:true})]);}
});

test('invalid epoch fails closed before producing a Worker',async()=>{
 const dir=await workspace();
 try{
  for(const bad of ['', '-1','1.5','1e3','00','253402300800','999999999999999999999']){
   const run=build(dir,bad,'UTC');assert.notEqual(run.status,0,bad);assert.match(run.stderr,/Invalid SOURCE_DATE_EPOCH/);
  }
  await assert.rejects(readFile(join(dir,'cloudflare/site-v2/dist/_worker.js')),{code:'ENOENT'});
 }finally{await rm(dir,{recursive:true,force:true});}
});
