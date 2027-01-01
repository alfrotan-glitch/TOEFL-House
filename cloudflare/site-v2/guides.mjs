/* Guide copy is loaded once per isolate. The learner receives a complete HTML page. */
const V2_GUIDE_SLUGS=V2_PUBLIC_GUIDES;
const V2_GUIDE_REFERENCES={
 "why-learners-cannot-speak-english":[["Council of Europe — CEFR qualitative aspects of spoken language use","https://www.coe.int/en/web/common-european-framework-reference-languages/table-3-cefr-3.3-common-reference-levels-qualitative-aspects-of-spoken-language-use"],["British Council — How to improve your English speaking","http://learnenglish.britishcouncil.org/comment/203523"]],
 "english-courses-kabul":[["Council of Europe — CEFR self-assessment grid","https://www.coe.int/en/web/common-european-framework-reference-languages/table-2-cefr-3.3-common-reference-levels-self-assessment-grid"]],
 "toefl-ibt-2026":[["ETS — TOEFL iBT test content and structure","https://www.eu.ets.org/toefl/institutions/ibt/about/content-structure.html"],["ETS — TOEFL iBT score scale update","https://www.eu.ets.org/toefl/institutions/ibt/score-scale-update.html"]],
 "english-for-beginners":[["British Council — LearnEnglish level test","https://learnenglish.britishcouncil.org/level"],["Council of Europe — CEFR self-assessment grid","https://www.coe.int/en/web/common-european-framework-reference-languages/table-2-cefr-3.3-common-reference-levels-self-assessment-grid"]],
 "english-job-interview":[["British Council — You're Hired","https://learnenglish.britishcouncil.org/free-resources/business/youre-hired"]],
 "what-is-eap":[["EAP Foundation — What is EAP?","https://www.eapfoundation.com/about/whatiseap/"],["BALEAP — Accreditation Scheme handbook (approach to EAP)","https://www.baleap.org/downloads/bas/bas-accreditation-hbook-v10b-june-2026.pdf"]]
};
const V2_BOOK_NAMES={"got-it-series":"Got it! Series","active-skills-for-reading":"ACTIVE Skills for Reading","longman-academic-writing":"Longman Academic Writing Series","contemporary-topics":"Contemporary Topics"};
const V2_GUIDE_REFERENCE_COPY={
 en:["Further reading and practice","Independent learning resources; these links do not imply endorsement or accreditation of TOEFL House."],
 fa:["منابع برای مطالعه و تمرین بیشتر","این منابع آموزشی مستقل‌اند؛ معرفی آن‌ها به معنای تأیید یا اعتباردهی تافل هاوس از سوی این نهادها نیست."],
 ps:["د لا زیاتې مطالعې او تمرین سرچینې","دا خپلواکې زده‌کړیزې سرچینې دي؛ لینکونه د دغو ادارو له خوا د تافل هاوس د تایید یا اعتبار ورکولو معنا نه لري."]
};
function v2GuideReferences(locale,slug){
 const links=V2_GUIDE_REFERENCES[slug];if(!links)return "";
 const [heading,note]=V2_GUIDE_REFERENCE_COPY[locale];
 return '<section class="guide-references" aria-labelledby="guide-references-title"><h2 id="guide-references-title">'+v2T(heading)+'</h2><ul>'+links.map(([name,url])=>'<li><a href="'+v2T(url)+'" lang="en" dir="ltr" rel="noopener noreferrer">'+v2T(name)+'</a></li>').join("")+'</ul><p>'+v2T(note)+'</p></section>';
}

let v2GuideRenderer;
async function v2Guides(request,env,locale,slug){
 await v2LoadCopy();
 if(!v2GuideRenderer)v2GuideRenderer=v2LoadGuideRenderer().catch(error=>{v2GuideRenderer=undefined;throw error;});
 const render=await v2GuideRenderer;
 return render(request,env,locale,slug);
}
async function v2LoadGuideRenderer(){
 return v2CreateGuideRenderer((await v2LoadData()).guides);
}
function v2CreateGuideRenderer(content){
 const {ui:V2_GUIDE_UI,data:V2_GUIDE_DATA,bookUi:V2_BOOK_UI,bookData:V2_BOOK_DATA,feedback:V2_BOOK_FEEDBACK,nav:V2_GUIDE_NAV}=content;
 const V2_BOOK_SLUGS=V2_PUBLIC_BOOK_GUIDES;
for(const lang of ["en","fa","ps"])Object.assign(V2_GUIDE_DATA[lang],V2_BOOK_DATA[lang]);
// Concise display names; localized descriptive titles remain in SEO metadata.
// Original, low-stakes feedback for the exercises above; no publisher text is reproduced.
// V2_BOOK_FEEDBACK is compiled from content/guides.json.
const V2_WRITING_EXAMPLE="Daily English practice helps me communicate. I learn useful words and use them in short conversations. Regular practice also helps me remember what I learn. For these reasons, I practise a little every day.";
function v2BookFeedback(locale,slug){
 const feedback=V2_BOOK_FEEDBACK[locale],hint=feedback.hints[slug];if(!hint)return '';
 return '<details class="book-feedback"><summary>'+v2T(feedback.label)+'</summary><p>'+v2T(hint,500)+'</p>'+(slug==='longman-academic-writing'?'<p><strong>'+v2T(feedback.example)+'</strong></p><p lang="en" dir="ltr">'+v2T(V2_WRITING_EXAMPLE)+'</p>':'')+'</details>';
}
// Keep mixed-script names and original English exercise text readable in RTL.
// Escape each segment before inserting our own fixed markup.
function v2GuideText(text,locale,max=1000){
 const value=String(text??'').slice(0,max);
 if(locale==='en')return v2T(value,max);
 return value.split(/(A student reviews new vocabulary for ten minutes each evening and uses three words in a short paragraph\.|Could you repeat that, please\?|What did you do yesterday\?|Longman Academic Writing Series|Longman Academic Writing|ACTIVE Skills for Reading|Oxford University Press|Contemporary Topics|TOEFL Preparation|Academic English|Special Speaking|Master Speaking|General English|British Council|Got it! Series|Got it!|Neil J\. Anderson|Pre-Starter|Prep Three|Prep Two|Prep One|Google Meet|TOEFL iBT|Longman|Pearson|Starter|CEFR|EAP)/g).map((part,i)=>i%2?'<bdi'+(part==='TOEFL iBT'?' class="guide-mark"':'')+' lang="en" dir="ltr">'+v2T(part,max)+'</bdi>':v2T(part,max)).join('');
}
// One curated learning pathway per guide. These are navigation, not a claim
// that a book is required or a substitute for institutional advice.
const V2_RELATED_GUIDES={
 'english-courses-kabul':['intensive-english-course','english-for-beginners'],
 'intensive-english-course':['english-courses-kabul','daily-english-study-plan'],
 'toefl-ibt-2026':['english-courses-kabul','speaking-practice'],
 'speaking-practice':['why-learners-cannot-speak-english','english-pronunciation-practice'],
 'why-learners-cannot-speak-english':['speaking-practice','intensive-english-course'],
 'grammar-before-speaking':['intensive-english-course','speaking-practice'],
 'how-long-to-speak-english-fluently':['intensive-english-course','grammar-before-speaking'],
 'english-for-beginners':['daily-english-study-plan','english-listening-practice'],
 'learn-english-online':['english-for-beginners','daily-english-study-plan'],
 'daily-english-study-plan':['english-grammar-practice','english-vocabulary-practice'],
 'english-grammar-practice':['english-vocabulary-practice','english-for-beginners'],
 'english-vocabulary-practice':['english-grammar-practice','daily-english-study-plan'],
 'english-pronunciation-practice':['speaking-practice','english-vocabulary-practice'],
 'academic-reading-writing':['what-is-eap','active-skills-for-reading'],
 'what-is-eap':['academic-reading-writing','english-courses-kabul'],
 'english-listening-practice':['everyday-english-conversation','contemporary-topics'],
 'english-job-interview':['speaking-practice','english-pronunciation-practice'],
 'everyday-english-conversation':['english-listening-practice','english-job-interview'],
 'got-it-series':['speaking-practice','active-skills-for-reading'],
 'active-skills-for-reading':['academic-reading-writing','contemporary-topics'],
 'longman-academic-writing':['active-skills-for-reading','contemporary-topics'],
 'contemporary-topics':['active-skills-for-reading','longman-academic-writing'],
 'diploma-vs-eap-toefl':['english-courses-kabul','what-is-eap']
};
// V2_GUIDE_NAV is compiled from content/guides.json.
function v2GuideSections(item,locale){
 return item.sections.map((section,index)=>{
  const exercise=item.publisher&&index===item.sections.length-1;
  const notes=exercise?'<label for="book-notes">'+v2T(V2_BOOK_FEEDBACK[locale].notes)+'</label><textarea id="book-notes" rows="4" dir="auto" autocomplete="off"></textarea>':'';
  return '<section id="guide-section-'+(index+1)+'"'+(exercise?' class="book-exercise"':'')+'><h2>'+v2GuideText(section.heading,locale,180)+'</h2>'+section.paragraphs.map(p=>'<p>'+v2GuideText(p,locale,900)+'</p>').join('')+(section.bullets?.length?'<ul>'+section.bullets.map(x=>'<li>'+v2GuideText(x,locale,360)+'</li>').join('')+'</ul>':'')+notes+'</section>';
 }).join('');
}
const V2_LEARNING_PATHS={
 start:['english-for-beginners','english-courses-kabul','intensive-english-course','daily-english-study-plan','learn-english-online'],
 skills:['english-grammar-practice','english-vocabulary-practice','english-pronunciation-practice','english-listening-practice','speaking-practice','why-learners-cannot-speak-english','grammar-before-speaking','how-long-to-speak-english-fluently'],
 academic:['what-is-eap','academic-reading-writing','diploma-vs-eap-toefl','toefl-ibt-2026'],
 life:['everyday-english-conversation','english-job-interview']
};
function v2LibrarySearch(locale,groups,copy){
 const words={
 en:["Find a guide or book","Search by title, skill or topic","All topics","Clear","Matching resources","No matching resources. Try another word or clear your filters."],
 fa:["جست‌وجوی مقاله و کتاب","عنوان، مهارت یا موضوع را بنویسید","همه موضوعات","پاک‌کردن","منابع یافت‌شده","موردی پیدا نشد. کلمۀ دیگری بنویسید یا فیلتر را پاک کنید."],
 ps:["د مقالې او کتاب لټون","سرلیک، مهارت یا موضوع ولیکئ","ټولې موضوعګانې","پاکول","موندل شوې سرچینې","سرچینه ونه موندل شوه. بله کلمه ولیکئ یا فلټر پاک کړئ."]
 }[locale];
 return '<div class="library-search" data-library-search hidden data-count-label="'+v2T(words[4])+'" data-empty-label="'+v2T(words[5])+'"><div class="library-search-fields"><div><label for="library-query">'+v2T(words[0])+'</label><input id="library-query" type="search" autocomplete="off" maxlength="100" placeholder="'+v2T(words[1])+'"></div><div><label for="library-topic">'+v2T(copy.nav)+'</label><select id="library-topic"><option value="">'+v2T(words[2])+'</option>'+groups.map(([id])=>'<option value="learning-'+id+'">'+v2T(copy.groups[id][0])+'</option>').join("")+'<option value="book-library-title">'+v2T(V2_BOOK_UI[locale].heading)+'</option></select></div><button type="button" data-library-clear>'+v2T(words[3])+'</button></div><p role="status" aria-live="polite" data-library-status></p></div>';
}
function v2LibraryPaths(locale,p){
 const copy=content.library[locale],groups=Object.entries(V2_LEARNING_PATHS);
 const expected=V2_GUIDE_SLUGS.filter(id=>!V2_BOOK_SLUGS.includes(id)),actual=groups.flatMap(([,ids])=>ids);
 if(new Set(actual).size!==actual.length||actual.length!==expected.length||expected.some(id=>!actual.includes(id)))throw Error('Incomplete learning pathways');
 const nav='<nav class="guide-index-nav" aria-label="'+v2T(copy.nav)+'"><ul>'+groups.map(([id])=>'<li><a href="#learning-'+id+'">'+v2T(copy.groups[id][0])+'</a></li>').join('')+'<li><a href="#book-library-title">'+v2T(V2_BOOK_UI[locale].heading)+'</a></li></ul></nav>';
 const sections=groups.map(([id,ids])=>'<div class="learning-path" id="learning-'+id+'"><h3>'+v2T(copy.groups[id][0])+'</h3><p>'+v2T(copy.groups[id][1])+'</p>'+v2GuideCards(ids,locale,p,'h4')+'</div>').join('');
 return '<section aria-labelledby="practical-guides-title"><h2 id="practical-guides-title">'+v2T(V2_BOOK_UI[locale].other)+'</h2><p>'+v2T(copy.intro)+'</p>'+v2LibrarySearch(locale,groups,copy)+nav+sections+'</section>';
}
// Guide discovery metadata, shared by cards and article pages.
const V2_GUIDE_TOPIC={
 en:{start:"Getting started",skills:"Language skills",academic:"Academic & TOEFL",life:"Everyday & career",book:"Textbook guide",minutes:"min read",fallback:"Learning guide"},
 fa:{start:"آغاز یادگیری",skills:"مهارت‌های زبانی",academic:"اکادمیک و تافل",life:"زندگی و کار",book:"رهنمود کتاب",minutes:"دقیقۀ مطالعه",fallback:"رهنمود آموزشی"},
 ps:{start:"د زده‌کړې پیل",skills:"د ژبې مهارتونه",academic:"اکاډمیک او تافل",life:"ورځنی ژوند او کار",book:"د کتاب لارښود",minutes:"دقیقې لوستل",fallback:"ښوونیز لارښود"}
};
function v2GuideWordCount(item){
 const strings=[String(item.intro??"").slice(0,900),...(item.sections||[]).flatMap(s=>[String(s.heading??"").slice(0,180),...(s.paragraphs||[]).map(x=>String(x).slice(0,900)),...(s.bullets||[]).map(x=>String(x).slice(0,360))])];
 return (strings.join(" ").match(/[\p{L}\p{N}]+(?:[\u200c\u200d'’\-][\p{L}\p{N}]+)*/gu)||[]).length;
}
function v2GuideMeta(id,locale,item){
 const labels=V2_GUIDE_TOPIC[locale]||V2_GUIDE_TOPIC.en;
 const topic=V2_BOOK_SLUGS.includes(id)?"book":Object.keys(V2_LEARNING_PATHS).find(k=>V2_LEARNING_PATHS[k].includes(id));
 const count=v2GuideWordCount(item),minutes=Math.max(1,Math.ceil(count/180));
 const formatted=new Intl.NumberFormat(locale==="fa"?"fa-AF":locale==="ps"?"ps-AF":"en").format(minutes);
 return '<span class="th-guide-meta"><span class="th-guide-topic">'+v2T(labels[topic]||labels.fallback)+'</span>'+(count?'<span class="th-guide-time">'+v2T("~"+formatted+" "+labels.minutes)+'</span>':'')+'</span>';
}
function v2GuideCollectionSchema(locale,p,canon){
 const ids=[...Object.values(V2_LEARNING_PATHS).flat(),...V2_BOOK_SLUGS];
 if(new Set(ids).size!==ids.length||ids.length!==V2_GUIDE_SLUGS.length||ids.some(id=>!V2_GUIDE_SLUGS.includes(id)||!V2_GUIDE_DATA[locale][id]))throw Error("Invalid guide collection");
 return {"@type":"ItemList","@id":canon+"#guide-list","numberOfItems":ids.length,"itemListElement":ids.map((id,i)=>({"@type":"ListItem","position":i+1,"url":V2_ORIGIN+p+"guides/"+id+"/","name":V2_BOOK_NAMES[id]||V2_GUIDE_DATA[locale][id].title}))};
}
function v2GuideCards(ids,locale,p,heading='h3'){
 const ui=V2_GUIDE_UI[locale];
 return '<div class="growth-card-grid">'+ids.map(id=>{const card=V2_GUIDE_DATA[locale][id],label=V2_BOOK_NAMES[id]?v2T(card.publisher):v2T(ui.section);return '<a class="growth-card" href="'+p+'guides/'+id+'/"><small>'+label+'</small>'+v2GuideMeta(id,locale,card)+'<'+heading+'>'+v2GuideText(V2_BOOK_NAMES[id]||card.title,locale)+'</'+heading+'><p>'+v2GuideText(card.description.length>92?card.description.slice(0,92).trimEnd()+'…':card.description,locale)+'</p><span class="growth-arrow">'+v2T(ui.open)+' ↗</span></a>';}).join('')+'</div>';
}
async function renderGuide(request,env,locale,slug){
 if(slug&&!V2_GUIDE_SLUGS.includes(slug))return null;
 if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{Allow:"GET, HEAD"}});
 const p=v2Prefix(locale),route=p+"guides/"+(slug?slug+"/":"");
 const ui=V2_GUIDE_UI[locale],site=V2_COPY[locale],item=slug?V2_GUIDE_DATA[locale][slug]:null;
 const title=item?.title||ui.indexTitle,displayTitle=V2_BOOK_NAMES[slug]||title,description=item?.description||ui.indexDescription;
 const cms=await v2Cms(env).catch(()=>null);
 const isArticle=Boolean(slug),canon=V2_ORIGIN+route;
 const record={"@context":"https://schema.org","@type":isArticle?"Article":"CollectionPage","name":title,"description":description,"inLanguage":site.lang,"url":canon,"publisher":{"@id":V2_ORG_ID,"@type":"EducationalOrganization","name":"TOEFL House","url":V2_ORIGIN+"/"}};
 record["@id"]=canon+(isArticle?"#article":"#webpage");
 record.isPartOf={"@id":V2_ORIGIN+"/#website"};
 if(isArticle){record.headline=title;record.mainEntityOfPage={"@type":"WebPage","@id":canon+"#webpage"};if(V2_GUIDE_REFERENCES[slug])record.citation=V2_GUIDE_REFERENCES[slug].map(([,url])=>url);}
 if(isArticle){const count=v2GuideWordCount(item);if(count)record.wordCount=count;}
 else record.mainEntity=v2GuideCollectionSchema(locale,p,canon);
 const breadcrumbs={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":site.name,"item":V2_ORIGIN+p},{"@type":"ListItem","position":2,"name":ui.back,"item":V2_ORIGIN+p+"guides/"}]};
 if(isArticle)breadcrumbs.itemListElement.push({"@type":"ListItem","position":3,"name":title,"item":canon});
 const faqSchema=isArticle&&Array.isArray(item.faq)&&item.faq.length?[v2FaqSchema(item.faq)]:[];
 const top=v2SubpageHead(locale,route,v2BrandTitle(locale,title),description,[record,breadcrumbs,...faqSchema]).replace("</head>",v2EditorialStyles()+"</head>");
 const crumb='<nav class="breadcrumbs" aria-label="'+v2T(v2BreadcrumbLabel(locale))+'"><a href="'+p+'">'+v2T(site.name)+'</a><span aria-hidden="true">/</span>'+(isArticle?'<a href="'+p+'guides/">'+v2T(ui.back)+'</a><span aria-hidden="true">/</span><span aria-current="page">'+v2GuideText(displayTitle,locale)+'</span>':'<span aria-current="page">'+v2T(ui.back)+'</span>')+'</nav>';
 let body;
 if(isArticle){
  const programs=locale==="ps"?cms?.pashto?.programs:cms?.main?.locales?.[locale]?.programs;
  const available=Boolean(item.program&&Array.isArray(programs)&&programs.some(program=>program.id===item.program));
  // Do not preselect or recommend a program omitted from the published locale.
  const target=p+"admissions/"+(available?"?program="+item.program:"");
  const refs=item.publisher?'<section><h2>'+v2T(V2_BOOK_UI[locale].source)+'</h2><p><a href="'+v2T(item.source)+'" rel="noopener noreferrer" lang="en" dir="ltr">'+v2T(item.publisher)+'</a></p>'+(available?'<p><a href="'+p+'courses/'+item.program+'/">'+v2T(V2_BOOK_UI[locale].course)+'</a></p>':'')+'</section>':"";
  const nav=V2_GUIDE_NAV[locale];
  const contents='<nav class="guide-contents" aria-label="'+v2T(nav.contents)+'"><p>'+v2T(nav.contents)+'</p><ol>'+item.sections.map((section,index)=>'<li><a href="#guide-section-'+(index+1)+'">'+v2GuideText(section.heading,locale,180)+'</a></li>').join('')+'</ol><a class="guide-back" href="'+p+'guides/">'+v2T(nav.all)+' <span aria-hidden="true">↗</span></a></nav>';
  const course=available&&!item.publisher?'<a class="guide-course" href="'+p+'courses/'+item.program+'/">'+v2T(nav.course)+' <span aria-hidden="true">↗</span></a>':'';
  const kabulLinks=slug==='english-courses-kabul'?(()=>{
   const copy={
    en:["Programs in this guide",[["general-english","General English (AFN 500/mo)"],["special-speaking","Special Speaking (AFN 2,000)"],["academic-english","Academic English · EAP (AFN 1,000/mo)"],["toefl-preparation","2026 TOEFL iBT Preparation (AFN 7,000)"],["fees/","Course fees"],["placement-test/","Free placement test"],["admissions/","Admissions"],["students/","Student results"]]],
    fa:["برنامه‌های این رهنما",[["general-english","انگلیسی عمومی (ماهانه ۵۰۰ افغانی)"],["special-speaking","مکالمهٔ ویژه (۲٬۰۰۰ افغانی)"],["academic-english","انگلیسی اکادمیک · EAP (ماهانه ۱٬۰۰۰ افغانی)"],["toefl-preparation","آمادگی TOEFL iBT ۲۰۲۶ (۷٬۰۰۰ افغانی)"],["fees/","فیس دوره‌ها"],["placement-test/","تعیین سطح رایگان"],["admissions/","پذیرش و ثبت‌نام"],["students/","نتایج شاگردان"]]],
    ps:["د دې لارښود پروګرامونه",[["general-english","عمومي انګلیسي (۵۰۰ افغانۍ)"],["special-speaking","ځانګړې خبرې (۲٬۰۰۰ افغانۍ)"],["academic-english","اکاډمیکه انګلیسي · EAP (۱٬۰۰۰ افغانۍ)"],["toefl-preparation","د ۲۰۲۶ TOEFL iBT چمتووالی (۷٬۰۰۰ افغانۍ)"],["fees/","د کورسونو فیسونه"],["placement-test/","د سویې وړیا ارزونه"],["admissions/","نوم‌لیکنه"],["students/","د زده‌کوونکو پایلې"]]]
   }[locale];
   return '<nav class="guide-pathway-links" aria-label="'+v2T(copy[0])+'"><p><strong>'+v2T(copy[0])+'</strong></p><ul>'+copy[1].map(([id,label])=>'<li><a href="'+p+(id.includes('/')?id:'courses/'+id+'/')+'">'+v2T(label)+' <span aria-hidden="true">↗</span></a></li>').join('')+'</ul></nav>';
  })():'';
  const eapLinks=slug==='what-is-eap'?(()=>{const copy={en:["Next steps after this guide",[["courses/academic-english/","Academic English (EAP) program"],["fees/","Course fees"],["placement-test/","Free placement test"],["guides/english-courses-kabul/","Choosing an English course in Kabul"]]],fa:["گام‌های بعدی پس از این رهنما",[["courses/academic-english/","برنامهٔ انگلیسی اکادمیک (EAP)"],["fees/","فیس دوره‌ها"],["placement-test/","تعیین سطح رایگان"],["guides/english-courses-kabul/","انتخاب کورس انگلیسی در کابل"]]],ps:["له دې لارښود وروسته راتلونکي ګامونه",[["courses/academic-english/","د اکاډمیکې انګلیسي (EAP) پروګرام"],["fees/","د کورسونو فیسونه"],["placement-test/","د سویې وړیا ارزونه"],["guides/english-courses-kabul/","په کابل کې د انګلیسي کورس ټاکل"]]]}[locale];return '<nav class="guide-pathway-links" aria-label="'+v2T(copy[0])+'"><p><strong>'+v2T(copy[0])+'</strong></p><ul>'+copy[1].map(([id,label])=>'<li><a href="'+p+id+'">'+v2T(label)+' <span aria-hidden="true">↗</span></a></li>').join('')+'</ul></nav>';})():'';
  const official=slug==='toefl-ibt-2026'?'<p><a href="https://www.ets.org/toefl/test-takers/ibt/about/content.html?version=after-jan-2026" rel="noopener noreferrer">'+v2T(nav.ets)+' <span aria-hidden="true">↗</span></a></p>':'';
  const related=V2_RELATED_GUIDES[slug];
  if(!related||related.some(id=>!V2_GUIDE_SLUGS.includes(id)||id===slug))throw Error('Invalid related guides: '+slug);
  const guideTool=slug==='toefl-ibt-2026'?await v2ToeflBandPlanner(locale)+'<script defer src="/__th/v2/study-tools.js?v='+V2_STUDY_REV+'"></script>':'';
  const faqHtml=Array.isArray(item.faq)&&item.faq.length?'<section class="guide-faq"><h2>'+v2T({en:'Frequently asked questions',fa:'سوالات متداول',ps:'ډېرې پوښتل کېدونکې پوښتنې'}[locale])+'</h2>'+item.faq.map(([q,a],i)=>'<details'+(i===0?' open':'')+'><summary>'+v2GuideText(q,locale,220)+'</summary><p>'+v2GuideText(a,locale,680)+'</p></details>').join('')+'</section>':'';
  const grammarLinks=(slug==='grammar-before-speaking'||slug==='how-long-to-speak-english-fluently')?'<nav class="guide-pathway-links"><ul><li><a href="'+p+'guides/intensive-english-course/">'+v2T({en:'Intensive English classes at TOEFL House',fa:'صنف‌های فشرده انگلیسی در TOEFL House',ps:'په TOEFL House کې د انګلیسي فشرده ټولګي'}[locale])+' <span aria-hidden="true">↗</span></a></li>'+(slug==='how-long-to-speak-english-fluently'?'<li><a href="'+p+'guides/grammar-before-speaking/">'+v2T({en:'Must grammar come before speaking?',fa:'آیا برای صحبت‌کردن باید اول گرامر را کامل یاد بگیریم؟',ps:'ایا د خبرو لپاره باید لومړی ګرامر بشپړ زده کړو؟'}[locale])+' <span aria-hidden="true">↗</span></a></li>':'')+'<li><a href="https://toeflhouse.com/wa" rel="noopener noreferrer">WhatsApp +93 79 435 7509 <span aria-hidden="true">↗</span></a></li></ul></nav>':'';
  body='<div class="guide-layout">'+contents+'<article class="growth-article"><p>'+v2GuideText(item.intro,locale,900)+'</p>'+v2GuideSections(item,locale)+grammarLinks+faqHtml+v2BookFeedback(locale,slug)+refs+official+v2GuideReferences(locale,slug)+kabulLinks+eapLinks+course+'<div class="growth-cta"><div><strong>'+v2T(ui.ctaTitle)+'</strong><p>'+v2T(ui.ctaText)+'</p></div><a class="growth-action" href="'+target+'">'+v2T(ui.start)+'</a></div></article></div>'+guideTool+'<section class="guide-related" aria-labelledby="guide-related-title"><div class="guide-related-head"><div><h2 id="guide-related-title">'+v2T(nav.related)+'</h2><p>'+v2T(nav.relatedIntro)+'</p></div><a href="'+p+'guides/">'+v2T(nav.all)+' <span aria-hidden="true">↗</span></a></div>'+v2GuideCards(related,locale,p,'h3')+'</section>';
 }else{
  const advisorHtml=await v2PathwayAdvisor(locale)+'<script defer src="/__th/v2/study-tools.js?v='+V2_STUDY_REV+'"></script>';
  body=v2LibraryPaths(locale,p)+'<section class="book-library" aria-labelledby="book-library-title"><h2 id="book-library-title">'+v2T(V2_BOOK_UI[locale].heading)+'</h2>'+v2GuideCards(V2_BOOK_SLUGS,locale,p)+'</section>'+advisorHtml;
 }
 const page=top+'<main id="main" class="editorial-guides"><section class="guide-hero"><div class="shell">'+crumb+'<p class="eyebrow">'+v2T(ui.section)+'</p><h1>'+v2GuideText(displayTitle,locale)+'</h1>'+(isArticle?v2GuideMeta(slug,locale,item):'')+'<p>'+v2GuideText(description,locale)+'</p></div></section><section class="guide-body"><div class="shell">'+body+'</div></section></main>'+v2Footer(site,locale,cms);
 return v2SubpageResponse(request,page,locale);
}

return renderGuide;
}

function v2BookLink(locale,slug,title){
 const label={en:"Read the book guide",fa:"رهنمای کتاب را بخوانید",ps:"د کتاب لارښود ولولئ"}[locale];
 return '<a class="text-link" href="'+v2Prefix(locale)+'guides/'+slug+'/" aria-label="'+v2T(label+' — '+title)+'">'+v2T(label)+'</a>';
}
