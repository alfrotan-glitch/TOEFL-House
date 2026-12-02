// Exercise the downloaded artifact, not a rebuilt Worker. Development only.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const [root]=process.argv.slice(2);
assert.ok(root);
assert.deepEqual(JSON.parse(execFileSync('ip',['-j','link','show'],{encoding:'utf8'})).map(x=>x.ifname),['lo']);
globalThis.fetch=async()=>{throw Error('External fetch disabled in development recovery');};
const report=JSON.parse(await readFile(join(root,'QUALIFICATION.json'),'utf8'));
assert.equal(report.release_qualified,false);
const mime={jpg:'image/jpeg',png:'image/png',webp:'image/webp',woff2:'font/woff2',txt:'text/plain',js:'application/javascript',css:'text/css'};
const files=new Map();
for(const row of report.inventory.files.filter(x=>x.path.startsWith('public/assets/'))){
 const data=await readFile(join(root,'payload',row.path));
 assert.equal(data.length,row.bytes);
 assert.equal(createHash('sha256').update(data).digest('hex'),row.sha256);
 files.set('/'+row.path.slice('public/'.length),{data,mime:mime[row.path.split('.').at(-1)]});
}
assert.equal(files.size,20);
const store={async fetch(request){
 const asset=files.get(new URL(request.url).pathname);
 return asset?new Response(request.method==='HEAD'?null:asset.data,{headers:{'Content-Type':asset.mime}}):new Response(null,{status:404});
}};
const {default:worker}=await import(pathToFileURL(join(root,'payload/compiled/_worker.js')).href);
const origin='https://preview.invalid',env={ASSETS:store,CAMPUS_ASSETS:store};
const get=(path,method='GET')=>worker.fetch(new Request(origin+path,{method}),env);
const sitemap=await get('/sitemap.xml');
assert.equal(sitemap.status,200);
const routes=[...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>new URL(x[1]).pathname);
assert.equal(routes.length,81);assert.equal(new Set(routes).size,81);
for(const path of routes){
 const response=await get(path);
 assert.equal(response.status,200,path);
 assert.match(response.headers.get('content-type')||'',/text\/html/);
 assert.match(response.headers.get('x-robots-tag')||'',/noindex/);
}
for(const [path,asset] of files){
 const response=await get(path);
 assert.equal(response.status,200,path);
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),asset.data,path);
 const head=await get(path,'HEAD');assert.equal(head.status,200,path);assert.equal(await head.text(),'');
}
assert.equal((await get('/api/content')).status,503,'No real CMS is attached');
assert.equal((await get('/api/admin/content','POST')).status,403);
console.log(JSON.stringify({kind:'offline-development-recovery',routes:routes.length,verifiedAssets:files.size,release_qualified:false}));
