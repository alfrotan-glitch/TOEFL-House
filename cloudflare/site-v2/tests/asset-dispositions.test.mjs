import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const load=async name=>JSON.parse(await readFile(new URL('../../website-verification/'+name,import.meta.url),'utf8'));

test('historical disposition inventory accounts for every preserved provider-manifest path',async()=>{
 const historic=await load('pages-static-manifest.json'),review=await load('asset-dispositions.json');
 assert.equal(review.schemaVersion,'historical-asset-disposition-v1');
 assert.equal(review.entries.length,25);
 assert.equal(new Set(review.entries.map(x=>x.path)).size,25);
 assert.deepEqual(review.entries.map(x=>x.path).sort(),Object.keys(historic.files).sort());
 const categories=new Set(['independently-verified-original','verified-existing-public-asset','authorized-intentional-replacement','obsolete-and-unnecessary','unresolved-historical-asset']);
 for(const item of review.entries){
  assert.ok(categories.has(item.classification),item.path);assert.ok(item.reason);assert.ok(item.proposedDisposition);
  if(item.classification!=='unresolved-historical-asset')assert.ok(item.independentEvidence,'Non-unresolved classifications require evidence');
 }
 const verified=review.entries.filter(x=>x.classification==='verified-existing-public-asset');
 assert.equal(verified.length,18);
 for(const item of verified){const e=item.independentEvidence;assert.equal(e.providerId,historic.files[item.path]);assert.match(e.sha256,/^[a-f0-9]{64}$/);assert.ok(Number.isSafeInteger(e.bytes)&&e.bytes>0);}
 assert.equal(review.entries.filter(x=>x.classification==='unresolved-historical-asset').length,7);
 for(const path of ['/404.html','/fa/404.html','/ps/404.html'])assert.equal(review.entries.find(x=>x.path===path).proposedDisposition,'candidate-ssr-not-found');
 for(const path of ['/index.html','/fa/index.html','/ps/index.html']){
  const item=review.entries.find(x=>x.path===path);
  assert.equal(item.classification,'unresolved-historical-asset');assert.equal(item.proposedDisposition,'candidate-redirect-to-current-home');
 }
});
