// Qualification package only. No deployment, secrets or private CMS export.
import {readFile,mkdir,writeFile,lstat,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {inventoryArtifact} from './artifact-inventory.mjs';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const root=fileURLToPath(new URL('../website-verification/',import.meta.url));
const campus=[
 {path:'assets/campus/toefl-campus-640.webp',bytes:70286,sha256:'2e4d83b3f39f44cce6e5e0ec921fcaa69f132d77496b33a7447290a714388464'},
 {path:'assets/campus/toefl-campus-1536.webp',bytes:171346,sha256:'4047738117299f7102f9faee0242f0e3a2b1fe459a429797c762a055ae57f17f'}
];
export async function stageDevelopmentPackage(worker,assets,destination,meta){
 const review=JSON.parse(await readFile(join(root,'asset-dispositions.json'),'utf8'));
 const pins=[...review.entries.filter(x=>x.classification==='verified-existing-public-asset').map(x=>({path:x.path.slice(1),bytes:x.independentEvidence.bytes,sha256:x.independentEvidence.sha256})),...campus];
 if(pins.length!==20||new Set(pins.map(x=>x.path)).size!==20)throw Error('Unexpected pinned public asset inventory');
 for(const pin of pins)if(!/^assets\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.(?:jpg|png|webp|woff2|txt|js|css)$/.test(pin.path)||!Number.isSafeInteger(pin.bytes)||pin.bytes<=0||!/^[a-f0-9]{64}$/.test(pin.sha256))throw Error('Invalid asset pin');
 const seen=await inventoryArtifact(assets,meta);
 const actual=seen.files.filter(x=>x.path!=='INVENTORY.json');
 const sort=(a,b)=>a.path<b.path?-1:a.path>b.path?1:0;
 if(JSON.stringify(actual)!==JSON.stringify(pins.sort(sort)))throw Error('Public asset bytes or inventory mismatch');
 const info=await lstat(worker);
 if(!info.isFile()||info.isSymbolicLink()||info.size===0||info.size>=400000)throw Error('Invalid Worker input');
 const data=await readFile(worker);
 if(data.length!==info.size)throw Error('Worker changed during packaging');
 await mkdir(destination);
 try{
  // Deliberately not a deployable directory: executable and assets are in
  // separate subdirectories; no root _worker.js or hosting configuration.
  const payload=join(destination,'payload');await mkdir(payload);
  await mkdir(join(payload,'compiled'));await writeFile(join(payload,'compiled','_worker.js'),data);
  for(const pin of pins){
   const bytes=await readFile(join(assets,pin.path));
   if(bytes.length!==pin.bytes||digest(bytes)!==pin.sha256)throw Error('Asset changed during packaging');
   const target=join(payload,'public',pin.path);
   await mkdir(resolve(target,'..'),{recursive:true});await writeFile(target,bytes);
  }
  const inventory=await inventoryArtifact(payload,meta);
  if(inventory.files.length!==21)throw Error('Incomplete qualification package');
  const report={kind:'development-package-not-for-deployment',release_qualified:false,inventory};
  await writeFile(join(destination,'QUALIFICATION.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  return report;
 }catch(error){await rm(destination,{recursive:true,force:true});throw error;}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 const [worker,assets,destination,sourceRevision,sourceDateEpoch,...extra]=process.argv.slice(2);
 if(!worker||!assets||!destination||!sourceRevision||!sourceDateEpoch||extra.length)throw Error('Expected worker assets destination revision epoch');
 const result=await stageDevelopmentPackage(worker,assets,destination,{sourceRevision,sourceDateEpoch});
 console.log(JSON.stringify({kind:result.kind,files:result.inventory.files.length,release_qualified:false}));
}
