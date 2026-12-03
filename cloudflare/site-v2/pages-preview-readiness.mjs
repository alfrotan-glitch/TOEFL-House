import { setTimeout as delay } from "node:timers/promises";

// Deployment success alone does not establish HTTP readiness. Never fall
// back to live production or relax the existing complete acceptance suite.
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
   }else if(!/^Disallow: \/\s*$/m.test(body)){
    throw Error("Preview indexing is not disabled");
   }
  }
  report("Preview readiness "+attempt+"/"+attempts+": "+last);
  if(!transient)return;
  if(attempt<attempts)await sleep(intervalMs);
 }
 throw Error("Immutable preview not ready after "+attempts+" attempts: "+last);
}
