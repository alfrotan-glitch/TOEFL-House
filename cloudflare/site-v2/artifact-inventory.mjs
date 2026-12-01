/* Offline inventory aid, not a stager, release gate or approval authority.
 * Call only on an immutable, access-controlled directory containing public
 * deployable files. No production fetch, credentials, writes or deployment.
 * Expected manifests must be independently reviewed and authenticated.
 */
import {lstat,readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const MAX_FILES=10_000,MAX_FILE_BYTES=64*1024*1024,MAX_TOTAL_BYTES=256*1024*1024;
const FORMAT='toefl-artifact-inventory-v1';
function metadata(meta){
 if(!meta||typeof meta!=='object'||!/^([0-9a-f]{40})$/.test(meta.sourceRevision)||typeof meta.sourceDateEpoch!=='string'||!/^(0|[1-9][0-9]{0,11})$/.test(meta.sourceDateEpoch)||Number(meta.sourceDateEpoch)>253402300799)throw Error('Invalid inventory metadata');
 return {sourceRevision:meta.sourceRevision,sourceDateEpoch:meta.sourceDateEpoch};
}
function validName(name){return !!name&&name!=='.'&&name!=='..'&&!/[\\/\u0000-\u001f\u007f]/u.test(name);}

export async function inventoryArtifact(root,meta){
 const m=metadata(meta),rootStat=await lstat(root);
 if(!rootStat.isDirectory()||rootStat.isSymbolicLink())throw Error('Invalid artifact root');
 const files=[];let total=0,entries=0;
 async function walk(dir,prefix,depth=0){
  if(depth>32)throw Error('Artifact inventory limit');
  const names=(await readdir(dir)).sort();
  for(const name of names){
   if(++entries>20_000)throw Error('Artifact inventory limit');
   if(!validName(name))throw Error('Invalid artifact name');
   const relative=prefix?prefix+'/'+name:name,absolute=join(dir,name),info=await lstat(absolute);
   if(info.isSymbolicLink())throw Error('Artifact symlinks are not allowed');
   if(info.isDirectory())await walk(absolute,relative,depth+1);
   else if(info.isFile()){
    if(files.length>=MAX_FILES||info.size>MAX_FILE_BYTES||total+info.size>MAX_TOTAL_BYTES)throw Error('Artifact inventory limit');
    const data=await readFile(absolute);
    if(data.length!==info.size)throw Error('Artifact changed during inventory');
    total+=data.length;
    files.push({path:relative,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});
   }else throw Error('Unsupported artifact entry');
  }
 }
 await walk(root,'');
 // Explicit lexical order avoids directory-traversal order influencing output.
 files.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
 return {format:FORMAT,...m,files};
}

/** Compare all files and metadata against an independently authenticated
 * expected inventory, and separately supplied expected source metadata.
 * Returns only a boolean, not file contents. This is not authentication;
 * same-code scans and mutable directories are not independent release
 * verification. Empty directories and filesystem metadata are omitted.
 */
export async function verifyArtifact(root,expected,sourceMetadata){
 try{
  if(!expected||expected.format!==FORMAT||!Array.isArray(expected.files))return false;
  const actual=await inventoryArtifact(root,sourceMetadata);
  return JSON.stringify(actual)===JSON.stringify(expected);
 }catch{return false;}
}
