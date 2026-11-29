// Independent disk verification of an intentional migration package. The caller
// must obtain the expected manifest SHA-256 from a separately retained CI/run
// record, not by trusting an inventory beside a potentially modified package.
import {readFile,readdir,lstat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {providerAssetHash,verifyProviderHashImplementation} from './provider-asset-hash.mjs';

const baseline=fileURLToPath(new URL('../website-verification/pages-static-manifest.json',import.meta.url));
const changed=new Set(['/index.html','/fa/index.html','/ps/index.html']);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const validPath=path=>typeof path==='string'&&/^\/[A-Za-z0-9/_\-.]+$/.test(path)&&!path.includes('..')&&path!=='/_worker.js';
async function listFiles(root,relative=''){
 const result=[];
 for(const name of await readdir(join(root,relative))){
  const path=join(relative,name),info=await lstat(join(root,path));
  if(info.isSymbolicLink())throw Error('Symlink in candidate package');
  if(info.isDirectory())result.push(...await listFiles(root,path));
  else if(info.isFile())result.push('/'+path.split('\\').join('/'));
  else throw Error('Unexpected candidate file type');
 }
 return result;
}
export async function verifyMigrationPackage({packageDir,expectedManifestSha256,manifestPath=baseline}){
 if(!/^[a-f0-9]{64}$/.test(expectedManifestSha256||''))throw Error('Expected independently recorded manifest SHA-256 required');
 verifyProviderHashImplementation();
 const manifestBytes=await readFile(join(packageDir,'CANDIDATE-MANIFEST.json'));
 if(sha(manifestBytes)!==expectedManifestSha256)throw Error('Candidate manifest SHA-256 mismatch');
 const candidate=JSON.parse(manifestBytes),historicalBytes=await readFile(manifestPath),historical=JSON.parse(historicalBytes);
 if(candidate.version!==1||candidate.mode!=='intentional-index-migration'||candidate.historicalManifestSha256!==sha(historicalBytes)||!/^[a-f0-9]{40}$/.test(candidate.sourceCommit||'')||!/^[a-f0-9]{40}$/.test(candidate.testedBuildRef||''))throw Error('Invalid migration identity');
 const historicalPaths=Object.keys(historical.files||{}).sort();
 if(historicalPaths.length!==25||![...changed].every(p=>historicalPaths.includes(p))||!Array.isArray(candidate.files)||candidate.files.length!==25)throw Error('Unexpected historical asset set');
 const site=join(packageDir,'site');
 if(!(await lstat(site)).isDirectory())throw Error('Candidate site must be a directory');
 const actual=(await listFiles(site)).sort(),expected=[...historicalPaths,'/_worker.js'].sort();
 if(JSON.stringify(actual)!==JSON.stringify(expected))throw Error('Missing or extra candidate asset');
 const seen=new Set();
 for(const asset of candidate.files){
  const path=asset.path;
  if(!validPath(path)||seen.has(path)||!Object.hasOwn(historical.files,path))throw Error('Invalid candidate path');
  seen.add(path);
  if(asset.historicalDeploymentHash!==historical.files[path])throw Error('Historical identifier mismatch: '+path);
  const bytes=await readFile(join(packageDir,'site',path.slice(1)));
  if(!bytes.length||asset.bytes!==bytes.length||asset.sha256!==sha(bytes)||asset.providerHash!==providerAssetHash(path,bytes))throw Error('Candidate byte mismatch: '+path);
  if(changed.has(path)){
   if(asset.source!=='intentional-index-replacement'||asset.providerHash===historical.files[path])throw Error('Invalid replacement identity: '+path);
  }else if(asset.source==='intentional-index-replacement'||asset.providerHash!==historical.files[path])throw Error('Retained historical asset mismatch: '+path);
 }
 const worker=candidate.worker;
 if(!worker||worker.path!=='/_worker.js')throw Error('Invalid Worker identity');
 const workerBytes=await readFile(join(packageDir,'site','_worker.js'));
 if(!workerBytes.length||worker.bytes!==workerBytes.length||worker.sha256!==sha(workerBytes))throw Error('Worker byte mismatch');
 return {mode:candidate.mode,sourceCommit:candidate.sourceCommit,testedBuildRef:candidate.testedBuildRef,manifestSha256:expectedManifestSha256,workerSha256:worker.sha256,assetCount:seen.size,replacementPaths:[...changed].sort(),status:'INTEGRITY VERIFIED ONLY; unapproved for preview or release'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [packageDir,expectedManifestSha256]=process.argv.slice(2);
 if(!packageDir||!expectedManifestSha256)throw Error('Usage: node verify-migration-package.mjs PACKAGE_DIRECTORY EXPECTED_MANIFEST_SHA256');
 console.log(JSON.stringify(await verifyMigrationPackage({packageDir,expectedManifestSha256}),null,2));
}
