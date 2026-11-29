import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildMigrationShells} from '../build-migration-shells.mjs';

test('replacement shells are deterministic, localized synthetic content, not historical bytes',async()=>{
 const root=await mkdtemp(join(tmpdir(),'toefl-shells-'));
 try{
  const a=join(root,'first'),b=join(root,'second');
  const first=await buildMigrationShells(a),second=await buildMigrationShells(b);
  assert.deepEqual(first,second);assert.match(first.status,/UNAPPROVED/);
  assert.deepEqual((await readdir(a)).sort(),['fa','index.html','ps']);
  for(const [path,lang,dir] of [['index.html','en','ltr'],['fa/index.html','fa-AF','rtl'],['ps/index.html','ps-AF','rtl']]){
   const html=await readFile(join(a,path),'utf8');
   assert.equal(html,await readFile(join(b,path),'utf8'));
   assert.match(html,new RegExp('<html lang="'+lang+'" dir="'+dir+'">'));
   assert.match(html,/data-score-planner/);assert.match(html,/data-advisor/);
   assert.doesNotMatch(html,/<option value="general-english" data-name=/,'empty synthetic CMS cannot advertise a course');
   assert.doesNotMatch(html,/engagement-v1\.js/);
  }
  await assert.rejects(buildMigrationShells(a),/EEXIST/);
 }finally{await rm(root,{recursive:true,force:true});}
});
