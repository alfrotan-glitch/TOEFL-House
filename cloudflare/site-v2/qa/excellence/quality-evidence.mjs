// Internal evidence rubric; never bundled or used to bypass release gates.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
export const FRAME=JSON.parse(readFileSync(new URL("./quality-framework.json",import.meta.url),"utf8"));
const reference=s=>typeof s==="string"&&s.trim().length>0&&!/^(?:todo|tbd|n\/a|pending|placeholder|example)$/i.test(s.trim());
const evidence=x=>Array.isArray(x)&&x.length>0&&x.every(reference);
export function evaluate(record,commit){
 const issues=[];let points=0;
 if(typeof commit!=="string"||!/^[a-f0-9]{40}$/.test(commit)||record?.commit!==commit)issues.push("commit_not_verified");
 for(const c of FRAME.criteria){
  const v=record?.criteria?.[c.id];
  if(!v||typeof v.score!=="number"||!Number.isFinite(v.score)||v.score<0||v.score>100||!reference(v.reviewer)||!evidence(v.evidence)){issues.push("unverified:"+c.id);continue}
  points+=c.weight*v.score/100;
 }
 for(const id of FRAME.mandatory){
  const v=record?.mandatory?.[id];
  if(v?.status!=="pass"||!evidence(v.evidence))issues.push("mandatory:"+id);
 }
 if(points<FRAME.threshold)issues.push("threshold");
 return {documented_points:Math.round(points*100)/100,max:1000,ready_on_declared_evidence:issues.length===0,issues,warning:"Declared evidence only; independent verification required. Not release authorization."};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [file,commit]=process.argv.slice(2);
  if(!file||!commit)throw Error("Usage: node quality-evidence.mjs evidence.json FULL_SHA");
  const r=evaluate(JSON.parse(readFileSync(file,"utf8")),commit);
  console.log(JSON.stringify(r,null,2));process.exitCode=r.ready_on_declared_evidence?0:1;
 }catch(e){console.error("Evidence check failed:",e.message);process.exitCode=1;}
}
