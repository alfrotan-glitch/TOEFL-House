import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { waitForPreview, waitForPreviewRoutes, waitForProductionRoutes } from "./pages-preview-readiness.mjs";
import {PUBLIC_COUNT} from "./public-route-contract.mjs";
import { notifyChangedUrls } from "./indexnow-notify.mjs";

const here=path.dirname(fileURLToPath(import.meta.url));
const dist=path.join(here,"dist"), bundle=path.join(dist,"pages-direct-upload");
const token=(process.env.CLOUDFLARE_API_TOKEN||"").trim(), account=(process.env.CLOUDFLARE_ACCOUNT_ID||"").trim();
const sha=process.env.GITHUB_SHA||"";
const origin="https://toeflhouse.com", project="toeflhouse";
assert.equal(process.env.GITHUB_REF,"refs/heads/main","Only main may publish");
assert.ok(["push","workflow_dispatch"].includes(process.env.GITHUB_EVENT_NAME),"Invalid release event");
assert.match(sha,/^[a-f0-9]{40}$/);
assert.ok(token&&/^[a-f0-9]{32}$/.test(account),"Production environment credentials are missing or malformed");
const apiBase="https://api.cloudflare.com/client/v4/accounts/"+account+"/pages/projects/"+project;
const cleanEnv={...process.env}; delete cleanEnv.CLOUDFLARE_API_TOKEN;delete cleanEnv.CLOUDFLARE_ACCOUNT_ID;
const report=JSON.parse(await readFile(path.join(dist,"pages-direct-upload-report.json"),"utf8"));
assert.equal(report.commitSha,sha,"Artifact source SHA differs from workflow");
assert.equal(report.deployed,false,"Staging job must never deploy");
assert.equal(report.totalStaticAssetsStaged,29); // 27 + links.html + _redirects (links stack)
assert.equal(report.stagedAssets.length,29);
for(const p of ["/links.html","/_redirects"])assert.ok(report.stagedAssets.some(a=>a.path===p),"Missing links asset: "+p);
for(const p of ["/assets/aistudio/campus-640_c222a08a.webp","/assets/aistudio/campus-960_85648e8f.webp","/assets/campus/intensive-announcement-540.webp","/assets/campus/intensive-announcement-1080.webp"])assert.ok(report.stagedAssets.some(a=>a.path===p&&a.bytes>4096),"Missing responsive campus asset: "+p);
const facultyAssets=report.stagedAssets.filter(a=>a.path.startsWith("/assets/faculty/")&&a.bytes>1024);
assert.equal(facultyAssets.length,4,"Missing approved faculty portrait assets in release bundle");
function digest(bytes){return createHash("sha256").update(bytes).digest("hex")}
const expected=new Map([["_worker.js",report.workerSha256]]);
for(const asset of report.stagedAssets){
 assert.match(asset.path,/^\/[a-zA-Z0-9/_\-.]+$/);
 assert.ok(!asset.path.includes(".."));
 const name=asset.path.slice(1);assert.ok(!expected.has(name),"Duplicate staged asset");
 expected.set(name,asset.sha256);
}
async function inventory(dir,prefix=""){
 const files=[];
 for(const item of await readdir(dir,{withFileTypes:true})){
  assert.ok(!item.isSymbolicLink(),"Symlink in release bundle");
  const name=prefix+item.name;
  if(item.isDirectory())files.push(...await inventory(path.join(dir,item.name),name+"/"));
  else{assert.ok(item.isFile());files.push(name)}
 }
 return files;
}
async function verifyBundle(){
 assert.deepEqual((await inventory(bundle)).sort(),[...expected.keys()].sort(),"Unexpected deployment files");
 for(const [name,hash] of expected){assert.match(hash,/^[a-f0-9]{64}$/);assert.equal(digest(await readFile(path.join(bundle,name))),hash,"Artifact integrity: "+name)}
}
function currentMain(){
 const output=execFileSync("git",["ls-remote","origin","refs/heads/main"],{encoding:"utf8",env:cleanEnv,timeout:30000});
 assert.equal(output.trim().split(/\s+/)[0],sha,"A newer main exists; refuse stale release");
}
async function api(suffix="",method="GET"){
 const r=await fetch(apiBase+suffix,{method,headers:{Authorization:"Bearer "+token},signal:AbortSignal.timeout(30000)});
 const j=await r.json();assert.ok(r.ok&&j.success,"Cloudflare Pages API failed: HTTP "+r.status);return j.result;
}
function metadata(d){return d?.deployment_trigger?.metadata||{}}
function verifyProject(p){
 assert.equal(p.name,project);
 assert.equal(p.production_branch,"main");
 assert.ok(p.domains.includes("toeflhouse.com"));
 const prod=p.deployment_configs.production, preview=p.deployment_configs.preview;
 assert.ok(prod.d1_databases?.CMS_DB?.id&&preview.d1_databases?.CMS_DB?.id);
 assert.notEqual(prod.d1_databases.CMS_DB.id,preview.d1_databases.CMS_DB.id,"Preview must use isolated database");
 assert.equal(prod.services?.LEGACY_CMS?.service,"toeflhouse-cms-production");
 assert.equal(preview.services?.LEGACY_CMS?.service,"toeflhouse-cms-preview-full");
 for(const config of [prod,preview])assert.equal(config.services?.CAMPUS_ASSETS?.service,"toeflhouse-campus-assets");
 assert.ok(p.build_config?.web_analytics_tag&&p.build_config?.web_analytics_token,"Analytics configuration missing");
}
function stableConfig(p){return JSON.stringify({deployment_configs:p.deployment_configs,build_config:p.build_config,domains:p.domains})}
async function deploy(branch){
 await verifyBundle();
 const output=execFileSync("/tmp/toefl-release/node_modules/.bin/wrangler",["pages","deploy",bundle,"--project-name="+project,"--branch="+branch,"--commit-hash="+sha,"--commit-dirty=false"],{encoding:"utf8",env:{...process.env,CI:"true"},timeout:240000});
 const url=[...output.matchAll(/https:\/\/[a-z0-9-]+\.toeflhouse\.pages\.dev/gi)].map(x=>x[0])[0];
 assert.ok(url,"Wrangler did not return immutable deployment URL");
 const list=await api("/deployments?per_page=20");
 const d=list.find(x=>x.url?.replace(/\/$/,"")===url&&metadata(x).commit_hash===sha&&metadata(x).branch===branch);
 assert.ok(d?.id&&d.latest_stage?.status==="success","Exact deployment not confirmed");
 return d;
}
async function qa(base,production){
 const env={...cleanEnv,TOEFL_QA_BASE:base,TOEFL_QA_CANONICAL:origin,TOEFL_QA_REQUIRE_PRACTICAL_GUIDES:"1",TOEFL_QA_REQUIRE_HUBS:"1",TOEFL_QA_EXPECT_INSTITUTION:"1",TOEFL_QA_EXPECTED_SITEMAP_COUNT:String(PUBLIC_COUNT)};
 for(const file of ["production-full-acceptance.mjs","final-production-navigation.mjs","general-english-live-acceptance.mjs"]){
  execFileSync(process.execPath,[path.join(here,file)],{env,stdio:"inherit",timeout:240000});
 }
 const sitemap=await fetch(base+"/sitemap.xml",{signal:AbortSignal.timeout(20000)});
 assert.equal(sitemap.status,200);
 const urls=[...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
 assert.equal(urls.length,PUBLIC_COUNT);assert.equal(new Set(urls).size,PUBLIC_COUNT);
 for(const u of urls){
  const loc=new URL(u), suffix=loc.pathname.replace(/^\/(fa|ps)\//,"/");
  const response=await fetch(base+loc.pathname,{redirect:"manual",signal:AbortSignal.timeout(20000)});
  assert.equal(response.status,200,loc.pathname);
  const html=await response.text();
  for(const [lang,prefix] of [["en",""],["fa-AF","/fa"],["ps-AF","/ps"],["x-default",""]]){
   assert.ok(html.includes('hreflang="'+lang+'" href="'+origin+prefix+suffix+'"'),"Missing alternate "+lang+" "+loc.pathname);
  }
  const beacons=(html.match(/data-cf-beacon\s*=/gi)||[]).length;
  assert.equal(beacons,production?1:0,"Unexpected analytics count "+loc.pathname);
  if(production)assert.match(response.headers.get("content-security-policy")||"",/static\.cloudflareinsights\.com/);
 }
 for(const asset of facultyAssets){
  const r=await fetch(base+asset.path,{redirect:"manual",signal:AbortSignal.timeout(20000)});
  assert.equal(r.status,200,"Faculty asset failed: "+asset.path);
  const ct=r.headers.get("content-type")||"";
  assert.match(ct,/\.webp$/i.test(asset.path)?/^image\/webp\b/i:/^image\/jpeg\b/i,"Unexpected MIME for "+asset.path+": "+ct);
 }
 for(const route of ["/admissions/","/fa/admissions/","/ps/admissions/"]){
  const r=await fetch(base+route+"?format=campus&when=flexible",{redirect:"manual",signal:AbortSignal.timeout(20000)});
  if(production){assert.equal(r.status,301);assert.equal(r.headers.get("location"),origin+route)}
  else assert.equal(r.status,200);
  const choice=await fetch(base+route+"?program=general-english&format=online&utm_source=facebook",{redirect:"manual",signal:AbortSignal.timeout(20000)});
  assert.equal(choice.status,200);
 }
}
await verifyBundle();currentMain();
const revision=(await readFile(path.join(bundle,"_worker.js"),"utf8")).match(/const V2_REV="([a-f0-9]{12})";/)?.[1];
assert.match(revision||"",/^[a-f0-9]{12}$/,"Missing immutable asset revision");
const before=await api();verifyProject(before);
const previous=before.canonical_deployment;assert.ok(previous?.id,"No rollback deployment");
if(metadata(previous).commit_hash===sha){
 await waitForProductionRoutes(origin,revision);
 await qa(origin,true);
 console.log("Exact main is already live and verified; no duplicate deployment");
 process.exit(0);
}
const previewBranch="preview-qual-"+sha.slice(0,8)+"-"+process.env.GITHUB_RUN_ID+"-"+process.env.GITHUB_RUN_ATTEMPT;
const preview=await deploy(previewBranch);
const previewOrigin=preview.url.replace(/\/$/,"");
console.log("Checking immutable preview readiness: "+preview.id+" / "+previewOrigin);
await waitForPreview(previewOrigin);
await waitForPreviewRoutes(previewOrigin);
await qa(previewOrigin,false);
currentMain();
const prior=await api();verifyProject(prior);
assert.equal(prior.canonical_deployment?.id,previous.id,"Production changed during preview; refuse competing publish");
assert.equal(stableConfig(prior),stableConfig(before),"Pages configuration changed during preview");
const published=await deploy("main");
const live=await api();
assert.equal(live.canonical_deployment?.id,published.id,"Canonical deployment mismatch");
assert.equal(metadata(live.canonical_deployment).commit_hash,sha,"Live SHA mismatch");
try{
 assert.equal(stableConfig(live),stableConfig(before),"Unexpected Pages configuration change");
 await waitForProductionRoutes(origin,revision);
 await qa(origin,true);
}catch(error){
 const now=await api();
 if(now.canonical_deployment?.id===published.id){
  await api("/deployments/"+previous.id+"/rollback","POST");
  const restored=await api();
  assert.equal(restored.canonical_deployment?.id,previous.id,"Rollback not confirmed");
  console.error("Production acceptance failed; preceding deployment restored.");
 }
 throw error;
}
const final=await api();
assert.equal(final.canonical_deployment?.id,published.id);
assert.equal(metadata(final.canonical_deployment).commit_hash,sha);
await writeFile(path.join(dist,"production-release-result.json"),JSON.stringify({sha,previewId:preview.id,productionId:published.id,previousId:previous.id,verifiedRoutes:PUBLIC_COUNT},null,2)+"\n");
console.log("Production release verified: "+sha+" / "+published.id);
// IndexNow: notify Bing/Yandex of the canonical URLs whose content changed
// in this release, after the production deploy is verified. Set
// TOEFL_INDEXNOW_URLS to a comma-separated list of exact live sitemap
// entries (e.g. https://toeflhouse.com/,https://toeflhouse.com/fa/,https://toeflhouse.com/ps/).
// Unset => SKIP (no notification). A notification failure never fails or
// rolls back the release; it is logged for the release notes.
const indexNowUrls=(process.env.TOEFL_INDEXNOW_URLS||"").split(",").map(s=>s.trim()).filter(Boolean);
try{
 const indexNowResult=await notifyChangedUrls(indexNowUrls);
 console.log("IndexNow: "+JSON.stringify(indexNowResult));
}catch(error){
 console.error("IndexNow notification failed (release already verified): "+(error?.message||error));
}
