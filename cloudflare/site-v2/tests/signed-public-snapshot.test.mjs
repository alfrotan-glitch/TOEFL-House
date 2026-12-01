import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {verifySignedPublicSnapshot,approvalMessage,TRUSTED_PUBLICATION_KEYS} from '../../cms-readiness/signed-public-snapshot.mjs';
import {DRAFT_SCHEMA_VERSION} from '../../cms-readiness/draft-public-projection.mjs';

const ids=['general-english','academic-english','toefl-preparation','special-speaking','professional-writing','teacher-training','online-individual-zoom'];
function fixture(){
 const locale=()=>({programs:ids.map(id=>({id,title:'Synthetic title',summary:'Synthetic summary',duration:'Synthetic duration'}))});
 return {schemaVersion:DRAFT_SCHEMA_VERSION,locales:{en:locale(),fa:locale(),ps:locale()},revision:1,psRevision:1,updatedAt:'2026-01-01T00:00:00.000Z'};
}
function keypair(){const pair=generateKeyPairSync('ed25519');return {privateKey:pair.privateKey,publicPem:pair.publicKey.export({type:'spki',format:'pem'})};}
function approve(json,privateKey){const hash=createHash('sha256').update(json).digest('hex');return sign(null,approvalMessage(DRAFT_SCHEMA_VERSION,hash),privateKey).toString('base64');}

test('a separately trusted Ed25519 key approves only the exact curated snapshot bytes',async()=>{
 const key=keypair(),json=JSON.stringify(fixture()),sig=approve(json,key.privateKey);
 assert.deepEqual(TRUSTED_PUBLICATION_KEYS,[]);
 assert.deepEqual(await verifySignedPublicSnapshot(json,sig),{status:'not-published'});
 const result=await verifySignedPublicSnapshot(json,sig,[key.publicPem]);
 assert.equal(result.status,'approved-by-verifier');assert.deepEqual(result.payload,JSON.parse(json));
 const changed=fixture();changed.locales.en.programs[0].title='Changed synthetic title';
 assert.deepEqual(await verifySignedPublicSnapshot(JSON.stringify(changed),sig,[key.publicPem]),{status:'not-published'});
 assert.deepEqual(await verifySignedPublicSnapshot(json,sig,[keypair().publicPem]),{status:'not-published'});
});

test('forged, malformed, wrong-algorithm and self-supplied untrusted signatures fail closed',async()=>{
 const key=keypair(),attacker=keypair(),json=JSON.stringify(fixture());
 const rsa=generateKeyPairSync('rsa',{modulusLength:2048}).publicKey.export({type:'spki',format:'pem'});
 const signed=approve(json,key.privateKey),forged=approve(json,attacker.privateKey);
 for(const [sig,keys] of [[forged,[key.publicPem]],['bad',[key.publicPem]],[signed,[]],[signed,[rsa]],[signed,['not a key']],[signed,Array(9).fill(key.publicPem)],[signed,null]]){
  assert.deepEqual(await verifySignedPublicSnapshot(json,sig,keys),{status:'not-published'});
 }
 const invalid=fixture();invalid.locales.en.programs[0].private_canary='PRIVATE_VALUE';
 const invalidJson=JSON.stringify(invalid);
 assert.deepEqual(await verifySignedPublicSnapshot(invalidJson,approve(invalidJson,key.privateKey),[key.publicPem]),{status:'not-published'});
});

test('approval message binds a fixed domain, schema version and SHA-256',()=>{
 assert.match(approvalMessage(DRAFT_SCHEMA_VERSION,'a'.repeat(64)).toString(),/^TOEFL-HOUSE-PUBLIC-SNAPSHOT\n/);
 for(const [version,digest] of [['different','a'.repeat(64)],[DRAFT_SCHEMA_VERSION,'ABC'],[DRAFT_SCHEMA_VERSION,'../x']])assert.throws(()=>approvalMessage(version,digest));
});
