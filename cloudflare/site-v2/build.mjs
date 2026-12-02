import {ATTRIBUTION_POLICY} from "../analytics/attribution-policy.mjs";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";
import {gzipSync} from "node:zlib";
import {createHash} from "node:crypto";
const here=dirname(fileURLToPath(import.meta.url));
let main=await readFile(join(here,"../pages-edge/worker.mjs"),"utf8");
// Inline the shared policy so the release Worker remains a single module.
const policyImport='import {ATTRIBUTION_POLICY} from "../analytics/attribution-policy.mjs";';
if(!main.startsWith(policyImport))throw Error("Edge attribution policy import changed");
main=main.replace(policyImport,"const ATTRIBUTION_POLICY="+JSON.stringify(ATTRIBUTION_POLICY)+";");
const landingSource=await readFile(join(here,"landing.mjs"),"utf8");
function compactStatic(source,name){
 const pattern=name==="V2_COPY"?/const V2_COPY=(\{[\s\S]*?\n\});/:
  name==="V2_SEMESTER"?/const V2_SEMESTER=(\{[\s\S]*?\n\});/:
  name==="V2_STUDY_DATA"?/const V2_STUDY_DATA\s*=\s*(\{[\s\S]*?\n\});/:
  /const V2_GENERAL_ENGLISH=(\{[\s\S]*?\n\});/;
 if(!pattern.test(source))throw Error("Static source shape moved: "+name);
 return source.replace(pattern,(_,json)=>{
  const normalized=name==="V2_COPY"?json.replace(/([\{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g,'$1"$2"$3'):json;
  return "const "+name+"="+JSON.stringify(JSON.parse(normalized))+";";
 });
}
function gzipStaticJson(source,pattern,payloadVar,loaderFn){
 if(!pattern.test(source))throw Error("Compressed payload missing: "+payloadVar);
 return source.replace(pattern,(_,json)=>{
  const payload=gzipSync(Buffer.from(JSON.stringify(JSON.parse(json))),{level:9}).toString("base64");
  return "const "+payloadVar+"="+JSON.stringify(payload)+";\n"+
   (loaderFn?"let _cache_"+payloadVar+";\nfunction "+loaderFn+"(){return _cache_"+payloadVar+"??=v2UnpackGzipJson("+payloadVar+").catch(e=>{_cache_"+payloadVar+"=undefined;throw e;});}\n":"");
 });
}
const unpackHelper=`function v2UnpackGzipText(b64){
 const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}
function v2UnpackGzipJson(b64){
 const bytes=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
 return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
}
let _v2CssMem,_v2EditionCssMem;
`;
const landing=compactStatic(compactStatic(landingSource,"V2_SEMESTER"),"V2_COPY");
const detail=await readFile(join(here,"detail.mjs"),"utf8");
const generalEnglishRaw=compactStatic(await readFile(join(here,"general-english.mjs"),"utf8"),"V2_GENERAL_ENGLISH");
const generalEnglish=gzipStaticJson(generalEnglishRaw,/^const V2_GENERAL_ENGLISH=(\{[^\n]*\});$/m,"V2_GE_PAYLOAD","v2LoadGeneralEnglish");
const studyToolsRaw=compactStatic(await readFile(join(here,"study-tools.mjs"),"utf8"),"V2_STUDY_DATA");
const studyTools=gzipStaticJson(studyToolsRaw,/^const V2_STUDY_DATA=(\{[^\n]*\});$/m,"V2_STUDY_DATA_GZIP",null);
const llmsManifest=await readFile(join(here,"llms-manifest.mjs"),"utf8");
const guideSource=await readFile(join(here,"guides.mjs"),"utf8");
const guideContent=JSON.parse(await readFile(join(here,"content/guides.json"),"utf8"));
const guidePayload=gzipSync(Buffer.from(JSON.stringify(guideContent)),{level:9}).toString("base64");
const editorialCss=await readFile(join(here,"editorial.css"),"utf8");
const practiceJs=await readFile(join(here,"mini-practice.js"),"utf8");
const studyJs=await readFile(join(here,"study-tools.js"),"utf8");
const practiceRev=createHash("sha256").update(practiceJs).digest("hex").slice(0,12);
const studyRev=createHash("sha256").update(studyJs).digest("hex").slice(0,12);
const editionRev=createHash("sha256").update(editorialCss).digest("hex").slice(0,12);
const guides="const V2_PRACTICE_JS="+JSON.stringify(practiceJs)+";\nconst V2_PRACTICE_REV="+JSON.stringify(practiceRev)+";\nconst V2_STUDY_JS="+JSON.stringify(studyJs)+";\nconst V2_STUDY_REV="+JSON.stringify(studyRev)+";\nconst V2_GUIDE_PAYLOAD="+JSON.stringify(guidePayload)+";\nconst V2_EDITION_REV="+JSON.stringify(editionRev)+";\n"+guideSource;
const publicContent=await readFile(join(here,"public-content.mjs"),"utf8");
const snapshotFile=process.env.TOEFL_PUBLIC_SNAPSHOT_FILE;
const signatureFile=process.env.TOEFL_PUBLIC_SNAPSHOT_SIGNATURE_FILE;
const buildPurpose=process.env.TOEFL_BUILD_PURPOSE??"development";
if(!["development","release-candidate"].includes(buildPurpose))throw Error("Invalid TOEFL_BUILD_PURPOSE");
if(buildPurpose==="release-candidate"&&(!snapshotFile||!signatureFile||!process.env.SOURCE_DATE_EPOCH))throw Error("Release candidate requires signed public snapshot and pinned SOURCE_DATE_EPOCH");
let signedSnapshot=null;
if(snapshotFile!==undefined||signatureFile!==undefined){
 if(!snapshotFile||!signatureFile)throw Error("Both public snapshot and signature files are required");
 const {verifySignedPublicSnapshot}=await import("../cms-readiness/signed-public-snapshot.mjs");
 const result=await verifySignedPublicSnapshot(await readFile(snapshotFile,"utf8"),(await readFile(signatureFile,"utf8")).trim());
 if(result.status!=="approved-by-verifier")throw Error("Public snapshot approval rejected");
 signedSnapshot=result.payload;
}
const academicEnglish=gzipStaticJson(await readFile(join(here,"academic-english.mjs"),"utf8"),/^const V2_EAP=(\{[^\n]*\});$/m,"V2_EAP_PAYLOAD","v2LoadAcademicEnglish");
const specialPrograms=gzipStaticJson(await readFile(join(here,"special-programs.mjs"),"utf8"),/^const V2_SPECIAL_COURSES=(\{[^\n]*\});$/m,"V2_SPECIAL_PAYLOAD","v2LoadSpecialCourses");

// Bundle editorial.css into published V2_CSS so homepages and guides require only one render-blocking stylesheet.
const minifyCss=src=>src.replace(/\/\*[\s\S]*?\*\//g,"").split("\n").map(line=>line.trim()).join("");
const editionCssMin=minifyCss(editorialCss);
const css=minifyCss(await readFile(join(here,"site.css"),"utf8"))+editionCssMin;
const cssGz=gzipSync(Buffer.from(css),{level:9}).toString("base64");
const editionCssGz=gzipSync(Buffer.from(editionCssMin),{level:9}).toString("base64");
const js="const TH_ATTRIBUTION_POLICY="+JSON.stringify({sources:ATTRIBUTION_POLICY.sources,campaigns:ATTRIBUTION_POLICY.campaigns})+";\n"+await readFile(join(here,"site.js"),"utf8");
const assetRevision=createHash("sha256").update(css).update(js).digest("hex").slice(0,12);
// An explicit UTC epoch makes the generated date reproducible across machines.
// Existing builds without SOURCE_DATE_EPOCH retain their previous behavior.
const sourceEpoch=process.env.SOURCE_DATE_EPOCH;
if(sourceEpoch!==undefined&&(!/^(0|[1-9][0-9]{0,11})$/.test(sourceEpoch)||Number(sourceEpoch)>253402300799))throw Error("Invalid SOURCE_DATE_EPOCH");
const buildDate=new Date(sourceEpoch===undefined?Date.now():Number(sourceEpoch)*1000).toISOString().slice(0,10);
const entry="export default {\n  async fetch(request,env,ctx){";
const matching="    const url=new URL(request.url);";
const render=[
'    const publicRedirect=publicMigrationRedirect(request,url);',
'    if(publicRedirect)return publicRedirect;',
"    // Public browser token, not an API credential. Only canonical public HTML is measured.",
"    const v2WebAnalytics=async(page)=>{",
"      if(!isProductionHost(url.hostname)||request.method!==\"GET\"||page.status!==200||!/^text\\/html\\b/i.test(page.headers.get(\"Content-Type\")||\"\"))return page;",
"      const html=await page.text();",
"      const beacon=\"<script defer src=\\\"https://static.cloudflareinsights.com/beacon.min.js\\\" data-cf-beacon='{\\\"token\\\":\\\"f63742f84d8c4d899732c8faed7f5f73\\\"}'></script>\";",
"      const output=/data-cf-beacon\\s*=/i.test(html)?html:html.replace(\"</head>\",beacon+\"</head>\");",
"      const headers=new Headers(page.headers);",
"      headers.delete(\"Content-Length\");",
"      return new Response(output,{status:page.status,statusText:page.statusText,headers});",
"    };",
'    if(noindex(url.hostname)&&!["GET","HEAD","OPTIONS"].includes(request.method))return new Response("Preview is read-only",{status:403,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});',
'    if(url.pathname==="/llms.txt"||url.pathname==="/llms-full.txt"){',
'      if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});',
'      const llmsHeaders={"Content-Type":"text/plain; charset=utf-8","Cache-Control":"public, max-age=3600","Strict-Transport-Security":"max-age=31536000; includeSubDomains","Cross-Origin-Opener-Policy":"same-origin","X-Content-Type-Options":"nosniff"};',
'      if(noindex(url.hostname))llmsHeaders["X-Robots-Tag"]="noindex, nofollow, noarchive";',
'      const llmsBody=v2LlmsManifest(url.pathname==="/llms-full.txt");',
'      return new Response(request.method==="HEAD"?null:llmsBody,{status:200,headers:llmsHeaders});',
'    }',
'    if(V2_SIGNED_PUBLIC_SNAPSHOT!==null&&url.pathname==="/default-content.json"){',
'      return new Response(null,{status:["GET","HEAD"].includes(request.method)?410:405,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex, nofollow, noarchive","X-Content-Type-Options":"nosniff","Allow":"GET, HEAD"}});',
'    }',
'    if(url.pathname==="/api/content"&&["GET","HEAD"].includes(request.method)){',
'      return v2PublicContent(request,env);',
'    }',
'    const homeLocale=url.pathname==="/"?"en":url.pathname==="/fa/"?"fa":url.pathname==="/ps/"?"ps":null;',
'    if(homeLocale){',
'      const page=await v2Home(request,env,homeLocale);',
'      if(page)return v2WebAnalytics(page);',
'    }',
'    const parts=url.pathname.split("/").filter(Boolean);',
'    const routeLocale=["fa","ps"].includes(parts[0])?parts.shift():"en";',
'    if(parts[0]==="courses"&&parts.length===2&&(V2_COURSE_IDS.includes(parts[1])||parts[1]==="online-individual-zoom")){',
'      const page=await v2Detail(request,env,routeLocale,"course",parts[1]);',
'      if(page)return v2WebAnalytics(page);',
'    }',
'    if(parts[0]==="guides"&&(parts.length===1||(parts.length===2&&V2_GUIDE_SLUGS.includes(parts[1])))){',
'      const page=await v2Guides(request,env,routeLocale,parts[1]||null);',
'      if(page)return v2WebAnalytics(page);',
'    }',
'    if(parts[0]==="admissions"&&parts.length===1){',
'      const page=await v2Detail(request,env,routeLocale,"admissions",null);',
'      if(page)return v2WebAnalytics(page);',
'    }',
'    if(url.pathname==="/__th/v2/brand.webp"){',
'      const image=staticResponse(request,Uint8Array.from(atob(V2_LOGO_DATA),c=>c.charCodeAt(0)),"image/webp",V2_LOGO_REV);',
'      if(!noindex(url.hostname))image.headers.delete("X-Robots-Tag");',
'      return image;',
'    }',
'    if(url.pathname==="/__th/v2/mini-practice.js") return staticResponse(request,V2_PRACTICE_JS,"application/javascript; charset=utf-8",V2_PRACTICE_REV);',
'    if(url.pathname==="/__th/v2/study-tools.js") return staticResponse(request,V2_STUDY_JS,"application/javascript; charset=utf-8",V2_STUDY_REV);',
'    if(url.pathname==="/__th/v2/editorial.css") return staticResponse(request,_v2EditionCssMem??=await v2UnpackGzipText(V2_EDITION_CSS_GZ),"text/css; charset=utf-8",V2_EDITION_REV);',
'    if(url.pathname==="/__th/v2/site.css") return staticResponse(request,_v2CssMem??=await v2UnpackGzipText(V2_CSS_GZ),"text/css; charset=utf-8",V2_REV);',
'    if(url.pathname==="/__th/v2/site.js") return staticResponse(request,V2_JS,"application/javascript; charset=utf-8",V2_REV);',
'    if(["/tools","/tools/","/fa/tools","/fa/tools/","/ps/tools","/ps/tools/"].includes(url.pathname)&&!["GET","HEAD"].includes(request.method))',
'      return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});',
].join("\n")+"\n";
if(!main.includes(entry)||!main.includes(matching))throw Error("Original Worker changed: abort unsafe build");
main=main.replace(entry,unpackHelper+landing+"\n"+studyTools+"\n"+llmsManifest+"\n"+generalEnglish+"\n"+academicEnglish+"\n"+specialPrograms+"\n"+detail+"\n"+guides+"\n"+publicContent+"\nconst V2_SIGNED_PUBLIC_SNAPSHOT="+JSON.stringify(signedSnapshot)+";\nconst V2_REV="+JSON.stringify(assetRevision)+";\nconst V2_BUILD_DATE="+JSON.stringify(buildDate)+";\nconst V2_CSS_GZ="+JSON.stringify(cssGz)+";\nconst V2_EDITION_CSS_GZ="+JSON.stringify(editionCssGz)+";\nconst V2_JS="+JSON.stringify(js)+";\n"+entry);
const at=main.lastIndexOf(matching);
if(at<0)throw Error("fetch entry missing");
main=main.slice(0,at+matching.length)+"\n"+render+main.slice(at+matching.length);
if(!main.includes("function v2GeneralEnglish")||!main.includes("function v2AcademicEnglishPage")||!main.includes("function v2SpecialProgramPage")||!main.includes("async function v2Home")||!main.includes("function v2NotFound")||!main.includes("const homeLocale=")||!main.includes("function v2Guides")||!main.includes("function v2PublicContent")||!main.includes("function v2PublicSitemap")||!main.includes("function v2LlmsManifest")||!main.includes("function studentToolsRedirect")||!main.includes("env.LEGACY_CMS.fetch")||!main.includes("Never proxy to the retired Pages origin"))throw Error("Build missing new routes");
await mkdir(join(here,"dist"),{recursive:true});
await writeFile(join(here,"dist/_worker.js"),main);
console.log(JSON.stringify({output:"dist/_worker.js",bytes:Buffer.byteLength(main),assetRevision,buildDate,cssBytes:Buffer.byteLength(css),clientBytes:Buffer.byteLength(js),retiredOriginProxy:false,buildPurpose,publicContentMode:signedSnapshot?"signed-snapshot":"legacy-unqualified"}));
