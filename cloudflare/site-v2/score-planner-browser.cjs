// Isolated prototype checks, not a deployed preview or manual acceptance.
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {join}=require('node:path');
const {readFile}=require('node:fs/promises');
const {createHash}=require('node:crypto');
const {chromium}=require('playwright-core');
const axe=require('axe-core');
(async()=>{
 const {default:worker}=await import(pathToFileURL(join(__dirname,'dist/_worker.js')));
 const origin='https://candidate.toeflhouse.pages.dev';
 const font=Buffer.from(await readFile(join(__dirname,'vendor-font/Vazirmatn-33.003.woff2.base64'),'utf8'),'base64');
 assert.equal(createHash('sha256').update(font).digest('hex'),'4e3fa217d38fdafc1fea4414ceb58ca5e662cf0ab5fa735a8c8c20e8b42cad92');
 const allowed=new Set(['/tools/','/fa/tools/','/ps/tools/','/__th/v2/site.css','/__th/v2/site.js','/__th/v2/score-planner.js','/__th/v2/brand.webp']);
 async function intercept(route){
  const request=route.request(),url=new URL(request.url());
  if(url.origin!==origin||!['GET','HEAD'].includes(request.method()))return route.abort();
  if(url.pathname==='/__th/v2/font/vazirmatn-33.003.woff2')return route.fulfill({status:200,contentType:'font/woff2',body:font});
  if(!allowed.has(url.pathname))return route.abort();
  const response=await worker.fetch(new Request(url,{method:request.method()}),env);
  return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
 }
 const env={TOOLS_PLANNER_PREVIEW:'1'}; // No CMS, ASSETS, service binding, or real content.
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  for(const width of [320,390,768,1440]){
   const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block'});
   let requests=0;
   await context.route('**/*',async route=>{requests++;return intercept(route);});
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
    assert.equal(requests,requestsBefore,'planning must not trigger requests');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,`${path} ${width} overflow`);
    await page.evaluate(axe.source);
    const report=await page.evaluate(async()=>axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
    assert.deepEqual(report.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)})),[],`${path} ${width} axe`);
   }
   assert.deepEqual(errors,[]);
   await context.close();
  }
  const nojs=await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});
  await nojs.route('**/*',intercept);
  const p=await nojs.newPage();await p.goto(origin+'/fa/tools/');
  assert.equal(await p.locator('[data-score-planner]').isVisible(),false);
  assert.equal(await p.locator('noscript').isVisible(),true);
  await nojs.close();
  console.log('Prototype: 3 locales × 4 widths; rounding, controls, no-JS and automated axe passed; external requests blocked.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
