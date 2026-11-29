// Isolated prototype checks, not a deployed preview or manual acceptance.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {join}=require('node:path');
const {readFile,mkdir}=require('node:fs/promises');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright-core');
const axe=require('axe-core');
(async()=>{
 const {default:worker}=await import(pathToFileURL(join(__dirname,'dist/_worker.js')));
 const origin='https://candidate.toeflhouse.pages.dev';
 const font=Buffer.from(await readFile(join(__dirname,'vendor-font/Vazirmatn-33.003.woff2.base64'),'utf8'),'base64');
 assert.equal(createHash('sha256').update(font).digest('hex'),'4e3fa217d38fdafc1fea4414ceb58ca5e662cf0ab5fa735a8c8c20e8b42cad92');
 const allowed=new Set(['/tools/','/fa/tools/','/ps/tools/','/admissions/','/fa/admissions/','/ps/admissions/','/__th/v2/site.css','/__th/v2/site.js','/__th/v2/score-planner.js','/__th/v2/brand.webp']);
 async function intercept(route){
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin||!['GET','HEAD'].includes(request.method()))return route.abort();
  if(url.pathname==='/__th/v2/font/vazirmatn-33.003.woff2')return route.fulfill({status:200,contentType:'font/woff2',body:font});
  if(!allowed.has(url.pathname))return route.abort();
  const response=await worker.fetch(new Request(url,{method:request.method()}),env);
  return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 }
 // Synthetic CMS only; no production bindings, service binding, or real content.
 const programs=['general-english','toefl-preparation','special-speaking'].map(id=>({id,title:id,summary:'Example',duration:'2 months'}));
 const main={locales:{en:{programs},fa:{programs}},media:{},timetable:{}};const pashto={programs};
 const env={TOOLS_PLANNER_PREVIEW:'1',CMS_DB:{prepare(sql){return {async first(){return {body:JSON.stringify(sql.includes('pashto_content')?pashto:main),revision:1};}}}}};
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of [320,390,768,1440]){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
   let requests=0;
   await context.route('**/*',async route=>{requests++;return intercept(route);});
   await context.addInitScript(()=>{
    const original=HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click=function(){
     if(this.href.startsWith('https://wa.me/')){window.__draft=this.href;return;}
     return original.call(this);
    };
   });
   const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   for(const path of ['/tools/','/fa/tools/','/ps/tools/']){
    const r=await page.goto(origin+path,{waitUntil:'networkidle'});assert.equal(r.status(),200);
    assert.equal(await page.locator('[data-score-planner]').isVisible(),true,`${path} ${width}`);
    const select=page.locator('[data-skill]'),result=page.locator('[data-score-result]');
    assert.equal(await result.textContent(),'4.0');
    const requestsBefore=requests;
    for(let i=0;i<4;i++)await select.nth(i).selectOption(['5','5','5','5.5'][i]);
    assert.equal(await result.textContent(),'5.0','5.125 rounds to 5');
    await select.nth(2).selectOption('5.5');
    assert.equal(await result.textContent(),'5.5','5.25 rounds to 5.5');
    const preset=page.locator('[data-target="3"]');await preset.focus();
    assert.equal(await preset.evaluate(el=>document.activeElement===el),true);
    await page.keyboard.press('Enter');
    assert.equal(await result.textContent(),'3.0');
    assert.deepEqual(await select.evaluateAll(els=>els.map(e=>e.value)),['3','3','3','3']);
    const advisor=page.locator('[data-advisor]');
    assert.equal(await advisor.isVisible(),true);
    assert.equal(await advisor.locator('option[value=academic-english]').count(),0,'unavailable course not offered');
    if(width===390&&path==='/tools/'){
     const outcomes=await advisor.evaluate(form=>{
      const skill=['beginner','intermediate','academic','toefl'],goals=['general-english','toefl-preparation','special-speaking','undecided'],rows=[];
      for(const speaking of skill)for(const reading of skill)for(const goal of goals){
       form.querySelector('#advisor-speaking').value=speaking;form.querySelector('#advisor-reading').value=reading;form.querySelector('#advisor-goal').value=goal;
       form.requestSubmit();const details=form.querySelector('[data-advisor-details]');
       rows.push({speaking,reading,goal,details:details.hidden?null:details.getAttribute('href'),contact:form.querySelector('[data-advisor-contact]').getAttribute('href')});
      }
      form.reset();return rows;
     });
     assert.equal(outcomes.length,64);
     for(const row of outcomes){
      let expected=row.goal;
      if(row.goal!=='special-speaking'){
       const order=['beginner','intermediate','academic','toefl'],scores={beginner:0,intermediate:0,academic:0,toefl:0};
       scores[row.speaking]++;scores[row.reading]++;
       if(row.goal==='general-english')scores.beginner++;if(row.goal==='toefl-preparation')scores.toefl++;
       const winner=order.reduce((best,item)=>scores[item]>scores[best]?item:best,order[0]);
       expected={beginner:'general-english',intermediate:'general-english',academic:'academic-english',toefl:'toefl-preparation'}[winner];
      }
      if(expected==='academic-english'){assert.equal(row.details,null);assert.equal(row.contact,'/admissions/');}
      else {assert.equal(row.details,'/courses/'+expected+'/');assert.equal(row.contact,'/admissions/?program='+expected);}
     }
    }

    await advisor.locator('#advisor-speaking').selectOption('toefl');
    await advisor.locator('#advisor-reading').selectOption('toefl');
    await advisor.locator('#advisor-goal').selectOption('toefl-preparation');
    await advisor.locator('#advisor-format').selectOption('online');
    await advisor.locator('button[type=submit]').click();
    assert.equal(await advisor.locator('[data-advisor-result]').isVisible(),true);
    assert.equal(await advisor.locator('[data-advisor-recommend]').isVisible(),true);
    assert.match(await advisor.locator('[data-advisor-details]').getAttribute('href'),/courses\/toefl-preparation\/$/);
    assert.match(await advisor.locator('[data-advisor-contact]').getAttribute('href'),/program=toefl-preparation&format=online$/);
    if(process.env.TOEFL_TOOLS_SCREENSHOTS&&[390,1440].includes(width)){
     await mkdir(process.env.TOEFL_TOOLS_SCREENSHOTS,{recursive:true});
     await page.evaluate(()=>window.scrollTo(0,0));
     await page.screenshot({path:join(process.env.TOEFL_TOOLS_SCREENSHOTS,(path==='/tools/'?'en':path.split('/')[1])+'-'+width+'.png'),fullPage:true,animations:'disabled'});
    }

    await advisor.locator('#advisor-speaking').selectOption('beginner');
    assert.equal(await advisor.locator('[data-advisor-result]').isVisible(),false,'changing an answer clears stale advice');
    await advisor.locator('#advisor-reading').selectOption('beginner');
    await advisor.locator('button[type=submit]').click();
    assert.match(await advisor.locator('[data-advisor-details]').getAttribute('href'),/courses\/general-english\/$/,'three-answer guidance uses self-reported skills');
    await advisor.locator('button[type=reset]').click();
    assert.equal(await advisor.locator('[data-advisor-result]').isVisible(),false);
    assert.equal(await advisor.locator('#advisor-speaking').evaluate(e=>document.activeElement===e),true);
    await advisor.locator('#advisor-speaking').selectOption('academic');
    await advisor.locator('#advisor-reading').selectOption('academic');
    await advisor.locator('#advisor-goal').selectOption('undecided');
    await advisor.locator('button[type=submit]').click();
    assert.equal(await advisor.locator('[data-advisor-uncertain]').isVisible(),true);
    assert.equal(await advisor.locator('[data-advisor-details]').isVisible(),false);
    assert.equal(requests,requestsBefore,'planning and advice must not trigger requests');
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('th_score_target')),null,'no target is stored before explicit transfer');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`${path} ${width} overflow`);
    await page.evaluate(axe.source);
    const report=await page.evaluate(async()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
    assert.deepEqual(report.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],`${path} ${width} axe`);
    await advisor.locator('#advisor-speaking').selectOption('toefl');
    await advisor.locator('#advisor-reading').selectOption('toefl');
    await advisor.locator('#advisor-goal').selectOption('toefl-preparation');
    await advisor.locator('#advisor-format').selectOption('online');
    await advisor.locator('button[type=submit]').click();
    await advisor.locator('[data-advisor-contact]').click();
    // Navigation may finish before deferred site.js applies the preselection.
    await page.waitForFunction(()=>document.querySelector('#v2-program')?.value==='toefl-preparation');
    assert.equal(await page.locator('#v2-program').inputValue(),'toefl-preparation');
    assert.equal(await page.locator('#v2-format').inputValue(),'online');
    await page.goto(origin+path,{waitUntil:'networkidle'});
    await page.locator('[data-target="5"]').click();
    await page.locator('[data-score-carry]').click();
    await page.waitForURL(/admissions\/$/);
    assert.equal(new URL(page.url()).search,'','target is never put in the URL');
    const handoff=page.locator('[data-score-handoff]');
    await handoff.waitFor({state:'visible'});
    assert.equal(await handoff.isVisible(),true);
    assert.equal(await handoff.locator('[data-score-value]').textContent(),'5.0');
    assert.deepEqual(await handoff.locator('[data-score-section]').allTextContents(),['5.0','5.0','5.0','5.0']);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('th_score_target')),null,'one-time transfer is removed from storage');
    assert.equal(await handoff.locator('[data-score-include]').isChecked(),false,'explicit consent required');
    await page.evaluate(axe.source);
    const admissionReport=await page.evaluate(async()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
    assert.deepEqual(admissionReport.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],`${path} ${width} handoff axe`);

    await page.locator('#v2-program').selectOption('toefl-preparation');
    await page.locator('.form-submit').click();
    let draft=await page.evaluate(()=>window.__draft);assert.ok(draft);
    assert.doesNotMatch(decodeURIComponent(draft),/5\.0\/6/,'unchecked target must not enter the draft');
    await handoff.locator('[data-score-include]').check();
    await page.locator('.form-submit').click();
    draft=await page.evaluate(()=>window.__draft);
    assert.match(decodeURIComponent(draft),/5\.0\/6 \(R 5\.0, L 5\.0, S 5\.0, W 5\.0\)/,'checked target and sections enter only the draft');


   }
   assert.deepEqual(errors,[]);
   await context.close();
  }
  const denied=await browser.newContext({serviceWorkers:'block'});
  await denied.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{get(){throw new Error('storage disabled');}}));
  await denied.route('**/*',intercept);
  const deniedPage=await denied.newPage();await deniedPage.goto(origin+'/tools/');
  await deniedPage.locator('[data-score-carry]').click();
  assert.equal(new URL(deniedPage.url()).pathname,'/tools/');
  assert.equal(await deniedPage.locator('[data-score-transfer-error]').isVisible(),true);
  await denied.close();
  const invalid=await browser.newContext({serviceWorkers:'block'});await invalid.route('**/*',intercept);
  const invalidPage=await invalid.newPage();await invalidPage.goto(origin+'/tools/');
  await invalidPage.evaluate(()=>sessionStorage.setItem('th_score_target',JSON.stringify({overall:'6.0',sections:['1.0','1.0','1.0','1.0']})));
  await invalidPage.goto(origin+'/admissions/');
  assert.equal(await invalidPage.locator('[data-score-handoff]').isVisible(),false,'inconsistent stored targets are rejected');
  assert.equal(await invalidPage.evaluate(()=>sessionStorage.getItem('th_score_target')),null);
  await invalid.close();
  const nojs=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});
  await nojs.route('**/*',intercept);
  const p=await nojs.newPage();await p.goto(origin+'/fa/tools/');
  assert.equal(await p.locator('[data-score-planner]').isVisible(),false);
  assert.equal(await p.locator('[data-advisor]').isVisible(),false);
  assert.equal(await p.locator('noscript').count(),2);
  for(const item of await p.locator('noscript').all())assert.equal(await item.isVisible(),true);
  await nojs.close();
  console.log('Prototype: 3 locales × 4 widths; rounding, advisor, consented target handoff, no-JS and automated axe passed; external requests blocked.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
