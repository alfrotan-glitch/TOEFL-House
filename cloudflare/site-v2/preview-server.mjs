#!/usr/bin/env node
/**
 * Isolated Preview HTTP Server for Project A — TOEFL House Public Website.
 *
 * Runs the exact compiled Cloudflare Pages Worker (`cloudflare/site-v2/dist/_worker.js`)
 * on an isolated HTTP port (`0.0.0.0:8788` by default) with:
 * - Real verified `CAMPUS_ASSETS` WebP bindings (`toefl-campus-640.webp`, `toefl-campus-1536.webp`)
 * - Authentic pinned OFL Vazirmatn 33.003 WOFF2 font in Worker cache (`/__th/v2/font/vazirmatn-33.003.woff2`)
 * - Read-only `CMS_DB` D1 binding (hydrated from public `https://toeflhouse.com/api/content` when reachable,
 *   or deterministic trilingual 7-program fixture in offline sandboxes)
 * - Safe read-only `LEGACY_CMS` stub for `/admin/`, `/api/admin/*`, `/__th/engagement-v1.js`, and `/assets/aistudio/*`
 *
 * Zero private ERP dependencies, zero write mutations, and strict preview `noindex` isolation.
 */
import http from "node:http";
import zlib from "node:zlib";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import worker from "./dist/_worker.js";
import { createCampusAssetWorker } from "./campus-assets/serve.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HOST = process.env.HOST || "0.0.0.0";
const PORT = Number(process.env.PORT || 8788);
const ALLOW_PREVIEW_IFRAME = process.env.TOEFL_ARENA_PREVIEW_IFRAME === "1";

const FONT_UPSTREAM =
  "https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/fonts/webfonts/Vazirmatn%5Bwght%5D.woff2";

const [fontB64, campus640, campus1536] = await Promise.all([
  readFile(path.join(__dirname, "vendor-font", "Vazirmatn-33.003.woff2.base64"), "utf8"),
  readFile(path.join(__dirname, "campus-assets", "toefl-campus-640.webp")),
  readFile(path.join(__dirname, "campus-assets", "toefl-campus-1536.webp"))
]);
const fontBytes = Buffer.from(fontB64.trim(), "base64");

// Intercept pinned OFL Dari font fetch so `serveDariFont` verifies SHA-256 locally without external CDN flakiness
const nativeFetch = globalThis.fetch.bind(globalThis);
globalThis.fetch = async function previewFetch(input, init) {
  const targetUrl = typeof input === "string" ? input : input instanceof URL ? input.href : input?.url;
  if (targetUrl === FONT_UPSTREAM) {
    return new Response(fontBytes, {
      status: 200,
      headers: {
        "Content-Type": "font/woff2",
        "Content-Length": String(fontBytes.byteLength)
      }
    });
  }
  return nativeFetch(input, init);
};

const ALL_IDS = [
  "general-english",
  "academic-english",
  "toefl-preparation",
  "special-speaking",
  "professional-writing",
  "teacher-training",
  "online-individual-zoom"
];

let cmsMain = {
  locales: {
    en: {
      programs: [
        { id: "general-english", title: "General English", summary: "A structured five-stage pathway integrating speaking, listening, reading, writing, vocabulary and grammar.", duration: "Pre-Starter: 1 mo · Other levels: 2 mo" },
        { id: "academic-english", title: "Academic English", summary: "Develop academic reading, lecture listening, seminar discussion and research writing across four EAP levels.", duration: "2 months per level" },
        { id: "toefl-preparation", title: "TOEFL Preparation", summary: "Four-month preparation for the updated 2026 TOEFL iBT across Reading, Listening, Writing and Speaking.", duration: "4 months" },
        { id: "special-speaking", title: "Special Speaking", summary: "Two-month fluency and grammar-in-conversation semester. Total semester fee: AFN 2,000.", duration: "2 months" },
        { id: "professional-writing", title: "Professional Writing", summary: "Clear, accurate English writing for academic essays, statements of purpose and workplace correspondence.", duration: "2 months" },
        { id: "teacher-training", title: "Teacher Training", summary: "Practical ELT methodology, lesson planning, communicative classroom management and observed micro-teaching.", duration: "2 months" },
        { id: "online-individual-zoom", title: "Private Online Classes", summary: "Live one-to-one Google Meet instruction tailored to your level, goal and time zone.", duration: "By arrangement" }
      ],
      stats: {
        graduates: "16,000+",
        graduatesLabel: "Graduates since 2013",
        toeflTakers: "1,250+",
        toeflLabel: "TOEFL test-takers guided",
        universityAdmissions: "100+",
        universityLabel: "University admissions worldwide"
      },
      faq: {
        items: [
          { q: "Is the placement assessment free?", a: "Yes. The English placement assessment is free and helps determine a suitable starting level." },
          { q: "Do I need an email address to contact admissions?", a: "No. You can ask about programs, request placement and discuss registration via WhatsApp or phone without an email address." },
          { q: "Can I take private English lessons online?", a: "Yes. Live one-to-one online English classes can be arranged for learners in Kabul or abroad." }
        ]
      }
    },
    fa: {
      programs: ALL_IDS.map((id) => ({
        id,
        title: id,
        summary: "برنامهٔ منظم آموزشی در تافل هاوس با ارزیابی رایگان تعیین سطح.",
        duration: id === "toefl-preparation" ? "۴ ماه" : "۲ ماه"
      })),
      stats: {
        graduates: "۱۶٬۰۰۰+",
        graduatesLabel: "فارغان از سال ۲۰۱۳",
        toeflTakers: "۱٬۲۵۰+",
        toeflLabel: "داوطلبان رهنمایی‌شدهٔ تافل",
        universityAdmissions: "۱۰۰+",
        universityLabel: "پذیرش دانشگاهی در جهان"
      },
      faq: {
        items: [
          { q: "آیا تعیین سطح رایگان است؟", a: "بلی، ارزیابی تعیین سطح رایگان است تا سطح مناسب آغاز مشخص شود." },
          { q: "آیا داشتن ایمیل ضروری است؟", a: "نخیر، بدون ایمیل می‌توانید از طریق واتساپ یا تماس تلفنی هماهنگی کنید." },
          { q: "آیا صنف آنلاین هم دارید؟", a: "بلی، صنف‌های خصوصی یک‌به‌یک آنلاین با هماهنگی قبلی برگزار می‌شود." }
        ]
      }
    }
  }
};

let cmsPashto = {
  programs: ALL_IDS.map((id) => ({
    id,
    title: id,
    summary: "په تافل هاوس کې منظم ښوونیز پروګرام د سویې له وړیا ارزونې سره.",
    duration: id === "toefl-preparation" ? "څلور میاشتې" : "دوه میاشتې"
  })),
  statistics: [
    { value: "۱۶٬۰۰۰+", label: "له ۲۰۱۳ راهیسې زده‌کوونکي" },
    { value: "۱٬۲۵۰+", label: "روزل شوي TOEFL نوماندان" },
    { value: "۱۰۰+", label: "په نړیوالو پوهنتونونو کې منل شوي" }
  ],
  faq: {
    items: [
      { q: "آیا د سویې ارزونه وړیا ده؟", a: "هو، د سویې ارزونه وړیا ده څو ستاسو د پیل مناسبه کچه وټاکل شي." },
      { q: "آیا ایمیل اړین دی؟", a: "نه، له ایمیل پرته د واټساپ یا تلیفون له لارې اړیکه نیولی شئ." },
      { q: "آیا آنلاین زده‌کړه شته؟", a: "هو، ځانګړي یو په یو آنلاین درسونه د مخکینۍ همغږۍ له مخې برابرېږي." }
    ]
  }
};

// Minimal valid baseline JPEG fallback when running in an offline sandbox
const OFFLINE_JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  "base64"
);

const upstreamAssetCache = new Map();

async function tryHydrateUpstreamAssets() {
  if (process.env.TOEFL_PREVIEW_OFFLINE === "1") return;
  try {
    const res = await fetch("https://toeflhouse.com/api/content", { signal: AbortSignal.timeout(4000) });
    if (res.ok) {
      const json = await res.json();
      if (json?.locales?.en && json?.locales?.fa) cmsMain = { locales: { en: json.locales.en, fa: json.locales.fa } };
      if (json?.locales?.ps) cmsPashto = json.locales.ps;
    }
    for (const assetPath of [
      "/assets/aistudio/FB_IMG_1793645643808_dad823ce.jpg",
      "/assets/aistudio/teacher-training-poster.webp",
      "/assets/aistudio/campus-640_c222a08a.webp",
      "/assets/aistudio/campus-960_85648e8f.webp"
    ]) {
      const a = await fetch("https://toeflhouse.com" + assetPath, { signal: AbortSignal.timeout(5000) });
      if (a.ok) {
        upstreamAssetCache.set(assetPath, {
          bytes: Buffer.from(await a.arrayBuffer()),
          type: a.headers.get("content-type") || (assetPath.endsWith(".webp") ? "image/webp" : "image/jpeg")
        });
      }
    }
  } catch {
    // Offline sandbox environment; deterministic local fixtures remain active.
  }
}

await tryHydrateUpstreamAssets();
// Qualification must measure the actual public derivatives, never a tiny offline placeholder.
if(process.env.CI==="true"&&process.env.TOEFL_PREVIEW_OFFLINE!=="1")for(const p of ["/assets/aistudio/campus-640_c222a08a.webp","/assets/aistudio/campus-960_85648e8f.webp"]){
 const asset=upstreamAssetCache.get(p);if(!asset||asset.type.split(";")[0]!=="image/webp"||asset.bytes.length<4096||asset.bytes.toString("ascii",0,4)!=="RIFF"||asset.bytes.toString("ascii",8,12)!=="WEBP")throw Error("Missing real campus qualification asset: "+p);
}

const campusWorker = createCampusAssetWorker({
  "/assets/campus/toefl-campus-640.webp": campus640,
  "/assets/campus/toefl-campus-1536.webp": campus1536,
  "/assets/campus/intensive-announcement-540.webp": Buffer.from((await readFile(new URL("./campus-assets/intensive-announcement-540.webp.b64", import.meta.url), "utf8")).trim(), "base64"),
  "/assets/campus/intensive-announcement-1080.webp": Buffer.from((await readFile(new URL("./campus-assets/intensive-announcement-1080.webp.b64", import.meta.url), "utf8")).trim(), "base64")
});

const legacyCmsStub = {
  async fetch(request) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (p === "/__th/engagement-v1.js") {
      return new Response("/* isolated preview read-only analytics stub */\n", {
        status: 200,
        headers: {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
          "X-Robots-Tag": "noindex, nofollow"
        }
      });
    }
    if (p === "/admin" || p === "/admin/") {
      return new Response("<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><title>CMS Admin (Preview Stub)</title></head><body><h1>Protected CMS Shell</h1></body></html>", {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow, noarchive",
          "Cache-Control": "no-store"
        }
      });
    }
    if (p.startsWith("/api/admin")) {
      return new Response(JSON.stringify({ error: "Authentication required" }), {
        status: 401,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "X-Robots-Tag": "noindex, nofollow, noarchive",
          "Cache-Control": "no-store"
        }
      });
    }
    if (p.startsWith("/assets/aistudio/")) {
      const cached = upstreamAssetCache.get(p);
      const acceptsWebp = /\bimage\/webp\b/i.test(request.headers.get("accept") || "");
      const isWebp = p.endsWith(".webp") || (ALLOW_PREVIEW_IFRAME && acceptsWebp);
      const bytes = cached ? cached.bytes : isWebp ? campus640 : OFFLINE_JPEG;
      const type = cached ? cached.type : isWebp ? "image/webp" : "image/jpeg";
      return new Response(request.method === "HEAD" ? null : bytes, {
        status: 200,
        headers: {
          "Content-Type": type,
          "Content-Length": String(bytes.byteLength),
          "Cache-Control": "public, max-age=31536000, immutable",
          "X-Content-Type-Options": "nosniff"
        }
      });
    }
    return new Response("Not Found", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex, nofollow" }
    });
  }
};

const facultyDir = path.join(__dirname, "faculty-assets");
const facultyFiles = (await readdir(facultyDir, { withFileTypes: true }).catch(() => []))
  .filter((d) => d.isFile() && /\.(?:webp|jpe?g|png)(?:\.b64)?$/i.test(d.name))
  .map((d) => d.name)
  .sort();
const facultyAssetsMap = Object.fromEntries(
  await Promise.all(
    facultyFiles.map(async (name) => [
      `/assets/faculty/${name.replace(/\.b64$/, "")}`,
      {
        bytes: name.endsWith(".b64") ? Buffer.from((await readFile(path.join(facultyDir, name), "utf8")).trim(), "base64") : await readFile(path.join(facultyDir, name)),
        type: /\.webp$/i.test(name) ? "image/webp" : /\.png$/i.test(name) ? "image/png" : "image/jpeg"
      }
    ])
  )
);

const assetsStub = {
  async fetch(request) {
    const p = new URL(request.url).pathname;
    if (!Object.hasOwn(facultyAssetsMap, p)) {
      return new Response("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    const { bytes, type } = facultyAssetsMap[p];
    return new Response(request.method === "HEAD" ? null : bytes, {
      status: 200,
      headers: {
        "Content-Type": type,
        "Content-Length": String(bytes.byteLength)
      }
    });
  }
};

const env = {
  ASSETS: assetsStub,
  CAMPUS_ASSETS: campusWorker,
  LEGACY_CMS: legacyCmsStub,
  CMS_DB: {
    prepare(sql) {
      return {
        async first() {
          const isPashto = sql.includes("pashto_content");
          return {
            body: JSON.stringify(isPashto ? cmsPashto : cmsMain),
            revision: isPashto ? 21 : 40
          };
        }
      };
    }
  }
};

const server = http.createServer(async (req, res) => {
  try {
    const rawHost = req.headers.host || `127.0.0.1:${PORT}`;
    const proto = req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
    const fullUrl = `${proto}://${rawHost}${req.url || "/"}`;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (Array.isArray(v)) headers.set(k, v.join(", "));
      else if (typeof v === "string") headers.set(k, v);
    }
    const method = req.method || "GET";
    const chunks = [];
    if (!["GET", "HEAD"].includes(method)) {
      for await (const c of req) chunks.push(c);
    }
    const cfReq = new Request(fullUrl, {
      method,
      headers,
      body: chunks.length ? Buffer.concat(chunks) : undefined
    });
    const cfRes = await worker.fetch(cfReq, env, { waitUntil() {} });
    res.statusCode = cfRes.status;
    for (const [k, v] of cfRes.headers.entries()) {
      if (ALLOW_PREVIEW_IFRAME && k.toLowerCase() === "x-frame-options") continue;
      if (ALLOW_PREVIEW_IFRAME && k.toLowerCase() === "content-security-policy") {
        res.setHeader(k, v.replace(/;\s*frame-ancestors\s+'none'/gi, ""));
        continue;
      }
      res.setHeader(k, v);
    }
    const buf = Buffer.from(await cfRes.arrayBuffer());
    const ctype = (cfRes.headers.get("content-type") || "").toLowerCase();
    const acceptEnc = (req.headers["accept-encoding"] || "").toLowerCase();
    const isCompressible =
      buf.byteLength >= 512 &&
      !cfRes.headers.has("content-encoding") &&
      /^(text\/|application\/(?:javascript|json|xml|ld\+json)|image\/svg\+xml)/.test(ctype);
    if (isCompressible && /\bbr\b/.test(acceptEnc)) {
      const compressed = zlib.brotliCompressSync(buf, {
        params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 }
      });
      res.setHeader("Content-Encoding", "br");
      res.setHeader("Vary", "Accept-Encoding");
      res.setHeader("Content-Length", String(compressed.byteLength));
      res.end(method === "HEAD" ? undefined : compressed);
      return;
    }
    if (isCompressible && /\bgzip\b/.test(acceptEnc)) {
      const compressed = zlib.gzipSync(buf, { level: 6 });
      res.setHeader("Content-Encoding", "gzip");
      res.setHeader("Vary", "Accept-Encoding");
      res.setHeader("Content-Length", String(compressed.byteLength));
      res.end(method === "HEAD" ? undefined : compressed);
      return;
    }
    res.setHeader("Content-Length", String(buf.byteLength));
    res.end(method === "HEAD" ? undefined : buf);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("Preview error: " + String(err));
  }
});

server.listen(PORT, HOST, () => {
  console.log(
    JSON.stringify({
      status: "listening",
      host: HOST,
      port: PORT,
      previewIframeAllowed: ALLOW_PREVIEW_IFRAME,
      upstreamAssetsCached: upstreamAssetCache.size
    })
  );
});
