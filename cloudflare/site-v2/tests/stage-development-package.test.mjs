import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {stageDevelopmentPackage} from '../stage-development-package.mjs';
const meta={sourceRevision:'0123456789abcdef0123456789abcdef01234567',sourceDateEpoch:'1796083200'};
test('development package rejects incomplete or unexpected assets before creating destination',async()=>{
 const root=await mkdtemp(join(tmpdir(),'toefl-qualification-'));
 try{
  const assets=join(root,'assets'),worker=join(root,'worker.js'),destination=join(root,'package');
  await mkdir(assets);await writeFile(worker,'synthetic worker');
  await assert.rejects(stageDevelopmentPackage(worker,assets,destination,meta),/asset bytes or inventory mismatch/);
  await writeFile(join(assets,'default-content.json'),'synthetic forbidden data');
  await assert.rejects(stageDevelopmentPackage(worker,assets,destination,meta),/asset bytes or inventory mismatch/);
  assert.deepEqual((await readdir(root)).sort(),['assets','worker.js']);
 }finally{await rm(root,{recursive:true,force:true});}
});
