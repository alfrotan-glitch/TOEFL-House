/* Course and admissions pages share the V2 design system without replacing the CMS or admin.
 * No student data is read, stored, or transmitted here; all content is public CMS copy.
 */
// V2_DETAIL_LABELS is compiled from content/ui.json.
function v2SubpageHead(locale,route,title,description,schema,cms){
 const c=V2_COPY[locale],url=V2_ORIGIN+route,clean=v2T(title,200),desc=v2T(description,420);
 const alternate=(localeRoot)=>V2_ORIGIN+localeRoot+(route.startsWith("/fa/")?route.slice(4):route.startsWith("/ps/")?route.slice(4):route.slice(1));
 const course=/^\/(?:fa\/|ps\/)?courses\/([a-z0-9-]+)\/$/.exec(route);
 const hreflangs=[["en","/","en"],["fa-AF","/fa/","fa"],["ps-AF","/ps/","ps"],["x-default","/","en"]].filter(([, ,language])=>!course||!cms||v2AvailableProgram(language,cms,course[1])).map(([tag,root])=>'<link rel="alternate" hreflang="'+tag+'" href="'+alternate(root)+'">').join("");
 const json=JSON.stringify(schema).replace(/</g,"\\u003c");
 const suffix=route.startsWith("/fa/")?route.slice(4):route.startsWith("/ps/")?route.slice(4):route.slice(1);
 return '<!doctype html><html lang="'+c.lang+'" dir="'+c.dir+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+clean+'</title><meta name="description" content="'+desc+'"><meta name="theme-color" content="#faf9f8"><link rel="canonical" href="'+url+'">'+hreflangs+'<link rel="icon" href="'+V2_LOGO+'"><meta property="og:type" content="website"><meta property="og:locale" content="'+V2_OG_LOCALE[locale]+'"><meta property="og:title" content="'+clean+'"><meta property="og:description" content="'+desc+'"><meta property="og:url" content="'+url+'"><meta property="og:image" content="'+V2_ORIGIN+V2_OG+'"><meta property="og:image:alt" content="'+v2T(c.photoSub,180)+'"><meta property="og:site_name" content="The TOEFL House"><meta name="twitter:card" content="summary_large_image">'+v2FontPreload(locale)+'<link rel="stylesheet" href="/__th/v2/site.css?v='+V2_REV+'"><script defer src="/__th/v2/site.js?v='+V2_REV+'"></script><script defer src="/__th/engagement-v1.js"></script><script type="application/ld+json">'+json+'</script></head><body>'+v2Header(c,locale,suffix,cms);
}
function v2SubpageResponse(request,html,locale){
 const preview=new URL(request.url).hostname!=="toeflhouse.pages.dev";
 const h=new Headers({"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-cache, no-store, must-revalidate","Content-Language":V2_COPY[locale].lang,"X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","X-Frame-Options":"DENY","Permissions-Policy":"camera=(), microphone=(), geolocation=()","Content-Security-Policy":"default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://toefl-house-conversions.alfrotan2.workers.dev https://static.cloudflareinsights.com https://cloudflareinsights.com; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://wa.me"});
 if(preview)h.set("X-Robots-Tag","noindex, nofollow, noarchive");
 return new Response(request.method==="HEAD"?null:v2DariEditorial(html,locale),{status:200,headers:h});
}
function v2CoursePage(locale,cms,id){
 const c=V2_COPY[locale],l=V2_DETAIL_LABELS[locale],prefix=v2Prefix(locale);
 if(id==="academic-english")return v2AcademicEnglishPage(locale,cms);
 if(id==="special-speaking"||id==="toefl-preparation")return v2SpecialProgramPage(locale,cms,id);
 const source=locale==="ps"?cms.pashto.programs:cms.main.locales[locale].programs;
 const program=source.find(x=>x.id===id);
 if(!program)return null;
 const ge=id==="general-english"?V2_GENERAL_ENGLISH[locale]:null;
 const text=value=>typeof value==="string"?value.trim():"";
 const cmsTitle=text(program.title),catalogTitle=V2_HOME_COURSE_CARDS[locale]?.[id]?.name||c.onlineLabel;
 // Internal route IDs are not readable titles. Retain a real editable English
 // title while falling back to the localized catalog for missing/slug values.
 const title=ge?ge.heroTitle:((locale==="en"||id==="online-individual-zoom")&&cmsTitle&&cmsTitle.toLowerCase()!==id?cmsTitle:catalogTitle);
 const duration=ge?ge.heroDuration:text(program.duration);
 const highlights=ge?ge.heroSkills:Array.isArray(program.highlights)?program.highlights.filter(x=>text(x)).slice(0,6):[];
 const route=prefix+"courses/"+id+"/";
 const summary=ge?ge.heroIntro:text(program.summary);
 const structured=[{"@context":"https://schema.org","@type":"Course","name":title,"description":summary||title,"provider":{"@type":"EducationalOrganization","name":"The TOEFL House","url":V2_ORIGIN+"/"},"url":V2_ORIGIN+route},{"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":c.name,"item":V2_ORIGIN+prefix},{"@type":"ListItem","position":2,"name":title,"item":V2_ORIGIN+route}]}];
 const meta=ge?{title:ge.seoTitle,description:ge.seoDescription}:null;
 const head=v2SubpageHead(locale,route,meta?meta.title:title+" | The TOEFL House · Kabul",meta?meta.description:summary||title,structured,cms);
 // Never offer a related link to an omitted CMS course; generic course pages
 // return 404 for omissions. Use the same localized names as the catalogue.
 const related=V2_COURSE_IDS.filter(x=>x!==id&&source.some(item=>item.id===x)).slice(0,3).map(x=>'<a class="related-course" href="'+prefix+'courses/'+x+'/">'+v2T(V2_HOME_COURSE_CARDS[locale][x].name)+' <span aria-hidden="true">↗</span></a>').join("");
 const detailText=ge?ge.overview:text(program.details);
 const bodyCopy=ge||detailText!==summary?detailText:"";
 const levels=ge?"":text(program.levels),schedule=text(program.schedule);
 const audience=ge?ge.audience:text(program.recommendedFor)||text(program.recommended);
 const hasDetails=Boolean(bodyCopy||levels||schedule);
 const help='<aside class="detail-aside"><h2>'+v2T(audience?l.who:l.need)+'</h2><p>'+v2T(audience||l.needCopy,450)+'</p><a class="text-link" href="'+prefix+'admissions/?program='+id+'">'+v2T(l.start)+' <span aria-hidden="true">↗</span></a></aside>';
 const overview=hasDetails?'<article><p class="eyebrow">'+v2T(l.curriculum)+'</p><h2>'+v2T(ge?ge.overviewTitle:title)+'</h2>'+(bodyCopy?'<p class="detail-longcopy">'+v2T(bodyCopy,2500)+'</p>':'')+(levels?'<div class="detail-info"><span>'+v2T(l.levels)+'</span><p>'+v2T(levels,400)+'</p></div>':'')+(schedule?'<div class="detail-info"><span>'+v2T(l.schedule)+'</span><p>'+v2T(schedule,450)+'</p></div>':'')+'</article>':'';
 const summaryBox=duration||highlights.length?'<aside class="detail-summary" aria-label="'+v2T(l.curriculum)+'">'+(duration?'<div class="detail-summary-head"><span>'+v2T(l.duration)+'</span><strong>'+v2Short(duration,120)+'</strong></div>':'')+(duration&&highlights.length?'<div class="detail-summary-line"></div>':'')+(highlights.length?'<span class="detail-small-label">'+v2T(l.learn)+'</span><ul>'+highlights.map(x=>'<li>'+v2T(x,190)+'</li>').join("")+'</ul>':'')+'</aside>':'';
 const relatedSection=related?'<section class="detail-related section"><div class="shell"><div class="section-head"><div><p class="eyebrow">'+v2T(l.related)+'</p><h2>'+v2T(l.all)+'</h2></div></div><div class="related-list">'+related+'</div></div></section>':'';
 return head+'<main id="main" class="detail-page">'+
  '<section class="detail-hero"><div class="shell"><nav class="breadcrumbs" aria-label="'+v2T(v2BreadcrumbLabel(locale))+'"><a href="'+prefix+'">'+v2T(c.name)+'</a><span aria-hidden="true">/</span><a href="'+prefix+'#programs">'+v2T(l.back)+'</a><span aria-hidden="true">/</span><span aria-current="page">'+v2T(title)+'</span></nav>'+
  '<div class="detail-grid'+(summaryBox?'':' detail-grid-single')+'"><div class="detail-intro"><span class="eyebrow">'+v2T(l.course)+'</span><h1>'+v2T(title)+'</h1>'+(ge?'<p class="ge-hero-tagline"><strong>'+v2T(ge.heroTagline)+'</strong></p>':'')+(summary?'<p>'+v2T(summary)+'</p>':'')+
  '<div class="detail-actions"><a class="button button-primary button-xl" href="'+prefix+'admissions/?program='+id+'">'+v2T(l.start)+' <span aria-hidden="true">↗</span></a><a class="button button-quiet button-xl" href="https://wa.me/93794357509" rel="noopener noreferrer">'+v2T(l.whatsapp)+'</a></div><div class="detail-disclaimer">'+v2T(l.notice)+'</div>'+(ge?'<a class="text-link ge-pathway-link" href="#ge-pathway">'+v2T(ge.roadmapLink)+' <span aria-hidden="true">↓</span></a>':'')+'</div>'+summaryBox+'</div></div></section>'+
  '<section class="detail-body section"><div class="shell'+(hasDetails?' detail-body-grid':'')+'">'+overview+help+'</div></section>'+
  (ge?v2GeneralEnglish(locale):'')+relatedSection+
  '<section class="final-cta"><div class="shell final-inner"><div><p class="eyebrow">'+v2T(c.finalEyebrow)+'</p><h2>'+v2T(c.finalTitle)+'</h2><p>'+v2T(c.finalText)+'</p></div><a class="button button-white" href="'+prefix+'admissions/?program='+id+'">'+v2T(c.finalCta)+' <span aria-hidden="true">↗</span></a></div></section></main>'+v2Footer(c,locale,cms);
}
// Reviewable, user-confirmed tuition and duration facts. Unknown fees stay unknown.
// V2_ADMISSIONS_FACTS is compiled from content/ui.json.
// V2_ADMISSIONS_FALLBACK is compiled from content/ui.json.
function v2AdmissionsPage(locale,cms){
 const c=V2_COPY[locale],l=V2_DETAIL_LABELS[locale],prefix=v2Prefix(locale),route=prefix+"admissions/";
 const source=locale==="ps"?cms.pashto.programs:cms.main.locales[locale].programs;
 const programs=source.filter(x=>V2_COURSE_IDS.includes(x.id)||x.id==="online-individual-zoom");
 const options=programs.map(p=>{const label=V2_COURSE_IDS.includes(p.id)?V2_HOME_COURSE_CARDS[locale][p.id].name:c.onlineLabel;return '<option value="'+v2T(p.id)+'" data-summary="'+v2T(V2_ADMISSIONS_FACTS[locale]?.[p.id]||"")+'">'+v2T(label||p.title)+'</option>';}).join("");
 const schema=[{"@context":"https://schema.org","@type":"ContactPage","name":l.admissionTitle,"url":V2_ORIGIN+route,"isPartOf":{"@type":"WebSite","name":"The TOEFL House","url":V2_ORIGIN+"/"}}];
 const head=v2SubpageHead(locale,route,l.admissionTitle+" | The TOEFL House",l.admissionIntro,schema,cms);
 return head+'<main id="main" class="admissions-page"><section class="admissions-hero"><div class="shell admissions-grid"><div class="admissions-copy"><p class="eyebrow">'+v2T(l.admissionEyebrow)+'</p><h1>'+v2T(l.admissionTitle)+'</h1><p>'+v2T(l.admissionIntro)+'</p><div class="admissions-benefits"><span>✓ '+v2T(l.free)+'</span><span>✓ '+v2T(l.noEmail)+'</span></div><div class="admissions-photo"><img src="'+V2_IMG_640+'" alt="'+v2T(V2_CAMPUS_ALT[locale])+'" loading="lazy" decoding="async" width="680" height="360"></div></div><div class="admissions-formbox"><span class="form-step">'+v2T(l.free)+'</span><h2>'+v2T(l.formTitle)+'</h2><form id="v2-enquiry-form" data-locale="'+locale+'" data-number="93794357509" action="https://wa.me/93794357509" method="get"><label for="v2-program">'+v2T(l.program)+'</label><select id="v2-program" name="program" required><option value="" disabled selected>'+v2T(l.programPlaceholder)+'</option><option value="undecided">'+v2T(l.need)+'</option>'+options+'</select><p class="program-preview" id="v2-program-preview" role="status" aria-live="polite" hidden></p><label for="v2-format">'+v2T(l.format)+'</label><select id="v2-format" name="format" required><option value="campus">'+v2T(l.campus)+'</option><option value="online">'+v2T(l.online)+'</option></select><label for="v2-when">'+v2T(l.when)+'</label><select id="v2-when" name="when" required><option value="flexible">'+v2T(l.flexible)+'</option><option value="morning">'+v2T(l.morning)+'</option><option value="afternoon">'+v2T(l.afternoon)+'</option></select><button class="button button-primary form-submit" type="submit" disabled>'+v2T(l.submit)+' <span aria-hidden="true">↗</span></button><p id="v2-enquiry-fallback" class="form-privacy">'+v2T(V2_ADMISSIONS_FALLBACK[locale])+' <a href="https://wa.me/93794357509">'+v2T(l.whatsapp)+'</a> · <a href="tel:+93745651844">'+v2T(l.call)+'</a></p><p class="form-privacy">'+v2T(l.formNote)+'</p></form></div></div></section><section class="admission-steps section"><div class="shell"><div class="section-head"><div><p class="eyebrow">'+v2T(l.proof)+'</p><h2>'+v2T(c.whyTitle)+'</h2></div></div><div class="journey-grid">'+l.steps.map((x,i)=>'<div class="journey-step"><span class="step-no">'+String(i+1).padStart(2,"0")+'</span><div class="step-line"></div><h3>'+v2T(x)+'</h3></div>').join("")+'</div></div></section><section class="admission-help"><div class="shell admission-help-inner"><div><p class="eyebrow">'+v2T(c.faqLabel)+'</p><h2>'+v2T(l.need)+'</h2><p>'+v2T(l.needCopy)+'</p></div><div class="admission-help-actions"><a class="button button-primary" href="https://wa.me/93794357509" rel="noopener noreferrer">'+v2T(l.whatsapp)+'</a><a class="button button-quiet" href="tel:+93745651844">'+v2T(l.call)+'</a></div></div></section></main>'+v2Footer(c,locale,cms);
}
// Preserve historic course URLs with an honest, localized availability notice.
// Such pages are noindexed, omitted from the sitemap, and never offer selection.
function v2UnavailableCourse(locale,cms,id){
 const c=V2_COPY[locale],l=V2_DETAIL_LABELS[locale],p=v2Prefix(locale),route=p+"courses/"+id+"/";
 const name=V2_HOME_COURSE_CARDS[locale]?.[id]?.name||c.onlineLabel;
 const copy=(cms.cmsStatus==="fallback"?{en:["Availability cannot be confirmed","Course information is temporarily unavailable. Please contact admissions for current options."],fa:["وضعیت برنامه فعلاً تأیید نمی‌شود","معلومات برنامه موقتاً در دسترس نیست. برای آگاهی از گزینه‌های فعلی با پذیرش تماس بگیرید."],ps:["د پروګرام شتون اوس نه شي تاییدېدای","د پروګرام معلومات لنډمهاله نه شته. د شته انتخابونو لپاره له نوم‌لیکنې سره اړیکه ونیسئ."]}:{en:["Currently unavailable","This program is not currently listed in this language. Please contact admissions for current options."],fa:["فعلاً در دسترس نیست","این برنامه فعلاً در این زبان ارائه نشده است. برای آگاهی از گزینه‌های فعلی با پذیرش تماس بگیرید."],ps:["اوس مهال شتون نه لري","دا پروګرام اوس په دې ژبه کې نه دی لېست شوی. د شته انتخابونو لپاره له نوم‌لیکنې سره اړیکه ونیسئ."]})[locale];
 const head=v2SubpageHead(locale,route,name+" | The TOEFL House",copy[1],[],cms).replace('</head>','<meta name="robots" content="noindex, follow"></head>');
 return head+'<main id="main" class="detail-page"><section class="detail-hero"><div class="shell"><div class="detail-grid detail-grid-single"><div class="detail-intro"><p class="eyebrow">'+v2T(l.course)+'</p><h1>'+v2T(name)+'</h1><h2>'+v2T(copy[0])+'</h2><p>'+v2T(copy[1])+'</p><div class="detail-actions"><a class="button button-primary button-xl" href="'+p+'admissions/">'+v2T(l.need)+' <span aria-hidden="true">↗</span></a><a class="button button-quiet button-xl" href="'+p+'#programs">'+v2T(l.all)+'</a></div></div></div></div></section></main>'+v2Footer(c,locale,cms);
}
async function v2Detail(request,env,locale,kind,id){
 if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
 try{
  const cms=await v2Cms(env);
  const unavailable=kind==="course"&&!v2AvailableProgram(locale,cms,id);
  let body=kind==="admissions"?v2AdmissionsPage(locale,cms):unavailable?v2UnavailableCourse(locale,cms,id):v2CoursePage(locale,cms,id);
  if(!body)return null;
  // The optional score transfer exists only in the isolated tools prototype.
  if(kind==="admissions"&&env?.TOOLS_PLANNER_PREVIEW==="1"&&new URL(request.url).hostname.endsWith(".toeflhouse.pages.dev")){
   body=body.replace('<button class="button button-primary form-submit"',v2ScoreHandoffField(locale)+'<button class="button button-primary form-submit"').replace('</head>','<script defer src="/__th/v2/score-planner.js?v='+V2_SCORE_REV+'"></script></head>');
  }
  const response=v2SubpageResponse(request,body,locale);
  if(unavailable&&!noindex(new URL(request.url).hostname))response.headers.set("X-Robots-Tag","noindex, follow");
  return response;
 }catch{
  // Do not log renderer exceptions: they may contain published record values.
  console.error("V2 subpage render unavailable; preserving original");
  return null;
 }
}
