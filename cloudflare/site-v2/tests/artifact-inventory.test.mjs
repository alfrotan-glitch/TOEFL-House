import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {inventoryArtifact,verifyArtifact} from '../artifact-inventory.mjs';
const meta={sourceRevision:'0123456789abcdef0123456789abcdef01234567',sourceDateEpoch:'1796083200'};

test('inventory covers every regular file and detects changed, extra and missing bytes',async()=>{
 const root=await mkdtemp(join(tmpdir(),'toefl-inventory-'));
 try{
  await mkdir(join(root,'assets'));await writeFile(join(root,'_worker.js'),'synthetic worker');await writeFile(join(root,'assets','logo.webp'),'synthetic image');
  const inventory=await inventoryArtifact(root,meta);
  assert.deepEqual(inventory.files.map(x=>x.path),['_worker.js','assets/logo.webp']);
  assert.equal(inventory.files[0].sha256,createHash('sha256').update('synthetic worker').digest('hex'));
  assert.equal(await verifyArtifact(root,inventory,meta),true);
  await writeFile(join(root,'_worker.js'),'changed worker');assert.equal(await verifyArtifact(root,inventory,meta),false);
  await writeFile(join(root,'_worker.js'),'synthetic worker');await writeFile(join(root,'extra.txt'),'extra');assert.equal(await verifyArtifact(root,inventory,meta),false);
  await rm(join(root,'extra.txt'));await rm(join(root,'assets','logo.webp'));assert.equal(await verifyArtifact(root,inventory,meta),false);
 }finally{await rm(root,{recursive:true,force:true});}
});

test('rejects invalid metadata, symlinks and manifest tampering',async()=>{
 const root=await mkdtemp(join(tmpdir(),'toefl-inventory-'));
 try{
  await writeFile(join(root,'_worker.js'),'fixture');
  for(const bad of [{...meta,sourceRevision:'abc'},{...meta,sourceDateEpoch:'1e3'}, {...meta,sourceDateEpoch:'253402300800'}])await assert.rejects(inventoryArtifact(root,bad),/Invalid inventory metadata/);
  const expected=await inventoryArtifact(root,meta);
  assert.equal(await verifyArtifact(root,{...expected,files:[{...expected.files[0],sha256:'0'.repeat(64)}]},meta),false);
  assert.equal(await verifyArtifact(root,{...expected,extra:'injected'},meta),false);
  assert.equal(await verifyArtifact(root,{...expected,sourceRevision:'f'.repeat(40)},meta),false);
  assert.equal(await verifyArtifact(root,expected),false);
  await symlink('/etc/passwd',join(root,'bad-link'));
  await assert.rejects(inventoryArtifact(root,meta),/symlinks/);
  assert.equal(await verifyArtifact(root,expected,meta),false);
 }finally{await rm(root,{recursive:true,force:true});}
});
