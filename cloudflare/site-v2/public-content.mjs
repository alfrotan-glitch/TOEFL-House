/* Public API reads ONLY a separately provisioned, independently reviewed public
 * dataset. CMS_DB is never consulted here. The new PUBLIC_CONTENT_DB binding
 * must not be configured until its entire source, values, publisher controls,
 * media and consumers have been classified and verified by authorized people.
 * Missing binding/invalid content fails closed; an allowlist cannot classify
 * the values inside otherwise allowed fields. This is not a private DB backup.
 */
const V2_PUBLIC_MAX_BYTES=3_000_000;
const v2PublicObject=value=>value!==null&&typeof value==="object"&&!Array.isArray(value);
function v2PublicKeys(value,allowed){
 if(!v2PublicObject(value)||Object.keys(value).some(key=>!allowed.includes(key)))throw Error("invalid public schema");
}
function v2PublicText(value,max=4000){
 if(typeof value!=="string"||value.length>max)throw Error("invalid public field");
 return value;
}
function v2PublicLeaves(value,fields,types="text"){
 v2PublicKeys(value,fields);
 const result={};
 for(const key of fields)if(Object.hasOwn(value,key)){
  const item=value[key];
  if(item===null)result[key]=null;
  else if(types==="scalar"&&typeof item==="number"&&Number.isFinite(item))result[key]=item;
  else if(types==="shift"&&(key==="open"||key==="popular")){if(typeof item!=="boolean")throw Error("invalid public field");result[key]=item;}
  else result[key]=v2PublicText(item,types==="text"?4000:1000);
 }
 return result;
}
function v2PublicLocale(value){
 const localeFields=["programs","faq","stats","statistics","contact"];
 const programFields=["id","title","subtitle","summary","details","duration","highlights","levels","schedule","recommendedFor","recommended"];
 v2PublicKeys(value,localeFields);
 if(!Array.isArray(value.programs)||value.programs.length>50)throw Error("invalid public programs");
 const seen=new Set();
 const programs=value.programs.map(program=>{
  v2PublicKeys(program,programFields);
  const id=v2PublicText(program.id,100);if(!id.trim()||seen.has(id))throw Error("invalid public program id");seen.add(id);
  const out={id};
  for(const field of programFields.slice(1))if(Object.hasOwn(program,field)){
   const item=program[field];
   if(item===null)out[field]=null;
   else if(field==="highlights"){
    if(!Array.isArray(item)||item.length>50)throw Error("invalid public highlights");
    out[field]=item.map(x=>v2PublicText(x,1000));
   }else out[field]=v2PublicText(item);
  }
  return out;
 });
 const out={programs};
 if(Object.hasOwn(value,"faq")){
  if(value.faq===null)out.faq=null;
  else{
   let entries=value.faq,wrapped=false;
   if(v2PublicObject(entries)){v2PublicKeys(entries,["items"]);entries=entries.items;wrapped=true;}
   if(!Array.isArray(entries)||entries.length>200)throw Error("invalid public faq");
   const items=entries.map(item=>v2PublicLeaves(item,["q","question","a","answer"]));
   out.faq=wrapped?{items}:items;
  }
 }
 for(const [key,fields] of [["stats",["graduates","graduatesLabel","toeflTakers","toeflLabel","universityAdmissions","universityLabel"]],["contact",["title","address","operatingHours","hours"]]]){
  if(Object.hasOwn(value,key))out[key]=value[key]===null?null:v2PublicLeaves(value[key],fields,key==="stats"?"scalar":"text");
 }
 if(Object.hasOwn(value,"statistics")){
  if(value.statistics===null)out.statistics=null;
  else{if(!Array.isArray(value.statistics)||value.statistics.length>200)throw Error("invalid public statistics");out.statistics=value.statistics.map(item=>v2PublicLeaves(item,["value","label"],"scalar"));}
 }
 return out;
}
function v2ProjectPublic(main,pashto,revision,psRevision,updatedAt){
 v2PublicKeys(main,["locales","media","timetable"]);
 v2PublicKeys(main.locales,["en","fa"]);
 if(!Number.isSafeInteger(revision)||revision<1||!Number.isSafeInteger(psRevision)||psRevision<1)throw Error("invalid public revision");
 const locales={en:v2PublicLocale(main.locales.en),fa:v2PublicLocale(main.locales.fa),ps:v2PublicLocale(pashto)};
 for(const locale of Object.values(locales))v2OnlineProgramCopy(locale);
 const media=main.media??{};v2PublicKeys(media,[]);
 let timetable=main.timetable??{};
 if(Array.isArray(timetable)){
  if(timetable.length>200)throw Error("invalid public timetable");
  timetable=timetable.map(shift=>v2PublicLeaves(shift,["id","timeEn","timeFa","open","popular"],"shift"));
 }else v2PublicKeys(timetable,[]);
 return {locales,media:{},timetable,revision,psRevision,updatedAt:v2PublicText(updatedAt||"",100),cmsStatus:"connected"};
}
async function v2PublicContent(request,env){
 const headers=new Headers({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow, noarchive"});
 if(!["GET","HEAD"].includes(request.method)){
  headers.set("Allow","GET, HEAD");
  return new Response(request.method==="HEAD"?null:JSON.stringify({error:"Method not allowed"}),{status:405,headers});
 }
 const unavailable=()=>new Response(request.method==="HEAD"?null:JSON.stringify({error:"Public content temporarily unavailable"}),{status:503,headers});
 if(!env?.PUBLIC_CONTENT_DB)return unavailable();
 try{
  const [main,ps]=await Promise.all([
   env.PUBLIC_CONTENT_DB.prepare("SELECT body,revision,updated_at FROM content WHERE id='main'").first(),
   env.PUBLIC_CONTENT_DB.prepare("SELECT body,revision,updated_at FROM pashto_content WHERE id='main'").first()
  ]);
  const size=value=>typeof value==="string"?new TextEncoder().encode(value).length:V2_PUBLIC_MAX_BYTES+1;
  if(size(main?.body)+size(ps?.body)>V2_PUBLIC_MAX_BYTES)throw Error("invalid public input size");
  const payload=v2ProjectPublic(JSON.parse(main.body),JSON.parse(ps.body),main.revision,ps.revision,main.updated_at);
  const json=JSON.stringify(payload);if(size(json)>V2_PUBLIC_MAX_BYTES)throw Error("invalid public output size");
  headers.set("Content-Language","en");
  return new Response(request.method==="HEAD"?null:json,{status:200,headers});
 }catch{
  console.error("Reviewed public content unavailable");
  return unavailable();
 }
}
