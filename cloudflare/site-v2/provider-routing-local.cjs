// Local Wrangler Pages emulator with synthetic files. This cannot establish
// routing, asset identity or configuration in any deployed Cloudflare project.
const assert=require('node:assert/strict');
const {mkdtemp,mkdir,readFile,writeFile,copyFile,rm}=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const {spawn}=require('node:child_process');
const net=require('node:net');
const dns=require('node:dns');

(async()=>{
 const bin=process.env.WRANGLER_BIN;
 if(!bin)throw Error('Set WRANGLER_BIN to the pinned Wrangler 4.59.2 executable');
 const root=await mkdtemp(join(tmpdir(),'toefl-pages-local-'));
 let child, candidate;
 try{
  const assets=join(root,'assets');await mkdir(join(assets,'fa'),{recursive:true});await mkdir(join(assets,'ps'));
  for(const [path,label] of [['index.html','root'],['fa/index.html','fa'],['ps/index.html','ps']]){
   await writeFile(join(assets,path),`<!doctype html><html><head><title>synthetic ${label}</title></head><body>synthetic ${label}</body></html>`);
  }
  const edge=await readFile(join(__dirname,'../pages-edge/worker.mjs'),'utf8');
  const start=edge.indexOf('async function v2ServeLegacyTools('),end=edge.indexOf('\nconst CANONICAL_ORIGIN=',start);
  if(start<0||end<0)throw Error('Legacy handler extraction failed');
  const handler=edge.slice(start,end);
  const canonicalFixture=handler.replace('function v2ServeLegacyTools(', 'function v2ServeCanonicalFixture(').replace('"/fa/index.html"','"/fa/"').replace('"/ps/index.html"','"/ps/"').replace('"/index.html"','"/"');
  if(canonicalFixture===handler||canonicalFixture.includes('/index.html'))throw Error('Synthetic canonical variant was not constructed');
  const fixture=`const CSS_PATH='/fixture.css',JS_PATH='/fixture.js',TOOLS_BRAND_PATH='/fixture-brand.js';\n${handler}\n${canonicalFixture}\nexport default {async fetch(request,env){
   const url=new URL(request.url);
   if(url.pathname==='/__probe'){
    const path=url.searchParams.get('path');
    if(!['/index.html','/','/fa/index.html','/fa/','/ps/index.html','/ps/'].includes(path))return new Response('invalid',{status:400});
    const r=await env.ASSETS.fetch(new Request(new URL(path,url.origin),{redirect:'manual'}));
    return Response.json({status:r.status,location:r.headers.get('location'),body:await r.text()});
   }
   if(url.pathname==='/__canonical_fixture'){
    const locale=url.searchParams.get('locale');if(!['en','fa','ps'].includes(locale))return new Response('invalid',{status:400});
    const path=locale==='en'?'/tools/':'/'+locale+'/tools/';
    return v2ServeCanonicalFixture(new Request(new URL(path,url.origin),request),env);
   }
   if(/^\\/(?:fa\\/|ps\\/)?tools\\/?$/.test(url.pathname))return v2ServeLegacyTools(request,env);
   return new Response('not found',{status:404});
  }};`;
  await writeFile(join(assets,'_worker.js'),fixture);
  const port=await new Promise((resolve,reject)=>{const s=net.createServer();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const port=s.address().port;s.close(()=>resolve(port));});});
  // Deliberately omit ambient Cloudflare credentials and bindings; NODE_ENV=test
  // prevents Miniflare fetching a Request.cf sample over the network.
  child=spawn(bin,['pages','dev',assets,'--ip','127.0.0.1','--port',String(port),'--compatibility-date','2026-01-14','--show-interactive-dev-session=false'],{
   cwd:root,detached:true,env:{PATH:process.env.PATH,HOME:root,CI:'1',NODE_ENV:'test',WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']
  });
  let output='';
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Wrangler startup timed out: '+output)),30000);
   const collect=chunk=>{output+=chunk; if(output.includes('Ready on http://')){clearTimeout(timer);resolve();}};
   child.stdout.on('data',collect);child.stderr.on('data',collect);
   child.once('error',error=>{clearTimeout(timer);reject(error);});
   child.once('exit',code=>{clearTimeout(timer);reject(Error('Wrangler exited '+code+': '+output));});
  });
  const origin=`http://127.0.0.1:${port}`;
  for(const [prefix,label] of [['','root'],['/fa','fa'],['/ps','ps']]){
   const raw=await (await fetch(origin+'/__probe?path='+encodeURIComponent(prefix+'/index.html'))).json();
   assert.equal(raw.status,308);assert.equal(raw.location,prefix+'/');
   const canonical=await (await fetch(origin+'/__probe?path='+encodeURIComponent(prefix+'/'))).json();
   assert.equal(canonical.status,200);assert.match(canonical.body,new RegExp('synthetic '+label));
   const locale=label==='root'?'en':label;
   const patched=await fetch(origin+'/__canonical_fixture?locale='+locale);
   assert.equal(patched.status,200);const html=await patched.text();
   assert.match(html,new RegExp('synthetic '+label));
   assert.match(html,/fixture\.css/);assert.match(html,/fixture-brand\.js/);

   for(const method of ['GET','HEAD']){
    const response=await fetch(origin+prefix+'/tools/',{method,redirect:'manual'});
    assert.equal(response.status,503,`${method} ${prefix}/tools/`);
   }
  }
  // Exercise the exact compiled Worker together with generated, synthetic
  // migration shells under a local Pages emulator and an explicit preview flag.
  const {buildMigrationShells}=await import(pathToFileURL(join(__dirname,'build-migration-shells.mjs')));
  const candidateAssets=join(root,'candidate-assets');await buildMigrationShells(candidateAssets);
  await copyFile(join(__dirname,'dist/_worker.js'),join(candidateAssets,'_worker.js'));
  const candidatePort=await new Promise((resolve,reject)=>{const s=net.createServer();s.on('error',reject);s.listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));});});
  candidate=spawn(bin,['pages','dev',candidateAssets,'--ip','127.0.0.1','--port',String(candidatePort),'--compatibility-date','2026-01-14','--show-interactive-dev-session=false','--binding','TOOLS_PLANNER_PREVIEW=1'],{
   cwd:root,detached:true,env:{PATH:process.env.PATH,HOME:root,CI:'1',NODE_ENV:'test',WRANGLER_SEND_METRICS:'false'},stdio:['ignore','pipe','pipe']
  });
  let candidateOutput='';
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Candidate emulator timed out: '+candidateOutput)),30000);
   const collect=chunk=>{candidateOutput+=chunk;if(candidateOutput.includes('Ready on http://')){clearTimeout(timer);resolve();}};
   candidate.stdout.on('data',collect);candidate.stderr.on('data',collect);
   candidate.once('error',error=>{clearTimeout(timer);reject(error);});
   candidate.once('exit',code=>{clearTimeout(timer);reject(Error('Candidate emulator exited '+code+': '+candidateOutput));});
  });
  // Force the two fixture hostnames to loopback; never resolve real domains.
  const originalLookup=dns.lookup;
  dns.lookup=function(host,options,callback){
   if(typeof options==='function'){callback=options;options={};}
   if(!['candidate.toeflhouse.pages.dev','toeflhouse.pages.dev'].includes(host))return process.nextTick(()=>callback(Error('unexpected DNS lookup')));
   return process.nextTick(()=>options?.all?callback(null,[{address:'127.0.0.1',family:4}]):callback(null,'127.0.0.1',4));
  };
  const base=`http://candidate.toeflhouse.pages.dev:${candidatePort}`;
  for(const [prefix,lang] of [['','en'],['/fa','fa-AF'],['/ps','ps-AF']]){
   for(const method of ['GET','HEAD']){
    const index=await fetch(base+prefix+'/index.html?test=1',{method,redirect:'manual'});
    assert.equal(index.status,308);assert.equal(index.headers.get('location'),prefix+'/?test=1');
    const tool=await fetch(base+prefix+'/tools/',{method,redirect:'manual'});
    assert.equal(tool.status,200);assert.equal(tool.headers.get('content-language'),lang);
    assert.match(tool.headers.get('x-robots-tag'),/noindex/);
    if(method==='GET'){const html=await tool.text();assert.match(html,/data-score-planner/);assert.match(html,/data-advisor/);}
    else assert.equal(await tool.text(),'');
   }
  }
  const script=await fetch(base+'/__th/v2/score-planner.js');assert.equal(script.status,200);
  const official=await fetch(`http://toeflhouse.pages.dev:${candidatePort}/tools/`);assert.equal(official.status,503,'prototype stays off on the official host');
  dns.lookup=originalLookup;
  console.log('Wrangler 4.59.2 local synthetic Pages: index paths return 308; canonical paths return 200; legacy fallback returns 503; synthetic canonical-path variant works. The exact Worker and generated shells pass local preview/HTML route checks. This is not production proof.');
 }finally{
  for(const processChild of [child,candidate])if(processChild?.pid){try{process.kill(-processChild.pid,'SIGTERM');}catch(error){if(error.code!=='ESRCH')throw error;}}
  await rm(root,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
