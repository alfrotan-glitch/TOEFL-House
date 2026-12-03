import { setTimeout as delay } from "node:timers/promises";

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
       locs.length!==81||new Set(locs).size!==81||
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
