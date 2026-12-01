import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, readdir, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

test('unverified direct upload fails closed before staging or credentials are used',async()=>{
 const dir=await mkdtemp(path.join(tmpdir(),'toefl-blocked-'));
 try{
  const script=fileURLToPath(new URL('../deploy-pages-direct.mjs',import.meta.url));
  for(const target of ['preview','production']){
   const result=spawnSync(process.execPath,[script],{encoding:'utf8',timeout:5000,env:{PATH:process.env.PATH,STAGE_DIR:dir,DEPLOY_TARGET:target,CLOUDFLARE_API_TOKEN:'synthetic-secret',CLOUDFLARE_ACCOUNT_ID:'synthetic-account'}});
   assert.notEqual(result.status,0);assert.match(result.stderr,/independently verified asset migration and preview isolation/);
   assert.doesNotMatch(result.stderr+result.stdout,/synthetic-secret|synthetic-account/);
   assert.deepEqual(await readdir(dir),[]);
  }
 }finally{await rm(dir,{recursive:true,force:true});}
});
