/* OFFLINE PROTOTYPE ONLY: not wired to a Worker or publication store.
 * This narrow draft schema is not institutionally approved and is not a
 * replacement for the current API. Schema validation cannot classify content.
 * A future integration must independently authenticate its approval verifier,
 * authorize exact bytes and enforce access controls outside this module.
 */
import {createHash} from 'node:crypto';

export const DRAFT_SCHEMA_VERSION='toefl-public-content-draft-3';
const IDS=Object.freeze(['general-english','academic-english','toefl-preparation','special-speaking','professional-writing','teacher-training','online-individual-zoom']);
const MAX_BYTES=500_000;
const INVALID=Object.freeze({status:'not-published'});

function exactObject(value,required,optional=[]){
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const keys=Object.keys(value),allowed=new Set([...required,...optional]);
 return required.every(k=>Object.hasOwn(value,k))&&keys.every(k=>allowed.has(k));
}
function text(value,max){
 return typeof value==='string'&&value.length>0&&value.length<=max&&value.trim().length>0&&
  !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069<>]/u.test(value);
}
const PROGRAM_PUBLIC_TEXT=Object.freeze({subtitle:300,details:4000,footer:1000,group:200,levels:500,recommendedFor:1000,recommended:1000,schedule:1000});
function program(value){
 if(!exactObject(value,['id','title','summary','duration'],['highlights',...Object.keys(PROGRAM_PUBLIC_TEXT)]))return false;
 return IDS.includes(value.id)&&text(value.title,200)&&text(value.summary,1000)&&text(value.duration,200)&&
  Object.entries(PROGRAM_PUBLIC_TEXT).every(([key,max])=>!Object.hasOwn(value,key)||text(value[key],max))&&
  (!Object.hasOwn(value,'highlights')||(Array.isArray(value.highlights)&&value.highlights.length<=6&&value.highlights.every(x=>text(x,300))));
}
function faq(value){
 return exactObject(value,['items'])&&Array.isArray(value.items)&&value.items.length<=20&&
  value.items.every(item=>exactObject(item,['q','a'])&&text(item.q,400)&&text(item.a,1200));
}
function stats(value,locale){
 if(locale==='ps')return Array.isArray(value)&&value.length===3&&value.every(item=>exactObject(item,['value','label'])&&text(item.value,100)&&text(item.label,200));
 const keys=['graduates','graduatesLabel','toeflTakers','toeflLabel','universityAdmissions','universityLabel'];
 return exactObject(value,keys)&&keys.every(key=>text(value[key],200));
}
function contact(value){
 const keys=['title','address','operatingHours','hours'];
 return exactObject(value,[],keys)&&Object.keys(value).length>0&&keys.every(key=>!Object.hasOwn(value,key)||text(value[key],key==='address'?350:key==='title'?180:250));
}
function timetable(value){
 return Array.isArray(value)&&value.length<=30&&value.every(item=>
  exactObject(item,[],['timeEn','timeFa','open','popular'])&&
  (Object.hasOwn(item,'timeEn')||Object.hasOwn(item,'timeFa'))&&
  ['timeEn','timeFa'].every(key=>!Object.hasOwn(item,key)||text(item[key],200))&&
  ['open','popular'].every(key=>!Object.hasOwn(item,key)||typeof item[key]==='boolean'));
}
function locale(value,language){
 const statName=language==='ps'?'statistics':'stats';
 if(!exactObject(value,['programs'],['faq',statName,'contact'])||!Array.isArray(value.programs)||value.programs.length!==IDS.length||!value.programs.every(program))return false;
 const ids=new Set(value.programs.map(item=>item.id));
 return ids.size===IDS.length&&IDS.every(id=>ids.has(id))&&
  (!Object.hasOwn(value,'faq')||faq(value.faq))&&
  (!Object.hasOwn(value,statName)||stats(value[statName],language))&&
  (!Object.hasOwn(value,'contact')||contact(value.contact));
}
function valid(value){
 if(!exactObject(value,['schemaVersion','locales','revision','psRevision','updatedAt'],['timetable'])||value.schemaVersion!==DRAFT_SCHEMA_VERSION)return false;
 if(!exactObject(value.locales,['en','fa','ps'])||!['en','fa','ps'].every(key=>locale(value.locales[key],key)))return false;
 if(Object.hasOwn(value,'timetable')&&!timetable(value.timetable))return false;
 if(!Number.isSafeInteger(value.revision)||value.revision<0||!Number.isSafeInteger(value.psRevision)||value.psRevision<0)return false;
 if(typeof value.updatedAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.updatedAt))return false;
 const date=new Date(value.updatedAt);
 return !Number.isNaN(date.getTime())&&date.toISOString()===value.updatedAt;
}

/** Validate a curated, canonical JSON snapshot and ask an independently
 * trusted approval verifier about its exact SHA-256 and schema version.
 * Only strict boolean true authorizes. Never pass a user-controlled verifier.
 * Returns a generic failure without echoing input; no network, logs or writes.
 * This function cannot authenticate approval or determine whether values are
 * public. Authorization adapters and the real content workflow do not exist.
 */
export async function draftProjectCuratedContent(json,verifyApproval){
 if(typeof json!=='string'||Buffer.byteLength(json,'utf8')>MAX_BYTES||typeof verifyApproval!=='function')return INVALID;
 let snapshot;
 try{snapshot=JSON.parse(json);}catch{return INVALID;}
 // Requires the exact JSON.stringify representation: rejects duplicate keys,
 // ambiguous whitespace and alternate representations of the approved bytes.
 if(!valid(snapshot)||JSON.stringify(snapshot)!==json)return INVALID;
 const digest=createHash('sha256').update(json,'utf8').digest('hex');
 try{
  if(await verifyApproval(Object.freeze({schemaVersion:DRAFT_SCHEMA_VERSION,sha256:digest}))!==true)return INVALID;
 }catch{return INVALID;}
 return {status:'approved-by-verifier',payload:snapshot};
}
