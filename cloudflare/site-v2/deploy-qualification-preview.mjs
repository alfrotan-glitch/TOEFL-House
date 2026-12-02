// Preview qualification only. Never deploy to main or mutate project settings.
import assert from 'node:assert/strict';
import {readFile,cp,mkdtemp,rm} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const [packageDir,cli,revision,...extra]=process.argv.slice(2);
assert.ok(packageDir&&cli&&/^[0-9a-f]{40}$/.test(revision)&&!extra.length,'Invalid preview inputs');
const token=process.env.CLOUDFLARE_API_TOKEN,account=process.env.CLOUDFLARE_ACCOUNT_ID;
assert.ok(token&&account,'Cloudflare preview CI credentials are not configured; no deployment attempted');
assert.match(account,/^[0-9a-f]{32}$/);
const project='toeflhouse',branch='qualification-'+revision.slice(0,12);
const base='https://api.cloudflare.com/client/v4/accounts/'+account;
async function api(path){
 const res=await fetch(base+path,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(20000),redirect:'error'});
 assert.ok(res.ok,'Cloudflare read preflight failed (HTTP '+res.status+')');
 const result=await res.json();assert.equal(result.success,true,'Cloudflare preflight failed');return result.result;
}
const projectPath='/pages/projects/'+project;
const initial=await api(projectPath);
assert.equal(initial.name,project);assert.equal(initial.production_branch,'main');assert.ok(initial.domains.includes('toeflhouse.com'));
assert.equal(initial.source??null,null,'Expected existing Direct Upload project');
assert.notEqual(branch,initial.production_branch);
const preview=initial.deployment_configs.preview,production=initial.deployment_configs.production;
assert.deepEqual(Object.keys(preview.d1_databases||{}).sort(),['CMS_DB','PUBLIC_CONTENT_DB']);
assert.deepEqual(Object.keys(preview.services||{}),['LEGACY_CMS']);
assert.equal(preview.services.LEGACY_CMS.service,'toeflhouse-cms-preview-full');
assert.notEqual(preview.services.LEGACY_CMS.service,production.services?.LEGACY_CMS?.service);
const dbs=await api('/d1/database?per_page=100');
const fixture=dbs.find(x=>x.name==='toeflhouse-pages-qa-public-fixture');
const staging=dbs.find(x=>x.name==='toefl_house_cms_staging');
assert.ok(fixture&&staging&&fixture.uuid!==staging.uuid,'Missing separated preview resources');
for(const value of Object.values(preview.d1_databases))assert.equal(value.id,fixture.uuid);
for(const value of Object.values(production.d1_databases||{}))assert.ok(value.id!==fixture.uuid&&value.id!==staging.uuid);
for(const key of ['kv_namespaces','r2_buckets','durable_object_namespaces','hyperdrive_bindings','queue_producers','analytics_engine_datasets','browsers','ai_bindings','mtls_certificates','vectorize_bindings'])assert.equal(Object.keys(preview[key]||{}).length,0,'Unexpected preview binding');
assert.ok(Object.values(preview.env_vars||{}).every(x=>x.type==='plain_text'),'Unexpected preview secret');
const service=await api('/workers/scripts/toeflhouse-cms-preview-full/settings');
const bindings=service.bindings||[];
assert.deepEqual(bindings.map(x=>x.name).sort(),['CMS_DB','SITE_ORIGIN']);
assert.ok(bindings.some(x=>x.type==='d1'&&x.name==='CMS_DB'&&x.id===staging.uuid));
assert.ok(bindings.some(x=>x.type==='plain_text'&&x.name==='SITE_ORIGIN'));
const packageRoot=resolve(packageDir),report=JSON.parse(await readFile(join(packageRoot,'QUALIFICATION.json'),'utf8'));
assert.equal(report.release_qualified,false);assert.equal(report.inventory.sourceRevision,revision);
const temp=await mkdtemp(join(tmpdir(),'toefl-cloudflare-preview-'));
try{
 const stage=join(temp,'site');
 await cp(join(packageRoot,'payload/public'),stage,{recursive:true});
 await cp(join(packageRoot,'payload/compiled/_worker.js'),join(stage,'_worker.js'));
 // Recheck every input after copying, before invoking the upload client.
 for(const row of report.inventory.files){
  const target=row.path==='compiled/_worker.js'?'_worker.js':row.path.slice('public/'.length);
  const data=await readFile(join(stage,target));assert.equal(data.length,row.bytes);assert.equal(createHash('sha256').update(data).digest('hex'),row.sha256);
 }
 const run=spawnSync(process.execPath,[resolve(cli),'pages','deploy',stage,'--project-name='+project,'--branch='+branch,'--commit-hash='+revision,'--commit-dirty=false'],{cwd:temp,env:{PATH:process.env.PATH,HOME:temp,CI:'true',CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:account,WRANGLER_SEND_METRICS:'false'},encoding:'utf8',timeout:240000,maxBuffer:1000000});
 assert.equal(run.status,0,'Preview upload client failed; inspect account permissions and installed client');
 const after=await api(projectPath);
 assert.equal(after.canonical_deployment?.id,initial.canonical_deployment?.id,'Production deployment changed during qualification');
 assert.deepEqual(after.deployment_configs,initial.deployment_configs,'Project configuration changed during qualification');
 const deployments=await api(projectPath+'/deployments?per_page=30');
 const matched=deployments.find(x=>x.environment==='preview'&&x.deployment_trigger?.metadata?.branch===branch&&x.deployment_trigger?.metadata?.commit_hash===revision&&x.latest_stage?.status==='success');
 assert.ok(matched,'Could not verify successful preview for exact revision');
 const origin=new URL(matched.url);assert.equal(origin.protocol,'https:');assert.match(origin.hostname,/^[a-z0-9-]+\.toeflhouse\.pages\.dev$/);
 const get=path=>fetch(origin.origin+path,{signal:AbortSignal.timeout(20000),redirect:'manual',headers:{'Accept-Encoding':'identity'}});
 const sitemap=await get('/sitemap.xml');assert.equal(sitemap.status,200);assert.match(sitemap.headers.get('x-robots-tag')||'',/noindex/);
 const routes=[...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>new URL(x[1]).pathname);
 assert.equal(new Set(routes).size,81);
 for(const route of routes){const r=await get(route);assert.equal(r.status,200,route);assert.match(r.headers.get('x-robots-tag')||'',/noindex/);await r.body?.cancel();}
 for(const row of report.inventory.files.filter(x=>x.path.startsWith('public/assets/'))){
  const r=await get('/'+row.path.slice('public/'.length));assert.equal(r.status,200,row.path);
  const data=Buffer.from(await r.arrayBuffer());assert.equal(data.length,row.bytes);assert.equal(createHash('sha256').update(data).digest('hex'),row.sha256,row.path);
 }
 console.log(JSON.stringify({kind:'cloudflare-development-preview',deployment:matched.id,url:origin.origin,revision,routes:81,assets:20,productionUnchanged:true,release_qualified:false}));
}finally{await rm(temp,{recursive:true,force:true});}
