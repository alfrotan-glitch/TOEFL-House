#!/usr/bin/env python3
"""Supplemental release evidence check. Read-only; never deploys or authorizes release."""
import argparse, json, os, re, subprocess, sys
from pathlib import Path
from datetime import datetime, timezone
REPO="alfrotan-glitch/TOEFL-House"
WORKFLOWS=("TOEFL House V2 — Production Quality Gate",
 "TOEFL House V2 Production Full Acceptance",
 "EAP academic program — three-language browser acceptance")
REVIEWS={
 "integration":"Review exact current source and cache-write boundaries",
 "staging_identity":"Immutable preview ID and exact tested artifact digest",
 "browser":"Three languages, mobile/desktop, keyboard and synthetic admissions",
 "seo":"Full preview SEO report with canonical origin and noindex",
 "privacy":"Synthetic account isolation, authorization, cookies, cache and CSRF",
 "performance":"Repeated slow-network baseline/candidate; field metrics separately",
 "rollback":"Known-good deployment ID, bindings and data compatibility",
 "approval":"Human release approval for the exact candidate"}
def workflow_checks(runs,sha):
 result={}
 for name in WORKFLOWS:
  rows=[r for r in runs if r.get("workflowName")==name and r.get("headSha")==sha and r.get("headBranch")=="main" and r.get("event") in ("push","workflow_dispatch")]
  latest=max(rows,key=lambda r:(r.get("createdAt",""),r.get("databaseId",0)),default={})
  result[name]={"pass":latest.get("status")=="completed" and latest.get("conclusion")=="success","run_id":latest.get("databaseId"),"status":latest.get("status"),"conclusion":latest.get("conclusion"),"url":latest.get("url")}
 return result
def evidence_checks(evidence,sha):
 out={"exact_sha":evidence.get("sha")==sha};rows=evidence.get("reviews",{})
 for name in REVIEWS:
  r=rows.get(name,{}) if isinstance(rows,dict) else {}
  ref=r.get("reference","") if isinstance(r,dict) else ""
  out[name]=isinstance(r,dict) and r.get("status")=="pass" and isinstance(ref,str) and bool(ref.strip()) and ref.strip().upper() not in {"TODO","TBD","N/A"}
 return out
def template():
 return {"sha":"REPLACE_WITH_FULL_MAIN_SHA","reviews":{k:{"status":"pending","reference":"","requirement":v} for k,v in REVIEWS.items()}}
def call(args,cwd):
 p=subprocess.run(args,cwd=cwd,env={**os.environ,"GIT_OPTIONAL_LOCKS":"0","GH_PROMPT_DISABLED":"1","GIT_TERMINAL_PROMPT":"0"},capture_output=True,text=True,timeout=60)
 if p.returncode:raise ValueError(f"{args[0]} command failed (exit {p.returncode})")
 return p.stdout.strip()
def collect(repo,evidence_path,online):
 result={"repository":REPO,"generated_at":datetime.now(timezone.utc).isoformat(),"scope":"Supplemental evidence only; manual references not independently verified.","ready_for_operator_review":False,"checks":{}}
 c=result["checks"]
 try:
  root=Path(call(["git","rev-parse","--show-toplevel"],repo)).resolve()
  sha=call(["git","rev-parse","HEAD"],root)
  if not re.fullmatch("[0-9a-f]{40}",sha):raise ValueError("Invalid SHA")
  result["sha"]=sha
  c["clean_checkout"]=not call(["git","status","--porcelain","--untracked-files=all"],root)
  remote=call(["git","remote","get-url","origin"],root).rstrip("/").removesuffix(".git")
  c["expected_origin"]=remote in {"https://github.com/"+REPO,"git@github.com:"+REPO,"ssh://git@github.com/"+REPO}
  c["source_syntax"]={}
  for name in ("landing.mjs","guides.mjs","build.mjs"):
   rel="cloudflare/site-v2/"+name
   try:
    call(["git","ls-files","--error-unmatch",rel],root)
    f=root/rel
    if not f.is_file() or f.resolve()!=f:raise ValueError("Invalid source")
    call(["node","--check",str(f)],root)
    c["source_syntax"][rel]=True
   except (OSError,ValueError,subprocess.TimeoutExpired):c["source_syntax"][rel]=False
  c["tracked_css"]=True
  for name in ("site.css","editorial.css"):
   rel="cloudflare/site-v2/"+name
   try:
    call(["git","ls-files","--error-unmatch",rel],root)
    f=root/rel
    c["tracked_css"] &= f.is_file() and f.resolve()==f and f.stat().st_size>0
   except (OSError,ValueError,subprocess.TimeoutExpired):c["tracked_css"]=False
  c["remote_main_matches"]=False
  c["workflows"]=workflow_checks([],sha)
  if online and c["expected_origin"]:
   c["remote_main_matches"]=call(["gh","api",f"repos/{REPO}/branches/main","--jq",".commit.sha"],root)==sha
   runs=json.loads(call(["gh","run","list","--repo",REPO,"--commit",sha,"--limit","100","--json","workflowName,headSha,headBranch,event,status,conclusion,databaseId,createdAt,url"],root))
   c["workflows"]=workflow_checks(runs,sha)
  c["manual_evidence"]=evidence_checks(json.loads(evidence_path.read_text()) if evidence_path else {},sha)
  result["ready_for_operator_review"]=all([c["clean_checkout"],c["expected_origin"],c["tracked_css"],c["remote_main_matches"],all(c["source_syntax"].values()),all(r["pass"] for r in c["workflows"].values()),all(c["manual_evidence"].values())])
 except (OSError,ValueError,TypeError,AttributeError,subprocess.TimeoutExpired) as e:result["error"]=str(e)
 return result
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument("--repo",type=Path,default=Path.cwd());p.add_argument("--evidence",type=Path);p.add_argument("--online",action="store_true");p.add_argument("--output",type=Path);p.add_argument("--template",action="store_true")
 a=p.parse_args()
 if a.template:print(json.dumps(template(),indent=2));return 0
 if a.output:
  root=Path(call(["git","rev-parse","--show-toplevel"],a.repo)).resolve()
  if a.output.resolve().is_relative_to(root) or a.output.exists():p.error("output must be new and outside checkout")
 r=collect(a.repo,a.evidence,a.online);s=json.dumps(r,ensure_ascii=False,indent=2)
 if a.output:
  with a.output.open("x",encoding="utf-8") as f:f.write(s+"\n")
 print(s);return int(not r["ready_for_operator_review"])
if __name__=="__main__":sys.exit(main())
