import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

// A live PUBLIC-HTML probe, not a CMS-content publication or release gate.
// No fetch of /api/content or private CMS data while publication review is open.
export const origin = "https://toeflhouse.com";
const locales = [["", "en", "ltr"], ["/fa", "fa-AF", "rtl"], ["/ps", "ps-AF", "rtl"]];
export const routes = locales.flatMap(([prefix, lang, dir]) =>
  ["/", "/admissions/", "/courses/toefl-preparation/"].map(path => ({path:prefix+path,lang,dir})));
export async function verifyPublicPages(request = fetch) {
  const results = [];
  for (const {path,lang,dir} of routes) {
    const response = await request(origin+path,{
      redirect:"manual",signal:AbortSignal.timeout(20000),
      headers:{"User-Agent":"TOEFLHouseSiteVerification/2.0"}
    });
    assert.equal(response.status,200,"Non-200 canonical route: "+path);
    assert.match(response.headers.get("content-type")||"",/text\/html/i);
    assert.doesNotMatch(response.headers.get("x-robots-tag")||"",/noindex/i,path);
    const html=await response.text();
    assert.ok(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim(),"Missing title: "+path);
    assert.equal((html.match(/<h1\b[^>]*>/gi)||[]).length,1,"Heading count: "+path);
    assert.equal(html.match(/<html\b[^>]*\blang=["']([^"']+)/i)?.[1],lang,"Language: "+path);
    assert.equal(html.match(/<html\b[^>]*\bdir=["']([^"']+)/i)?.[1],dir,"Direction: "+path);
    assert.ok(html.includes('rel="canonical" href="'+origin+path+'"'),"Canonical: "+path);
    results.push({path,status:response.status,lang,dir});
  }
  const sitemap=await request(origin+"/sitemap.xml",{redirect:"manual",signal:AbortSignal.timeout(20000)});
  assert.equal(sitemap.status,200,"Sitemap unavailable");
  const urls=[...(await sitemap.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  assert.ok(urls.length>=81,"Sitemap below known public baseline");
  assert.equal(new Set(urls).size,urls.length,"Duplicate sitemap URLs");
  assert.ok(urls.every(url=>new URL(url).origin===origin),"Unexpected sitemap origin");
  for(const {path} of routes)assert.ok(urls.includes(origin+path),"Missing sitemap route "+path);
  return {host:origin,results,sitemapUrls:urls.length,publicCms:{status:"BLOCKED",reason:"Field/value classification and approved publication verification required; no live CMS response requested"}};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log(JSON.stringify(await verifyPublicPages(),null,2));
}
