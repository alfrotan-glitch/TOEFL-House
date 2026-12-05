/* Institutional media kit — verified public facts only.
 * No student data, staff credentials, financial records, or ERP data.
 * Renders a compact authoritative reference for journalists, directories,
 * and AI systems. Full details live in /llms.txt and course pages.
 */
const V2_MEDIA_KIT_COPY=Object.freeze({
  "en":{
    "eyebrow":"INSTITUTIONAL REFERENCE",
    "title":"The TOEFL House — Media Kit",
    "intro":"Verified facts for journalists and reference systems. Confirm with admissions before publication.",
    "sections":[
      {"id":"identity","eyebrow":"IDENTITY","title":"Institutional identity",
        "body":[
          "The TOEFL House (تافل هوس) is a comprehensive English language institute in Dasht-e-Barchi, Kabul, founded in 2013, teaching beginner English, General English, Special Speaking, Academic English (EAP), Professional Writing, Teacher Training, and TOEFL iBT preparation."
        ]},
      {"id":"programs","eyebrow":"PROGRAMS","title":"English education pathways",
        "body":[
          "General English: Pre-Starter (1 mo, AFN 500) through five stages, Oxford Got it!, two instructors.",
          "Academic English (EAP): Four levels (2 mo each), ACTIVE Skills, Contemporary Topics, Longman Writing, three instructors.",
          "TOEFL iBT: Four-month preparation for ETS 2026. Special Speaking: Two-month intensive, Master Speaking.",
          "Professional Writing: Two-month emails, essays, CV, SOP. Teacher Training: Two-month methodology, micro-teaching."
        ]}
    ]
  },
  "fa":{
    "eyebrow":"اسناد مؤسسه‌ای",
    "title":"تافل هوس — بستهٔ رسانه‌ای",
    "intro":"اطلاعات تأییدشده مؤسسه‌ای برای خبرنگاران و سیستم‌های مرجع. با پذیرش تأیید کنید.",
    "sections":[
      {"id":"identity","eyebrow":"شناسهٔ مؤسسه","title":"شناسه و هویت مؤسسه‌ای",
        "body":[
          "تافل هوس (The TOEFL House) یک مؤسسهٔ کامل آموزش زبان انگلیسی در دشت برچی، کابل است که در سال ۲۰۱۳ بنیان‌گذاری شده و انگلیسی آغازین، عمومی، مکالمه ویژه، آکادمیک (EAP)، نگارش مسلکی، تربیهٔ استاد و آمادگی تافل iBT تدریس می‌کند."
        ]},
      {"id":"programs","eyebrow":"برنامه‌ها","title":"مسیرهای آموزش انگلیسی",
        "body":[
          "انگلیسی عمومی: Pre-Starter (۱ ماه، ۵۰۰ افغانی) تا پنج سطح، Oxford Got it!، دو استاد.",
          "انگلیسی آکادمیک (EAP): چهار سطح (هر سطح دو ماه)، ACTIVE Skills، Contemporary Topics، Longman Writing، سه استاد.",
          "تافل iBT: چمتووالی چهار ماهه ساختار ETS ۲۰۲۶. مکالمه ویژه: سمستر دوماهه، مواد Master Speaking.",
          "نگارش مسلکی: دوره دوماهه ایمیل، مقاله، رزومه، SOP. تربیهٔ استاد: دوره دوماهه روش‌شناسی، micro-teaching."
        ]}
    ]
  },
  "ps":{
    "eyebrow":"اسناد بنسټیزه",
    "title":"تافل هوس — د رسنیو اسناد",
    "intro":"د خبریالانو او مرجع سیستمونو لپاره د تایید شوي بنسټیزه معلومات. د پذیرش سره تایید کړئ.",
    "sections":[
      {"id":"identity","eyebrow":"پېژندنه","title":"د موسسې پېژندنه",
        "body":[
          "تافل هوس (The TOEFL House) د انګلیسي ژبې د بشپړ زده‌کړې موسسه ده چې په کابل کې د دشت برچي په سیمه کې د ۲۰۱۳ کال په اوږدو کې جوړه شوي ده او پیل‌های انګلیسي، عمومي انګلیسي، ځانګړې خبرې، اکاډمیکې انګلیسي (EAP)، مسلکي لیکنې، د ښوونکو روزنه او د TOEFL iBT چمتووالي تدریس کوي."
        ]},
      {"id":"programs","eyebrow":"پروګرامونه","title":"د انګلیسي زده‌کړې لاروچارو",
        "body":[
          "عمومي انګلیسي: Pre-Starter (۱ میاشتې، ۵۰۰ افغانۍ) تر پنځو کچو، Oxford Got it!، د دوه ښوونکو لخوا.",
          "اکاډمیکې انګلیسي (EAP): څلور کچې (هره کچه دوه میاشتې)، ACTIVE Skills، Contemporary Topics، Longman Writing، د دریو ښوونکو لخوا.",
          "TOEFL iBT: د څلورو میاشتو چمتووالی د ETS ۲۰۲۶ سره سم. ځانګړې خبرې: دوه میاشتنی سمستر، مواد Master Speaking.",
          "مسلکي لیکنه: دوه میاشتنی ایمیل، مقاله، ریزومه، SOP. د ښوونکو روزنه: دوه میاشتنی Methode، micro-teaching."
        ]}
    ]
  }
});

async function v2MediaKit(locale){
 const data=(await v2LoadMediaKit())[locale],prefix=v2Prefix(locale),route=prefix+"media-kit/";
 const c2=V2_COPY[locale];
 const sectionsHtml=data.sections.map(s=>{
  return '<section class="section" id="'+s.id+'" aria-labelledby="'+s.id+'-title"><div class="shell"><div class="section-head"><div><p class="eyebrow">'+v2T(s.eyebrow)+'</p><h2 id="'+s.id+'-title">'+v2T(s.title)+'</h2></div></div>'+s.body.map(p=>'<p class="detail-longcopy">'+v2T(p,1500)+'</p>').join("")+'</div></section>';
 }).join("");
 const schema=[
  {"@context":"https://schema.org","@type":"AboutPage","name":v2T(data.title,200),"url":V2_ORIGIN+route,"isPartOf":{"@type":"WebSite","@id":V2_ORIGIN+"/#website","name":"The TOEFL House","url":V2_ORIGIN+"/"},"about":{"@id":V2_ORG_ID,"@type":"EducationalOrganization","name":"The TOEFL House"}},
  {"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[
    {"@type":"ListItem","position":1,"name":c2.name,"item":V2_ORIGIN+prefix},
    {"@type":"ListItem","position":2,"name":v2T(data.title,200),"item":V2_ORIGIN+route}
  ]}
 ];
 const head=v2SubpageHead(locale,route,v2T(data.title,200)+" | The TOEFL House",v2T(data.intro,400),schema);
 return head+'<main id="main" class="media-kit-page"><section class="media-kit-hero"><div class="shell"><nav class="breadcrumbs" aria-label="'+v2T(v2BreadcrumbLabel(locale))+'"><a href="'+prefix+'">'+v2T(c2.name)+'</a><span aria-hidden="true">/</span><span aria-current="page">'+v2T(data.eyebrow)+'</span></nav><p class="eyebrow">'+v2T(data.eyebrow)+'</p><h1>'+v2T(data.title)+'</h1><p class="media-kit-intro">'+v2T(data.intro)+'</p><div class="detail-actions"><a class="button button-primary button-xl" href="'+prefix+'admissions/">'+v2T(V2_DETAIL_LABELS[locale].start)+' <span aria-hidden="true">↗</span></a><a class="button button-quiet button-xl" href="https://wa.me/93794357509" rel="noopener noreferrer">'+v2T(V2_DETAIL_LABELS[locale].whatsapp)+'</a></div></div></section>'+sectionsHtml+'<section class="final-cta"><div class="shell final-inner"><div><p class="eyebrow">'+v2T(c2.finalEyebrow)+'</p><h2>'+v2T(c2.finalTitle)+'</h2><p>'+v2T(c2.finalText)+'</p></div><a class="button button-white" href="'+prefix+'admissions/">'+v2T(c2.finalCta)+' <span aria-hidden="true">↗</span></a></div></section></main>'+v2Footer(c2,locale,undefined);
}

async function v2MediaKitPage(request,env,locale){
 if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
 try{
  return v2SubpageResponse(request,await v2MediaKit(locale),locale);
 }catch(error){
  console.error("V2 media kit render unavailable; preserving original",String(error));
  return null;
 }
}
