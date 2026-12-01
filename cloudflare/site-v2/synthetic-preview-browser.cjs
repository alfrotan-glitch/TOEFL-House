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
 let views=0,scans=0,plannerFlows=0,advisorFlows=0,practiceFlows=0;const attempts=[];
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
  const page=await context.newPage();
  const errors=[];page.on('pageerror',error=>errors.push(String(error)));
  for(const prefix of ['/','/fa/','/ps/']){
   await page.goto(base+prefix+'courses/general-english/',{waitUntil:'load'});
   const panel=page.locator('[data-ge-practice]'),questions=panel.locator('[data-ge-question]');
   assert.equal(await questions.count(),3);
   const labels=await panel.evaluate(el=>({...el.dataset}));
   const progress=(n,score)=>labels.progressLabel+': '+n+'/3 · '+labels.scoreLabel+': '+score+'/3';
   assert.equal(await panel.locator('[data-ge-progress]').textContent(),progress(0,0));
   let score=0;
   for(let i=0;i<3;i++){
    const question=questions.nth(i),correct=await question.getAttribute('data-correct');
    const values=await question.locator('input').evaluateAll(items=>items.map(el=>el.value));
    const choice=i===1?values.find(value=>value!==correct):correct;
    assert.ok(values.includes(choice));
    assert.equal(await question.locator('[data-ge-check]').isDisabled(),true);
    await question.locator('input').nth(values.indexOf(choice)).check();
    await question.locator('[data-ge-check]').click();
    if(choice===correct)score++;
    assert.equal(await question.locator('[data-ge-feedback]').textContent(),choice===correct?labels.correctLabel:labels.incorrectLabel);
    assert.equal(await question.locator('input:disabled').count(),values.length);
    assert.equal(await question.locator('[data-ge-answer]').evaluate(el=>el.open&&!el.hidden),true);
    assert.equal(await panel.locator('[data-ge-progress]').textContent(),progress(i+1,score));
   }
   await panel.locator('[data-ge-reset]').click();
   assert.equal(await panel.locator('[data-ge-progress]').textContent(),progress(0,0));
   assert.equal(await panel.locator('input:checked').count(),0);
   assert.equal(await panel.locator('input:disabled').count(),0);
   assert.equal(await panel.locator('[data-ge-answer][hidden]').count(),3);
   assert.equal(await questions.first().locator('input').first().evaluate(el=>el===document.activeElement),true);
   practiceFlows++;
   for(const path of [prefix+'courses/toefl-preparation/',prefix+'guides/toefl-ibt-2026/']){
    await page.goto(base+path,{waitUntil:'load'});
    const skills=page.locator('[data-toefl-skill]');
    assert.equal(await skills.count(),4,path);
    assert.equal(await page.locator('[data-toefl-fallback]').isVisible(),false);
    assert.equal(await page.locator('[data-toefl-result]').isVisible(),true);
    assert.equal(await skills.nth(0).isEnabled(),true);
    await page.locator('[data-toefl-preset="5.5"]').click();
    assert.equal(await page.locator('[data-toefl-overall]').textContent(),'5.5 / 6.0');
    assert.match(await page.locator('[data-toefl-meta]').textContent(),/C1/);
    assert.equal(await page.locator('[data-toefl-preset="5.5"]').getAttribute('aria-pressed'),'true');
    // 5.0 + 5.0 + 5.5 + 5.5 = 5.25: ETS half-point rounding => 5.5.
    await skills.nth(0).selectOption('5.0');await skills.nth(1).selectOption('5.0');
    assert.equal(await page.locator('[data-toefl-overall]').textContent(),'5.5 / 6.0');
    assert.equal(await page.locator('[data-toefl-preset="5.5"]').getAttribute('aria-pressed'),'false');
    await skills.nth(2).selectOption('5.0');
    assert.equal(await page.locator('[data-toefl-overall]').textContent(),'5.0 / 6.0');
    const unit=prefix==='/fa/'?'ساعت در هفته':prefix==='/ps/'?'ساعته په اوونۍ کې':'hrs / wk';
    const cases=[['1.0','A1','5–6'],['1.5','A1','5–6'],['2.0','A2','5–6'],['2.5','A2','5–6'],['3.0','B1','5–7'],['3.5','B1','5–7'],['4.0','B2','6–8'],['4.5','B2','6–8'],['5.0','C1','8–10'],['5.5','C1','8–10'],['6.0','C2','10–12']];
    for(const [band,level,hours] of cases){
     for(let i=0;i<4;i++)await skills.nth(i).selectOption(band);
     assert.equal(await page.locator('[data-toefl-overall]').textContent(),band+' / 6.0');
     const meta=page.locator('[data-toefl-meta]');
     assert.ok((await meta.textContent()).includes(hours+' '+unit),path+' localized hours '+band);
     assert.deepEqual(await meta.locator('bdi[dir="ltr"]').allTextContents(),[level,hours]);
    }
    const table=page.locator('.band-scale-table');
    assert.equal(await table.locator('tbody tr').count(),6);
    assert.equal(await table.locator('tbody tr').first().locator('td').nth(2).textContent(),'10–12 '+unit);
    plannerFlows++;
   }
   await page.goto(base+prefix+'guides/',{waitUntil:'load'});
   assert.equal(await page.locator('[data-advisor-fallback]').isVisible(),false);
   assert.equal(await page.locator('[data-advisor-result]').isVisible(),true);
   assert.equal(await page.locator('[data-advisor-comfort]').isEnabled(),true);
   await page.locator('[data-advisor-comfort]').selectOption('beginner');
   await page.locator('[data-advisor-goal]').selectOption('toefl-preparation');
   assert.equal(await page.locator('[data-advisor-apply]').getAttribute('href'),prefix+'admissions/?program=general-english');
   await page.locator('[data-advisor-comfort]').selectOption('everyday');
   await page.locator('[data-advisor-goal]').selectOption('teacher-training');
   assert.equal(await page.locator('[data-advisor-apply]').getAttribute('href'),prefix+'admissions/?program=academic-english');
   await page.locator('[data-advisor-format]').selectOption('online');
   assert.equal(await page.locator('[data-advisor-apply]').getAttribute('href'),prefix+'admissions/?program=online-individual-zoom&format=online');
   await page.locator('[data-advisor-apply]').click();
   // Deferred enhancement runs before the load event; do not inspect a new
   // document between navigation commit and its deferred-script execution.
   await page.waitForLoadState('load');
   assert.equal(new URL(page.url()).pathname,prefix+'admissions/');
   assert.equal(await page.locator('#v2-program').inputValue(),'online-individual-zoom');
   assert.equal(await page.locator('#v2-format').inputValue(),'online');
   assert.equal(await page.locator('#v2-format option[value="campus"]').isDisabled(),true);
   // Switch the in-page advisor from online-only to campus: the chosen format
   // must not be overwritten by the form's prior online-only state.
   await page.locator('[data-advisor-comfort]').selectOption('academic');
   await page.locator('[data-advisor-goal]').selectOption('academic-english');
   await page.locator('[data-advisor-format]').selectOption('campus');
   const modified=await page.evaluate(()=>{
    const link=document.querySelector('[data-advisor-apply]');let prevented;
    link.addEventListener('click',event=>{prevented=event.defaultPrevented;event.preventDefault();},{once:true});
    link.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,ctrlKey:true,button:0}));
    return prevented;
   });
   assert.equal(modified,false,'modified click must retain native behavior');
   await page.locator('[data-advisor-apply]').click();
   assert.equal(await page.locator('#v2-program').inputValue(),'academic-english');
   assert.equal(await page.locator('#v2-format').inputValue(),'campus');
   assert.equal(await page.locator('#v2-format option[value="campus"]').isDisabled(),false);
   assert.equal(await page.evaluate(()=>document.activeElement.id),'v2-program');
   assert.equal(await page.locator('#v2-program-preview').isVisible(),true);
   // Keyboard activation must apply the same transition and move focus.
   await page.locator('[data-advisor-format]').selectOption('online');
   await page.locator('[data-advisor-apply]').focus();
   await page.keyboard.press('Enter');
   assert.equal(await page.locator('#v2-program').inputValue(),'online-individual-zoom');
   assert.equal(await page.locator('#v2-format').inputValue(),'online');
   assert.equal(await page.evaluate(()=>document.activeElement.id),'v2-program');
   await page.locator('[data-advisor-format]').selectOption('campus');
   await page.locator('[data-advisor-apply]').focus();
   await page.keyboard.press('Enter');
   assert.equal(await page.locator('#v2-program').inputValue(),'academic-english');
   assert.equal(await page.locator('#v2-format').inputValue(),'campus');
   const links=await page.locator('.language-links a[hreflang]').evaluateAll(items=>items.map(a=>a.getAttribute('href')));
   assert.ok(links.length>=2);
   for(const href of links){const url=new URL(href,base);assert.equal(url.searchParams.get('program'),'academic-english');assert.equal(url.searchParams.get('format'),'campus');}
   // Capture the synthetic WhatsApp draft without allowing navigation or sending it.
   await page.locator('#v2-when').selectOption('morning');
   const selected=await page.evaluate(()=>Object.fromEntries(['program','format','when'].map(id=>[id,document.querySelector('#v2-'+id).selectedOptions[0].textContent.trim()])));
   await page.evaluate(()=>{
    window.__syntheticDraft=null;
    document.addEventListener('click',event=>{
     const link=event.target.closest?.('a[href]');
     if(link&&new URL(link.href).hostname==='wa.me'){window.__syntheticDraft=link.href;event.preventDefault();}
    },true);
   });
   await page.locator('#v2-enquiry-form button[type="submit"]').click();
   const draft=new URL(await page.evaluate(()=>window.__syntheticDraft));
   assert.equal(draft.origin,'https://wa.me');assert.equal(draft.pathname,'/93794357509');
   const text=draft.searchParams.get('text');
   for(const label of Object.values(selected))assert.ok(text.includes(label),prefix+' synthetic draft missing selected option');
   advisorFlows++;
  }
  assert.deepEqual(errors,[]);
  await page.goto(base+'/admissions/');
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
  const noJs=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});
  await noJs.route('**/*',route=>{const req=route.request(),url=new URL(req.url());if(url.origin===origin&&['GET','HEAD','OPTIONS'].includes(req.method()))return route.continue();attempts.push(req.method()+' '+url.origin);return route.abort();});
  const fallback=await noJs.newPage();
  for(const prefix of ['/','/fa/','/ps/']){
   await fallback.goto(base+prefix+'admissions/',{waitUntil:'load'});
   assert.equal(await fallback.locator('#assessment-fields').isVisible(),false);
   assert.equal(await fallback.locator('#assessment-contact a').isVisible(),true);
   assert.equal(await fallback.locator('#assessment-contact a').getAttribute('href'),'https://wa.me/93794357509');
   for(const advisorRoute of [prefix+'admissions/',prefix+'guides/']){
    await fallback.goto(base+advisorRoute,{waitUntil:'load'});
    assert.equal(await fallback.locator('[data-advisor-fallback]').isVisible(),true);
    assert.equal(await fallback.locator('[data-advisor-result]').isVisible(),false);
    assert.equal(await fallback.locator('[data-advisor-comfort]:disabled, [data-advisor-goal]:disabled, [data-advisor-format]:disabled').count(),3);
    assert.equal(await fallback.locator('[data-advisor-fallback] a').getAttribute('href'),prefix+'admissions/');
   }
   await fallback.goto(base+prefix+'courses/general-english/',{waitUntil:'load'});
   const panel=fallback.locator('[data-ge-practice]');
   assert.equal(await panel.locator('[data-ge-fallback]:visible').count(),3);
   await panel.locator('[data-ge-answer] summary').first().click();
   assert.equal(await panel.locator('[data-ge-answer]').first().evaluate(el=>el.open),true);
   await fallback.goto(base+prefix+'courses/toefl-preparation/',{waitUntil:'load'});
   const unit=prefix==='/fa/'?'ساعت در هفته':prefix==='/ps/'?'ساعته په اوونۍ کې':'hrs / wk';
   assert.equal(await fallback.locator('[data-toefl-fallback]').isVisible(),true);
   assert.equal(await fallback.locator('[data-toefl-result]').isVisible(),false);
   assert.equal(await fallback.locator('[data-toefl-skill]:disabled').count(),4);
   assert.equal(await fallback.locator('[data-toefl-preset]:disabled').count(),5);
   assert.equal(await fallback.locator('.band-scale-table').isVisible(),true);
   assert.ok((await fallback.locator('[data-toefl-meta]').textContent()).includes('6–8 '+unit));
   assert.deepEqual(await fallback.locator('[data-toefl-meta] bdi[dir="ltr"]').allTextContents(),['B2','6–8']);
  }
  await noJs.close();
  // A failed script load must behave like the no-JavaScript fallback too.
  const failedScript=await browser.newContext({serviceWorkers:'block'});
  await failedScript.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin===origin&&url.pathname==='/__th/v2/study-tools.js')return route.abort();
   if(url.origin===origin&&['GET','HEAD','OPTIONS'].includes(req.method()))return route.continue();
   attempts.push(req.method()+' '+url.origin);return route.abort();
  });
  const failedPage=await failedScript.newPage();
  await failedPage.goto(base+'/fa/courses/toefl-preparation/',{waitUntil:'load'});
  assert.equal(await failedPage.locator('[data-toefl-fallback]').isVisible(),true);
  assert.equal(await failedPage.locator('[data-toefl-result]').isVisible(),false);
  assert.equal(await failedPage.locator('[data-toefl-skill]:disabled').count(),4);
  assert.equal(await failedPage.locator('.band-scale-table').isVisible(),true);
  await failedPage.goto(base+'/fa/guides/',{waitUntil:'load'});
  assert.equal(await failedPage.locator('[data-advisor-fallback]').isVisible(),true);
  assert.equal(await failedPage.locator('[data-advisor-result]').isVisible(),false);
  assert.equal(await failedPage.locator('[data-advisor-comfort]:disabled, [data-advisor-goal]:disabled, [data-advisor-format]:disabled').count(),3);
  assert.equal(await failedPage.locator('[data-advisor-fallback] a').getAttribute('href'),'/fa/admissions/');
  await failedScript.close();
  assert.deepEqual(attempts,[], 'external or write requests attempted during synthetic QA');
  console.log(JSON.stringify({status:'PASS',kind:'synthetic-only',routes:routes.length,viewports:[320,768,1280],views,axeScans:scans,plannerFlows,advisorFlows,practiceFlows,externalOrWriteAttempts:attempts.length}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
