/* Offline publication preparation only; not wired to production.
 * The trust anchors MUST be set by a separately reviewed deployment process,
 * never from the snapshot, request or signature. No production keys are provided.
 */
import {createPublicKey,verify} from 'node:crypto';
import {draftProjectCuratedContent,DRAFT_SCHEMA_VERSION} from './draft-public-projection.mjs';

// Empty by default: publication cannot succeed until an authenticated,
// independently reviewed authority establishes a trusted Ed25519 public key.
export const TRUSTED_PUBLICATION_KEYS=Object.freeze([]);
const NO_PUBLICATION=Object.freeze({status:'not-published'});

export function approvalMessage(schemaVersion,sha256){
 if(schemaVersion!==DRAFT_SCHEMA_VERSION||typeof sha256!=='string'||!/^[0-9a-f]{64}$/.test(sha256))throw Error('Invalid approval digest');
 return Buffer.from('TOEFL-HOUSE-PUBLIC-SNAPSHOT\n'+schemaVersion+'\n'+sha256+'\n','utf8');
}

/** The keys argument is dependency injection for tests/future build tooling;
 * it MUST be obtained from an authenticated trust configuration, never from
 * content or a web request. This module authenticates exact bytes, not their
 * truth, legal status, signer identity, compatibility, expiry or revocation.
 * Key rotation/revocation and repository release governance remain external.
 */
export async function verifySignedPublicSnapshot(json,signatureBase64,keys=TRUSTED_PUBLICATION_KEYS){
 try{
  if(typeof signatureBase64!=='string'||signatureBase64.length!==88||!Array.isArray(keys)||keys.length===0||keys.length>8)return NO_PUBLICATION;
  const signature=Buffer.from(signatureBase64,'base64');
  if(signature.length!==64||signature.toString('base64')!==signatureBase64)return NO_PUBLICATION;
  const trusted=keys.map(pem=>{
   if(typeof pem!=='string'||pem.length>1024)throw Error('Invalid key');
   const key=createPublicKey(pem);
   if(key.asymmetricKeyType!=='ed25519')throw Error('Invalid key type');
   return key;
  });
  return await draftProjectCuratedContent(json,({schemaVersion,sha256})=>{
   const message=approvalMessage(schemaVersion,sha256);
   return trusted.some(key=>verify(null,message,key,signature));
  });
 }catch{return NO_PUBLICATION;}
}
