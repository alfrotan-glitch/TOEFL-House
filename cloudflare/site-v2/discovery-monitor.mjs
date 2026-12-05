// Read-only SEO snapshot; never submits URLs or modifies Cloudflare.
import {createHash} from "node:crypto";
import {readFile,writeFile} from "node:fs/promises";
import {selectAllSitemapUrls} from "./indexnow-notify.mjs";
const args=process.argv.slice(2);
const option=name=>{const i=args.indexOf(name);return i<0?null:args[i+1];};
const output=option("--output");
if(!output)throw Error("--output required");
const origin="https://toeflhouse.com",offline=args.includes("--offline");
const base=option("--base")||origin,host=new URL(base);
if(host.origin!==base||host.protocol!=="https:"||!(host.hostname==="toeflhouse.com"||host.hostname.endsWith(".toeflhouse.pages.dev")))throw Error("Use canonical host or exact Pages preview origin");
const preview=base!==origin;
const worker=offline?(await import("./dist/_worker.js")).default:null;
const env={CAMPUS_ASSETS:{async fetch(){return new Response(null,{status:404})}}};
const request=async path=>offline?worker.fetch(new Request(base+path),env):fetch(base+path,{redirect:"error",signal:AbortSignal.timeout(20000)});
const result={mode:offline?"static-fallback":"live-http",base,checkedAt:new Date().toISOString(),pages:{},errors:[]};
const issue=(path,error)=>result.errors.push({path,error});
const sm=await request("/sitemap.xml");if(!sm.ok)throw Error("Sitemap HTTP "+sm.status);
const xml=await sm.text(),urls=selectAllSitemapUrls(xml),known=new Set(urls);
const text=await request("/robots.txt");
if(!text.ok)issue("/robots.txt","HTTP "+text.status);
const robots=await text.text();
if(preview?!/Disallow:\s*\/\s*$/m.test(robots):!robots.includes("Sitemap: "+origin+"/sitemap.xml")||/Disallow:\s*\/\s*$/m.test(robots))issue("/robots.txt","unexpected robots policy");
for(const url of urls){
 const path=new URL(url).pathname,start=performance.now();
 try{
  const res=await request(path);const html=await res.text();
  if(!res.ok)issue(path,"HTTP "+res.status);
  const canonical=html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
  if(canonical!==url)issue(path,"canonical mismatch");
  const noindex=/noindex/i.test((res.headers.get("X-Robots-Tag")||"")+" "+(html.match(/<meta[^>]+name="robots"[^>]+>/i)?.[0]||""));
  if(noindex!==preview)issue(path,"unexpected indexability");
  const alt=Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map(x=>[x[1],x[2]]));
  if(!["en","fa-AF","ps-AF","x-default"].every(k=>known.has(alt[k])))issue(path,"missing alternate");
  const main=html.match(/<main\b[^>]*>[\s\S]*?<\/main>/i)?.[0];
  if(!main||!/<h1\b/i.test(main))issue(path,"missing server-rendered main/H1");
  const nodes=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(x=>JSON.parse(x[1]));
  if(!nodes.some(x=>x["@id"]===origin+"/#organization"))issue(path,"missing entity");
  const content=(main||"").replace(/<!--[\s\S]*?-->|<script\b[^>]*>[\s\S]*?<\/script>/gi,"").replace(/\s+/g," ").trim();
  const head=[html.match(/<title>[\s\S]*?<\/title>/i)?.[0],html.match(/<meta name="description" content="[^"]*">/i)?.[0],nodes];
  result.pages[url]={status:res.status,ms:Math.round(performance.now()-start),bytes:Buffer.byteLength(html),alternates:alt,hash:createHash("sha256").update(JSON.stringify([head,content])).digest("hex")};
 }catch(e){issue(path,e.message);}
}
for(const [url,page] of Object.entries(result.pages))for(const other of Object.values(page.alternates))if(JSON.stringify(result.pages[other]?.alternates)!==JSON.stringify(page.alternates))issue(new URL(url).pathname,"nonreciprocal language link");
const previous=option("--previous");
if(previous){
 const old=JSON.parse(await readFile(previous,"utf8"));
 if(old.mode!==result.mode||old.base!==result.base||old.errors?.length||result.errors.length)throw Error("Comparable successful snapshots required");
 result.changed=Object.keys(result.pages).filter(u=>result.pages[u].hash!==old.pages?.[u]?.hash);
 result.removed=Object.keys(old.pages||{}).filter(u=>!result.pages[u]);
}
await writeFile(output,JSON.stringify(result,null,2)+"\n");
console.log(JSON.stringify({mode:result.mode,pages:Object.keys(result.pages).length,errors:result.errors.length,changed:result.changed?.length,removed:result.removed?.length}));
if(result.errors.length)process.exitCode=1;
