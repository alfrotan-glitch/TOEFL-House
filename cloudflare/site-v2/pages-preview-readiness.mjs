import { setTimeout as delay } from "node:timers/promises";
import {PUBLIC_COUNT} from "./public-route-contract.mjs";

// Deployment success alone does not establish HTTP readiness. Never fall
// back to live production or relax the existing complete acceptance suite.
// Report only bounded public robots directives and allowlisted response headers.
// This makes an edge-generated policy distinguishable from a stale Worker
// response without logging credentials or arbitrary response bodies.
export function robotsDiagnostic(response,body){
 const directives=body.split(/\r?\n/).filter(line=>/^\s*(?:user-agent|allow|disallow|content-signal)\s*:/i.test(line))
  .slice(0,20).map(line=>line.replace(/[^\x20-\x7e]/g," ").slice(0,120));
 const headers=Object.fromEntries(["content-type","cache-control","cf-cache-status","x-robots-tag","age"].map(key=>[key,(response.headers.get(key)||"").slice(0,120)]));
 return JSON.stringify({bytes:Buffer.byteLength(body),headers,directives});
}
export function previewRobotsDenyAll(body){
 // Require a wildcard group denying the root, not merely a bot-specific
 // disallow directive. Reject any nonempty Allow rule in any group.
 let agents=[],sawRule=false,wildcardDenied=false;
 for(const line of body.split(/\r?\n/)){
  const clean=line.split("#",1)[0].trim();
  if(!clean)continue;
  const match=clean.match(/^([a-z-]+)\s*:\s*(.*)$/i);
  if(!match)continue;
  const field=match[1].toLowerCase(),value=match[2].trim();
  if(field==="user-agent"){
   if(sawRule){agents=[];sawRule=false;}
   agents.push(value.toLowerCase());
  }else if(field==="allow"||field==="disallow"){
   sawRule=true;
   if(field==="allow"&&value)return false;
   if(field==="disallow"&&value==="/"&&agents.includes("*"))wildcardDenied=true;
  }
 }
 return wildcardDenied;
}
export async function waitForPreview(base,{attempts=24,intervalMs=5000,
 fetchImpl=fetch,sleep=delay,report=message=>console.log(message)}={}){
 const url=new URL(base);
 if(url.origin!==base||url.protocol!=="https:"||url.port||
    !/^[a-f0-9]{8}\.toeflhouse\.pages\.dev$/.test(url.hostname)||
    url.username||url.password)throw Error("Invalid immutable Pages preview origin");
 if(!Number.isInteger(attempts)||attempts<1||attempts>24||
    !Number.isInteger(intervalMs)||intervalMs<0||intervalMs>5000)
  throw Error("Invalid readiness bounds");
 let last="not checked";
 for(let attempt=1;attempt<=attempts;attempt++){
  let transient=false;
  for(const path of ["/sitemap.xml","/robots.txt"]){
   let response,body;
   try{
    response=await fetchImpl(base+path,{redirect:"manual",cache:"no-store",
      signal:AbortSignal.timeout(5000)});
    if(response.status===200)body=await response.text();
   }catch{
    last=path+" network error";transient=true;break;
   }
   last=path+" HTTP "+response.status;
   if(response.status===404||response.status===429||
      (response.status>=500&&response.status<=599)){
    if(response.body)await response.body.cancel().catch(()=>{});
    transient=true;break;
   }
   if(response.status!==200)throw Error("Preview readiness refused: "+last);
   if(path==="/sitemap.xml"){
    const locs=[...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(x=>x[1]);
    if(!/xml/i.test(response.headers.get("content-type")||"")||
       locs.length!==PUBLIC_COUNT||new Set(locs).size!==PUBLIC_COUNT||
       locs.some(loc=>new URL(loc).origin!=="https://toeflhouse.com"))
     throw Error("Preview sitemap identity or route count invalid");
   }else if(!previewRobotsDenyAll(body)){
    last="Preview indexing is not disabled";
    report("Preview robots mismatch: "+robotsDiagnostic(response,body));
    // A newly deployed edge may temporarily serve another policy.
    // Retry only within the existing bound; persistent mismatch refuses.
    transient=true;break;
   }
  }
  report("Preview readiness "+attempt+"/"+attempts+": "+last);
  if(!transient)return;
  if(attempt<attempts)await sleep(intervalMs);
 }
 throw Error("Immutable preview not ready after "+attempts+" attempts: "+last);
}


// A passing sitemap/robots probe does not prove that every page is being
// served by the new Worker. Require two complete consecutive clean sweeps
// before the unchanged full QA, using only the immutable candidate origin.
export async function waitForPreviewRoutes(base,{
 fetchImpl=fetch,sleep=delay,report=message=>console.log(message),
 now=()=>Date.now(),budgetMs=180000,intervalMs=5000,attempts=12
}={}){
 const parsed=new URL(base);
 if(parsed.origin!==base||parsed.protocol!=="https:"||parsed.port||
    !/^[a-f0-9]{8}\.toeflhouse\.pages\.dev$/.test(parsed.hostname)||
    parsed.username||parsed.password)throw Error("Invalid immutable Pages preview origin");
 if(!Number.isInteger(budgetMs)||budgetMs<1||budgetMs>180000||
    !Number.isInteger(attempts)||attempts<2||attempts>12||
    !Number.isInteger(intervalMs)||intervalMs<0||intervalMs>5000)
  throw Error("Invalid route readiness bounds");
 const deadline=now()+budgetMs;
 const request=async(path)=>{
  const left=deadline-now();
  if(left<=0)throw Error("Preview route readiness deadline exceeded");
  return fetchImpl(base+path,{redirect:"manual",cache:"no-store",
   signal:AbortSignal.timeout(Math.max(1,Math.min(left,8000)))});
 };
 let consecutive=0,previousInventory=null;
 const transientStatus=status=>status===404||status===429||(status>=500&&status<=599);
 for(let attempt=1;attempt<=attempts&&now()<deadline;attempt++){
  const failures=[];
  let urls=[];
  // Discovery must remain healthy on EVERY sweep. A transient sitemap
  // failure between readiness stages resets the streak, not the release.
  for(const route of ["/sitemap.xml","/robots.txt"]){
   let response,body;
   try{
    response=await request(route);
    if(response.status===200)body=await response.text();
    else if(response.body)await response.body.cancel().catch(()=>{});
   }catch{failures.push(route+" network/deadline failure");break;}
   if(transientStatus(response.status)){
    failures.push(route+" HTTP "+response.status);break;
   }
   if(response.status!==200)throw Error("Route readiness refused: "+route+" HTTP "+response.status);
   if(route==="/sitemap.xml"){
    urls=[...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>new URL(m[1]));
    if(!/xml/i.test(response.headers.get("content-type")||"")||
       urls.length!==PUBLIC_COUNT||new Set(urls.map(u=>u.href)).size!==PUBLIC_COUNT||
       urls.some(u=>u.origin!=="https://toeflhouse.com"||u.search||u.hash||
        u.username||u.password||!/^\/(?:[a-z0-9-]+\/)*$/.test(u.pathname)))
     throw Error("Invalid route readiness sitemap");
    const inventory=urls.map(u=>u.href).sort().join("\n");
    if(previousInventory!==null&&previousInventory!==inventory)
     throw Error("Immutable preview sitemap changed between sweeps");
    previousInventory=inventory;
   }else if(!previewRobotsDenyAll(body)){
    failures.push("Preview indexing is not disabled: "+robotsDiagnostic(response,body));break;
   }
  }
  if(failures.length)urls=[];
  // Low parallelism bounds edge and runner pressure.
  for(let offset=0;offset<urls.length&&now()<deadline;offset+=6){
   const batch=urls.slice(offset,offset+6);
   const results=await Promise.all(batch.map(async u=>{
    let response,html;
    try{
     response=await request(u.pathname);
     if(response.status===200)html=await response.text();
     else if(response.body)await response.body.cancel().catch(()=>{});
    }catch{return u.pathname+" network/deadline failure";}
    if(response.status!==200)return u.pathname+" HTTP "+response.status;
    const canonical=html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1];
    if(!/text\/html/i.test(response.headers.get("content-type")||"")||
       !/\bnoindex\b/i.test(response.headers.get("x-robots-tag")||"")||
       canonical!==u.href||!html.includes("/__th/v2/site.css"))
     return u.pathname+" candidate identity mismatch";
    return null;
   }));
   failures.push(...results.filter(Boolean));
   if(offset+batch.length<urls.length&&now()>=deadline)
    failures.push("incomplete sweep: deadline exceeded");
  }
  report("Preview routes sweep "+attempt+": "+failures.length+" failures"+
   (failures.length?" — "+failures.slice(0,12).join("; "):""));
  if(!failures.length&&now()<deadline){
   consecutive++;
   if(consecutive===2)return;
  }else consecutive=0;
  if(attempt<attempts&&now()<deadline)await sleep(Math.min(intervalMs,deadline-now()));
 }
 throw Error("Immutable preview routes not consistently ready; production unchanged");
}
