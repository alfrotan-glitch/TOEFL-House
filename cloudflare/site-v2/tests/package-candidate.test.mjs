import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,readFile,writeFile,rm,symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {packageCandidate} from '../package-candidate.mjs';
import {providerAssetHash,verifyProviderHashImplementation} from '../provider-asset-hash.mjs';

const commit='a'.repeat(40),buildRef='b'.repeat(40);
const digest=b=>createHash('sha256').update(b).digest('hex');
async function fixture(){
 const root=await mkdtemp(join(tmpdir(),'toefl-package-')),snapshot=join(root,'snapshot');await mkdir(snapshot);
 const manifest={project:'historical',deployment_id:'historic-id',files:{}};
 const report={project:'historical',deployment_id:'historic-id',timestamp:'2026-11-17T00:00:00Z',files:[]};
 for(let i=0;i<25;i++){
  const path='/assets/file-'+i+'.txt',bytes=Buffer.from('synthetic '+i),hash=providerAssetHash(path,bytes);
  manifest.files[path]=hash; report.files.push({path,status:200,bytes:bytes.length,deployment_hash:hash});
  await mkdir(dirname(join(snapshot,path.slice(1))),{recursive:true});await writeFile(join(snapshot,path.slice(1)),bytes);
 }
 const manifestPath=join(root,'historical.json'),worker=join(root,'_worker.js');
 await writeFile(manifestPath,JSON.stringify(manifest));await writeFile(worker,'synthetic worker');
 const writeReport=()=>writeFile(join(snapshot,'BACKUP-REPORT.json'),JSON.stringify(report));await writeReport();
 return {root,snapshot,worker,manifestPath,manifest,report,writeReport,output:join(root,'package'),commit,buildRef};
}

test('package includes every snapshot asset and records actual SHA-256 without claiming approval',async()=>{
 const f=await fixture();try{
  const inventory=await packageCandidate(f);
  assert.match(inventory.status,/UNAPPROVED/);assert.equal(inventory.files.length,25);
  assert.equal(inventory.sourceCommit,commit);assert.equal(inventory.testedBuildRef,buildRef);
  assert.equal(inventory.worker.sha256,digest(await readFile(f.worker)));
  for(const record of inventory.files){
   const bytes=await readFile(join(f.output,'site',record.path.slice(1)));
   assert.equal(record.sha256,digest(bytes));assert.equal(record.bytes,bytes.length);
  }
  assert.deepEqual(JSON.parse(await readFile(join(f.output,'PACKAGE-INVENTORY.json'),'utf8')),inventory);
  await assert.rejects(packageCandidate(f),/EEXIST/);
 }finally{await rm(f.root,{recursive:true,force:true});}
});

test('incomplete, tampered or mismatched snapshot report fails closed before output exists',async()=>{
 for(const scenario of ['missing','duplicate','status','length','same-length-tamper','provenance','unsafe','outside','sha']){
  const f=await fixture();try{
   if(scenario==='missing')await rm(join(f.snapshot,'assets/file-0.txt'));
   if(scenario==='duplicate'){f.report.files[1]=f.report.files[0];await f.writeReport();}
   if(scenario==='status'){f.report.files[0].status=404;await f.writeReport();}
   if(scenario==='length')await writeFile(join(f.snapshot,'assets/file-0.txt'),'changed size');
   if(scenario==='same-length-tamper')await writeFile(join(f.snapshot,'assets/file-0.txt'),'Synthetic 0');
   if(scenario==='provenance'){f.report.deployment_id='other';await f.writeReport();}
   if(scenario==='unsafe'){
    const val=f.manifest.files['/assets/file-0.txt'];delete f.manifest.files['/assets/file-0.txt'];f.manifest.files['/../outside']=val;
    await writeFile(f.manifestPath,JSON.stringify(f.manifest));
   }
   if(scenario==='outside'){
    await rm(join(f.snapshot,'assets/file-0.txt'));await symlink(f.worker,join(f.snapshot,'assets/file-0.txt'));
   }
   if(scenario==='sha')f.commit='not-a-sha';
   await assert.rejects(packageCandidate(f),undefined,scenario);
   await assert.rejects(readFile(join(f.output,'PACKAGE-INVENTORY.json')),/ENOENT/,scenario+' created no inventory');
  }finally{await rm(f.root,{recursive:true,force:true});}
 }
});

test('provider hash matches public known-answer vectors and distinguishes extensions',()=>{
 verifyProviderHashImplementation();
 assert.equal(providerAssetHash('/index.html',Buffer.from('hello world')),'b21ba0581fdc5f20b592c79af3d230e2');
 assert.equal(providerAssetHash('/index',Buffer.from('hello world')),'86163d1f5b780aa3e7d8c101d698cbcb');
 assert.notEqual(providerAssetHash('/index.html',Buffer.from('hello world')),providerAssetHash('/index.txt',Buffer.from('hello world')));
});

test('a transformed HTML response is never assembled as a raw Pages file',async()=>{
 const f=await fixture();try{
  const original=Buffer.from('<html>Original</html>'),transformed=Buffer.from('<html>Original<script>analytics</script></html>');
  const old='/assets/file-0.txt',path='/index.html';delete f.manifest.files[old];f.manifest.files[path]=providerAssetHash(path,original);
  f.report.files[0]={path,status:200,bytes:transformed.length,deployment_hash:f.manifest.files[path]};
  await writeFile(f.manifestPath,JSON.stringify(f.manifest));await f.writeReport();await writeFile(join(f.snapshot,'index.html'),transformed);
  await assert.rejects(packageCandidate(f),/Asset bytes do not match provider identifier: \/index\.html/);
  await assert.rejects(readFile(join(f.output,'PACKAGE-INVENTORY.json')),/ENOENT/);
 }finally{await rm(f.root,{recursive:true,force:true});}
});

test('separate recovered HTML is verified and recorded without altering the captured snapshot',async()=>{
 const f=await fixture();try{
  const paths=['/index.html','/404.html','/fa/index.html','/fa/404.html','/ps/index.html','/ps/404.html'];
  const recovered=join(f.root,'recovered');await mkdir(recovered);
  for(const [i,path] of paths.entries()){
   const original=Buffer.from('synthetic original '+path),capture=Buffer.from('transformed response '+path);
   delete f.manifest.files['/assets/file-'+i+'.txt'];f.manifest.files[path]=providerAssetHash(path,original);
   f.report.files[i]={path,status:200,bytes:capture.length,deployment_hash:f.manifest.files[path]};
   await mkdir(dirname(join(f.snapshot,path.slice(1))),{recursive:true});await writeFile(join(f.snapshot,path.slice(1)),capture);
   await mkdir(dirname(join(recovered,path.slice(1))),{recursive:true});await writeFile(join(recovered,path.slice(1)),original);
  }
  await writeFile(f.manifestPath,JSON.stringify(f.manifest));await f.writeReport();
  const reportBefore=await readFile(join(f.snapshot,'BACKUP-REPORT.json'));
  const inventory=await packageCandidate({...f,recovered});
  assert.deepEqual(await readFile(join(f.snapshot,'BACKUP-REPORT.json')),reportBefore);
  assert.equal(inventory.files.filter(x=>x.source==='separately-recovered-html').length,6);
  for(const path of paths){
   const record=inventory.files.find(x=>x.path===path);
   assert.equal(record.sha256,digest(await readFile(join(recovered,path.slice(1)))));
   assert.equal(record.capturedResponseSha256,digest(await readFile(join(f.snapshot,path.slice(1)))));
   assert.deepEqual(await readFile(join(f.output,'site',path.slice(1))),await readFile(join(recovered,path.slice(1))));
  }
 }finally{await rm(f.root,{recursive:true,force:true});}
});

test('missing, altered or outside recovered HTML fails before creating output',async()=>{
 for(const scenario of ['missing','altered','outside','same-directory']){
  const f=await fixture();try{
   const path='/index.html',original=Buffer.from('expected raw HTML'),capture=Buffer.from('transformed HTML');
   delete f.manifest.files['/assets/file-0.txt'];f.manifest.files[path]=providerAssetHash(path,original);
   f.report.files[0]={path,status:200,bytes:capture.length,deployment_hash:f.manifest.files[path]};
   await writeFile(f.manifestPath,JSON.stringify(f.manifest));await f.writeReport();await writeFile(join(f.snapshot,'index.html'),capture);
   const recovered=join(f.root,'recovered');await mkdir(recovered);
   if(scenario==='altered')await writeFile(join(recovered,'index.html'),'wrong HTML');
   if(scenario==='outside')await symlink(f.worker,join(recovered,'index.html'));
   await assert.rejects(packageCandidate({...f,recovered:scenario==='same-directory'?f.snapshot:recovered}),undefined,scenario);
   await assert.rejects(readFile(join(f.output,'PACKAGE-INVENTORY.json')),/ENOENT/);
  }finally{await rm(f.root,{recursive:true,force:true});}
 }
});
