// Cloudflare Pages asset-manifest hash: BLAKE3(base64(file bytes) + extension),
// first 32 hex characters. Algorithm cross-checked against Cloudflare's public
// workers-utils/src/asset-hash.ts at workers-sdk commit f080b4233de87de40bc57a41fdc0f5a08e0b7f77.
// This proves equality to a supplied identifier, not that the manifest is
// current, that a runtime serves the file, or that a release is authorized.
import {extname} from 'node:path';
import {blake3} from '@noble/hashes/blake3';

export function providerAssetHash(path,bytes){
 if(typeof path!=='string'||!Buffer.isBuffer(bytes))throw Error('Expected file path and bytes');
 const input=Buffer.from(bytes.toString('base64')+extname(path).slice(1),'utf8');
 return Buffer.from(blake3(input)).toString('hex').slice(0,32);
}

// Golden values published by Cloudflare, checked before packaging any bytes.
export function verifyProviderHashImplementation(){
 const vectors=[
  ['empty.txt',Buffer.alloc(0),'f9bc91770fa5e997cbd47fba833629fc'],
  ['index.html',Buffer.from('hello world'),'b21ba0581fdc5f20b592c79af3d230e2'],
  ['all.bin',Buffer.from(Array.from({length:256},(_,i)=>i)),'04c51b7bb2984817f8bb7099dde4021f']
 ];
 for(const [path,bytes,expected] of vectors)if(providerAssetHash(path,bytes)!==expected)throw Error('Provider hash known-answer test failed');
}
