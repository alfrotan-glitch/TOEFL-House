/** Synthetic browser smoke checks. This is not a live or exact-candidate release gate.
 * Requires playwright-core, axe-core, Chromium and a running preview server.
 * NODE_PATH=/path/to/node_modules BROWSER_PATH=/path/to/chromium node cloudflare/site-v2/synthetic-preview-browser.cjs
 */
(async()=>{
 const assert=require('node:assert/strict');
 const {chromium}=require('playwright-core');
 const axe=require('axe-core');
 const base=(process.env.TOEFL_QA_BASE||'http://127.0.0.1:8788').replace(/\/$/,'');
 const origin=new URL(base).origin;
 const sitemap=await fetch(base+'/sitemap.xml');
 assert.equal(sitemap.status,200);assert.match(sitemap.headers.get('x-synthetic-preview')||'',/fixture-only/);
 const xml=await sitemap.text();
 const routes=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>new URL(x[1]).pathname);
 assert.equal(routes.length,81);assert.equal(new Set(routes).size,81);
 const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 let views=0,scans=0;const attempts=[];
 try{
  for(const width of [320,768,1280]){
   const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block'});
   await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===origin&&['GET','HEAD','OPTIONS'].includes(req.method()))return route.continue();
    attempts.push(req.method()+' '+url.origin);return route.abort();
   });
   const page=await context.newPage();
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   for(const path of routes){
    const response=await page.goto(base+path,{waitUntil:'load',timeout:20000});
    assert.equal(response.status(),200,path);assert.match(response.headers()['x-robots-tag']||'',/noindex/);
    const state=await page.evaluate(()=>({lang:document.documentElement.lang,dir:document.documentElement.dir,h1:document.querySelectorAll('h1').length,overflow:document.documentElement.scrollWidth>innerWidth+2}));
    assert.equal(state.h1,1,path);assert.equal(state.overflow,false,path+' width '+width);
    assert.equal(state.lang,path.startsWith('/fa/')?'fa-AF':path.startsWith('/ps/')?'ps-AF':'en',path);
    assert.equal(state.dir,/^\/(fa|ps)\//.test(path)?'rtl':'ltr',path);
    assert.deepEqual(errors,[],path);views++;
    if(width===1280 && ['/','/fa/','/ps/','/admissions/','/fa/admissions/','/ps/admissions/','/courses/toefl-preparation/','/fa/courses/toefl-preparation/','/ps/courses/toefl-preparation/'].includes(path)){
     await page.evaluate(axe.source);
     const result=await page.evaluate(async()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
     assert.deepEqual(result.violations.map(x=>x.id),[],path+' accessibility');scans++;
    }
   }
   await context.close();
  }
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',route=>{const req=route.request(),url=new URL(req.url());if(url.origin===origin&&['GET','HEAD','OPTIONS'].includes(req.method()))return route.continue();attempts.push(req.method()+' '+url.origin);return route.abort();});
  const page=await context.newPage();await page.goto(base+'/admissions/');
  assert.equal(await page.evaluate(()=>typeof document.querySelector('#v2-enquiry-form')?.requestSubmit),'function');
  const result=await page.evaluate(()=>{
   let prevented=false;
   const a=document.createElement('a');a.href='https://wa.me/93794357509';document.body.append(a);
   const event=new MouseEvent('click',{bubbles:true,cancelable:true});a.dispatchEvent(event);prevented=event.defaultPrevented;a.remove();
   const form=document.querySelector('#v2-enquiry-form');const submit=new Event('submit',{bubbles:true,cancelable:true});form.dispatchEvent(submit);
   return {externalClickPrevented:prevented,externalFormPrevented:submit.defaultPrevented};
  });
  assert.deepEqual(result,{externalClickPrevented:true,externalFormPrevented:true});
  await context.close();
  assert.deepEqual(attempts,[], 'external or write requests attempted during synthetic QA');
  console.log(JSON.stringify({status:'PASS',kind:'synthetic-only',routes:routes.length,viewports:[320,768,1280],views,axeScans:scans,externalOrWriteAttempts:attempts.length}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
