// Assemble a traceable *unapproved* candidate from an existing public snapshot.
// Hashes identify these bytes; they do not prove they match the active Pages deployment.
import {createHash} from 'node:crypto';
import {readFile,writeFile,mkdir,realpath,stat,lstat} from 'node:fs/promises';
import {dirname,basename,join,resolve,relative,isAbsolute} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {providerAssetHash,verifyProviderHashImplementation} from './provider-asset-hash.mjs';

const historicalManifest=fileURLToPath(new URL('../website-verification/pages-static-manifest.json',import.meta.url));
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
const recoverableHtml=new Set(['/index.html','/404.html','/fa/index.html','/fa/404.html','/ps/index.html','/ps/404.html']);
function inside(root,path){const rel=relative(root,path);return rel!==''&&!rel.startsWith('..')&&!isAbsolute(rel);}

// Optional recovered HTML is kept separately from the original snapshot: never
// rewrite its report to make transformed responses appear to be raw assets.
export async function packageCandidate({snapshot,worker,output,commit,buildRef,recovered,manifestPath=historicalManifest}){
 if(!/^[a-f0-9]{40}$/.test(commit)||!/^[a-f0-9]{40}$/.test(buildRef))throw Error('Full source and tested build Git SHAs are required');
 const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
 const entries=Object.entries(manifest.files||{}).sort(([a],[b])=>a.localeCompare(b,'en'));
 if(entries.length!==25)throw Error('Expected exactly 25 historical asset paths');
 verifyProviderHashImplementation();
 const root=await realpath(snapshot), recoveryRoot=recovered?await realpath(recovered):null;
 if(recoveryRoot&&(!(await stat(recoveryRoot)).isDirectory()||recoveryRoot===root||inside(root,recoveryRoot)||inside(recoveryRoot,root)))throw Error('Recovery directory must be separate from snapshot');
 const report=JSON.parse(await readFile(join(root,'BACKUP-REPORT.json'),'utf8'));
 if(report.project!==manifest.project||report.deployment_id!==manifest.deployment_id||!Array.isArray(report.files))throw Error('Snapshot provenance does not match historical manifest');
 const byPath=new Map(report.files.map(item=>[item.path,item]));
 if(report.files.length!==entries.length||byPath.size!==entries.length)throw Error('Snapshot report must contain each historical asset once');
 const files=[];
 for(const [path,historicalHash] of entries){
  if(!/^\/[A-Za-z0-9/_\-.]+$/.test(path)||path.includes('..')||path==='/'||path==='/_worker.js')throw Error('Unsafe historical asset path');
  const record=byPath.get(path);
  if(!record||record.status!==200||record.error||record.deployment_hash!==historicalHash)throw Error('Snapshot report missing or invalid for '+path);
  const filename=await realpath(join(root,path.slice(1)));
  if(!inside(root,filename)||(await stat(filename)).isFile()===false)throw Error('Asset is not a file within snapshot: '+path);
  const captured=await readFile(filename);
  if(!captured.length||record.bytes!==captured.length)throw Error('Missing or truncated snapshot asset: '+path);
  let bytes=captured,source='historical-public-snapshot';
  if(recoveryRoot&&recoverableHtml.has(path)){
   const candidate=join(recoveryRoot,path.slice(1));
   let present;
   try{await lstat(candidate);present=true;}catch(error){if(error.code!=='ENOENT')throw error;}
   if(present){
    const resolved=await realpath(candidate);
    if(!inside(recoveryRoot,resolved)||(await stat(resolved)).isFile()===false)throw Error('Recovered asset is not a file within recovery directory: '+path);
    bytes=await readFile(resolved);source='separately-recovered-html';
   }
  }
  // Captured or recovered, every actual output byte must match the provider
  // identifier. A recovery directory is not an exemption from this gate.
  if(!bytes.length||!/^[a-f0-9]{32}$/.test(historicalHash)||providerAssetHash(path,bytes)!==historicalHash)throw Error('Asset bytes do not match provider identifier: '+path);
  files.push({path,bytes:bytes.length,sha256:sha256(bytes),historicalDeploymentHash:historicalHash,source,...(source==='separately-recovered-html'?{capturedResponseSha256:sha256(captured)}:{}),data:bytes});
 }
 const workerBytes=await readFile(worker);
 if(!workerBytes.length)throw Error('Worker is empty');
 const dest=resolve(output),parent=await realpath(dirname(dest));
 if([root,recoveryRoot].filter(Boolean).some(input=>parent===input||inside(input,parent)||join(parent,basename(dest))===input))throw Error('Output must be separate from input directories');
 await mkdir(dest); // Never overwrite an existing directory.
 const site=join(dest,'site');await mkdir(site);
 await writeFile(join(site,'_worker.js'),workerBytes,{flag:'wx'});
 for(const file of files){const target=join(site,file.path.slice(1));await mkdir(dirname(target),{recursive:true});await writeFile(target,file.data,{flag:'wx'});}
 const inventory={
  status:'UNAPPROVED: historical snapshot only; compare against authorized current Pages deployment before any upload',
  sourceCommit:commit,testedBuildRef:buildRef,worker:{path:'/_worker.js',bytes:workerBytes.length,sha256:sha256(workerBytes)},
  historicalSnapshot:{project:report.project,deploymentId:report.deployment_id,capturedAt:report.timestamp,source:'GitHub Actions public snapshot; not CMS or Functions'},
  files:files.map(({data,...record})=>record),
  caveats:['SHA-256 records package bytes, not authenticity or parity with current production','Provider identifiers checked against supplied historical manifest; live manifest, recovery provenance, origin and runtime must be independently verified','CMS_DB, PUBLIC_CONTENT_DB, LEGACY_CMS, ASSETS and deployment configuration must be checked separately','No preview or production deployment is authorized by this package']
 };
 await writeFile(join(dest,'PACKAGE-INVENTORY.json'),JSON.stringify(inventory,null,2)+'\n',{flag:'wx'});
 return inventory;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [snapshot,worker,output,commit,buildRef,recovered]=process.argv.slice(2);
 if(!snapshot||!worker||!output||!commit||!buildRef)throw Error('Usage: node package-candidate.mjs SNAPSHOT WORKER OUTPUT SOURCE_COMMIT TESTED_BUILD_REF [RECOVERED_HTML_DIRECTORY]');
 const result=await packageCandidate({snapshot,worker,output,commit,buildRef,recovered});
 console.log(JSON.stringify({status:result.status,sourceCommit:result.sourceCommit,testedBuildRef:result.testedBuildRef,worker:result.worker,assetCount:result.files.length},null,2));
}
