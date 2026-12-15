import {readFile,mkdir,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";
import {gzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {reviewedRevisions} from "./seo-revisions.mjs";
import {PUBLIC_ROOTS,PUBLIC_COURSES,PUBLIC_GUIDES,PUBLIC_PATHS} from "./public-route-contract.mjs";
const here=dirname(fileURLToPath(import.meta.url));
let main=await readFile(join(here,"../pages-edge/worker.mjs"),"utf8");
const landingSource=await readFile(join(here,"landing.mjs"),"utf8");
function gzipLazyGlobal(source,name,payloadVar,loaderFn,normalize){
 const pattern=new RegExp("^const "+name+"=(\\{[\\s\\S]*?\\n\\});$","m");
 if(!pattern.test(source))throw Error("Static source shape moved: "+name);
 const out=source.replace(pattern,(_,json)=>{
  const parsed=JSON.parse(normalize?normalize(json):json);
  const payload=gzipSync(Buffer.from(JSON.stringify(parsed)),{level:9}).toString("base64");
  return "const "+payloadVar+"="+JSON.stringify(payload)+";\nlet "+name+",_mem_"+payloadVar+";\nfunction "+loaderFn+"(){return "+name+"?Promise.resolve("+name+"):(_mem_"+payloadVar+"??=v2UnpackGzipJson("+payloadVar+").then(d=>("+name+"=d)).catch(e=>{_mem_"+payloadVar+"=undefined;throw e;}));}";
 });
 if(!out.includes("const "+payloadVar+"="))throw Error(name+" compression failed");
 return out;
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
let _v2CssMem,_v2EditionCssMem,_v2SiteJsMem,_v2PracticeJsMem,_v2StudyJsMem;
`;
let landing=gzipLazyGlobal(landingSource,"V2_COPY","V2_COPY_PAYLOAD","v2LoadCopy",json=>json.replace(/([\{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g,'$1"$2"$3'));
landing=gzipStaticJson(landing,/const V2_LEARNING_HABITS=(\{[\s\S]*?\n\});/,"V2_HABITS_PAYLOAD","v2LoadLearningHabits");
for(const [name,payload,loader] of [["V2_SEMESTER","V2_SEMESTER_PAYLOAD","v2LoadSemester"],["V2_BORDERS","V2_BORDERS_PAYLOAD","v2LoadBorders"],["V2_STUDENT_ACHIEVEMENTS","V2_ACHIEVEMENT_PAYLOAD","v2LoadStudentAchievements"],["V2_TEACHING_TEAM","V2_TEAM_PAYLOAD","v2LoadTeachingTeam"],["V2_HUB_COPY","V2_HUB_PAYLOAD","v2LoadHubCopy"]])landing=gzipStaticJson(landing,new RegExp("const "+name+"=(\\{[\\s\\S]*?\\n\\});"),payload,loader);
landing=gzipStaticJson(landing,/const V2_REVIEWED_SUMMARIES=(\{[\s\S]*?\n\});/,"V2_SUMMARY_PAYLOAD","v2LoadReviewedSummaries");
landing=gzipStaticJson(landing,/const V2_TIMETABLE_CORRECTIONS=(\[.*?\]);/,"V2_TIMETABLE_PAYLOAD","v2LoadTimetableCorrections");
const faculty=JSON.parse(await readFile(join(here,"content/faculty.json"),"utf8"));
const facultyIds=new Set();
if(!Array.isArray(faculty))throw Error("Faculty roster must be an array");
for(const person of faculty){
 if(!person||person.approved!==true||!/^[-a-z0-9]{1,64}$/.test(person.id||"")||facultyIds.has(person.id)||!["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training"].includes(person.program))throw Error("Invalid approved faculty record");
 facultyIds.add(person.id);
 for(const locale of ["en","fa","ps"]){
  const p=person.locales?.[locale];
  if(!p||typeof p.name!=="string"||!p.name.trim()||p.name.length>100||typeof p.role!=="string"||!p.role.trim()||p.role.length>150||typeof p.bio!=="string"||p.bio.length>400||/@/.test(p.name+p.role+p.bio))throw Error("Invalid public faculty profile: "+person.id);
 }
}
if(!landing.includes("const V2_FACULTY_PROFILES=[];"))throw Error("Faculty roster marker moved");
landing=landing.replace("const V2_FACULTY_PROFILES=[];","const V2_FACULTY_PROFILES="+JSON.stringify(faculty.map(({id,program,locales})=>({id,program,locales:Object.fromEntries(["en","fa","ps"].map(locale=>{const {name,role,bio}=locales[locale];return [locale,{name:name.trim(),role:role.trim(),bio:bio.trim()}];}))})))+";");
const detail=gzipLazyGlobal(await readFile(join(here,"detail.mjs"),"utf8"),"V2_DETAIL_LABELS","V2_DETAIL_LABELS_PAYLOAD","v2LoadDetailLabels",json=>json.replace(/^(\s*)(en|fa|ps):/gm,'$1"$2":'));
const generalEnglish=gzipStaticJson(await readFile(join(here,"general-english.mjs"),"utf8"),/const V2_GENERAL_ENGLISH=(\{[\s\S]*?\n\});/,"V2_GE_PAYLOAD","v2LoadGeneralEnglish");
const studyTools=gzipStaticJson(await readFile(join(here,"study-tools.mjs"),"utf8"),/const V2_STUDY_DATA\s*=\s*(\{[\s\S]*?\n\});/,"V2_STUDY_DATA_GZIP",null);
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
const guides="const V2_PRACTICE_JS_GZ="+JSON.stringify(gzipSync(Buffer.from(practiceJs),{level:9}).toString("base64"))+";\nconst V2_PRACTICE_REV="+JSON.stringify(practiceRev)+";\nconst V2_STUDY_JS_GZ="+JSON.stringify(gzipSync(Buffer.from(studyJs),{level:9}).toString("base64"))+";\nconst V2_STUDY_REV="+JSON.stringify(studyRev)+";\nconst V2_GUIDE_PAYLOAD="+JSON.stringify(guidePayload)+";\nconst V2_EDITION_REV="+JSON.stringify(editionRev)+";\n"+guideSource;
const publicContent=await readFile(join(here,"public-content.mjs"),"utf8");
const academicEnglish=gzipStaticJson(await readFile(join(here,"academic-english.mjs"),"utf8"),/^const V2_EAP=(\{[^\n]*\});$/m,"V2_EAP_PAYLOAD","v2LoadAcademicEnglish");
const specialPrograms=gzipStaticJson(await readFile(join(here,"special-programs.mjs"),"utf8"),/^const V2_SPECIAL_COURSES=(\{[^\n]*\});$/m,"V2_SPECIAL_PAYLOAD","v2LoadSpecialCourses");

// Bundle editorial.css into published V2_CSS so homepages and guides require only one render-blocking stylesheet.
const minifyCss=src=>src.replace(/\/\*[\s\S]*?\*\//g,"").split("\n").map(line=>line.trim()).join("");
const editionCssMin=minifyCss(editorialCss);
const css=minifyCss(await readFile(join(here,"site.css"),"utf8"))+editionCssMin;
const cssGz=gzipSync(Buffer.from(css),{level:9}).toString("base64");
// The bundled CSS already ends with the exact editorial asset; avoid embedding it twice.
const editionCssLength=editionCssMin.length;
const js=await readFile(join(here,"site.js"),"utf8");
const clientJsMatch=main.match(/^const CLIENT_JS=(".*");$/m);
if(!clientJsMatch)throw Error("CLIENT_JS marker missing in edge worker");
const engagementRev=createHash("sha256").update(JSON.parse(clientJsMatch[1])).digest("hex").slice(0,12);
const assetRevision=createHash("sha256").update(css).update(js).digest("hex").slice(0,12);
const buildDate=new Date().toISOString().slice(0,10);
const routeIds=name=>JSON.parse(main.split("\n").find(line=>line.startsWith("const "+name+"=")).slice(("const "+name+"=").length,-1).replace(",...V2_PUBLIC_BOOK_GUIDES",""));
const edgeRoots=JSON.parse(main.match(/const V2_PUBLIC_ROUTES=(\[.*?)(?=,\.\.\.V2_PUBLIC_COURSES)/)?.[1]+"]");
const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
if(!same(edgeRoots,PUBLIC_ROOTS)||!same(routeIds("V2_PUBLIC_COURSES"),PUBLIC_COURSES)||!same([...routeIds("V2_PUBLIC_GUIDES"),...routeIds("V2_PUBLIC_BOOK_GUIDES")],PUBLIC_GUIDES))throw Error("Public route contract differs from edge inventory");
const revisionRoutes=PUBLIC_PATHS;
const reviewedDates=reviewedRevisions(JSON.parse(await readFile(join(here,"content/seo-revisions.json"),"utf8")),revisionRoutes,buildDate);
const entry="const thEdgeHandler = {\n  async fetch(request,env,ctx){";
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
'    if(["faculty","students","programs","about"].includes(parts[0])&&parts.length===1){',
'      return v2WebAnalytics(await v2InstitutionHub(request,env,routeLocale,parts[0]));',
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
'    if(url.pathname==="/__th/v2/mini-practice.js") return staticResponse(request,_v2PracticeJsMem??=await v2UnpackGzipText(V2_PRACTICE_JS_GZ),"application/javascript; charset=utf-8",V2_PRACTICE_REV);',
'    if(url.pathname==="/__th/v2/study-tools.js") return staticResponse(request,_v2StudyJsMem??=await v2UnpackGzipText(V2_STUDY_JS_GZ),"application/javascript; charset=utf-8",V2_STUDY_REV);',
'    if(url.pathname==="/__th/v2/editorial.css") return staticResponse(request,_v2EditionCssMem??=(_v2CssMem??=await v2UnpackGzipText(V2_CSS_GZ)).slice(-V2_EDITION_CSS_LENGTH),"text/css; charset=utf-8",V2_EDITION_REV);',
'    if(url.pathname==="/__th/v2/site.css") return staticResponse(request,_v2CssMem??=await v2UnpackGzipText(V2_CSS_GZ),"text/css; charset=utf-8",V2_REV);',
'    if(url.pathname==="/__th/v2/site.js") return staticResponse(request,_v2SiteJsMem??=await v2UnpackGzipText(V2_JS_GZ),"application/javascript; charset=utf-8",V2_REV);',
'    if(url.pathname===JS_PATH) return staticResponse(request,CLIENT_JS,"application/javascript; charset=utf-8",V2_ENG_REV);',
'    if(["/tools","/tools/","/fa/tools","/fa/tools/","/ps/tools","/ps/tools/"].includes(url.pathname)&&!["GET","HEAD"].includes(request.method))',
'      return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});',
].join("\n")+"\n";
if(!main.includes(entry)||!main.includes(matching))throw Error("Original Worker changed: abort unsafe build");
main=main.replace(entry,unpackHelper+landing+"\n"+studyTools+"\n"+llmsManifest+"\n"+generalEnglish+"\n"+academicEnglish+"\n"+specialPrograms+"\n"+detail+"\n"+guides+"\n"+publicContent+"\nconst V2_REV="+JSON.stringify(assetRevision)+";\nconst V2_ENG_REV="+JSON.stringify(engagementRev)+";\nconst V2_BUILD_DATE="+JSON.stringify(buildDate)+";\nconst V2_REVIEWED_DATES="+JSON.stringify(reviewedDates)+";\nconst V2_CSS_GZ="+JSON.stringify(cssGz)+";\nconst V2_EDITION_CSS_LENGTH="+JSON.stringify(editionCssLength)+";\nconst V2_JS_GZ="+JSON.stringify(gzipSync(Buffer.from(js),{level:9}).toString("base64"))+";\n"+entry);
const at=main.lastIndexOf(matching);
if(at<0)throw Error("fetch entry missing");
main=main.slice(0,at+matching.length)+"\n"+render+main.slice(at+matching.length);
if(!main.includes("function v2GeneralEnglish")||!main.includes("function v2AcademicEnglishPage")||!main.includes("function v2SpecialProgramPage")||!main.includes("async function v2Home")||!main.includes("function v2NotFound")||!main.includes("const homeLocale=")||!main.includes("function v2Guides")||!main.includes("function v2PublicContent")||!main.includes("function v2PublicSitemap")||!main.includes("function v2LlmsManifest")||!main.includes("async function v2ServeLegacyTools")||!main.includes("env.LEGACY_CMS.fetch")||!main.includes("Never proxy to the retired Pages origin"))throw Error("Build missing new routes");
// Every marker assertion above has passed. Strip full-line comments from the
// compiled worker to keep the hard <400 KB edge budget available for reviewed
// content. Injected sources contain no multi-line templates or continued
// strings whose content lines start with "//" (verified for this codebase);
// `node --check` and the full test suite validate the stripped output.
main=main.replace(/^[ \t]*\/\/.*$/gm,"").replace(/\n{3,}/g,"\n\n");
await mkdir(join(here,"dist"),{recursive:true});
await writeFile(join(here,"dist/_worker.js"),main);
console.log(JSON.stringify({output:"dist/_worker.js",bytes:Buffer.byteLength(main),assetRevision,buildDate,cssBytes:Buffer.byteLength(css),clientBytes:Buffer.byteLength(js),retiredOriginProxy:false}));
