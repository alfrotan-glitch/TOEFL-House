#!/usr/bin/env python3
"""Read-only SEO check for TOEFL House. Python standard library only.
Use --base for a deployed site, --canonical-origin for its public canonical host.
Checks fixed public guide routes plus local sitemap; no login or form submissions."""
import argparse, json, re, sys, time
from html.parser import HTMLParser
from urllib.parse import urlsplit, urljoin
from urllib.request import Request, build_opener, HTTPRedirectHandler
import xml.etree.ElementTree as ET

LOCALES={"en":"/","fa-AF":"/fa/","ps-AF":"/ps/"}
GUIDES=("english-courses-kabul","intensive-english-course","english-for-beginners","learn-english-online","daily-english-study-plan","english-grammar-practice","english-vocabulary-practice","english-pronunciation-practice","english-listening-practice","speaking-practice","academic-reading-writing","toefl-ibt-2026","everyday-english-conversation","english-job-interview","got-it-series","active-skills-for-reading","longman-academic-writing","contemporary-topics")
class Page(HTMLParser):
 def __init__(self):
  super().__init__(convert_charrefs=True)
  self.canon=[];self.alts={};self.dup=[];self.robots=[];self.desc=[];self.titles=[];self.title=False;self.h1=0;self.lang="";self.direction="";self.ld=[];self.script=None;self.links=[];self.in_head=False
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=="head":self.in_head=True
  if tag=="html":self.lang=a.get("lang","");self.direction=a.get("dir","")
  if tag=="h1":self.h1+=1
  if tag=="a" and a.get("href"):self.links.append(a["href"])
  if tag=="title" and self.in_head:self.title=True;self.titles.append("")
  if tag=="link" and self.in_head:
   rel=a.get("rel","").lower().split()
   if "canonical" in rel:self.canon.append(a.get("href",""))
   if "alternate" in rel and "hreflang" in a:
    key=a["hreflang"].lower()
    if key in self.alts:self.dup.append(key)
    self.alts[key]=a.get("href","")
  if tag=="meta" and self.in_head:
   name=a.get("name","").lower()
   if name in ("robots","googlebot","bingbot"):self.robots.append(a.get("content",""))
   if name=="description":self.desc.append(a.get("content",""))
  if tag=="script" and a.get("type","").lower()=="application/ld+json":self.script=""
 def handle_data(self,data):
  if self.title:self.titles[-1]+=data
  if self.script is not None:self.script+=data
 def handle_endtag(self,tag):
  if tag=="head":self.in_head=False
  if tag=="title":self.title=False
  if tag=="script" and self.script is not None:self.ld.append(self.script);self.script=None

def check_page(html,headers,origin,locale,suffix,preview):
 p=Page();p.feed(html);p.close()
 expected=origin+LOCALES[locale]+suffix
 errors=[]
 def check(condition,msg):
  if not condition:errors.append(msg)
 check(p.canon==[expected],"canonical mismatch")
 check(len(p.titles)==1 and bool(p.titles[0].strip()),"missing/duplicate title")
 check(len(p.desc)==1 and bool(p.desc[0].strip()),"missing/duplicate description")
 check(p.h1==1,"expected exactly one H1")
 check(p.lang.lower() in (locale.lower(),locale.split("-")[0].lower()),"incorrect html language")
 check(p.direction==("ltr" if locale=="en" else "rtl"),"incorrect html direction")
 check(not p.dup,"duplicate hreflang")
 for l,path in LOCALES.items():check(p.alts.get(l.lower())==origin+path+suffix,"hreflang "+l+" mismatch")
 if "x-default" in p.alts:check(p.alts["x-default"]==origin+"/"+suffix,"x-default mismatch")
 noindex=bool(re.search(r"\b(?:noindex|none)\b"," ".join(p.robots+[headers.get("X-Robots-Tag","")]),re.I))
 check(noindex==preview,"unexpected indexing policy")
 check(bool(p.ld),"missing JSON-LD")
 types=set()
 def walk(v):
  if isinstance(v,dict):
   t=v.get("@type",[])
   if isinstance(t,str):types.add(t)
   elif isinstance(t,list):types.update(x for x in t if isinstance(x,str))
   for x in v.values():walk(x)
  elif isinstance(v,list):
   for x in v:walk(x)
 for raw in p.ld:
  try:walk(json.loads(raw))
  except (ValueError,RecursionError):errors.append("invalid JSON-LD")
 if suffix=="guides/":
  check("CollectionPage" in types,"missing CollectionPage")
  check("ItemList" in types,"missing ItemList (phase IV)")
  links={urljoin(expected,x) for x in p.links}
  for s in GUIDES:check(origin+LOCALES[locale]+"guides/"+s+"/" in links,"missing visible guide link: "+s)
 elif suffix.startswith("guides/"):
  check("Article" in types,"missing Article")
  check("BreadcrumbList" in types,"missing BreadcrumbList")
 return errors,p

class NoRedirect(HTTPRedirectHandler):
 def redirect_request(self,*args,**kwargs):return None

def main():
 ap=argparse.ArgumentParser(description=__doc__)
 ap.add_argument("--base");ap.add_argument("--canonical-origin")
 ap.add_argument("--preview",action="store_true");ap.add_argument("--full",action="store_true")
 ap.add_argument("--delay",type=float,default=.3);ap.add_argument("--output")
 ap.add_argument("--self-test",action="store_true")
 a=ap.parse_args()
 if a.self_test:
  origin="https://example.invalid"
  alt="".join(f'<link rel="alternate" hreflang="{l}" href="{origin+path}">' for l,path in LOCALES.items())
  html=f'<html lang="en" dir="ltr"><head><title>Test</title><meta name="description" content="Example"><link rel="canonical" href="{origin}/">{alt}<script type="application/ld+json">{{"@type":"WebPage"}}</script></head><body><h1>Test</h1></body></html>'
  assert not check_page(html,{},origin,"en","",False)[0]
  assert check_page(html,{"X-Robots-Tag":"noindex"},origin,"en","",False)[0]
  assert not check_page(html,{"X-Robots-Tag":"noindex"},origin,"en","",True)[0]
  assert check_page(html.replace('hreflang="fa-AF"','hreflang="en"'),{},origin,"en","",False)[0]
  assert check_page(html.replace('{"@type":"WebPage"}','{bad}'),{},origin,"en","",False)[0]
  assert check_page(html.replace('<h1>Test</h1>',''),{},origin,"en","",False)[0]
  print("6 SEO parser assertions passed");return 0
 if not a.base:ap.error("--base required")
 base=a.base.rstrip("/");origin=(a.canonical_origin or base).rstrip("/")
 for u in (base,origin):
  p=urlsplit(u)
  if p.scheme not in ("http","https") or not p.hostname or p.path or p.query or p.fragment or p.username:ap.error("Supply an origin only, without credentials or path")
 if a.delay<0:ap.error("delay cannot be negative")
 opener=build_opener(NoRedirect())
 def get(path):
  time.sleep(a.delay)
  with opener.open(Request(base+path,headers={"User-Agent":"TOEFLHouse-SEO-QA/1.0"}),timeout=15) as r:
   data=r.read(4_000_001)
   if len(data)>4_000_000:raise ValueError("response exceeds limit")
   return data,r.headers
 results=[];titles={}
 suffixes=["","guides/"]+["guides/"+s+"/" for s in (GUIDES if a.full else ("english-for-beginners","toefl-ibt-2026","speaking-practice"))]
 for locale,prefix in LOCALES.items():
  for suffix in suffixes:
   path=prefix+suffix
   try:
    data,h=get(path)
    if "text/html" not in h.get("Content-Type","").lower():raise ValueError("not HTML")
    errors,p=check_page(data.decode("utf-8"),h,origin,locale,suffix,a.preview)
    if p.titles:
     title=p.titles[0].strip()
     if title in titles:errors.append("duplicate page title with "+titles[title])
     titles[title]=path
   except (OSError,ValueError) as e:errors=[str(e)]
   results.append({"path":path,"errors":errors})
   print(("FAIL" if errors else "PASS"),path, "; ".join(errors),flush=True)
 if not a.preview:
  errors=[]
  try:
   data,h=get("/sitemap.xml");root=ET.fromstring(data)
   ns="{http://www.sitemaps.org/schemas/sitemap/0.9}"
   if root.tag!=ns+"urlset":raise ValueError("expected direct urlset; sitemap index needs separate review")
   urls=[x.text for x in root.findall(ns+"url/"+ns+"loc")]
   if len(urls)!=len(set(urls)):errors.append("duplicate sitemap URLs")
   for l,p in LOCALES.items():
    for suffix in suffixes:
     if origin+p+suffix not in urls:errors.append("missing sitemap URL: "+p+suffix)
   if any(not u or not u.startswith(origin+"/") for u in urls):errors.append("noncanonical sitemap origin")
  except (OSError,ValueError,ET.ParseError) as e:errors.append(str(e))
  results.append({"path":"/sitemap.xml","errors":errors})
  print(("FAIL" if errors else "PASS"),"/sitemap.xml","; ".join(errors))
  # robots.txt is read for presence and sitemap declaration, not a full robots evaluator.
  errors=[]
  try:
   data,h=get("/robots.txt");text=data.decode("utf-8")
   if not any(line.strip().lower().startswith("sitemap:") and line.split(":",1)[1].strip()==origin+"/sitemap.xml" for line in text.splitlines()):errors.append("canonical Sitemap declaration absent")
  except (OSError,ValueError) as e:errors.append(str(e))
  results.append({"path":"/robots.txt","errors":errors})
  print(("FAIL" if errors else "PASS"),"/robots.txt","; ".join(errors))
 report={"base":base,"preview":a.preview,"checks":results}
 if a.output:
  with open(a.output,"w",encoding="utf-8") as f:json.dump(report,f,ensure_ascii=False,indent=2)
 failed=sum(bool(x["errors"]) for x in results)
 print(f"{len(results)-failed}/{len(results)} checks passed")
 return int(bool(failed))
if __name__=="__main__":sys.exit(main())
