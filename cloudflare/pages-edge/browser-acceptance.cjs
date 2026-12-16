const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");

const DEFAULT_BASE="https://toeflhouse.com";
const TRACKING_HOSTS=new Set(["toeflhouse.com","toeflhouse.pages.dev"]);
const LOOPBACK_HOSTS=new Set(["127.0.0.1","localhost"]);

function isTrackingHost(hostname){
  return TRACKING_HOSTS.has(String(hostname||"").toLowerCase());
}

function resolveBaseUrl(env=process.env){
  const hasExplicit=Object.prototype.hasOwnProperty.call(env,"TOEFL_BASE")&&env.TOEFL_BASE!==undefined;
  if(hasExplicit&&String(env.TOEFL_BASE).trim()===""){
    throw new Error("TOEFL_BASE is set to an empty value; refusing to fall back to production.");
  }
  const raw=String(env.TOEFL_BASE||DEFAULT_BASE).trim();
  let parsed;
  try{
    parsed=new URL(raw);
  }catch{
    throw new Error(`Invalid TOEFL_BASE URL: ${raw}`);
  }
  const host=parsed.hostname.toLowerCase();
  if(parsed.protocol!=="https:"&&!(parsed.protocol==="http:"&&LOOPBACK_HOSTS.has(host))){
    throw new Error(`Unsupported TOEFL_BASE protocol/host: ${raw}`);
  }
  if(host==="the-toefl-house.pages.dev"||host.endsWith(".the-toefl-house.pages.dev")){
    throw new Error(`Refusing retired production host in TOEFL_BASE: ${host}`);
  }
  if(parsed.username||parsed.password||parsed.search||parsed.hash){
    throw new Error(`TOEFL_BASE must be a bare origin without credentials, query, or fragment: ${raw}`);
  }
  if(String(env.TOEFL_EXPECT_PREVIEW||"").trim()==="1"&&isTrackingHost(host)){
    throw new Error(`TOEFL_EXPECT_PREVIEW=1 refuses production host: ${host}`);
  }
  return {
    root:parsed.origin+(parsed.pathname==="/"?"":parsed.pathname.replace(/\/+$/,"")),
    origin:parsed.origin,
    hostname:host,
    expectTracking:isTrackingHost(host)
  };
}

async function run(){
  const { chromium }=require("/tmp/toefl-browser/node_modules/playwright-core");
  const target=resolveBaseUrl(process.env);
  const { root, origin, expectTracking }=target;
  const chrome=process.env.CHROME_PATH||"/usr/bin/google-chrome";
  const browser=await chromium.launch({headless:true,executablePath:chrome,args:["--no-sandbox","--disable-dev-shm-usage"]});
  const locales=[["/","english"],["/fa/","dari"],["/ps/","pashto"]];
  const results=[];
  try{
    fs.mkdirSync("cloudflare-pages-browser-evidence",{recursive:true});
    for(const [route,lang] of locales){
      const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,locale:lang==="english"?"en-US":lang==="dari"?"fa-AF":"ps-AF"});
      const page=await ctx.newPage();
      const captured=[];
      const errors=[];
      await page.route("https://toefl-house-conversions.alfrotan2.workers.dev/e", async r=>{
        const req=r.request();
        const body=req.postData()||"";
        if(req.method()==="POST"){
          try{captured.push(JSON.parse(body));}catch(e){errors.push("Unparseable event "+String(e));}
        }
        await r.fulfill({status:204,headers:{"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST,OPTIONS"}});
      });
      page.on("pageerror",error=>errors.push(String(error)));
      const response=await page.goto(root+route,{waitUntil:"domcontentloaded",timeout:30000});
      await page.waitForTimeout(900);
      const data=await page.evaluate(()=>{
        const h1=[...document.querySelectorAll("h1")].filter(x=>{
          const cs=getComputedStyle(x),rect=x.getBoundingClientRect();
          return cs.display!=="none"&&cs.visibility!=="hidden"&&rect.width>0&&rect.height>0;
        });
        return {title:document.title,lang:document.documentElement.lang,dir:document.documentElement.dir,
          h1:h1.map(x=>x.textContent.trim().slice(0,80)),
          scriptPresent:!!document.querySelector('script[src="/__th/engagement-v1.js"],script[src^="/__th/engagement-v1.js?"]')};
      });
      assert.equal(response.status(),200);
      assert.equal(data.scriptPresent,true,route+" missing tracking script");
      assert.ok(data.h1.length>0,route+" no visible heading");
      // Use synthetic links without navigation or submitting a form.
      await page.evaluate(()=>{
        const targets=["tel:+93745651844","https://wa.me/93794357509","/admissions/"];
        for(const href of targets){
          const a=document.createElement("a");
          a.href=href;a.textContent="synthetic tracking acceptance";
          a.addEventListener("click",e=>e.preventDefault());
          document.body.appendChild(a);
          a.dispatchEvent(new MouseEvent("click",{bubbles:true,cancelable:true}));
          a.remove();
        }
      });
      await page.waitForTimeout(1100);
      assert.deepEqual(errors,[],route+" page errors");
      if(expectTracking){
        const seen=[...new Set(captured.map(x=>x.action))].sort();
        assert.deepEqual(seen,["admissions","phone","whatsapp"],route+" missing recorded CTA intent");
        assert.ok(captured.every(x=>Object.keys(x).every(k=>["action","source","campaign","course"].includes(k))),"Unexpected PII/event payload");
        assert.ok(captured.every(x=>x.source==="website"||x.source==="facebook"||x.source==="google"||x.source==="instagram"));
      }else{
        assert.deepEqual(captured,[],route+" preview host leaked conversion events");
      }
      await page.screenshot({path:path.join("cloudflare-pages-browser-evidence",lang+"-mobile.png"),fullPage:true});
      results.push({route,...data,captured:captured.map(x=>({action:x.action,source:x.source,campaign:x.campaign,course:x.course})),pageErrors:errors});
      await ctx.close();
    }
    console.log(JSON.stringify({base:root,mode:expectTracking?"production-intercepted":"preview-isolated",checked:results.length,results},null,2));
  }finally{await browser.close();}
}

module.exports={DEFAULT_BASE,isTrackingHost,resolveBaseUrl,run};

if(require.main===module){
  run().catch(e=>{console.error(e);process.exitCode=1;});
}
