import assert from "node:assert/strict";
import {PUBLIC_COUNT,PUBLIC_FACULTY} from "../site-v2/public-route-contract.mjs";
/**
 * Read-only proof that the canonical site no longer depends on the deleted
 * Pages origin. The CMS service is a first-party Worker bound to the existing
 * production D1 database; private routes remain authenticated.
 */
const base=(process.env.TOEFL_QA_BASE||"https://toeflhouse.com").replace(/\/$/,"");
const production=["https://toeflhouse.pages.dev","https://toeflhouse.com"].includes(base);
const expectedOrigin=process.env.TOEFL_QA_CANONICAL||(base==="https://toeflhouse.com"?base:"https://toeflhouse.pages.dev");
assert.ok(["https://toeflhouse.com","https://toeflhouse.pages.dev"].includes(expectedOrigin),"Unexpected canonical origin fixture");
const results=[],errors=[];
async function read(path){
 const response=await fetch(base+path,{method:"GET",redirect:"manual",signal:AbortSignal.timeout(20000)});
 const body=await response.text();
 results.push({path,status:response.status,bytes:Buffer.byteLength(body),type:(response.headers.get("content-type")||"").split(";")[0],location:response.headers.get("location")||null});
 return {response,body};
}
const home=await read("/");
if(home.response.status!==200||!home.body.includes("TOEFL House"))errors.push("Canonical homepage unavailable");
if(home.body.includes("the-toefl-house.pages.dev"))errors.push("Retired Pages origin leaked into homepage");
if(/href=["'][^"']*\/(?:fa\/|ps\/)?tools\/?["']/i.test(home.body))errors.push("Public homepage links to the disabled tools route");
const [fa,ps,admin,pub,privateApi,campus,poster,tools,missing,robots,sitemap]=await Promise.all([
 read("/fa/"),read("/ps/"),read("/admin/"),read("/api/content"),read("/api/admin/revisions"),
 read("/assets/aistudio/FB_IMG_1793645643808_dad823ce.jpg"),read("/assets/aistudio/teacher-training-poster.webp"),
 read("/fa/tools/"),read("/retired-origin-check/"),read("/robots.txt"),read("/sitemap.xml")
]);
if(fa.response.status!==200||ps.response.status!==200)errors.push("A localized homepage is unavailable");
if(admin.response.status!==200||!admin.response.headers.get("x-robots-tag")?.includes("noindex"))errors.push("Authenticated CMS sign-in page unavailable or indexable");
if(!admin.response.headers.get("content-security-policy")?.includes("frame-ancestors"))errors.push("CMS sign-in page lacks frame protection");
if(pub.response.status!==200||!pub.body.includes('"cmsStatus":"connected"'))errors.push("Production public CMS disconnected");
if(![401,403].includes(privateApi.response.status)||privateApi.body.includes('"revisions":['))errors.push("Anonymous access to protected revisions is not blocked");
if(campus.response.status!==200||!(campus.response.headers.get("content-type")||"").includes("image/jpeg"))errors.push("Embedded campus photo unavailable");
if(poster.response.status!==200||!(poster.response.headers.get("content-type")||"").includes("image/webp"))errors.push("Embedded teacher-training poster unavailable");
if(tools.response.status!==503||!tools.response.headers.get("x-robots-tag")?.includes("noindex")||!tools.body.includes("temporarily unavailable"))errors.push("Disabled tools endpoint is not safely isolated");
if(missing.response.status!==404||missing.response.headers.get("location"))errors.push("Unknown route is still redirected/proxied");
if(robots.response.status!==200)errors.push("robots.txt unavailable");
else if(production){if(!robots.body.includes("Disallow: /admin/")||/^Disallow: \/$/m.test(robots.body))errors.push("Production robots policy incorrect");}
else if(!/^Disallow: \/$/m.test(robots.body))errors.push("Preview robots policy incorrect");
// The frozen recovery preview predates the four textbook guides. Current
// production and new previews must include every localized guide exactly once.
const frozenRecovery=new Set(["recovery-final-preview-20261.toeflhouse.pages.dev","restore-public-site-20261122.toeflhouse.pages.dev"]).has(new URL(base).hostname);
const expected=["/","/fa/","/ps/","/admissions/","/fa/admissions/","/ps/admissions/"];
const courses=["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training","online-individual-zoom"];
const guideBaseline=["english-courses-kabul","toefl-ibt-2026","speaking-practice"];
const textbooks=["got-it-series","active-skills-for-reading","longman-academic-writing","contemporary-topics"];
const expanded=["english-for-beginners","learn-english-online","daily-english-study-plan","english-grammar-practice","english-vocabulary-practice","english-pronunciation-practice","academic-reading-writing","english-listening-practice","english-job-interview","everyday-english-conversation"];
const expectedCount=Number(process.env.TOEFL_QA_EXPECTED_SITEMAP_COUNT||(frozenRecovery?39:PUBLIC_COUNT));
assert.ok([39,51,81,87,93,PUBLIC_COUNT].includes(expectedCount),"Unsupported historical sitemap fixture");
const guides=[...guideBaseline,...(expectedCount>=51?textbooks:[]),...(expectedCount>=81?expanded:[])];
for(const prefix of ["","fa/","ps/"]){
 for(const id of courses)expected.push("/"+prefix+"courses/"+id+"/");
 if(expectedCount>=87)expected.push("/"+prefix+"faculty/","/"+prefix+"students/");
 if(expectedCount>=93)expected.push("/"+prefix+"programs/","/"+prefix+"about/");
 if(expectedCount===PUBLIC_COUNT)for(const id of PUBLIC_FACULTY)expected.push("/"+prefix+"faculty/"+id+"/");
 expected.push("/"+prefix+"guides/");
 for(const id of guides)expected.push("/"+prefix+"guides/"+id+"/");
}
const actual=[...sitemap.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const expectedUrls=expected.map(path=>expectedOrigin+path);
if(sitemap.response.status!==200||actual.length!==expectedUrls.length||new Set(actual).size!==actual.length||expectedUrls.some(url=>!actual.includes(url)))errors.push("Canonical sitemap route set differs from the expected release: "+actual.length+" vs "+expectedUrls.length);

console.log(JSON.stringify({base,mode:production?"production":"preview",tested:results.length,errors,results},null,2));
assert.deepEqual(errors,[],"Standalone canonical routing or CMS security check failed");
