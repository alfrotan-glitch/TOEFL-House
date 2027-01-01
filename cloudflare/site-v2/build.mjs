import {readFile,mkdir,stat,writeFile} from "node:fs/promises";
import {fileURLToPath} from "node:url";
import {dirname,join} from "node:path";
import {gzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {reviewedRevisions} from "./seo-revisions.mjs";
import {PUBLIC_ROOTS,PUBLIC_COURSES,PUBLIC_GUIDES,PUBLIC_FACULTY,PUBLIC_PATHS} from "./public-route-contract.mjs";
const here=dirname(fileURLToPath(import.meta.url));
let main=await readFile(join(here,"../pages-edge/worker.mjs"),"utf8");
const landingSource=await readFile(join(here,"landing.mjs"),"utf8");
const dataBundle={};
const eagerGlobals=[];
function packGlobal(source,name,key,loaderFn,normalize,singleLine=false){
 const pattern=singleLine?new RegExp("^const "+name+"=(\\{[^\\n]*\\});$","m"):new RegExp("^const "+name+"=(\\{[\\s\\S]*?\\n\\});$","m");
 if(!pattern.test(source))throw Error("Static source shape moved: "+name);
 let matched=false;
 const out=source.replace(pattern,(_,json)=>{
  matched=true;
  dataBundle[key]=JSON.parse(normalize?normalize(json):json);
  eagerGlobals.push([name,key]);
  return "let "+name+";"+(loaderFn?"\nfunction "+loaderFn+"(){return "+name+"?Promise.resolve("+name+"):v2LoadData().then(d=>d."+key+");}\n":"\n");
 });
 if(!matched)throw Error(name+" compression failed");
 return out;
}
function packJson(source,pattern,key,loaderFn,eagerName){
 if(!pattern.test(source))throw Error("Compressed payload missing: "+key);
 return source.replace(pattern,(_,json)=>{
  dataBundle[key]=JSON.parse(json);
  if(eagerName)eagerGlobals.push([eagerName,key]);
  return (eagerName?"let "+eagerName+";\n":"")+(loaderFn?"function "+loaderFn+"(){return v2LoadData().then(d=>d."+key+");}\n":"");
 });
}
// basE91 (91 printable chars, excluding quote/backslash/backtick): denser than
// base85, keeps the gzip payloads inside the worker budget as content grows.
const B85_ALPHABET=Array.from({length:94},(_,i)=>33+i).filter(c=>c!==34&&c!==92&&c!==96).map(c=>String.fromCharCode(c)).join("");
const b85Encode=buf=>{let b=0,n=0,out="";for(const byte of buf){b|=byte<<n;n+=8;if(n>13){let v=b&8191;if(v>88){b>>=13;n-=13;}else{v=b&16383;b>>=14;n-=14;}out+=B85_ALPHABET[v%91]+B85_ALPHABET[Math.floor(v/91)];}}if(n){out+=B85_ALPHABET[b%91];if(n>7||b>90)out+=B85_ALPHABET[Math.floor(b/91)];}return out;};
const gzipB64=obj=>b85Encode(gzipSync(Buffer.from(typeof obj==="string"?obj:JSON.stringify(obj)),{level:9,memLevel:9}));
function makeUnpackHelper(){
 const assign=eagerGlobals.map(([name,key])=>name+"=d."+key).join(",");
 return `function v2B64Bytes(b64){
const s=atob(b64),b=new Uint8Array(s.length);
for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);
return b;
}
const V2_B85=${JSON.stringify(B85_ALPHABET)};
function v2B85Bytes(str){
const out=[];let b=-1,v=0,n=0;
for(const ch of str){const c=V2_B85.indexOf(ch);if(c<0)continue;if(b<0)b=c;else{const x=b+c*91;v|=x<<n;n+=(x&8191)>88?13:14;while(n>7){out.push(v&255);v>>=8;n-=8;}b=-1;}}
if(b>=0)out.push((v|b<<n)&255);
return new Uint8Array(out);
}
function v2UnpackGzipJson(b85){
return new Response(new Blob([v2B85Bytes(b85)]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
}
let _v2DataMem,_v2AssetsMem;
function v2LoadData(){
return _v2DataMem??=v2UnpackGzipJson(V2_DATA_GZ).then(d=>{${assign};return d;}).catch(e=>{_v2DataMem=undefined;throw e;});
}
function v2LoadAssets(){
return _v2AssetsMem??=v2UnpackGzipJson(V2_ASSETS_GZ).catch(e=>{_v2AssetsMem=undefined;throw e;});
}
`;
}
let landing=packGlobal(landingSource,"V2_COPY","copy","v2LoadCopy",json=>json.replace(/([\{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g,'$1"$2"$3'));
landing=packJson(landing,/const V2_LEARNING_HABITS=(\{[\s\S]*?\n\});/,"habits","v2LoadLearningHabits");
for(const [name,key,loader] of [["V2_SEMESTER","semester","v2LoadSemester"],["V2_BORDERS","borders","v2LoadBorders"],["V2_STUDENT_ACHIEVEMENTS","achievements","v2LoadStudentAchievements"],["V2_TEACHING_TEAM","team","v2LoadTeachingTeam"],["V2_HUB_COPY","hub","v2LoadHubCopy"]])landing=packJson(landing,new RegExp("const "+name+"=(\\{[\\s\\S]*?\\n\\});"),key,loader);
landing=packJson(landing,/const V2_REVIEWED_SUMMARIES=(\{[\s\S]*?\n\});/,"summaries","v2LoadReviewedSummaries");
landing=packJson(landing,/const V2_TIMETABLE_CORRECTIONS=(\[.*?\]);/,"timetable","v2LoadTimetableCorrections");
landing=landing.replace(/^const V2_COURSE_GLYPHS=\[([\s\S]*?)\n\];/m,(_,body)=>{dataBundle.glyphs=body.trim().split(/,\n/).map(s=>s.trim().slice(1,-1));eagerGlobals.push(["V2_COURSE_GLYPHS","glyphs"]);return "let V2_COURSE_GLYPHS;";});
landing=packGlobal(landing,"V2_OG_LOCALE","ogLocale",null,json=>json.replace(/([\{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g,'$1"$2"$3'),true);
landing=packGlobal(landing,"V2_CAMPUS_ALT","campusAlt",null,json=>json.replace(/'/g,'\"').replace(/([\{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g,'$1\"$2\"$3'),true);
for(const [n,k] of [["V2_HOME_PATHS","homePaths"],["V2_CAMPUS_DESIGN","campusDesign"]])landing=packGlobal(landing,n,k,null,json=>json.replace(/'/g,'\"').replace(/([\{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g,'$1\"$2\"$3'));
landing=packGlobal(landing,"V2_OFFICIAL_INTRO","officialIntro",null,json=>json.replace(/([\{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g,'$1"$2"$3'));
landing=packGlobal(landing,"V2_COURSE_META","courseMeta",null,json=>json.replace(/([\{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g,'$1"$2"$3'));
landing=packGlobal(landing,"V2_INTENSIVE","intensive",null,json=>json.replace(/([\{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g,'$1"$2"$3'));
// Logo WebP: base85 instead of base64 saves ~1.1 KB of compiled worker.
landing=landing.replace(/const V2_LOGO_DATA="([^"]+)";/,(_,b64)=>'const V2_LOGO_DATA="'+b85Encode(Buffer.from(b64,"base64"))+'";');
const faculty=JSON.parse(await readFile(join(here,"content/faculty.json"),"utf8"));
const facultyIds=new Set();
const validParas=(arr,maxItems,maxLen)=>Array.isArray(arr)&&arr.length>=1&&arr.length<=maxItems&&arr.every(s=>typeof s==="string"&&s.trim().length>0&&s.length<=maxLen&&!/@/.test(s));
const metaFromShortBio=paras=>{
 const text=paras.join(" ").replace(/\s+/g," ").trim();
 if(text.length<=160)return text;
 return text.slice(0,159).replace(/\s+\S*$/,"").replace(/[,،؛;:\-—]+$/,"")+"…";
};
if(!Array.isArray(faculty))throw Error("Faculty roster must be an array");
for(const person of faculty){
 if(!person||person.approved!==true||!/^[-a-z0-9]{1,64}$/.test(person.id||"")||facultyIds.has(person.id)||!["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training"].includes(person.program))throw Error("Invalid approved faculty record");
 if(person.institution!==undefined&&(typeof person.institution!=="string"||!person.institution.trim()||person.institution.length>100||/@/.test(person.institution)))throw Error("Invalid faculty institution: "+person.id);
 if(person.photo!==undefined){
  const ph=person.photo;
  if(!ph||typeof ph.src!=="string"||!/^\/assets\/faculty\/[a-z0-9][a-z0-9._-]{1,120}\.webp$/.test(ph.src)||typeof ph.og!=="string"||!/^\/assets\/faculty\/[a-z0-9][a-z0-9._-]{1,120}\.(?:jpe?g|webp|png)$/.test(ph.og)||!Number.isInteger(ph.width)||!Number.isInteger(ph.height)||ph.width<112||ph.width>4096||ph.height<112||ph.height>4096)throw Error("Invalid faculty photo: "+person.id);
  for(const assetPath of [ph.src,ph.og]){
   const assetName=assetPath.slice("/assets/faculty/".length);const info=await stat(join(here,"faculty-assets",assetName)).catch(()=>stat(join(here,"faculty-assets",assetName+".b64")).catch(()=>null));
   if(!info||!info.isFile()||info.size<1024)throw Error("Missing faculty photo asset "+assetPath+" for "+person.id);
  }
 }
 if(person.affiliation!==undefined&&(!person.affiliation||!["CollegeOrUniversity","EducationalOrganization","Organization"].includes(person.affiliation.type)||typeof person.affiliation.name!=="string"||!person.affiliation.name.trim()||person.affiliation.name.length>200||/@/.test(person.affiliation.name)))throw Error("Invalid faculty affiliation: "+person.id);
 if(person.knowsAbout!==undefined&&(!Array.isArray(person.knowsAbout)||person.knowsAbout.length>25||person.knowsAbout.some(s=>typeof s!=="string"||!s.trim()||s.length>120||/@/.test(s))))throw Error("Invalid faculty knowsAbout: "+person.id);
 facultyIds.add(person.id);
 for(const locale of ["en","fa","ps"]){
  const p=person.locales?.[locale];
  const shortBio=Array.isArray(p?.shortBio)?p.shortBio:typeof p?.bio==="string"&&p.bio.trim()?[p.bio.trim()]:null;
  const fullProfile=Array.isArray(p?.fullProfile)?p.fullProfile:null;
  if(!p||typeof p.name!=="string"||!p.name.trim()||p.name.length>120||typeof p.role!=="string"||!p.role.trim()||p.role.length>160||/@/.test(p.name+p.role)||!validParas(shortBio,5,1200)||!validParas(fullProfile,20,1500))throw Error("Invalid public faculty profile: "+person.id+" ("+locale+")");
  if(p.cta!==undefined&&(!p.cta||!["courses","consultation","contact"].every(k=>typeof p.cta[k]==="string"&&p.cta[k].trim().length>0&&p.cta[k].length<=120&&!/@/.test(p.cta[k]))))throw Error("Invalid faculty CTA: "+person.id+" ("+locale+")");
 }
}
if(!landing.includes("const V2_FACULTY_PROFILES=[];"))throw Error("Faculty roster marker moved");
dataBundle.faculty=faculty.map(({id,program,institution,photo,affiliation,knowsAbout,locales})=>({
 id,program,institution:(institution||"TOEFL House").trim(),
 ...(photo?{photo:{src:photo.src,og:photo.og,width:photo.width,height:photo.height}}:{}),
 ...(affiliation?{affiliation:{type:affiliation.type,name:affiliation.name.trim()}}:{}),
 ...(knowsAbout?.length?{knowsAbout:knowsAbout.map(s=>s.trim())}:{}),
 locales:Object.fromEntries(["en","fa","ps"].map(locale=>{
  const p=locales[locale];
  const shortBio=(Array.isArray(p.shortBio)?p.shortBio:[p.bio]).map(s=>s.trim());
  const fullProfile=p.fullProfile.map(s=>s.trim());
  const metaDescription=metaFromShortBio(shortBio);
  return [locale,{name:p.name.trim(),role:p.role.trim(),shortBio,fullProfile,metaDescription,...(p.cta?{cta:{courses:p.cta.courses.trim(),consultation:p.cta.consultation.trim(),contact:p.cta.contact.trim()}}:{})}];
 }))
}));
eagerGlobals.push(["V2_FACULTY_PROFILES","faculty"]);
landing=landing.replace("const V2_FACULTY_PROFILES=[];","let V2_FACULTY_PROFILES=[];");
let detail=packGlobal(await readFile(join(here,"detail.mjs"),"utf8"),"V2_DETAIL_LABELS","detailLabels","v2LoadDetailLabels",json=>json.replace(/^(\s*)(en|fa|ps):/gm,'$1"$2":'));
detail=packGlobal(detail,"V2_SEARCH_TITLES","searchTitles",null);
detail=packGlobal(detail,"V2_ADMISSIONS_FACTS","admissionsFacts",null);
detail=packGlobal(detail,"V2_SEARCH_EN_DESCRIPTIONS","searchEnDesc",null,null,true);
let generalEnglish=packJson(await readFile(join(here,"general-english.mjs"),"utf8"),/const V2_GENERAL_ENGLISH=(\{[\s\S]*?\n\});/,"ge","v2LoadGeneralEnglish");
generalEnglish=packGlobal(generalEnglish,"V2_GE_PRACTICE_UI","geUi",null,null,true);
generalEnglish=packJson(generalEnglish,/const V2_GE_STAGE_IDS=(\[.*\]);/,"geStages",null,"V2_GE_STAGE_IDS");
generalEnglish=packJson(generalEnglish,/const V2_GE_PRACTICE_QUESTIONS=(\[.*\]);/,"geQuestions",null,"V2_GE_PRACTICE_QUESTIONS");
const studyTools=packJson(await readFile(join(here,"study-tools.mjs"),"utf8"),/const V2_STUDY_DATA\s*=\s*(\{[\s\S]*?\n\});/,"study",null);
let llmsManifest=await readFile(join(here,"llms-manifest.mjs"),"utf8");
{
 const grab=(name)=>{const m=llmsManifest.match(new RegExp(" const "+name+"=(\\[[\\s\\S]*?\\n \\]);"));if(!m)throw Error("llms "+name+" shape moved");llmsManifest=llmsManifest.replace(m[0]," const "+name+"=V2_LLMS."+name+";");return JSON.parse(m[1]);};
 dataBundle.llms={summary:grab("summary"),extra:grab("extra")};
 eagerGlobals.push(["V2_LLMS","llms"]);
 llmsManifest="let V2_LLMS;\n"+llmsManifest;
}
let guideSource=await readFile(join(here,"guides.mjs"),"utf8");
for(const [n,k] of [["V2_GUIDE_REFERENCE_COPY","guideRefCopy"],["V2_RELATED_GUIDES","relatedGuides"],["V2_LEARNING_PATHS","learningPaths"],["V2_GUIDE_TOPIC","guideTopic"]]){guideSource=packGlobal(guideSource,n,k,null,json=>json.replace(/'/g,'\"').replace(/([\{\[,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g,'$1\"$2\"$3'));guideSource=guideSource.replace("let "+n+";\n","");guideSource="let "+n+";\n"+guideSource;}
dataBundle.guides=JSON.parse(await readFile(join(here,"content/guides.json"),"utf8"));
const editorialCss=await readFile(join(here,"editorial.css"),"utf8");
const practiceJs=await readFile(join(here,"mini-practice.js"),"utf8");
const studyJs=await readFile(join(here,"study-tools.js"),"utf8");
const practiceRev=createHash("sha256").update(practiceJs).digest("hex").slice(0,12);
const studyRev=createHash("sha256").update(studyJs).digest("hex").slice(0,12);
const editionRev=createHash("sha256").update(editorialCss).digest("hex").slice(0,12);
const guides="const V2_PRACTICE_REV="+JSON.stringify(practiceRev)+";\nconst V2_STUDY_REV="+JSON.stringify(studyRev)+";\nconst V2_EDITION_REV="+JSON.stringify(editionRev)+";\n"+guideSource;
const publicContent=await readFile(join(here,"public-content.mjs"),"utf8");
const academicEnglish=packJson(await readFile(join(here,"academic-english.mjs"),"utf8"),/^const V2_EAP=(\{[^\n]*\});$/m,"eap","v2LoadAcademicEnglish");
let specialPrograms=packJson(await readFile(join(here,"special-programs.mjs"),"utf8"),/^const V2_SPECIAL_COURSES=(\{[^\n]*\});$/m,"special","v2LoadSpecialCourses");
specialPrograms=packGlobal(specialPrograms,"V2_SPECIAL_UI","specialUi",null,null,true);

// Bundle editorial.css into published V2_CSS so homepages and guides require only one render-blocking stylesheet.
const minifyCss=src=>src.replace(/\/\*[\s\S]*?\*\//g,"").split("\n").map(line=>line.trim()).join("").replace(/\s*([{}:;,>~])\s*/g,"$1").replace(/;}/g,"}").replace(/(?<![\d.])0px\b/g,"0").replace(/#ffffff\b/gi,"#fff");
const editionCssMin=minifyCss(editorialCss);
const css=minifyCss(await readFile(join(here,"site.css"),"utf8"))+editionCssMin;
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
if(!same(edgeRoots,PUBLIC_ROOTS)||!same(routeIds("V2_PUBLIC_COURSES"),PUBLIC_COURSES)||!same([...routeIds("V2_PUBLIC_GUIDES"),...routeIds("V2_PUBLIC_BOOK_GUIDES")],PUBLIC_GUIDES)||!same(routeIds("V2_PUBLIC_FACULTY"),PUBLIC_FACULTY)||!same([...facultyIds],PUBLIC_FACULTY))throw Error("Public route contract differs from edge inventory");
const revisionRoutes=PUBLIC_PATHS;
const reviewedDates=reviewedRevisions(JSON.parse(await readFile(join(here,"content/seo-revisions.json"),"utf8")),revisionRoutes,buildDate);
const entry="const thEdgeHandler = {\n  async fetch(request,env,ctx){";
const matching="    const url=new URL(request.url);";
// GA4 direct gtag injected below: owner-approved 2026-12-30, production HTML only, no GTM container.
const render=[
'    const publicRedirect=publicMigrationRedirect(request,url);',
'    if(publicRedirect)return publicRedirect;',
"    // Public browser token, not an API credential. Only canonical public HTML is measured.",
"    const v2WebAnalytics=async(page)=>{",
"      if(!isProductionHost(url.hostname)||request.method!==\"GET\"||page.status!==200||!/^text\\/html\\b/i.test(page.headers.get(\"Content-Type\")||\"\"))return page;",
"      const html=await page.text();",
"      const beacon=\"<script defer src=\\\"https://static.cloudflareinsights.com/beacon.min.js\\\" data-cf-beacon='{\\\"token\\\":\\\"f63742f84d8c4d899732c8faed7f5f73\\\"}'></script>\";",
"      const ga4=\"<script async src=\\\"https://www.googletagmanager.com/gtag/js?id=G-6P10S2QEQ7\\\"></script><script>dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date);gtag('config','G-6P10S2QEQ7')</script>\";",
"      const output=/data-cf-beacon\\s*=/i.test(html)?html:html.replace(\"</head>\",beacon+ga4+\"</head>\");",
"      const headers=new Headers(page.headers);",
"      headers.delete(\"Content-Length\");",
"      return new Response(output,{status:page.status,statusText:page.statusText,headers});",
"    };",
'    if(noindex(url.hostname)&&!["GET","HEAD","OPTIONS"].includes(request.method))return new Response("Preview is read-only",{status:403,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});',
'    if(url.pathname==="/llms.txt"||url.pathname==="/llms-full.txt"){',
'      if(!isRead(request))return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});',
'      const llmsHeaders={"Content-Type":"text/plain; charset=utf-8","Cache-Control":"public, max-age=3600","Strict-Transport-Security":"max-age=31536000; includeSubDomains","Cross-Origin-Opener-Policy":"same-origin","X-Content-Type-Options":"nosniff"};',
'      if(noindex(url.hostname))llmsHeaders["X-Robots-Tag"]="noindex, nofollow, noarchive";',
'      await v2LoadData();const llmsBody=v2LlmsManifest(url.pathname==="/llms-full.txt");',
'      return new Response(request.method==="HEAD"?null:llmsBody,{status:200,headers:llmsHeaders});',
'    }',
'    if(url.pathname==="/api/content"&&isRead(request)){',
'      return v2PublicContent(request,env);',
'    }',
'    const homeLocale=url.pathname==="/"?"en":url.pathname==="/fa/"?"fa":url.pathname==="/ps/"?"ps":null;',
'    if(homeLocale){',
'      const page=await v2Home(request,env,homeLocale);',
'      if(page)return v2WebAnalytics(page);',
'    }',
'    const parts=url.pathname.split("/").filter(Boolean);',
'    const routeLocale=["fa","ps"].includes(parts[0])?parts.shift():"en";',
'    if(parts[1]==="private-online-lessons"&&!parts[2]){const t=new URL(v2Prefix(routeLocale)+"courses/online-individual-zoom/",url.origin);t.search=url.search;return Response.redirect(t,301);}',
'    if(parts[0]==="courses"&&parts.length===2&&(V2_COURSE_IDS.includes(parts[1])||parts[1]==="online-individual-zoom")){',
'      const page=await v2Detail(request,env,routeLocale,"course",parts[1]);',
'      if(page)return v2WebAnalytics(page);',
'    }',
'    if(parts[0]==="guides"&&(parts.length===1||(parts.length===2&&V2_GUIDE_SLUGS.includes(parts[1])))){',
'      const page=await v2Guides(request,env,routeLocale,parts[1]||null);',
'      if(page)return v2WebAnalytics(page);',
'    }',
'    if(["faculty","students","programs","about","contact","fees","timetable","placement-test"].includes(parts[0])&&parts.length===1){',
'      return v2WebAnalytics(await v2InstitutionHub(request,env,routeLocale,parts[0]));',
'    }',
'    if(parts[0]==="faculty"&&parts.length===2&&V2_PUBLIC_FACULTY.includes(parts[1])){',
'      const page=await v2FacultyProfile(request,env,routeLocale,parts[1]);',
'      if(page)return v2WebAnalytics(page);',
'    }',
'    if(parts[0]==="admissions"&&parts.length===1){',
'      const page=await v2Detail(request,env,routeLocale,"admissions",null);',
'      if(page)return v2WebAnalytics(page);',
'    }',
'    if(url.pathname==="/__th/v2/brand.webp"){',
'      const image=staticResponse(request,v2B85Bytes(V2_LOGO_DATA),"image/webp",V2_LOGO_REV);',
'      if(!noindex(url.hostname))image.headers.delete("X-Robots-Tag");',
'      return image;',
'    }',
'    if(url.pathname==="/__th/v2/mini-practice.js") return staticResponse(request,(await v2LoadAssets()).practiceJs,"application/javascript; charset=utf-8",V2_PRACTICE_REV);',
'    if(url.pathname==="/__th/v2/study-tools.js") return staticResponse(request,(await v2LoadAssets()).studyJs,"application/javascript; charset=utf-8",V2_STUDY_REV);',
'    if(url.pathname==="/__th/v2/editorial.css") return staticResponse(request,(await v2LoadAssets()).css.slice(-V2_EDITION_CSS_LENGTH),"text/css; charset=utf-8",V2_EDITION_REV);',
'    if(url.pathname==="/__th/v2/site.css") return staticResponse(request,(await v2LoadAssets()).css,"text/css; charset=utf-8",V2_REV);',
'    if(url.pathname==="/__th/v2/site.js") return staticResponse(request,(await v2LoadAssets()).siteJs,"application/javascript; charset=utf-8",V2_REV);',
'    if(url.pathname===JS_PATH) return staticResponse(request,CLIENT_JS,"application/javascript; charset=utf-8",V2_ENG_REV);',
'    if(["/tools","/tools/","/fa/tools","/fa/tools/","/ps/tools","/ps/tools/"].includes(url.pathname)&&!isRead(request))',
'      return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});',
].join("\n")+"\n";
if(!main.includes(entry)||!main.includes(matching))throw Error("Original Worker changed: abort unsafe build");
const dataSorted=Object.fromEntries(Object.entries(dataBundle).sort((x,y)=>JSON.stringify(y[1]).length-JSON.stringify(x[1]).length));
const dataGz=[gzipB64(dataBundle),gzipB64(dataSorted)].sort((x,y)=>x.length-y.length)[0];
const assetsGz=gzipB64({css,siteJs:js,studyJs,practiceJs});
const unpackHelper=makeUnpackHelper();
main=main.replace(entry,()=>unpackHelper+landing+"\n"+studyTools+"\n"+llmsManifest+"\n"+generalEnglish+"\n"+academicEnglish+"\n"+specialPrograms+"\n"+detail+"\n"+guides+"\n"+publicContent+"\nconst V2_REV="+JSON.stringify(assetRevision)+";\nconst V2_ENG_REV="+JSON.stringify(engagementRev)+";\nconst V2_REVIEWED_DATES="+JSON.stringify(reviewedDates)+";\nconst V2_EDITION_CSS_LENGTH="+JSON.stringify(editionCssLength)+";\nconst V2_DATA_GZ="+JSON.stringify(dataGz)+";\nconst V2_ASSETS_GZ="+JSON.stringify(assetsGz)+";\n"+entry);
const at=main.lastIndexOf(matching);
if(at<0)throw Error("fetch entry missing");
main=main.slice(0,at+matching.length)+"\n"+render+main.slice(at+matching.length);
if(!main.includes("function v2GeneralEnglish")||!main.includes("function v2AcademicEnglishPage")||!main.includes("function v2SpecialProgramPage")||!main.includes("async function v2Home")||!main.includes("function v2NotFound")||!main.includes("const homeLocale=")||!main.includes("function v2Guides")||!main.includes("async function v2FacultyProfile")||!main.includes("function v2PublicContent")||!main.includes("function v2PublicSitemap")||!main.includes("function v2LlmsManifest")||!main.includes("async function v2ServeLegacyTools")||!main.includes("env.LEGACY_CMS.fetch")||!main.includes("Never proxy to the retired Pages origin"))throw Error("Build missing new routes");
// Every marker assertion above has passed. Strip full-line comments, leading
// indentation, and excess blank lines from the compiled worker to keep the
// hard <400 KB edge budget available for reviewed content. Injected sources
// contain no multi-line templates or continued strings with meaningful leading
// whitespace or "//" prefixes; `node --check`, tests, and route diffs verify.
main=main.replace(/^\/\*[\s\S]*?\*\/\n?/gm,"").replace(/^[ \t]*\/\/.*$/gm,"").replace(/^[ \t]+/gm,"").replace(/\n{2,}/g,"\n");
await mkdir(join(here,"dist"),{recursive:true});
await writeFile(join(here,"dist/_worker.js"),main);
console.log(JSON.stringify({output:"dist/_worker.js",bytes:Buffer.byteLength(main),assetRevision,buildDate,cssBytes:Buffer.byteLength(css),clientBytes:Buffer.byteLength(js),retiredOriginProxy:false}));
