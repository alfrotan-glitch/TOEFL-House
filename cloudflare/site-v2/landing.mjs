/* TOEFL House V2 — CMS-driven, accessible, server-rendered public homepage.
 * No enrollment, account, or finance data is fetched. CMS reads are read-only.
 * The original interactive portal remains reachable at /tools/ per language.
 */
// This is the only public/canonical website host; legacy origin stays internal to the edge worker.
const V2_ORIGIN=CANONICAL_ORIGIN;
const V2_ORG_ID=V2_ORIGIN+"/#organization";
const V2_MAP="https://maps.google.com/maps?cid=13523662540834377854";
const V2_IMG="/assets/aistudio/FB_IMG_1793645643808_dad823ce.jpg";
const V2_CAMPUS_ALT={en:"Exterior of TOEFL House campus in Dasht-e-Barchi, Kabul",fa:"نمای ساختمان تافل هاوس در دشت برچی، کابل",ps:"د کابل په دشت برچي کې د تافل هاوس د ودانۍ بڼه"};
const V2_OG_LOCALE={en:"en_US",fa:"fa_AF",ps:"ps_AF"};

// Only one campus image exists; do not advertise fictitious resized variants.
const V2_IMG_640=V2_IMG;
// Reuse one compact real campus photograph for the hero and semester poster, avoiding competing large image downloads on mobile. The full campus gallery retains its high-resolution source.
const V2_HERO_IMAGE="/assets/aistudio/campus-640_c222a08a.webp",V2_HERO_SRCSET=V2_HERO_IMAGE+" 640w",V2_HERO_SIZES="(max-width:760px) calc(100vw - 38px), (max-width:1020px) 43vw, 480px";
const V2_LOGO_REV="753895f6e945";
const V2_LOGO="/__th/v2/brand.webp?v="+V2_LOGO_REV;
const V2_LOGO_DATA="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";
const V2_OG="/assets/aistudio/FB_IMG_1793645643808_dad823ce.jpg";
const V2_COURSE_IDS=["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training"];
const V2_COPY={
 en:{
  lang:"en",dir:"ltr",name:"TOEFL HOUSE",localName:"تافل هاوس",tag:"ENGLISH LANGUAGE EDUCATION · KABUL",
  navPrograms:"Programs",navGuides:"Learning guides",navWhy:"Why TOEFL House",navOnline:"Online classes",navFaq:"FAQ",navContact:"Contact",navMenu:"Menu",
  navApply:"Free assessment",badge:"Admissions are open · Placement assessment is free",
  lead:"TOEFL House —",leadAccent:"Where ability begins",subtitle:"Academic English is at the heart of our teaching in Dasht-e-Barchi, Kabul. From your first words to university study and TOEFL iBT preparation.",
  heroCta:"Request a free placement assessment",heroSecondary:"Explore our programs",heroBottom:"In-person classes in Kabul · Private online lessons by arrangement",
  photoBadge:"Learning together",photoSub:"Dasht-e-Barchi · Kabul",micro:"TOEFL HOUSE • EST. 2013",
  trustTitle:"Learning that opens doors",trustSub:"TOEFL House community at a glance",
  courseEyebrow:"EXPLORE OUR PROGRAMS",coursesTitle:"Find the program that",coursesAccent:"fits your goals.",coursesLead:"Explore six classroom programs, including General English (AFN 500/month), Special Speaking, Academic English and TOEFL preparation. Our admissions team can help you choose a level and confirm current class times.",
  courseDetail:"View program",courseDuration:"Duration",scheduleEyebrow:"CLASS SCHEDULE",scheduleTitle:"Seven shifts a day, six days a week.",scheduleLead:"Classes 6:40 AM–5:00 PM, Saturday–Thursday; tea break 7:50–8:10 AM. Friday closed.",scheduleShift:"Shift",scheduleMen:"Men",scheduleWomen:"Women",schedulePopular:"Popular",scheduleFull:"Full",scheduleNote:"Men and women use the same seven class times; tea break 7:50–8:10 AM.",onlineLabel:"Private online learning",onlineTitle:"Personalized English lessons, wherever you are.",onlineText:"Live, one-to-one Google Meet lessons can be arranged for learners in Kabul or abroad, including Europe and Canada. The curriculum, teacher availability, time zone and fees are confirmed before registration.",onlineCta:"Ask about online classes",
  whyLabel:"WHY TOEFL HOUSE",whyTitle:"Academic English. The heart of our mission.",whyLead:"Established in 2013, TOEFL House is committed to advancing Academic English in Kabul. Our structured pathway combines internationally recognized learning materials, specialist instruction and preparation for the updated 2026 TOEFL iBT, building the skills for communication, university study and professional life.",
  steps:[["01","Complete pathway from zero to academic English","Five General English stages (Pre-Starter to Prep Three) build the foundation for Special Speaking, four-level EAP and 2026 TOEFL iBT."],["02","Team-taught classes & structured textbooks","Two instructors teach core lessons and Speaking in General English (AFN 500/mo); three instructors teach reading, listening and writing in EAP (AFN 1,000/mo)."],["03","Free placement & guided classroom practice","Begin with a free diagnostic placement check—from zero prior English upward—supported by active pair work and instructor feedback."]],
  toolsLabel:"ADMISSIONS SUPPORT",toolsTitle:"Need help choosing your next step?",toolsText:"Our admissions team can help you choose a suitable English program and arrange your free placement assessment.",toolsCta:"Request guidance",
  faqLabel:"GOOD TO KNOW",faqTitle:"Questions before you enroll?",faqLead:"Essential information about placement, tuition and available classes.",faqMore:"More questions? Message our team",
  visitLabel:"VISIT US",visitTitle:"Visit TOEFL House in Kabul.",visitText:"Opposite Jalili Center, Maghaza Station, Dasht-e-Barchi, Kabul, Afghanistan.",hours:"Classes 6:40 AM–5:00 PM, Saturday–Thursday · Tea break 7:50–8:10 AM · Friday closed",phone:"Call admissions",wa:"WhatsApp admissions",map:"Find our campus",
  finalEyebrow:"YOUR NEXT CHAPTER",finalTitle:"Your next step begins with the right level.",finalText:"Request a free placement assessment and ask our admissions team about current programs, fees and class times.",finalCta:"Request your free assessment",
  footerRights:"All rights reserved.",footPrograms:"Programs",footTools:"Student tools",notFoundTitle:"Page not found",notFoundText:"The page you were looking for may have moved, or the address may be incorrect. You can return to the homepage or explore our programs.",notFoundHome:"Back to the homepage",
  statsFallback:[["6,000+","Graduates since 2013"],["500+","TOEFL test-takers guided"],["100+","University admissions worldwide"]],courseNames:["General English","Academic English","TOEFL Preparation","Special Speaking","Professional Writing","Teacher Training"],fallbackFaq:[["Is the placement assessment free, and can I start from zero?","Yes. Complete beginners start in Pre-Starter with no prior English required, and the free placement assessment identifies the right starting stage for everyone else."],["Can I enroll without an email?","Yes. You may contact admissions through WhatsApp or by phone."],["Are online classes available?","Private online classes via Google Meet can be arranged based on teacher availability and time zones."]]
 },
 fa:{
  lang:"fa-AF",dir:"rtl",name:"TOEFL HOUSE",localName:"تافل هاوس",tag:"آموزش تخصصی زبان انگلیسی · کابل",
  navPrograms:"برنامه‌ها",navGuides:"رهنماهای درسی",navWhy:"چرا تافل هاوس؟",navOnline:"صنف‌های آنلاین",navFaq:"پرسش‌ها",navContact:"تماس",navMenu:"فهرست",
  navApply:"تعیین سطح رایگان",badge:"ثبت‌نام جریان دارد · تعیین سطح رایگان",
  lead:"تافل هاوس؛",leadAccent:"آغاز توانایی",subtitle:"انگلیسی اکادمیک، محور آموزش ماست. در دشت برچی کابل، از نخستین واژه‌ها تا مهارت‌های دانشگاهی، مکالمه و آمادگی تافل، هدفمند پیش بروید.",
  heroCta:"درخواست تعیین سطح رایگان",heroSecondary:"دیدن برنامه‌های آموزشی",heroBottom:"صنف‌های حضوری در کابل · آموزش آنلاین انفرادی با هماهنگی قبلی",
  photoBadge:"یادگیری در کنار هم",photoSub:"دشت برچی · کابل",micro:"تافل هاوس • از سال ۲۰۱۳",
  trustTitle:"آموزش برای فرصت‌های بیشتر",trustSub:"نگاهی به جامعهٔ آموزشی تافل هاوس",
  courseEyebrow:"برنامه‌های آموزشی",coursesTitle:"برنامه‌ای متناسب با",coursesAccent:"هدف شما.",coursesLead:"با شش برنامۀ حضوری، از جمله انگلیسی عمومی (ماهانه ۵۰۰ افغانی)، مکالمۀ ویژه، انگلیسی اکادمیک و آمادگی تافل آشنا شوید. بخش پذیرش برای انتخاب سطح و دریافت معلومات دربارۀ وقت صنف‌ها راهنمایی‌تان می‌کند.",
  courseDetail:"معرفی کامل برنامه",courseDuration:"مدت دوره",scheduleEyebrow:"تقسیم اوقات صنف‌ها",scheduleTitle:"هفت شیفت در روز، شش روز در هفته.",scheduleLead:"صنف‌ها شنبه تا پنج‌شنبه، ۶:۴۰ صبح تا ۵:۰۰ عصر؛ وقفهٔ چای ۷:۵۰ تا ۸:۱۰ صبح. جمعه رخصت است.",scheduleShift:"شیفت",scheduleMen:"برادران",scheduleWomen:"خواهران",schedulePopular:"پرتقاضا",scheduleFull:"تکمیل ظرفیت",scheduleNote:"برادران و خواهران هفت وقت یکسان دارند؛ وقفهٔ چای ۷:۵۰ تا ۸:۱۰ صبح است.",onlineLabel:"صنف‌های آنلاین انفرادی",onlineTitle:"آموزش خصوصی انگلیسی، مطابق هدف و وقت شما.",onlineText:"صنف‌های زنده و انفرادی از طریق Google Meet برای علاقه‌مندان داخل و خارج از کابل، به‌شمول اروپا و کانادا، با هماهنگی قبلی برگزار می‌شوند. محتوای آموزشی، وقت صنف، دسترسی استاد و فیس پیش از ثبت‌نام تأیید می‌گردد.",onlineCta:"معلومات دربارهٔ صنف‌های آنلاین",
  whyLabel:"چرا تافل هاوس؟",whyTitle:"انگلیسی اکادمیک؛ محور رسالت آموزشی ما.",whyLead:"تافل هاوس، تأسیس ۲۰۱۳، رسالت خود را در گسترش آموزش انگلیسی اکادمیک در کابل دنبال می‌کند. نصاب مرحله‌وار، منابع معتبر بین‌المللی، تدریس تخصصی و آمادگی مطابق ساختار جدید تافل ۲۰۲۶، زمینهٔ پرورش توانایی‌های زبانی، علمی و مسلکی زبان‌آموزان را فراهم می‌سازد.",
  steps:[["۰۱","مسیر کامل از صفر تا انگلیسی اکادمیک","پنج سطح انگلیسی عمومی (از Pre-Starter تا Prep Three) پایهٔ لازم را برای مکالمهٔ ویژه، چهار سطح EAP و آمادگی TOEFL iBT ۲۰۲۶ می‌سازد."],["۰۲","تدریس تیمی و منابع هدفمند","در انگلیسی عمومی (ماهانه ۵۰۰ افغانی) دو استاد درس اصلی و بخش اختصاصی مکالمه را تدریس می‌کنند و در EAP (ماهانه ۱٬۰۰۰ افغانی) سه استاد بخش‌های مکمل را پیش می‌برند."],["۰۳","تعیین سطح رایگان و تمرین فعال در صنف","از صفر مطلق یا هر سطح دیگر با ارزیابی رایگان آغاز کنید و با گفت‌وگوی منظم و بازخورد استاد پیش بروید."]],
  toolsLabel:"رهنمایی پذیرش",toolsTitle:"برای انتخاب گام بعدی راهنمایی بگیرید.",toolsText:"بخش پذیرش در انتخاب برنامهٔ مناسب انگلیسی و هماهنگی ارزیابی رایگان سطح شما کمک می‌کند.",toolsCta:"درخواست راهنمایی",
  faqLabel:"معلومات ضروری",faqTitle:"پرسش‌های مهم پیش از ثبت‌نام",faqLead:"معلومات روشن دربارهٔ تعیین سطح، فیس و شیوهٔ اشتراک در صنف‌ها.",faqMore:"پرسش دیگری دارید؟ در واتساپ پیام بدهید",
  visitLabel:"نشانی مرکز",visitTitle:"تافل هاوس در کابل",visitText:"کابل، دشت برچی، ایستگاه مغازه، روبه‌روی مرکز جلیلی، افغانستان.",hours:"صنف‌ها شنبه تا پنج‌شنبه، ۶:۴۰ صبح تا ۵:۰۰ عصر · وقفهٔ چای ۷:۵۰ تا ۸:۱۰ صبح · جمعه رخصت",phone:"تماس با پذیرش",wa:"واتساپ پذیرش",map:"مسیریابی تا مرکز",
  finalEyebrow:"گام بعدی شما",finalTitle:"برای پیشرفت، از سطح مناسب آغاز کنید.",finalText:"تعیین سطح رایگان انجام دهید و دربارهٔ صنف‌های موجود، فیس و تقسیم اوقات از پذیرش معلومات بگیرید.",finalCta:"درخواست تعیین سطح رایگان",
  footerRights:"تمام حقوق محفوظ است.",footPrograms:"برنامه‌ها",footTools:"ابزارهای درسی",notFoundTitle:"صفحه پیدا نشد",notFoundText:"ممکن است این صفحه منتقل شده باشد یا نشانی آن را اشتباه وارد کرده باشید. می‌توانید به صفحهٔ اصلی برگردید یا برنامه‌های آموزشی را ببینید.",notFoundHome:"بازگشت به صفحهٔ اصلی",
  statsFallback:[["۶٬۰۰۰+","فارغ‌التحصیل از سال ۲۰۱۳"],["۵۰۰+","اشتراک‌کننده در تافل"],["۱۰۰+","پذیرش در دانشگاه‌های جهان"]],courseNames:["انگلیسی عمومی","انگلیسی اکادمیک","آمادگی تافل","مکالمهٔ ویژه","نگارش مسلکی","تربیهٔ استاد"],fallbackFaq:[["آیا تعیین سطح رایگان است و می‌توانم از صفر شروع کنم؟","بلی. افراد کاملاً مبتدی بدون پیش‌زمینهٔ قبلی از سطح Pre-Starter آغاز می‌کنند و تعیین سطح رایگان صنف مناسب را برای سایر زبان‌آموزان مشخص می‌سازد."],["آیا بدون ایمیل می‌توانم معلومات بگیرم؟","بلی. از طریق واتساپ یا تماس تلفونی با بخش پذیرش در ارتباط شوید."],["آیا صنف آنلاین دارید؟","صنف‌های آنلاین انفرادی از طریق Google Meet مطابق ظرفیت استاد و منطقهٔ زمانی با هماهنگی برگزار می‌شود."]]
 },
 ps:{
  lang:"ps-AF",dir:"rtl",name:"TOEFL HOUSE",localName:"تافل هاوس",tag:"د انګلیسي ژبې مسلکي زده‌کړه · کابل",
  navPrograms:"پروګرامونه",navGuides:"د زده‌کړې لارښود",navWhy:"ولې تافل هاوس؟",navOnline:"آنلاین ټولګي",navFaq:"پوښتنې",navContact:"اړیکه",navMenu:"لړلیک",
  navApply:"د سویې وړیا ارزونه",badge:"نوم‌لیکنه روانه ده · د سویې ارزونه وړیا ده",
  lead:"تافل هاوس؛",leadAccent:"د وړتیا پیل",subtitle:"اکاډمیکه انګلیسي زموږ د ښوونې محور دی. د کابل په دشت برچي کې له لومړنیو کلمو تر خبرو، پوهنتوني زده‌کړو او TOEFL چمتووالي پورې پرمختګ وکړئ.",
  heroCta:"د سویې د وړیا ارزونې غوښتنه",heroSecondary:"زموږ پروګرامونه وګورئ",heroBottom:"په کابل کې حضوري ټولګي · د همغږۍ له مخې انفرادي آنلاین درسونه",
  photoBadge:"په ګډه زده کړه",photoSub:"دشت برچي · کابل",micro:"تافل هاوس • له ۲۰۱۳ کال راهیسې",
  trustTitle:"د لا ډېرو فرصتونو لپاره زده‌کړه",trustSub:"د تافل هاوس د زده‌کړې ټولنې پېژندنه",
  courseEyebrow:"زموږ ښوونیز پروګرامونه",coursesTitle:"د خپلې موخې لپاره",coursesAccent:"مناسب پروګرام وټاکئ.",coursesLead:"له شپږو حضوري پروګرامونو سره بلد شئ، چې عمومي انګلیسي (میاشتنی ۵۰۰ افغانۍ)، ځانګړي خبرې، اکاډمیکه انګلیسي او د تافل چمتووالی پکې شامل دي. د مناسبې کچې او د ټولګیو د وختونو په اړه له ادارې لارښوونه وغواړئ.",
  courseDetail:"د پروګرام بشپړ معلومات",courseDuration:"د کورس موده",scheduleEyebrow:"ورځنی مهالوېش",scheduleTitle:"خپل مناسب وخت وټاکئ",scheduleLead:"ټولګي له شنبې تر پنجشنبې، سهار ۶:۴۰ تر ماښام ۵:۰۰؛ د چای دمه سهار ۷:۵۰ تر ۸:۱۰. جمعه رخصتي ده.",scheduleShift:"شفټ",scheduleMen:"وروڼه",scheduleWomen:"خویندې",schedulePopular:"ډېر غوښتل شوی",scheduleFull:"ډک شوی",scheduleNote:"وروڼه او خویندې اووه یو شان وختونه لري؛ د چای دمه سهار ۷:۵۰ تر ۸:۱۰ ده.",onlineLabel:"انفرادي آنلاین زده‌کړه",onlineTitle:"انفرادي آنلاین زده‌کړه؛ ستاسو د موخې او وخت له مخې.",onlineText:"د Google Meet له لارې ژوندۍ انفرادي ټولګي په کابل او بهر کې، د اروپا او کاناډا په ګډون، د مخکینۍ همغږۍ له مخې برابرېږي. درسي مواد، د ښوونکي شتون، وخت او فیس تر نوم‌لیکنې مخکې تاییدېږي.",onlineCta:"د آنلاین ټولګیو معلومات",
  whyLabel:"ولې تافل هاوس؟",whyTitle:"اکاډمیکه انګلیسي؛ زموږ د ښوونیز رسالت محور.",whyLead:"تافل هاوس چې په ۲۰۱۳ کال کې جوړ شوی، په کابل کې د اکاډمیکې انګلیسي پراختیا ته ژمن دی. پړاو په پړاو نصاب، نړیوال معتبر درسي مواد، تخصصي تدریس او د ۲۰۲۶ TOEFL iBT نوې بڼې ته چمتووالی د ژبنیو، علمي او مسلکي وړتیاوو د ودې زمینه برابروي.",
  steps:[["۰۱","له صفره تر اکاډمیکې انګلیسي بشپړ بهیر","د عمومي انګلیسي پنځه کچې (له Pre-Starter تر Prep Three) د ځانګړو خبرو، څلورکچیز EAP او ۲۰۲۶ TOEFL iBT بنسټ جوړوي."],["۰۲","ډله‌ییز تدریس او منظم درسي کتابونه","په عمومي انګلیسي (میاشتنی ۵۰۰ افغانۍ) کې دوه ښوونکي اصلي درس او خبرې تدریسوي او په EAP (میاشتنی ۱٬۰۰۰ افغانۍ) کې درې ښوونکي بشپړوونکې برخې پر مخ وړي."],["۰۳","وړیا سویه ارزونه او عملي تمرین","له صفره یا هرې بلې کچې د وړیا ارزونې له لارې پیل وکړئ او په ټولګي کې له عملي خبرو او لارښوونې ګټه واخلئ."]],
  toolsLabel:"د نوم‌لیکنې لارښوونه",toolsTitle:"د خپل راتلونکي ګام په ټاکلو کې مرسته وغواړئ.",toolsText:"زموږ د نوم‌لیکنې ډله د مناسب انګلیسي پروګرام په ټاکلو او د سویې د وړیا ارزونې په تنظیم کې مرسته کوي.",toolsCta:"لارښوونه وغواړئ",
  faqLabel:"اړین معلومات",faqTitle:"له نوم‌لیکنې مخکې مهمې پوښتنې",faqLead:"د سویې ارزونې، فیس او د ټولګیو د ګډون په اړه روښانه ځوابونه.",faqMore:"نورې پوښتنې لرئ؟ موږ ته په واټساپ پیغام واستوئ",
  visitLabel:"زموږ پته",visitTitle:"په کابل کې تافل هاوس ته راشئ.",visitText:"کابل، دشت برچي، مغازه تمځای، د جلیلي مرکز مخامخ، افغانستان.",hours:"ټولګي له شنبې تر پنجشنبې، سهار ۶:۴۰ تر ماښام ۵:۰۰ · د چای دمه سهار ۷:۵۰ تر ۸:۱۰ · جمعه رخصتي",phone:"له ادارې سره اړیکه",wa:"د واټساپ اړیکه",map:"زموږ ځای ومومئ",
  finalEyebrow:"ستاسو راتلونکی ګام",finalTitle:"خپل پرمختګ له مناسبې کچې پیل کړئ.",finalText:"د سویې وړیا ارزونه وغواړئ او د شته ټولګیو، فیس او مهالوېش په اړه له ادارې معلومات واخلئ.",finalCta:"د وړیا سویې معلومولو غوښتنه",
  footerRights:"ټول حقونه خوندي دي.",footPrograms:"پروګرامونه",footTools:"د زده‌کړې وسایل",notFoundTitle:"پاڼه ونه موندل شوه",notFoundText:"کېدای شي دا پاڼه لېږدول شوې وي، یا یې پته غلطه لیکل شوې وي. تاسې کولای شئ کورپاڼې ته بېرته لاړ شئ یا پروګرامونه وګورئ.",notFoundHome:"کورپاڼې ته لاړ شئ",
  statsFallback:[["۶٬۰۰۰+","له ۲۰۱۳ کال راهیسې فارغان"],["۵۰۰+","د TOEFL ازموینې لارښوونه ترلاسه کوونکي"],["۱۰۰+","په نړیوالو پوهنتونونو کې منل شوي"]],courseNames:["عمومي انګلیسي","اکاډمیکه انګلیسي","د TOEFL چمتووالی","ځانګړې خبرې","مسلکي لیکنه","د ښوونکو روزنه"],fallbackFaq:[["آیا د سویې معلومول وړیا دي او له صفره پیل کولای شم؟","هو. بشپړ نوي زده‌کوونکي له پخوانۍ بلدتیا پرته له Pre-Starter څخه پیل کوي او د سویې وړیا ارزونه د نورو لپاره مناسبه کچه ټاکي."],["له ایمیل پرته نوم‌لیکنه کېدای شي؟","هو. له ادارې سره په واټساپ یا ټیلیفون اړیکه ونیسئ."],["آنلاین ټولګي شته؟","انفرادي آنلاین ټولګي د Google Meet له لارې د ښوونکي د وخت او ظرفیت له مخې همغږي کېږي."]]
 }
};
const V2_SEMESTER_VIDEO="https://d2ol7oe51mr4n9.cloudfront.net/user_3LPLI9IxwqxpPOe3cVF5EVhg2wd/21a66634-3b32-49c7-9034-8680714ebf17.mp4";
const V2_SEMESTER={
 "en": {
  "heroTeaser": "New semester · Qaws 1405",
  "eyebrow": "ENROLLMENT · QAWS 1405",
  "title": "A new semester.",
  "accent": "A stronger start to your English journey.",
  "lead": "Start from zero in General English (Pre-Starter) or advance in conversation, university EAP, professional writing and 2026 TOEFL iBT preparation. Explore six programs and begin with a free placement assessment.",
  "chips": [
   "General English · From Zero",
   "Academic English · EAP",
   "Special Speaking"
  ],
  "cta": "Request a free placement assessment",
  "secondary": "Explore all six programs",
  "videoLabel": "Watch our new semester announcement",
  "play": "Play the new semester video",
  "playText": "Watch the video",
  "videoCaption": "New semester announcement · 36-second video",
  "videoFallback": "Watch the semester video",
  "geLabel": "GENERAL ENGLISH · FROM ZERO",
  "geTeaser": "Five stages (Pre-Starter to Prep Three) · Two instructors & Speaking chapter",
  "geDetail": "AFN 500 monthly · AFN 1,000 per two-month stage",
  "geLink": "Explore General English",
  "eapLabel": "ACADEMIC ENGLISH · EAP",
  "eapTeaser": "Four levels · Three instructors and three books per level",
  "eapDetail": "AFN 1,000 monthly · AFN 2,000 per two-month level",
  "eapLink": "Explore the EAP pathway"
 },
 "fa": {
  "heroTeaser": "ثبت‌نام سمستر قوس ۱۴۰۵",
  "eyebrow": "ثبت‌نام سمستر جدید · قوس ۱۴۰۵",
  "title": "سمستر جدید؛",
  "accent": "آغاز یک مسیر روشن برای یادگیری انگلیسی.",
  "lead": "از سطح صفر در انگلیسی عمومی (Pre-Starter) آغاز کنید یا در مکالمهٔ ویژه، انگلیسی اکادمیک (EAP)، نگارش مسلکی و آمادگی TOEFL ۲۰۲۶ پیش بروید. تعیین سطح در تافل هاوس رایگان است.",
  "chips": [
   "General English · از صفر",
   "Academic English · EAP",
   "Special Speaking"
  ],
  "cta": "درخواست تعیین سطح رایگان",
  "secondary": "دیدن تمام شش برنامه",
  "videoLabel": "ویدیوی معرفی سمستر جدید تافل هاوس",
  "play": "پخش ویدیوی معرفی سمستر جدید",
  "playText": "ویدیو را تماشا کنید",
  "videoCaption": "معرفی سمستر جدید · ویدیوی ۳۶ ثانیه‌ای",
  "videoFallback": "تماشای ویدیوی سمستر",
  "geLabel": "انگلیسی عمومی · شروع از صفر",
  "geTeaser": "۵ سطح (از Pre-Starter تا Prep Three) · ۲ استاد و بخش اختصاصی مکالمه",
  "geDetail": "فیس ماهانه ۵۰۰ افغانی · هر سمستر دوماهه ۱٬۰۰۰ افغانی",
  "geLink": "معرفی کامل انگلیسی عمومی",
  "eapLabel": "انگلیسی اکادمیک · EAP",
  "eapTeaser": "۴ سطح · ۳ استاد و ۳ کتاب درسی در هر سطح",
  "eapDetail": "فیس ماهانه ۱٬۰۰۰ افغانی · هر سطح دوماهه ۲٬۰۰۰ افغانی",
  "eapLink": "معرفی کامل برنامهٔ EAP"
 },
 "ps": {
  "heroTeaser": "د قوس ۱۴۰۵ نوي سمستر نوم‌لیکنه",
  "eyebrow": "د نوي سمستر نوم‌لیکنه · قوس ۱۴۰۵",
  "title": "نوی سمستر؛",
  "accent": "د انګلیسي زده‌کړې لپاره روښانه پیل.",
  "lead": "په عمومي انګلیسي (Pre-Starter) کې له صفره پیل وکړئ یا په خبرو، اکاډمیکې انګلیسي (EAP)، مسلکي لیکنې او ۲۰۲۶ TOEFL چمتووالي کې پرمختګ وکړئ. د سویې ارزونه وړیا ده.",
  "chips": [
   "General English · له صفره",
   "Academic English · EAP",
   "Special Speaking"
  ],
  "cta": "د سویې د وړیا ارزونې غوښتنه",
  "secondary": "ټول شپږ پروګرامونه وګورئ",
  "videoLabel": "د تافل هاوس د نوي سمستر معرفي ویډیو",
  "play": "د نوي سمستر ویډیو پلې کړئ",
  "playText": "ویډیو وګورئ",
  "videoCaption": "د نوي سمستر پېژندنه · ۳۶ ثانیې ویډیو",
  "videoFallback": "د سمستر ویډیو وګورئ",
  "geLabel": "عمومي انګلیسي · له صفره پیل",
  "geTeaser": "۵ کچې (له Pre-Starter تر Prep Three) · ۲ ښوونکي او د خبرو څپرکی",
  "geDetail": "میاشتنی فیس ۵۰۰ افغانۍ · دوه میاشتنۍ کچه ۱٬۰۰۰ افغانۍ",
  "geLink": "د عمومي انګلیسي بشپړ معلومات",
  "eapLabel": "اکاډمیکه انګلیسي · EAP",
  "eapTeaser": "۴ کچې · په هره کچه کې ۳ ښوونکي او ۳ کتابونه",
  "eapDetail": "میاشتنی فیس ۱٬۰۰۰ افغانۍ · د دوه میاشتنې کچې فیس ۲٬۰۰۰ افغانۍ",
  "eapLink": "د EAP بشپړ معلومات"
 }
};
function v2SemesterCampaign(locale,semester){
 const p=v2Prefix(locale),c=semester[locale];
 const signup=p+"admissions/?utm_source=website&amp;utm_campaign=qaws_1405_semester";
 return '<section class="semester-section" id="semester-qaws-1405" aria-labelledby="semester-heading"><div class="shell"><div class="semester-card"><div class="semester-copy"><p class="semester-eyebrow"><span class="semester-dot" aria-hidden="true"></span>'+v2T(c.eyebrow)+'</p><h2 id="semester-heading" class="semester-title">'+v2T(c.title)+' <span>'+v2T(c.accent)+'</span></h2><p class="semester-lead">'+v2T(c.lead)+'</p><ul class="semester-chips">'+c.chips.map(x=>'<li>'+v2T(x)+'</li>').join("")+'</ul><div class="semester-actions"><a class="button semester-primary" href="'+signup+'">'+v2T(c.cta)+' <span aria-hidden="true">↗</span></a><a class="button semester-secondary" href="#programs">'+v2T(c.secondary)+'</a></div></div><div class="semester-media"><div class="semester-video-frame"><video class="semester-video" controls playsinline preload="none" poster="'+V2_HERO_IMAGE+'" width="720" height="1280" aria-label="'+v2T(c.videoLabel)+'"><source src="'+V2_SEMESTER_VIDEO+'" type="video/mp4">'+v2T(c.videoFallback)+'</video><button class="semester-video-cover" type="button" hidden aria-label="'+v2T(c.playText)+' — '+v2T(c.play)+'"><img src="'+V2_HERO_IMAGE+'" width="640" height="480" loading="lazy" fetchpriority="low" decoding="async" alt=""><span class="semester-cover-shade" aria-hidden="true"></span><span class="semester-play-circle" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor"><path d="M8 5.6c0-.8.9-1.3 1.6-.9L20 11.2c.6.4.6 1.2 0 1.6L9.6 19.3C8.9 19.7 8 19.2 8 18.4V5.6z"/></svg></span><span class="semester-play-caption" aria-hidden="true">'+v2T(c.playText)+'</span></button><span class="semester-filmmark" aria-hidden="true">TOEFL HOUSE · 00:36</span></div><p class="semester-video-caption">'+v2T(c.videoCaption)+'</p></div></div><div class="semester-spotlights"><a class="semester-eap-spotlight semester-ge-spotlight" href="'+p+'courses/general-english/"><span class="semester-eap-mark" dir="ltr">GE</span><span class="semester-eap-copy"><small>'+v2T(c.geLabel)+'</small><strong>'+v2T(c.geTeaser)+'</strong><span>'+v2T(c.geDetail)+'</span></span><span class="semester-eap-link">'+v2T(c.geLink)+' <span aria-hidden="true">↗</span></span></a><a class="semester-eap-spotlight" href="'+p+'courses/academic-english/"><span class="semester-eap-mark" dir="ltr">EAP</span><span class="semester-eap-copy"><small>'+v2T(c.eapLabel)+'</small><strong>'+v2T(c.eapTeaser)+'</strong><span>'+v2T(c.eapDetail)+'</span></span><span class="semester-eap-link">'+v2T(c.eapLink)+' <span aria-hidden="true">↗</span></span></a></div></div></section>';
}
// Keep the legacy online program ID and URL stable; normalize only its public editorial fields.
function v2OnlineProgramCopy(locale){
 const editorial=value=>Array.isArray(value)?value.map(editorial):typeof value==="string"?value.replace(/https?:\/\/[^\s<>]+|(?<![\w\-./])Zoom(?![\w\-/]|\.(?:us|com)\b)|زوم/gi,match=>/^https?:\/\//i.test(match)?match:"Google Meet"):value;
 const program=locale?.programs?.find(p=>p.id==="online-individual-zoom");
 if(program)for(const key of ["title","summary","details","duration","highlights","levels","schedule","recommendedFor","recommended"])if(Object.hasOwn(program,key))program[key]=editorial(program[key]);
 const faq=Array.isArray(locale?.faq)?locale.faq:locale?.faq?.items;
 if(Array.isArray(faq))for(const item of faq)if(/آنلاین|online|آنلاين|Zoom|زوم/i.test(item.q||item.question||""))for(const key of ["q","question","a","answer"])if(Object.hasOwn(item,key))item[key]=editorial(item[key]);
}
function v2Esc(s){return String(s??"").replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));}
function v2T(s,max=1000){const publicCopy=String(s??"").replace(/خانه موفقیت/g,"تافل هاوس");return v2Esc(publicCopy.slice(0,max));}
// Present the Owner's selected university terminology only on Dari pages.
// This also normalizes legacy, editable CMS copy at render time without
// rewriting the database or altering Pashto's correct "پوهنتون".
function v2DariEditorial(html,locale){
 return locale!=="fa"?html:html.replace(/آکادمیک/g,"اکادمیک").replace(/سطح راحتی فعلی/g,"میزان آشنایی فعلی").replace(/پوهنتونی/g,"دانشگاهی").replace(/پوهنتون/g,"دانشگاه").replace(/روبروی/g,"روبه‌روی");
}

function v2Short(s,max=140){const text=String(s??"").replace(/\s+/g," ").trim();return v2T(text.length>max?text.slice(0,max-1).replace(/\s+\S*$/,"")+"…":text,max+3);}
async function v2FallbackCms(){
 const ids=[...V2_COURSE_IDS,"online-individual-zoom"];
 const duration={en:["Pre-Starter: 1 month; other levels: 2 months","2 months per level","4 months","2 months","2 months","2 months"],fa:["Pre-Starter: یک ماه؛ سایر سطح‌ها: دو ماه","دو ماه برای هر سطح","چهار ماه","دو ماه","دو ماه","دو ماه"],ps:["Pre-Starter: یوه میاشت؛ نورې کچې: دوه میاشتې","د هرې کچې لپاره دوه میاشتې","څلور میاشتې","دوه میاشتې","دوه میاشتې","دوه میاشتې"]};
 const programs=locale=>ids.map((id,i)=>({id,title:V2_COPY[locale].courseNames[i]||V2_COPY[locale].onlineLabel,summary:V2_ADMISSIONS_FACTS[locale][id],duration:duration[locale][i]||({en:"By arrangement",fa:"با هماهنگی قبلی",ps:"له همغږۍ سره"}[locale])}));
 return {main:{locales:{en:{programs:programs("en")},fa:{programs:programs("fa")}},media:{},timetable:{}},pashto:{programs:programs("ps")},revision:0,psRevision:0,cmsStatus:"fallback"};
}
async function v2Cms(env){
 if(!env?.CMS_DB)return v2FallbackCms();
 try{
  const [main,ps]=await Promise.all([
   env.CMS_DB.prepare("SELECT body,revision FROM content WHERE id='main'").first(),
   env.CMS_DB.prepare("SELECT body,revision FROM pashto_content WHERE id='main'").first()
  ]);
  if(!main?.body||!ps?.body)throw Error("Published CMS not available");
  const parsed=JSON.parse(main.body),pashto=JSON.parse(ps.body);
  if(![parsed?.locales?.en?.programs,parsed?.locales?.fa?.programs,pashto?.programs].every(Array.isArray))throw Error("Unexpected CMS schema");
  for(const locale of [parsed.locales.en,parsed.locales.fa,pashto])v2OnlineProgramCopy(locale);
  return {main:parsed,pashto,revision:main.revision,psRevision:ps.revision};
 }catch(error){
  console.error("Published CMS read failed; serving reviewed static fallback",String(error));
  return v2FallbackCms();
 }
}
function v2Prefix(locale){return locale==="en"?"/":"/"+locale+"/";}
function v2BreadcrumbLabel(locale){return locale==="fa"?"مسیر دسترسی به صفحه":locale==="ps"?"د پاڼې د لاسرسي لاره":"Breadcrumb";}
function v2Languages(locale,suffix=""){
 return [["en","EN","/"],["fa","دری","/fa/"],["ps","پښتو","/ps/"]].map(([id,title,path])=>'<a lang="'+(id==="fa"?"fa-AF":id==="ps"?"ps-AF":"en")+'" hreflang="'+(id==="en"?"en":id==="fa"?"fa-AF":"ps-AF")+'" href="'+path+suffix+'"'+(id===locale?' aria-current="page" class="is-active"':'')+'>'+title+'</a>').join("");
}
function v2AdmissionHref(locale,id){
 const base=v2Prefix(locale)+"admissions/";
 return id==="online-individual-zoom"?base+"?program="+id+"&amp;format=online":V2_COURSE_IDS.includes(id)?base+"?program="+id:base;
}
function v2Header(c,locale,suffix=""){
 const prefix=v2Prefix(locale);
 const l=v2Languages(locale,suffix);
 const anchorBase=suffix?v2Prefix(locale):"";
 const courseMatch=/^courses\/([a-z0-9-]+)\/$/.exec(suffix);
 const inAdmissions=suffix==="admissions/";
 const applyLabel=inAdmissions?V2_DETAIL_LABELS[locale].formLink:c.navApply;
 const applyHref=inAdmissions?"#assessment-form":v2AdmissionHref(locale,courseMatch?.[1]);
 const compactLabel=locale==="fa"?"تعیین سطح":locale==="ps"?"وړیا ارزونه":"Free assessment";
 const facultyLabel={en:"Faculty",fa:"استادان",ps:"استادان"}[locale];
 const nav=[[prefix+"programs/",c.navPrograms],[prefix+"faculty/",facultyLabel],[prefix+"students/",{en:"Students",fa:"شاگردان",ps:"زده‌کوونکي"}[locale]],[prefix+"guides/",{en:"Articles & guides",fa:"مقالات و رهنماها",ps:"مقالې او لارښودونه"}[locale]],[prefix+"about/",{en:"About us",fa:"دربارۀ ما",ps:"زموږ په اړه"}[locale]],[prefix+"contact/",c.navContact]];
 const links=nav.map(([href,label],index)=>{
  const exact=Boolean(suffix)&&href===prefix+suffix;
  const section=!exact&&Boolean(suffix)&&((href===prefix+"guides/"&&suffix.startsWith("guides/"))||(href===prefix+"programs/"&&suffix.startsWith("courses/"))||(href===prefix+"faculty/"&&suffix.startsWith("faculty/")));
  const overview='<a href="'+href+'"'+(exact?' aria-current="page"':section?' class="nav-section-active"':'')+'>'+v2T(label)+'</a>';
  if(index!==0&&index!==3)return overview;
  const topics={en:["Getting started","Language skills","Academic English & TOEFL","Work & daily life","Textbooks"],fa:["شروع یادگیری","مهارت‌های زبان","انگلیسی اکادمیک و تافل","کار و زندگی روزمره","کتاب‌های درسی"],ps:["د زده‌کړې پیل","د ژبې مهارتونه","اکاډمیکه انګلیسي او TOEFL","کار او ورځنی ژوند","درسي کتابونه"]}[locale];
  const children=index===0?[...V2_COURSE_IDS,"online-individual-zoom"].map((id,i)=>[prefix+"courses/"+id+"/",c.courseNames[i]||c.onlineLabel]):["learning-start","learning-skills","learning-academic","learning-life","book-library-title"].map((id,i)=>[prefix+"guides/#"+id,topics[i]]);
  return '<details class="nav-disclosure"><summary'+(exact||section?' class="nav-section-active"':'')+'>'+v2T(label)+'</summary><div class="nav-panel">'+overview+children.map(([url,name])=>'<a href="'+url+'">'+v2T(name)+'</a>').join("")+'</div></details>';
 }).join("");
 return '<a class="skip" href="#main">'+(locale==="en"?"Skip to content":locale==="fa"?"رفتن به محتوا":"منځپانګې ته لاړ شئ")+'</a>'
  +'<div class="topline"><div class="shell topline-inner"><span class="top-dots"></span><span>'+v2T(c.badge)+'</span><a class="toplink" href="https://wa.me/93794357509" rel="noopener noreferrer">'+v2T(c.wa)+' <span aria-hidden="true">↗</span></a></div></div>'
  +'<header class="site-header"><div class="shell header-inner"><a class="brand" href="'+prefix+'" aria-label="'+v2T(c.name)+'"><img src="'+V2_LOGO+'" width="48" height="48" alt="" decoding="async"><span><strong>TOEFL HOUSE</strong><small>'+v2T(c.localName)+'</small></span></a>'
  +'<nav class="main-nav" aria-label="'+v2T(c.navMenu)+'">'+links+'</nav>'
  +'<div class="header-actions"><div class="language-links" role="group" aria-label="'+v2T(locale==="en"?"Choose language":locale==="fa"?"انتخاب زبان":"ژبه وټاکئ")+'">'+l+'</div><a class="button button-primary desktop-apply" href="'+applyHref+'">'+v2T(applyLabel)+' <span aria-hidden="true">↗</span></a></div>'
  +'<a class="mobile-quick-apply" href="'+applyHref+'" aria-label="'+v2T(compactLabel)+' — '+v2T(inAdmissions?applyLabel:c.heroCta)+'">'+v2T(compactLabel)+'</a>'
  +'<details class="mobile-menu"><summary aria-label="'+v2T(c.navMenu)+'"><span></span><span></span><span></span></summary><nav aria-label="'+v2T(c.navMenu)+'">'+links+'<div class="mobile-language">'+l+'</div><a class="mobile-apply" href="'+applyHref+'">'+v2T(applyLabel)+'</a></nav></details></div></header>';
}
function v2Stats(c,content,locale){
 const stats=locale==="ps"?content.pashto.statistics:content.main.locales[locale].stats;
 const fallback=c.statsFallback;
 const values=locale==="ps" && Array.isArray(stats)?stats.slice(0,3).map(x=>[x.value,x.label]):
 (stats&&typeof stats==="object")?[
 [stats.graduates,stats.graduatesLabel],
 [stats.toeflTakers,stats.toeflLabel],
 [stats.universityAdmissions,stats.universityLabel]]:fallback;
 return '<section class="stats-wrap" aria-label="'+v2T(c.trustTitle)+'"><div class="shell">'
 +'<div class="stat-head"><h2>'+v2T(c.trustTitle)+'</h2><p>'+v2T(c.trustSub)+'</p></div>'
 +'<div class="stat-grid">'+values.map(([n,t],i)=>'<div class="stat-item"><strong dir="ltr">'+v2T(n||fallback[i][0])+'</strong><span>'+v2T(t||fallback[i][1])+'</span></div>').join("")+'</div></div></section>';
}

// Original, decorative program illustrations. Shared stroke geometry, no third-party assets.
const V2_COURSE_GLYPHS=[
 '<path d="M3 4h7a5 5 0 0 1 5 5v15a5 5 0 0 0-5-5H3zM27 4h-7a5 5 0 0 0-5 5v15a5 5 0 0 1 5-5h7z"/><path d="M6 8h4m10 0h4M6 12h4m10 0h4"/>',
 '<path d="m2 10 13-6 13 6-13 6zM7 13v7c5 4 11 4 16 0v-7M28 10v10"/>',
 '<circle cx="15" cy="15" r="11"/><circle cx="15" cy="15" r="6"/><path d="m15 15 10-10m-1 0h4v4"/>',
 '<path d="M4 5h22v14H14l-6 5v-5H4z"/><path d="M9 10h12M9 14h8"/>',
 '<path d="M5 23l3-8L20 3l7 7-12 12zM8 15l7 7M17 6l7 7M5 27h22"/>',
 '<rect x="3" y="4" width="24" height="16" rx="3"/><path d="M15 20v7m-7 0h14M8 15l5-5 4 3 5-6"/>'
];
function v2CourseGlyph(i){return '<svg viewBox="0 0 30 30" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+V2_COURSE_GLYPHS[i]+'</svg>';}
const V2_HOME_PATHS={
 en:{label:"Start with your goal",hint:"From zero-English foundations to academic and exam tracks",links:["Start from zero or build foundations","Speak with confidence","Academic English for university","4-month TOEFL preparation"]},
 fa:{label:"از هدف خود آغاز کنید",hint:"از شروع از صفر تا مهارت‌های دانشگاهی و آمادگی تافل",links:["شروع از صفر و انگلیسی عمومی","مکالمه با اعتماد به نفس","انگلیسی اکادمیک برای دانشگاه","آمادگی چهارماههٔ تافل"]},
 ps:{label:"له خپل هدف څخه پیل وکړئ",hint:"له صفره پیل تر پوهنتوني او ازموینې چمتووالي پورې",links:["له صفره پیل او عمومي انګلیسي","په ډاډه زړه خبرې","د پوهنتون لپاره اکاډمیکه انګلیسي","د TOEFL څلور میاشتنی چمتووالی"]}
};
const V2_REVIEWED_SUMMARIES={
 "en":{
  "general-english":"Start from zero in Pre-Starter (1 mo, AFN 500) or build through five stages with Oxford Got it!, a Speaking chapter and two instructors (AFN 500/mo).",
  "academic-english":"Four two-month EAP levels taught by three instructors across reading, listening, speaking and writing. Monthly fee: AFN 1,000.",
  "special-speaking":"Two-month semester with Master Speaking and grammar in conversation. Total semester fee: AFN 2,000.",
  "toefl-preparation":"Four-month preparation for the updated 2026 TOEFL iBT: Reading, Listening, Writing and Speaking."
 },
 "fa":{
  "general-english":"شروع از صفر در Pre-Starter (یک‌ماهه، ۵۰۰ افغانی) و پنج سطح منظم با بخش‌های منتخب Got it!، بخش اختصاصی مکالمه و دو استاد (ماهانه ۵۰۰ افغانی).",
  "academic-english":"چهار سطح دوماههٔ EAP با سه استاد در بخش‌های خواندن، شنیداری، گفت‌وگو و نگارش؛ فیس ماهانه ۱٬۰۰۰ افغانی.",
  "special-speaking":"سمستر دوماهه با کتاب اختصاصی Master Speaking و گرامر مکالمه؛ فیس مجموعی ۲٬۰۰۰ افغانی.",
  "toefl-preparation":"آمادگی چهارماههٔ TOEFL iBT مطابق ساختار جدید سال ۲۰۲۶؛ چهار مهارت اصلی زبان."
 },
 "ps":{
  "general-english":"په Pre-Starter کې له صفره پیل (۱ میاشت، ۵۰۰ افغانۍ) او پنځه منظمې کچې د Got it! غوره شویو برخو، د خبرو څپرکي او دوو ښوونکو سره (میاشتنی ۵۰۰ افغانۍ).",
  "academic-english":"د EAP څلور دوه میاشتنۍ کچې له درې ښوونکو سره د لوستلو، اورېدلو، خبرو او لیکنې لپاره؛ میاشتنی فیس ۱٬۰۰۰ افغانۍ.",
  "special-speaking":"دوه میاشتنی سمستر د Master Speaking او د خبرو ګرامر له کتابونو سره؛ ټول فیس ۲٬۰۰۰ افغانۍ.",
  "toefl-preparation":"د ۲۰۲۶ نوې TOEFL iBT بڼې ته څلور میاشتنی چمتووالی؛ د انګلیسي څلور مهارتونه."
 }
};
function v2HomeQuickPaths(locale){
 const c=V2_HOME_PATHS[locale],p=v2Prefix(locale),ids=["general-english","special-speaking","academic-english","toefl-preparation"];
 return '<div class="shell home-paths"><nav class="goal-finder" aria-label="'+v2T(c.label)+'"><div class="goal-finder-intro"><strong>'+v2T(c.label)+'</strong><span>'+v2T(c.hint)+'</span></div><div class="goal-finder-links">'+ids.map((id,i)=>'<a href="'+p+'courses/'+id+'/">'+'<span class="home-path-label"><small lang="en" dir="ltr">'+["GENERAL ENGLISH","SPEAKING","EAP","TOEFL iBT"][i]+'</small><strong>'+v2T(c.links[i])+'</strong></span><span aria-hidden="true">↗</span></a>').join("")+'</div></nav></div>';
}
function v2RenderCourseCard(c,src,locale,prefix,id,i,summaries){
  const program=src.find(x=>x.id===id)||{};
  let duration=program.duration;
  const shortDurations={
    en:["Pre-Starter: 1 mo · Other levels: 2 mo","2 months per level","4 months","2 months","2 months","2 months"],
    fa:["Pre-Starter: ۱ ماه · سایر سطوح: ۲ ماه","۲ ماه برای هر سطح","۴ ماه","۲ ماه","۲ ماه","۲ ماه"],
    ps:["Pre-Starter: ۱ میاشت · نورې کچې: ۲ میاشتې","د هرې کچې لپاره ۲ میاشتې","څلور میاشتې","۲ میاشتې","۲ میاشتې","۲ میاشتې"]
  };
  duration=shortDurations[locale][i]||duration;
  let desc=program.summary||program.subtitle||"";
  // Owner-confirmed program facts take precedence over older CMS summaries.
  if(summaries[locale]?.[id])desc=summaries[locale][id];
  return '<article id="course-'+id+'" class="course-card '+(id==="general-english"?"course-foundation":"")+'"><div class="course-top"><span class="course-number">'+v2CourseGlyph(i)+'</span><span class="course-mark" aria-hidden="true">↗</span></div><h3>'+v2T(c.courseNames[i]||program.title||id)+'</h3>'+(id==="academic-english"?'<bdi class="course-full-name" lang="en" dir="ltr">EAP (English for Academic Purposes)</bdi>':"")+'<p class="course-copy">'+v2Short(desc,160)+'</p><div class="course-bottom"><span><small>'+v2T(c.courseDuration)+'</small><strong>'+v2Short(duration||"",85)+'</strong></span><a aria-label="'+v2T(c.courseDetail+' — '+(program.title||c.courseNames[i]))+'" href="'+prefix+'courses/'+id+'/">'+v2T(c.courseDetail)+' <span aria-hidden="true">↗</span></a></div></article>';
}

async function v2Programs(c,content,locale,compareHtml=""){
 const summaries=await v2LoadReviewedSummaries();
 const prefix=v2Prefix(locale);
 const src=locale==="ps"?content.pashto.programs:content.main.locales[locale].programs;
 const cards=V2_COURSE_IDS.map((id,i)=>v2RenderCourseCard(c,src,locale,prefix,id,i,summaries)).join("");
 return '<section class="programs-section section" id="programs"><div class="shell"><div class="section-head"><div><p class="eyebrow">'+v2T(c.courseEyebrow)+'</p><h2>'+v2T(c.coursesTitle)+' <em>'+v2T(c.coursesAccent)+'</em></h2></div><p class="section-intro">'+v2T(c.coursesLead)+'</p></div><div class="courses-grid">'+cards+'</div>'+(compareHtml?'<div id="program-comparison">'+compareHtml+'</div>':'<p><a class="button button-light" href="'+prefix+'programs/#program-comparison">'+v2T({en:"Compare programs",fa:"مقایسۀ برنامه‌ها",ps:"پروګرامونه پرتله کړئ"}[locale])+' ↗</a></p>')+'</div></section>';
}
// Owner-approved final timetable (2026-12-23). Reconcile only exact legacy CMS rows;
// preserve capacity flags and all subsequent editorial changes. No database writes.
const V2_TIMETABLE_CORRECTIONS=[["Men 6:20 – 7:30 AM · Women 6:30 – 7:40 AM","برادران: ۶:۲۰ – ۷:۳۰ صبح · خواهران: ۶:۳۰ – ۷:۴۰ صبح","Men 6:40 – 7:50 AM · Women 6:40 – 7:50 AM","برادران: ۶:۴۰ – ۷:۵۰ صبح · خواهران: ۶:۴۰ – ۷:۵۰ صبح"],["Men 7:50 – 9:00 AM · Women 8:00 – 9:10 AM","برادران: ۷:۵۰ – ۹:۰۰ صبح · خواهران: ۸:۰۰ – ۹:۱۰ صبح","Men 8:10 – 9:20 AM · Women 8:10 – 9:20 AM","برادران: ۸:۱۰ – ۹:۲۰ صبح · خواهران: ۸:۱۰ – ۹:۲۰ صبح"],["Men 9:10 – 10:20 AM · Women 9:20 – 10:30 AM","برادران: ۹:۱۰ – ۱۰:۲۰ قبل از ظهر · خواهران: ۹:۲۰ – ۱۰:۳۰ قبل از ظهر","Men 9:20 – 10:30 AM · Women 9:20 – 10:30 AM","برادران: ۹:۲۰ – ۱۰:۳۰ قبل از ظهر · خواهران: ۹:۲۰ – ۱۰:۳۰ قبل از ظهر"],["Men 10:30 – 11:40 AM · Women 10:40 – 11:50 AM","برادران: ۱۰:۳۰ – ۱۱:۴۰ قبل از ظهر · خواهران: ۱۰:۴۰ – ۱۱:۵۰ قبل از ظهر","Men 10:30 – 11:40 AM · Women 10:30 – 11:40 AM","برادران: ۱۰:۳۰ – ۱۱:۴۰ قبل از ظهر · خواهران: ۱۰:۳۰ – ۱۱:۴۰ قبل از ظهر"],["Men 2:00 – 3:10 PM · Women 1:50 – 3:00 PM","برادران: ۲:۰۰ – ۳:۱۰ بعد از ظهر · خواهران: ۱:۵۰ – ۳:۰۰ بعد از ظهر","Men 1:30 – 2:40 PM · Women 1:30 – 2:40 PM","برادران: ۱:۳۰ – ۲:۴۰ بعد از ظهر · خواهران: ۱:۳۰ – ۲:۴۰ بعد از ظهر"],["Men 3:20 – 4:30 PM · Women 3:10 – 4:20 PM","برادران: ۳:۲۰ – ۴:۳۰ عصر · خواهران: ۳:۱۰ – ۴:۲۰ عصر","Men 2:40 – 3:50 PM · Women 2:40 – 3:50 PM","برادران: ۲:۴۰ – ۳:۵۰ بعد از ظهر · خواهران: ۲:۴۰ – ۳:۵۰ بعد از ظهر"],["Men 4:40 – 5:50 PM · Women 4:30 – 5:40 PM","برادران: ۴:۴۰ – ۵:۵۰ شام · خواهران: ۴:۳۰ – ۵:۴۰ شام","Men 3:50 – 5:00 PM · Women 3:50 – 5:00 PM","برادران: ۳:۵۰ – ۵:۰۰ عصر · خواهران: ۳:۵۰ – ۵:۰۰ عصر"]];
async function v2ReviewedTimetable(shifts){
 const corrections=await v2LoadTimetableCorrections();
 if(!Array.isArray(shifts))return shifts;
 return shifts.map(shift=>{
  const match=/^shift-([1-7])$/.exec(shift?.id||"");
  const change=match&&corrections[Number(match[1])-1];
  return change&&shift.timeEn===change[0]&&shift.timeFa===change[1]?{...shift,timeEn:change[2],timeFa:change[3]}:shift;
 });
}
function v2ShiftParts(shift,locale){
 const raw=locale==="fa"?(shift.timeFa||shift.timeEn||""):(shift.timeEn||"");
 const parts=String(raw).split("·").map(x=>x.trim());
 if(parts.length<2)return null;
 const men=parts[0].replace(/^(Men|برادران:)\s*/,"");
 const women=parts[1].replace(/^(Women|خواهران:)\s*/,"");
 return men&&women?{men,women}:null;
}
function v2PsDigits(s){return String(s).replace(/[0-9]/g,d=>"۰۱۲۳۴۵۶۷۸۹"[d]);}
function v2PsTime(part){
 const m=/^(\d{1,2}):(\d{2})\s*–\s*(\d{1,2}):(\d{2})\s*(AM|PM)$/.exec(String(part).trim());
 if(!m){
  const noon=/^(\d{1,2}:\d{2}) AM\s*–\s*(12:00) PM$/.exec(String(part).trim());
  return noon?v2PsDigits(noon[1])+" سهار – "+v2PsDigits(noon[2])+" غرمه":v2PsDigits(part);
 }
 const h24=parseInt(m[1],10)%12+(m[5]==="PM"?12:0);
 const word=h24<12?"سهار":h24<16?"ماسپښین":"ماښام";
 return v2PsDigits(m[1]+":"+m[2]+" – "+m[3]+":"+m[4])+" "+word;
}
async function v2Schedule(c,content,locale){
 const shifts=await v2ReviewedTimetable(content?.main?.timetable);
 if(!Array.isArray(shifts)||!shifts.length)return "";
 const rows=shifts.map((shift,i)=>{
  const num=locale==="en"?String(i+1):v2PsDigits(i+1);
  const badge=shift.open===false?'<span class="schedule-full">'+v2T(c.scheduleFull)+'</span>':"";
  const parts=v2ShiftParts(shift,locale);
  const closed=shift.open===false?' is-closed':"";
  if(!parts){
   const raw=locale==="fa"?(shift.timeFa||shift.timeEn||""):(shift.timeEn||"");
   return '<tr class="schedule-row'+closed+'"><th scope="row">'+v2T(c.scheduleShift+" "+num)+badge+'</th><td colspan="2"><strong><bdi dir="auto">'+v2T(raw)+'</bdi></strong></td></tr>';
  }
  const men=locale==="ps"?v2PsTime(parts.men):parts.men;
  const women=locale==="ps"?v2PsTime(parts.women):parts.women;
  return '<tr class="schedule-row'+closed+'"><th scope="row">'+v2T(c.scheduleShift+" "+num)+badge+'</th><td><strong><bdi dir="auto">'+v2T(men)+'</bdi></strong></td><td><strong><bdi dir="auto">'+v2T(women)+'</bdi></strong></td></tr>';
 }).join("");
 return '<section class="schedule-section section" id="schedule"><div class="shell"><div class="section-head"><div><p class="eyebrow">'+v2T(c.scheduleEyebrow)+'</p><h2 id="schedule-title">'+v2T(c.scheduleTitle)+'</h2></div><p class="section-intro">'+v2T(c.scheduleLead)+'</p></div><div class="schedule-table-wrap" tabindex="0" role="region" aria-labelledby="schedule-title"><table class="schedule-table"><thead><tr><th scope="col">'+v2T(c.scheduleShift)+'</th><th scope="col">'+v2T(c.scheduleMen)+'</th><th scope="col">'+v2T(c.scheduleWomen)+'</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="schedule-note">'+v2T(c.scheduleNote)+'</p></div></section>';
}
function v2CleanFaqAnswer(value){
 return String(value||"").replace(/\s*(?:رایگان‌بودن تعیین سطح به معنای رایگان‌بودن صنف‌ها نیست|It does not make course tuition free|د سویې وړیا ارزونه د دې معنا نه لري چې درسي ټولګي هم وړیا دي)\.?/gi,"").trim();
}
function v2FaqEntries(c,content,locale){
 const raw=locale==="ps"?content.pashto.faq:content.main.locales[locale].faq;
 const items=(Array.isArray(raw)?raw:raw?.items)||[];
 const prioritized=[
  items.find(x=>/تعیین سطح|placement|سویې معلومولو|سویې ارزونه/i.test(x.q||x.question||"")),
  items.find(x=>/ایمیل|email|ایمېل/i.test(x.q||x.question||"")),
  items.find(x=>/آنلاین|online|آنلاين/i.test(x.q||x.question||""))
 ].filter(Boolean);
 const list=prioritized.length===3?prioritized:items.slice(0,3);
 return list.length?list.map(x=>[x.q||x.question,x.a||x.answer]):c.fallbackFaq;
}
function v2FaqSchema(entries){
 return {"@context":"https://schema.org","@type":"FAQPage","mainEntity":entries.map(([q,a])=>({"@type":"Question","name":String(q??"").replace(/خانه موفقیت/g,"تافل هاوس").trim().slice(0,220),"acceptedAnswer":{"@type":"Answer","text":v2CleanFaqAnswer(String(a??"").replace(/خانه موفقیت/g,"تافل هاوس")).slice(0,800)}}))};
}
function v2Faq(c,content,locale){
 const entries=v2FaqEntries(c,content,locale);
 return '<section class="faq-section section" id="faq"><div class="shell faq-layout"><div class="faq-aside"><p class="eyebrow">'+v2T(c.faqLabel)+'</p><h2>'+v2T(c.faqTitle)+'</h2><p>'+v2T(c.faqLead)+'</p><a class="text-link" href="https://wa.me/93794357509" rel="noopener noreferrer">'+v2T(c.faqMore)+' <span aria-hidden="true">↗</span></a></div><div class="faq-list">'+entries.map(([q,a],i)=>'<details'+(i===0?' open':'')+'><summary>'+v2Short(q,160)+'<span class="faq-plus" aria-hidden="true"></span></summary><p>' +v2T(v2CleanFaqAnswer(a),680)+'</p></details>').join("")+'</div></div></section>';
}
const V2_SOCIAL=Object.freeze({facebook:"https://www.facebook.com/thetoeflhouse",instagram:"https://www.instagram.com/toeflhouse/"});
function v2Footer(c,locale,content,inAdmissions=false,programId){
 const prefix=v2Prefix(locale);
 const contact=locale==="ps"?content?.pashto?.contact:content?.main?.locales?.[locale]?.contact;
 const published=(value,fallback,max)=>typeof value==="string"&&value.trim()&&value.length<=max?value:fallback;
 const storedTitle=published(contact?.title,c.visitTitle,180);
 const visitTitle=locale==="fa"&&storedTitle==="در کابل پذیرای شما هستیم."?"تافل هاوس در کابل":storedTitle;
 const storedAddress=published(contact?.address,c.visitText,350);
 const visitAddress=locale==="fa"?storedAddress.replace("روبروی","روبه‌روی"):storedAddress;
 const storedHours=published(contact?.operatingHours||contact?.hours,c.hours,250);
 // Keep later CMS edits visible; normalize only the exact three stale published summaries.
 const outdatedHours={
  en:"Teaching: Saturday–Thursday · Men: 6:20 AM–5:50 PM · Women: 6:30 AM–5:40 PM · Friday: Closed",
  fa:"جلسات درسی: شنبه الی پنج‌شنبه · برادران: ۶:۲۰ صبح تا ۵:۵۰ شام · خواهران: ۶:۳۰ صبح تا ۵:۴۰ شام · جمعه: رخصت",
  ps:"شنبه تر پنجشنبې: سهار ۶:۲۰ تر ماښام ۶:۰۰؛ جمعه رخصتي، ځانګړي پروګرامونه جلا اعلانېږي"
 };
 const visitHours=storedHours===outdatedHours[locale]||/6:30|06:30|5:10|17:10|۶:۳۰|۵:۱۰/.test(storedHours)?c.hours:storedHours;
 const maps=V2_MAP;
 return '<footer class="footer" id="contact"><div class="shell"><div class="footer-main"><div class="footer-brand"><span class="eyebrow">'+v2T(c.visitLabel)+'</span><h2>'+v2T(visitTitle)+'</h2><p>'+v2T(visitAddress)+'</p><span class="footer-hours">'+v2T(visitHours)+'</span><a class="button button-primary footer-cta" href="'+(inAdmissions?"#assessment-form":v2AdmissionHref(locale,programId))+'">'+v2T(inAdmissions?V2_DETAIL_LABELS[locale].formLink:c.finalCta)+' <span aria-hidden="true">↗</span></a></div><div class="footer-links"><a href="'+prefix+'programs/">'+v2T(c.footPrograms)+'</a><a href="'+prefix+'about/">'+v2T({en:"About us",fa:"دربارۀ ما",ps:"زموږ په اړه"}[locale])+'</a><a href="'+prefix+'guides/">'+v2T(c.navGuides)+'</a><a href="'+prefix+'faculty/">'+v2T({en:"Faculty",fa:"استادان",ps:"استادان"}[locale])+'</a><a href="'+prefix+'#faq">'+v2T(c.navFaq)+'</a><a href="'+prefix+'students/">'+v2T({en:"Students",fa:"شاگردان",ps:"زده‌کوونکي"}[locale])+'</a><a href="'+prefix+'#online">'+v2T(c.navOnline)+'</a><a href="https://wa.me/93794357509" rel="noopener noreferrer">'+v2T(c.wa)+'</a><a href="tel:+93745651844">'+v2T(c.phone)+' <bdi dir="ltr">0745 651 844</bdi></a><a href="tel:+93794357509">'+v2T(c.phone)+' <bdi dir="ltr">0794 357 509</bdi></a><a href="tel:+93747994244">'+v2T(c.phone)+' <bdi dir="ltr">0747 994 244</bdi></a><a href="mailto:Info@toeflhouse.com">'+v2T({en:"Email",fa:"ایمیل",ps:"بریښنالیک"}[locale])+' <bdi dir="ltr">Info@toeflhouse.com</bdi></a><a href="'+V2_SOCIAL.facebook+'" rel="noopener noreferrer">Facebook</a><a href="'+V2_SOCIAL.instagram+'" rel="noopener noreferrer">Instagram</a><a href="'+maps+'" target="_blank" rel="noopener noreferrer">'+v2T(c.map)+' ↗</a><a href="https://search.google.com/local/writereview?placeid=ChIJz2j3G4xn0TgRfpCw8G2zrbs" target="_blank" rel="noopener noreferrer">'+v2T({en:"Share your experience on Google",fa:"ثبت نظر در گوگل",ps:"په ګوګل کې خپل نظر شریک کړئ"}[locale])+' ↗</a></div></div><div class="footer-bottom"><span>© '+new Date().getUTCFullYear()+' '+v2T(c.lead)+' '+v2T(c.leadAccent)+' · '+v2T(c.footerRights)+'</span></div></div></footer>';
}
// Google Course list: only six real, publicly described curricula; online is a format, not a seventh course.
// One institution identity across all localized pages. Map is a property of its physical Place.
function v2OrganizationSchema(description){
 const address={"@type":"PostalAddress","streetAddress":"Opposite Jalili Center, Maghaza Station, Dasht-e-Barchi","addressLocality":"Kabul","addressCountry":"AF"};
 const languages=["en","fa-AF","ps-AF"];
 const openingHours=[{"@type":"OpeningHoursSpecification","dayOfWeek":["Saturday","Sunday","Monday","Tuesday","Wednesday","Thursday"],"opens":"06:40","closes":"17:00"}];
 return {"@context":"https://schema.org","@id":V2_ORG_ID,"@type":["EducationalOrganization","LocalBusiness"],"name":"TOEFL House","alternateName":["The TOEFL House","تافل هوس","تافل هاوس"],"url":V2_ORIGIN+"/","description":description,"foundingDate":"2013","address":address,"telephone":"+93794357509","email":"Info@toeflhouse.com","contactPoint":[{"@type":"ContactPoint","contactType":"admissions","telephone":"+93794357509","email":"Info@toeflhouse.com","availableLanguage":languages},{"@type":"ContactPoint","contactType":"admissions","telephone":"+93745651844","availableLanguage":languages},{"@type":"ContactPoint","contactType":"admissions","telephone":"+93747994244","availableLanguage":languages}],"logo":V2_ORIGIN+V2_LOGO,"image":V2_ORIGIN+V2_IMG,"sameAs":[V2_MAP,V2_SOCIAL.facebook,V2_SOCIAL.instagram],"location":{"@type":"Place","@id":V2_ORIGIN+"/#campus","name":"TOEFL House","address":address,"hasMap":V2_MAP},"hasMap":V2_MAP,"openingHoursSpecification":openingHours,"availableLanguage":languages};
}
function v2WebsiteSchema(){return {"@context":"https://schema.org","@type":"WebSite","@id":V2_ORIGIN+"/#website","name":"TOEFL House","url":V2_ORIGIN+"/","inLanguage":["en","fa-AF","ps-AF"],"publisher":{"@id":V2_ORG_ID}};}
async function v2CourseListSchema(locale,content){
 const summaries=await v2LoadReviewedSummaries();
 const names=V2_COPY[locale].courseNames,root=v2Prefix(locale);
 const programs=locale==="ps"?content.pashto.programs:content.main.locales[locale].programs;
 const provider={"@id":V2_ORG_ID,"@type":"Organization","name":"TOEFL House","url":V2_ORIGIN+"/"};
 return {"@context":"https://schema.org","@type":"ItemList","itemListElement":V2_COURSE_IDS.map((id,i)=>{
  const course=programs.find(p=>p.id===id)||{};
  const url=V2_ORIGIN+root+"courses/"+id+"/";
  const name=String(course.title||names[i]).trim().slice(0,180);
  const summary=String(summaries[locale]?.[id]||course.summary||course.details||"").replace(/\s+/g," ").trim();
  const description=(summary.length>=10?summary:name+" course at TOEFL House in Kabul.").slice(0,280);
  return {"@type":"ListItem","position":i+1,"url":url,"item":{"@type":"Course","@id":url+"#course","name":name,"description":description,"url":url,"provider":provider}};
 })};
}
// Original learner guidance. Links point only to existing localized public guides.
const V2_LEARNING_HABITS={
 "en": {
  "label": "LEARN BEYOND THE CLASSROOM",
  "title": "Make English part of your everyday life.",
  "intro": "Your class gives you a structured place to learn. What you do between lessons can help turn that knowledge into a skill you use. Start with these three simple habits.",
  "habits": [
   [
    "01",
    "Listen and read for meaning",
    "Choose a short, level-appropriate text or audio recording on a topic you enjoy. Understand the main idea before looking up every unfamiliar word."
   ],
   [
    "02",
    "Use what you learn",
    "Try a short spoken summary, ask yourself a question or write a few sentences using new expressions. Bring questions you cannot answer to your next class."
   ],
   [
    "03",
    "Review and keep going",
    "Revisit useful expressions over several days. Note what you can do more easily and what still needs practice. Choose one small goal for your next session."
   ]
  ],
  "resourceTitle": "Free learning guides",
  "resourceIntro": "Explore practical advice from TOEFL House before choosing your next learning goal.",
  "links": [
   [
    "speaking-practice",
    "Improve your speaking",
    "Explore practical ways to practice speaking."
   ],
   [
    "english-courses-kabul",
    "Find your learning pathway",
    "Understand the English course options in Kabul."
   ],
   [
    "toefl-ibt-2026",
    "Prepare for the TOEFL iBT",
    "Understand the 2026 test and plan your preparation."
   ]
  ],
  "open": "Read guide",
  "all": "Explore all learning guides"
 },
 "fa": {
  "label": "یادگیری فراتر از صنف",
  "title": "انگلیسی را بخشی از زندگی روزمرهٔ خود بسازید.",
  "intro": "صنف، محیطی منظم برای یادگیری فراهم می‌کند. تمرین میان درس‌ها نیز به شما کمک می‌کند آموخته‌های خود را به مهارت کاربردی تبدیل کنید. با این سه عادت ساده آغاز کنید.",
  "habits": [
   [
    "۰۱",
    "برای درک مطلب بشنوید و بخوانید",
    "متن یا فایل صوتی کوتاه و متناسب با سطح خود را در موضوعی که دوست دارید انتخاب کنید. پیش از جست‌وجوی تمام لغات ناآشنا، مفهوم اصلی را دریابید."
   ],
   [
    "۰۲",
    "آموخته‌های خود را به کار ببرید",
    "خلاصه‌ای کوتاه به انگلیسی بگویید، از خود پرسشی مطرح کنید یا با عبارت‌های تازه چند جمله بنویسید. پرسش‌های دشوار را در درس بعدی مطرح کنید."
   ],
   [
    "۰۳",
    "مرور کنید و پیوسته پیش بروید",
    "عبارت‌های مفید را در چند روز مرور کنید. آنچه آسان‌تر انجام می‌دهید و آنچه هنوز به تمرین نیاز دارد یادداشت کنید. برای تمرین بعدی یک هدف کوچک تعیین کنید."
   ]
  ],
  "resourceTitle": "رهنمودهای رایگان یادگیری",
  "resourceIntro": "پیش از انتخاب گام بعدی، رهنمایی‌های کاربردی تافل هاوس را مطالعه کنید.",
  "links": [
   [
    "speaking-practice",
    "تقویت مهارت مکالمه",
    "روش‌های عملی تمرین مکالمه را بشناسید."
   ],
   [
    "english-courses-kabul",
    "انتخاب مسیر آموزشی مناسب",
    "با گزینه‌های آموزش انگلیسی در کابل آشنا شوید."
   ],
   [
    "toefl-ibt-2026",
    "آمادگی برای TOEFL iBT",
    "ساختار آزمون ۲۰۲۶ را بشناسید و برای آن برنامه‌ریزی کنید."
   ]
  ],
  "open": "مطالعهٔ رهنمود",
  "all": "تمام رهنمودهای یادگیری"
 },
 "ps": {
  "label": "له ټولګي بهر زده‌کړه",
  "title": "انګلیسي د خپل ورځني ژوند برخه وګرځوئ.",
  "intro": "ټولګی د منظمې زده‌کړې ځای دی. د درسونو ترمنځ تمرین له تاسو سره مرسته کوي چې زده کړې پوهه په عملي مهارت بدله کړئ. له دې درې ساده عادتونو پیل وکړئ.",
  "habits": [
   [
    "۰۱",
    "د مطلب د درک لپاره واورئ او ولولئ",
    "د خپلې کچې او خوښې له مخې لنډ متن یا غږیز مطلب وټاکئ. د ټولو نابلدو لغتونو له لټون مخکې اصلي مانا درک کړئ."
   ],
   [
    "۰۲",
    "خپلې زده کړې وکاروئ",
    "لنډیز په انګلیسي ووایئ، له ځانه پوښتنه وکړئ یا په نویو عبارتونو څو جملې ولیکئ. ستونزمنې پوښتنې په راتلونکي درس کې مطرح کړئ."
   ],
   [
    "۰۳",
    "بیاکتنه وکړئ او دوام ورکړئ",
    "ګټور عبارتونه په څو ورځو کې بیا تمرین کړئ. هغه څه ولیکئ چې اوس یې اسانه ترسره کوئ او هغه چې لا تمرین ته اړتیا لري. د راتلونکي تمرین لپاره یوه کوچنۍ موخه وټاکئ."
   ]
  ],
  "resourceTitle": "د زده‌کړې وړیا لارښودونه",
  "resourceIntro": "د راتلونکي ګام له ټاکلو مخکې د تافل هاوس عملي لارښوونې ولولئ.",
  "links": [
   [
    "speaking-practice",
    "د خبرو مهارت پیاوړی کړئ",
    "د انګلیسي خبرو عملي تمرینونه وپېژنئ."
   ],
   [
    "english-courses-kabul",
    "مناسبه ښوونیزه لار ومومئ",
    "په کابل کې د انګلیسي کورسونو له انتخابونو سره اشنا شئ."
   ],
   [
    "toefl-ibt-2026",
    "TOEFL iBT ته چمتووالی",
    "د ۲۰۲۶ ازموینه وپېژنئ او د چمتووالي پلان جوړ کړئ."
   ]
  ],
  "open": "لارښود ولولئ",
  "all": "ټول ښوونیز لارښودونه"
 }
};
async function v2LearningHabits(locale){
 const data=await v2LoadLearningHabits(),c=data[locale]||data.en,p=v2Prefix(locale);
 return '<section class="journey-section section" id="learning-habits" aria-labelledby="learning-habits-title"><div class="shell"><div class="section-head"><div><p class="eyebrow">'+v2T(c.label)+'</p><h2 id="learning-habits-title">'+v2T(c.title)+'</h2></div><p class="section-intro">'+v2T(c.intro)+'</p></div><div class="journey-grid">'+c.habits.map(([n,h,t])=>'<article class="journey-step"><span class="step-no" aria-hidden="true">'+v2T(n)+'</span><div class="step-line"></div><h3>'+v2T(h)+'</h3><p>'+v2T(t)+'</p></article>').join("")+'</div><div class="section-head"><div><h3>'+v2T(c.resourceTitle)+'</h3></div><p class="section-intro">'+v2T(c.resourceIntro)+'</p></div><div class="growth-card-grid">'+c.links.map(([slug,h,t])=>'<a class="growth-card" href="'+p+'guides/'+slug+'/"><h4>'+v2T(h)+'</h4><p>'+v2T(t)+'</p><span class="growth-arrow">'+v2T(c.open)+' <span aria-hidden="true">↗</span></span></a>').join("")+'</div><a class="text-link" href="'+p+'guides/">'+v2T(c.all)+' <span aria-hidden="true">↗</span></a> <a class="text-link library-entry" href="'+p+'guides/#book-library-title">'+v2T({en:'Textbook library',fa:'کتابخانهٔ درسی',ps:'د درسي کتابونو کتابتون'}[locale])+'</a></div></section>';
}
// Historical advertisements corroborate programme history, not teaching outcomes or current services.
function v2AcademicArchive(locale){
 const archive="https://www.etilaatroz.com/wp-content/uploads/2019/02/1679.pdf";
 const copy={
  en:["Academic English in our public record","In 2019, we were already offering Academic English (EAP) and TOEFL preparation.","Read the 2019 newspaper archive (PDF)","Explore today's EAP program"],
  fa:["پیشینۀ مستند انگلیسی اکادمیک","در سال ۱۳۹۷، برنامه‌های انگلیسی اکادمیک (EAP) و آمادگی تافل را ارائه می‌کردیم.","مشاهدۀ آرشیف روزنامه (PDF)","معلومات برنامهٔ فعلی EAP"],
  ps:["د اکاډمیکې انګلیسي مستند مخینه","په ۲۰۱۹ کال کې مو د اکاډمیکې انګلیسي (EAP) او TOEFL چمتووالي پروګرامونه وړاندې کول.","د ورځپاڼې ارشیف (PDF)","د اوسني EAP پروګرام معلومات"]
 }[locale];
 return '<article class="journey-step" id="academic-archive"><h3>'+v2T(copy[0])+'</h3><p>'+v2T(copy[1])+'</p><p><a href="'+archive+'">'+v2T(copy[2])+'</a> · <a href="'+v2Prefix(locale)+'courses/academic-english/">'+v2T(copy[3])+'</a></p></article>';
}
const V2_CAMPUS_DESIGN={
 en:["Our learning environment","Our campus","Our campus in Dasht-e-Barchi, Kabul · AI-enhanced image.","Exterior of TOEFL House campus"],
 fa:["محیط آموزشی ما","ساختمان تافل هاوس","ساختمان ما در دشت برچی کابل · تصویر بهسازی‌شده با هوش مصنوعی.","نمای ساختمان تافل هاوس"],
 ps:["زموږ د زده‌کړې چاپېریال","زموږ ودانۍ","په کابل، دشت برچي کې زموږ ودانۍ · په مصنوعي ځیرکتیا ښه شوی انځور.","د تافل هاوس د ودانۍ بهرنۍ بڼه"]
};
const V2_CAMPUS_CACHE_TTL_MS=60000;
const v2CampusBindingCache=new WeakMap();
function v2InvalidateCampusCache(env){
 for(const s of [env?.CAMPUS_ASSETS,env?.ASSETS])if(s&&typeof s==="object")v2CampusBindingCache.delete(s);
}
async function v2CampusDesignAvailable(request,env){
 const store=env?.CAMPUS_ASSETS||env?.ASSETS;
 if(!store||typeof store!=="object")return false;
 const now=Date.now(),cached=v2CampusBindingCache.get(store);
 if(cached&&cached.expiresAt>now)return cached.ok;
 v2CampusBindingCache.delete(store);
 try{
  const files=await Promise.all([640,1536].map(width=>campusPublicAsset(new Request(new URL("/assets/campus/toefl-campus-"+width+".webp",request.url),{method:"HEAD"}),env)));
  const ok=files.every(r=>r&&r.ok&&/^image\/webp(?:;|$)/i.test(r.headers.get("content-type")||""));
  if(ok)v2CampusBindingCache.set(store,{ok:true,expiresAt:now+V2_CAMPUS_CACHE_TTL_MS});
  else v2InvalidateCampusCache(env);
  return ok;
 }catch{v2InvalidateCampusCache(env);return false;}
}
function v2CampusDesign(locale){
 const [label,title,caption,alt]=V2_CAMPUS_DESIGN[locale];
 return '<section class="section campus-showcase" aria-labelledby="campus-design-title"><div class="shell"><div class="section-head"><div><p class="eyebrow">'+v2T(label)+'</p><h2 id="campus-design-title">'+v2T(title)+'</h2></div></div><figure><img src="/assets/campus/toefl-campus-1536.webp" srcset="/assets/campus/toefl-campus-640.webp 640w, /assets/campus/toefl-campus-1536.webp 1536w" sizes="(max-width:760px) calc(100vw - 36px), 1180px" width="1536" height="864" loading="lazy" decoding="async" alt="'+v2T(alt)+'"><figcaption>'+v2T(caption)+'</figcaption></figure></div></section>';
}
// TH phase 3: homepage rendering components
function v2HomeHero(c,locale,prefix,semester){
 return '<section class="hero"><div class="shell hero-grid"><div class="hero-copy"><span class="eyebrow eyebrow-hero"><span class="eyebrow-rule"></span>'+v2T(c.tag)+'</span><a class="semester-hero-pill" href="#semester-qaws-1405"><span class="semester-mini-dot" aria-hidden="true"></span>'+v2T(semester[locale].heroTeaser)+' <span aria-hidden="true">↗</span></a><h1>'+v2T(c.lead)+' <span>'+v2T(c.leadAccent)+'</span></h1><p class="hero-lead">'+v2T(c.subtitle)+'</p><div class="hero-actions"><a class="button button-primary button-xl" href="'+prefix+'admissions/">'+v2T(c.heroCta)+' <span aria-hidden="true">↗</span></a><a class="button button-quiet button-xl" href="#programs">'+v2T(c.heroSecondary)+'</a></div><div class="hero-fine"><span aria-hidden="true">✦</span>'+v2T(c.heroBottom)+'</div></div><div class="hero-art"><div class="photo-frame"><img src="'+V2_HERO_IMAGE+'" srcset="'+V2_HERO_SRCSET+'" sizes="'+V2_HERO_SIZES+'" width="640" height="480" alt="'+v2T(V2_CAMPUS_ALT[locale])+'" loading="eager" fetchpriority="high" decoding="async"><div class="photo-shade"></div><div class="photo-label"><strong>'+v2T(c.photoBadge)+'</strong><small>'+v2T(c.photoSub)+'</small></div></div><div class="photo-side"><span>'+v2T(c.micro)+'</span></div></div></div></section>';
}

const V2_INTENSIVE={
 en:{e:"OFFICIAL ANNOUNCEMENT · INTENSIVE COURSES",t:"Intensive English courses begin Tuesday, 1 Jadi (22 December 2026)",l:"Two intensive pathways at TOEFL House, Dasht-e-Barchi, Kabul — four months, two hours daily, with a free placement test. Opposite Jalili Center, Maghaza Station.",a:["Intensive Academic","4 months · 2 hours daily · AFN 2,000/month"],g:["Intensive General","4 months · 2 hours daily · AFN 1,000/month"],guide:"Intensive course guide",alt:"TOEFL House intensive English courses poster — winter semesters starting 1 Jadi",wa:"WhatsApp admissions",s:"TOEFL House — learning today, opportunities tomorrow."},
 fa:{e:"اعلان رسمی · دوره‌های فشرده",t:"دوره‌های فشردهٔ انگلیسی تافل هاوس از سه‌شنبه، اول جدی (۲۲ دسامبر ۲۰۲۶) آغاز می‌شوند",l:"دو مسیر فشرده در تافل هاوس، دشت برچی کابل — چهار ماه، روزانه دو ساعت تدریس، با تست تعیین سطح رایگان. مقابل مرکز جلیلی، ایستگاه مغازه.",a:["دورهٔ فشردهٔ اکادمیک","چهار ماه · روزانه دو ساعت · ماهانه ۲٬۰۰۰ افغانی"],g:["دورهٔ فشردهٔ عمومی","چهار ماه · روزانه دو ساعت · ماهانه ۱٬۰۰۰ افغانی"],guide:"راهنمای دوره‌های فشرده",alt:"پوستر دوره‌های فشردهٔ انگلیسی تافل هاوس — شروع سمسترهای زمستانی از اول جدی",wa:"واتساپ پذیرش",s:"TOEFL House؛ آموزش امروز، فرصت‌های فردا"},
 ps:{e:"رسمي اعلان · ګړندي کورسونه",t:"د تافل هاوس ګړندي انګلیسي کورسونه د سه‌شنبې، د جدي په لومړۍ (۲۲ ډسمبر ۲۰۲۶) پیلېږي",l:"په تافل هاوس، دشت برچي، کابل کې دوه ګړندۍ لارې — څلور میاشتې، هره ورځ دوه ساعته، د سویې له وړیا ازموینې سره. د جلیلي مرکز مخامخ، مغازه تمځای.",a:["ګړندی اکاډمیک","څلور میاشتې · هره ورځ دوه ساعته · میاشتنی ۲٬۰۰۰ افغانۍ"],g:["ګړندی عمومي","څلور میاشتې · هره ورځ دوه ساعته · میاشتنی ۱٬۰۰۰ افغانۍ"],guide:"د ګړندیو کورسونو لارښود",alt:"د تافل هاوس د ګړندیو انګلیسي کورسونو پوستر — ژمني سمسترونه د جدي له لومړۍ پیلېږي",wa:"د نوم‌لیکنې واټساپ",s:"TOEFL House؛ نن زده‌کړه، سبا فرصتونه"}
};
function v2IntensiveAnnouncement(locale){const c=V2_INTENSIVE[locale],p=v2Prefix(locale),spot=(m,x)=>'<a class="semester-eap-spotlight" href="'+p+'guides/intensive-english-course/"><span class="semester-eap-mark" dir="ltr">'+m+'</span><span class="semester-eap-copy"><small>'+v2T(c.e)+'</small><strong>'+v2T(x[0])+'</strong><span>'+v2T(x[1])+'</span></span><span class="semester-eap-link">'+v2T(c.guide)+' <span aria-hidden="true">↗</span></span></a>';
 return '<section class="semester-section" id="intensive-courses" aria-labelledby="intensive-heading"><div class="shell"><div class="semester-card"><div class="semester-copy"><p class="semester-eyebrow"><span class="semester-dot" aria-hidden="true"></span>'+v2T(c.e)+'</p><h2 id="intensive-heading" class="semester-title">'+v2T(c.t)+'</h2><p class="semester-lead">'+v2T(c.l)+'</p><div class="semester-actions"><a class="button semester-primary" href="'+p+'guides/intensive-english-course/">'+v2T(c.guide)+' <span aria-hidden="true">↗</span></a><a class="button semester-secondary" href="https://wa.me/93794357509" rel="noopener noreferrer">'+v2T(c.wa)+' <bdi dir="ltr">+93 79 435 7509</bdi></a></div><p class="semester-lead">'+v2T(c.s)+'</p></div><figure class="semester-media"><a class="poster-link" href="'+p+'guides/intensive-english-course/" aria-label="'+v2T(c.guide)+'"><img src="/assets/campus/intensive-announcement-540.webp" srcset="/assets/campus/intensive-announcement-540.webp 540w, /assets/campus/intensive-announcement-1080.webp 1080w" sizes="(max-width:760px) min(82vw,340px), 340px" width="1080" height="1350" loading="lazy" decoding="async" class="poster-image" alt="'+v2T(c.alt)+'"></a></figure></div><div class="semester-spotlights">'+spot("IA",c.a)+spot("IG",c.g)+'</div></div></section>';}
function v2HomeOnline(c,locale,prefix,borders){
 return '<section class="online-section section" id="online"><div class="shell"><div class="online-panel"><div class="online-symbol" aria-hidden="true"><span>1:1</span></div><div class="online-copy"><p class="eyebrow">'+v2T(c.onlineLabel)+'</p><h2>'+v2T(c.onlineTitle)+'</h2><p>'+v2T(c.onlineText)+'</p></div><a class="button button-light" href="'+prefix+'admissions/?program=online-individual-zoom&amp;format=online">'+v2T(c.onlineCta)+' <span aria-hidden="true">↗</span></a></div>'+v2BeyondBorders(locale,borders)+'</div></section>';
}

function v2HomeAcademicIdentity(c,locale,full=false){
 return '<section class="journey-section section" id="why-us"><div class="shell"><div class="section-head" id="academic-identity"><div><p class="eyebrow">'+v2T(c.whyLabel)+'</p><h2>'+v2T(c.whyTitle)+'</h2></div><p class="section-intro">'+v2T(c.whyLead)+'</p></div>'+(full?'<div class="journey-grid">'+c.steps.map(([n,h,p])=>'<article class="journey-step"><span class="step-no">'+v2T(n)+'</span><div class="step-line"></div><h3>'+v2T(h)+'</h3><p>'+v2T(p)+'</p></article>').join("")+'</div>'+v2AcademicArchive(locale):'<p id="academic-archive"><a class="button button-light" href="'+v2Prefix(locale)+'about/">'+v2T({en:"Our story and approach",fa:"پیشینه و رویکرد ما",ps:"زموږ مخینه او تګلاره"}[locale])+' ↗</a></p>')+'</div></section>';
}

function v2HomeFinalCta(c,prefix){
 return '<section class="final-cta"><div class="shell final-inner"><div><p class="eyebrow">'+v2T(c.finalEyebrow)+'</p><h2>'+v2T(c.finalTitle)+'</h2><p>'+v2T(c.finalText)+'</p></div><a class="button button-white" href="'+prefix+'admissions/">'+v2T(c.finalCta)+' <span aria-hidden="true">↗</span></a></div></section>';
}

async function v2Page(locale,content,campusDesign=false){
 const [semester,borders]=await Promise.all([v2LoadSemester(),v2LoadBorders()]);
 const c=V2_COPY[locale],prefix=v2Prefix(locale),canonical=V2_ORIGIN+prefix;
 const [title,desc]={
  en:["English and TOEFL in Dasht-e-Barchi, Kabul | TOEFL House","Learn General English from zero, speaking, EAP and 2026 TOEFL iBT in Dasht-e-Barchi, Kabul. AFN 500/mo beginner path & free placement assessment."],
  fa:["کورس زبان انگلیسی و آمادگی تافل در برچی، کابل | تافل هاوس","کورس انگلیسی عمومی از صفر، مکالمه، EAP و آمادگی TOEFL iBT در دشت برچی، کابل؛ فیس ماهانه از ۵۰۰ افغانی همراه با تعیین سطح رایگان."],
  ps:["په دشت برچي، کابل کې د انګلیسي او TOEFL کورسونه | تافل هاوس","په دشت برچي، کابل کې له صفره عمومي انګلیسي، خبرې، EAP او TOEFL iBT چمتووالی؛ میاشتنی فیس له ۵۰۰ افغانیو او د سویې د وړیا ارزونې فرصت."]
 }[locale];
 const language="<link rel=\"alternate\" hreflang=\"en\" href=\""+V2_ORIGIN+"/\"><link rel=\"alternate\" hreflang=\"fa-AF\" href=\""+V2_ORIGIN+"/fa/\"><link rel=\"alternate\" hreflang=\"ps-AF\" href=\""+V2_ORIGIN+"/ps/\"><link rel=\"alternate\" hreflang=\"x-default\" href=\""+V2_ORIGIN+"/\">";
 const webSiteSchema=v2WebsiteSchema();
 const webPageSchema={"@context":"https://schema.org","@type":"WebPage","@id":canonical+"#webpage","url":canonical,"name":title,"description":desc,"inLanguage":c.lang,"isPartOf":{"@id":V2_ORIGIN+"/#website"},"about":{"@id":V2_ORG_ID}};
 const ld=JSON.stringify([v2OrganizationSchema(c.subtitle),await v2CourseListSchema(locale,content),webSiteSchema,webPageSchema,v2FaqSchema(v2FaqEntries(c,content,locale))]).replace(/</g,"\\u003c");
 return '<!doctype html><html lang="'+c.lang+'" dir="'+c.dir+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+v2T(title)+'</title><link rel="stylesheet" href="/__th/v2/site.css?v='+V2_REV+'"><link rel="preload" href="'+V2_HERO_IMAGE+'" as="image" fetchpriority="high" imagesrcset="'+V2_HERO_SRCSET+'" imagesizes="'+V2_HERO_SIZES+'">'+(locale!=="en"?'<link rel="preload" href="/__th/v2/font/vazirmatn-33.003.woff2" as="font" type="font/woff2" crossorigin>':'')+'<meta name="description" content="'+v2T(desc,400)+'"><meta name="theme-color" content="#faf9f8"><meta property="og:type" content="website"><meta property="og:locale" content="'+V2_OG_LOCALE[locale]+'"><meta property="og:title" content="'+v2T(title)+'"><meta property="og:description" content="'+v2T(desc)+'"><meta property="og:url" content="'+canonical+'"><meta property="og:image" content="'+V2_ORIGIN+V2_OG+'"><meta property="og:image:alt" content="'+v2T(c.photoSub,180)+'"><meta property="og:site_name" content="TOEFL House"><meta name="twitter:card" content="summary_large_image"><link rel="canonical" href="'+canonical+'">'+language+'<link rel="icon" href="' + V2_LOGO + '"><script defer src="/__th/v2/site.js?v='+V2_REV+'"></script><script defer src="/__th/engagement-v1.js?v='+V2_ENG_REV+'"></script><script type="application/ld+json">'+ld+'</script></head><body class="home-editorial">'
 +v2Header(c,locale)
 +'<main id="main">'+v2HomeHero(c,locale,prefix,semester)
 +v2IntensiveAnnouncement(locale)
 +v2Stats(c,content,locale)
 +v2HomeQuickPaths(locale)
 +(await v2Programs(c,content,locale))
 +(await v2StudentAchievements(locale,content))
 +(await v2TeachingTeam(locale))
 +v2SemesterCampaign(locale,semester)
 +(await v2Schedule(c,content,locale))
 +v2HomeOnline(c,locale,prefix,borders)
 +v2HomeAcademicIdentity(c,locale)
 +(campusDesign?v2CampusDesign(locale):'')
 +(await v2LearningHabits(locale))
 +v2Faq(c,content,locale)
 +v2HomeFinalCta(c,prefix)
 +'</main>'+v2Footer(c,locale,content)+'</body></html>';
}
const V2_STUDENT_ACHIEVEMENTS={
"rows":"110|Sabahat Jamali|صباحت جمالی|5.5/6 C1|2026-12|l;100|Ali Maisam Khalqi|علی میثم خالقی|C1|2026-12|;90|Qadria Mohammadi|قدریه محمدی|4.5/6 B2|2026-09-26|w;90|Rahmatullah Ramzi|رحمت الله رمزی|4.5/6 B2|2026-08-12|;90|Setara Qasimi|ستاره قاسمی|4.5/6 B2|2026-08-12|;110|Sayed Abulfazl Mosawi|سید ابولفضل موسوی|5.5/6 C1|2026-07-04|;90|Sohaila Behishti|سهیلا بهشتی|4.5/6 B2|2026-06-17|;100|Raouf Negarish|رئوف نگارش|5.0/6 C1|2026-06-10|;90|Zahra Mohammadi|زهرا محمدی|4.5/6 B2|2026-04-25|;90|Fahima Torabi|فهیمه ترابی|4.5/6 B2|2026-04-25|;100|Hiley Amiri|هیلی امیری|5.0/6 C1|2025-12-03|;90|Moshtaq Hussain Azimi|مشتاق حسین عظیمی|4.5/6 B2||s",
"en":{"label":"ACHIEVEMENTS","title":"TOEFL iBT results","intro":"Selected named results, 2025–2026, newest first.","course":"TOEFL preparation","suffix":"/120","months":{"4":"Apr","6":"Jun","7":"Jul","8":"Aug","9":"Sep","12":"Dec"},"extra":{"l":"Listening 6.0/6","s":"Speaking 6.0/6","w":"Writing 5.0/6"},"f":["Overall score","CEFR level","Test date","Skill highlight","Date not provided","Skill highlights are shown only where provided.","Achievement"],"grad":["2026","Graduation","Dec 2026"]},
"fa":{"label":"دستاوردها","title":"نتایج TOEFL iBT","intro":"نتایج منتخب نام‌دار ۲۰۲۵–۲۰۲۶، از جدید به قدیم.","course":"دورۀ آمادگی تافل","suffix":" از ۱۲۰","months":{"4":"اپریل","6":"جون","7":"جولای","8":"آگست","9":"سپتامبر","12":"دسامبر"},"extra":{"l":"شنیدار ۶٫۰/۶","s":"گفتار ۶٫۰/۶","w":"نوشتار ۵٫۰/۶"},"f":["نمرهٔ کلی","سطح CEFR","تاریخ آزمون","مهارت برجسته","تاریخ ارائه نشده است","مهارت برجسته فقط در صورت ارائهٔ معلومات درج شده است.","دستاورد"],"grad":["۲۰۲۶","جشن فراغت","دسامبر ۲۰۲۶"]},
"ps":{"label":"لاسته راوړنې","title":"د TOEFL iBT پایلې","intro":"د ۲۰۲۵–۲۰۲۶ منتخبې نوم‌لرونکې پایلې، له نویو څخه زړو ته.","course":"د TOEFL چمتووالی","suffix":" له ۱۲۰","months":{"4":"اپرېل","6":"جون","7":"جولای","8":"اګست","9":"سپتمبر","12":"ډسمبر"},"extra":{"l":"اورېدل ۶٫۰/۶","s":"خبرې ۶٫۰/۶","w":"لیکنه ۵٫۰/۶"},"f":["ټوله نمره","د CEFR کچه","د ازموینې نېټه","ځانګړی مهارت","نېټه نه ده ورکړل شوې","ځانګړی مهارت یوازې هغه وخت ښودل کېږي چې معلومات یې ورکړل شوي وي.","لاسته راوړنه"],"grad":["۲۰۲۶","د فراغت جشن","ډسمبر ۲۰۲۶"]}
};
async function v2StudentAchievements(locale,content,hub=false){
const data=await v2LoadStudentAchievements(),c=data[locale],f=c.f,prefix=v2Prefix(locale),dig=v=>locale==="en"?String(v):String(v).replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[d]).replace(/\./g,"٫");
const rows=[...new Map(data.rows.split(";").map(r=>{r=r.split("|");return[r[1]+r[4],r];})).values()].sort((a,b)=>(b[4]||"").localeCompare(a[4]||""));
const head=(a,b,n,g="")=>'<article class="journey-step '+g+'"><p><span>'+v2T(a)+'</span><strong>'+v2T(b)+'</strong></p><h3>'+v2T(n)+'</h3>',row=(a,b)=>'<div><dt>'+v2T(a)+'</dt><dd>'+b+'</dd></div>';
const card=([score,en,fa,band,date,x])=>{const p=date.split("-"),when=date?(p[2]?dig(+p[2])+" ":"")+c.months[+p[1]]+" "+dig(p[0]):f[4];return head(f[0],dig(score)+c.suffix,locale==="en"?en:fa)+'<dl>'+row(f[1],'<bdi dir="ltr">'+v2T(band.replace(/^([\d.\/]+) /,(_,n)=>dig(n)+" · "))+'</bdi>')+row(f[2],date?'<time datetime="'+date+'">'+v2T(when)+'</time>':v2T(when))+(x?row(f[3],'<bdi dir="ltr">'+v2T(c.extra[x])+'</bdi>'):"")+'</dl></article>';};
const grad=hub?head(f[6],c.grad[0],c.grad[1],"rgrad")+'<p><time datetime="2026-12">'+v2T(c.grad[2])+'</time></p></article>':"";
return '<section class="journey-section section" id="student-achievements" aria-labelledby="student-achievements-title"><div class="shell"><div class="section-head"><div><p class="eyebrow">'+v2T(c.label)+'</p><h2 id="student-achievements-title">'+v2T(c.title)+'</h2></div><p class="section-intro">'+v2T(c.intro)+'<br><small>'+v2T(f[5])+'</small></p></div><div class="journey-grid">'+(hub?rows:rows.slice(0,1)).map(card).join("")+grad+'</div><p><a class="text-link" href="'+prefix+'courses/toefl-preparation/">'+v2T(c.course)+' <span aria-hidden="true">↗</span></a></p>'+(hub?await v2StudentPathways(locale,content):"")+(hub?"":'<p><a class="text-link" href="'+prefix+'students/">'+v2T({en:"Student resources",fa:"منابع شاگردان",ps:"سرچینې"}[locale])+' ↗</a></p>')+'</div></section>';
}
async function v2StudentPathways(locale,content){
 const shifts=await v2ReviewedTimetable(content?.main?.timetable),hasSchedule=Array.isArray(shifts)&&shifts.length>0;
 const p=v2Prefix(locale),copy={
 en:["Student resources","Find practical support for your next step.",[["Class schedules","Check the teaching times before visiting.","#schedule"],["Study between classes","Build a repeatable routine and practise independently.","guides/daily-english-study-plan/"],["Prepare for TOEFL","Explore the current test format and preparation guidance.","guides/toefl-ibt-2026/"],["Online learning","Ask about live individual classes.","#online"]]],
 fa:["راهنمای شاگردان","برای گام بعدی خود، منابع و معلومات کاربردی را پیدا کنید.",[["تقسیم اوقات صنف‌ها","پیش از مراجعه، شیفت‌های درسی را بررسی کنید.","#schedule"],["تمرین بیرون از صنف","پلان منظم مطالعه و تمرین مستقل بسازید.","guides/daily-english-study-plan/"],["آمادگی آزمون تافل","با ساختار فعلی امتحان و رهنمای آمادگی آشنا شوید.","guides/toefl-ibt-2026/"],["آموزش آنلاین","دربارۀ صنف‌های زنده و انفرادی معلومات بگیرید.","#online"]]],
 ps:["د زده‌کوونکو سرچینې","د خپل راتلونکي ګام لپاره عملي معلومات او سرچینې ومومئ.",[["د ټولګیو مهالوېش","تر ورتګ مخکې درسي وختونه وګورئ.","#schedule"],["له ټولګي بهر تمرین","منظم مطالعاتي پلان او خپلواک تمرین جوړ کړئ.","guides/daily-english-study-plan/"],["د TOEFL چمتووالی","د اوسنۍ ازموینې بڼه او د چمتووالي لارښود وګورئ.","guides/toefl-ibt-2026/"],["آنلاین زده‌کړه","د ژوندیو انفرادي ټولګیو په اړه معلومات ترلاسه کړئ.","#online"]]]
 }[locale];
 return '<div class="student-pathways" aria-labelledby="student-pathways-title"><h3 id="student-pathways-title">'+v2T(copy[0])+'</h3><p>'+v2T(copy[1])+'</p><div class="student-path-grid">'+copy[2].map(([title,description,path])=>'<a href="'+p+(path==="#schedule"&&!hasSchedule?"admissions/":path)+'"><strong>'+v2T(title)+'</strong><span>'+v2T(description)+'</span><span class="student-path-arrow" aria-hidden="true">↗</span></a>').join("")+'</div></div>';
}
const V2_TEACHING_TEAM={
 "en": {
  "label": "Teaching team",
  "title": "Learn with a dedicated teaching team",
  "intro": "Our teaching model brings complementary language skills together in each program.",
  "facts": [
   [
    "General English",
    "Two instructors: core lessons and dedicated speaking practice."
   ],
   [
    "Academic English",
    "Three instructors covering reading, listening, speaking and writing."
   ]
  ],
  "policy": "The institute reviews qualifications before classes begin and publishes personal details only with explicit written consent.",
  "cta": "Ask about your class"
 },
 "fa": {
  "label": "تیم آموزشی",
  "title": "آموزش هدفمند با همکاری استادان",
  "intro": "در تافل هاوس، استادان بخش‌های مکمل هر برنامۀ آموزشی را تدریس می‌کنند تا شاگردان مهارت‌های زبان انگلیسی را به‌صورت منظم تقویت کنند.",
  "facts": [
   [
    "انگلیسی عمومی",
    "دو استاد برای درس‌های اصلی و تمرین اختصاصی مکالمه."
   ],
   [
    "انگلیسی اکادمیک",
    "سه استاد برای تقویت مهارت‌های خواندن، شنیدن، مکالمه و نگارش."
   ]
  ],
  "policy": "مؤسسه سوابق استادان را پیش از آغاز صنف‌ها بررسی می‌کند و اطلاعات شخصی آنان را تنها با رضایت کتبی منتشر می‌کند.",
  "cta": "مشاوره دربارۀ صنف‌ها"
 },
 "ps": {
  "label": "ښوونیز ټیم",
  "title": "د استادانو په همکارۍ هدفمنه زده‌کړه",
  "intro": "په تافل هاوس کې استادان د هر پروګرام بېلابېلې برخې تدریسوي، څو زده‌کوونکي د انګلیسي ژبې مهارتونه په منظم ډول پیاوړي کړي.",
  "facts": [
   [
    "عمومي انګلیسي",
    "دوه استادان: یو د اصلي درسونو او بل د خبرو اترو د تمرین لپاره."
   ],
   [
    "اکاډمیکه انګلیسي",
    "درې استادان د لوستلو، اورېدلو، خبرو او لیکلو مهارتونو لپاره."
   ]
  ],
  "policy": "موسسه د ټولګیو له پیل مخکې د استادانو وړتیاوې ارزوي او شخصي معلومات یې یوازې په لیکلې موافقې خپروي.",
  "cta": "د ټولګیو په اړه مشوره"
 }
};
// Only owner-approved public records are compiled from content/faculty.json.
const V2_FACULTY_PROFILES=[];
function v2BidiText(text,locale,max=2500){
 const value=String(text??"").slice(0,max);
 if(locale==="en")return v2T(value,max);
 return value.split(/(TOEFL House|TOEFL|AUAF)/g).map((part,i)=>i%2?'<bdi lang="en" dir="ltr">'+v2T(part,max)+'</bdi>':v2T(part,max)).join("");
}
function v2FacultyPhoto(person,alt="",cls="faculty-hero-photo",lazy=false){
 if(person?.photo?.src){
  const src=person.photo.og||person.photo.src,w=person.photo.width||800,h=person.photo.height||800;
  return '<figure class="'+cls+'"><img src="'+v2T(src,200)+'" alt="'+v2T(alt,200)+'" width="'+w+'" height="'+h+'"'+(lazy?' loading="lazy"':' fetchpriority="high"')+' decoding="async"></figure>';
 }
 return '<figure class="'+cls+' faculty-photo-placeholder" aria-hidden="true"><svg viewBox="0 0 64 64" fill="none" focusable="false"><rect width="64" height="64" fill="#f4f2f1"/><circle cx="32" cy="24" r="11" fill="#d0cacc"/><path d="M14 54c2-10 9.5-15 18-15s16 5 18 15" fill="#d0cacc"/></svg></figure>';
}
function v2FacultyDirectory(locale){
 const groups=["general-english","academic-english","toefl-preparation","special-speaking","professional-writing","teacher-training"];
 const labels={en:"Our instructors",fa:"استادان ما",ps:"زموږ استادان"}[locale];
 const readLabel={en:"View full profile",fa:"مشاهدهٔ پروفایل کامل",ps:"بشپړ پروفایل وګورئ"}[locale];
 const prefix=v2Prefix(locale);
 const sections=groups.map((id,i)=>{
  const people=V2_FACULTY_PROFILES.filter(p=>p.program===id);
  if(!people.length)return "";
  const gridClass=people.length===1?"faculty-directory faculty-directory-single":"faculty-directory";
  return '<section class="faculty-group"><h3>'+v2T(V2_COPY[locale].courseNames[i])+'</h3><div class="'+gridClass+'">'+people.map(p=>{
   const info=p.locales[locale],href=prefix+"faculty/"+p.id+"/",inst=p.institution||"TOEFL House";
   const bioHtml=(info.shortBio||[]).map(para=>'<p class="faculty-summary">'+v2BidiText(para,locale,1500)+'</p>').join("");
   return '<article class="faculty-profile">'+v2FacultyPhoto(p,info.name,"faculty-card-photo",true)+'<div class="faculty-card-body"><div class="faculty-card-meta"><h4><a href="'+href+'">'+v2BidiText(info.name,locale,160)+'</a></h4><p class="faculty-role">'+v2BidiText(info.role,locale,200)+'</p><p class="faculty-institution"><bdi lang="en" dir="ltr">'+v2T(inst,100)+'</bdi></p></div>'+bioHtml+'<p class="faculty-card-link"><a class="text-link" href="'+href+'" aria-label="'+v2T(readLabel+" — "+info.name,260)+'">'+v2T(readLabel)+' <span aria-hidden="true">↗</span></a></p></div></article>';
  }).join("")+'</div></section>';
 }).join("");
 return sections?'<section id="faculty-directory" class="faculty-directory-section" aria-labelledby="faculty-directory-title"><h2 id="faculty-directory-title">'+v2T(labels)+'</h2>'+sections+'</section>':"";
}
async function v2FacultyProfile(request,env,locale,id){
 if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{Allow:"GET, HEAD"}});
 await v2LoadCopy();
 const person=V2_FACULTY_PROFILES.find(x=>x.id===id);
 if(!person)return null;
 const info=person.locales[locale],site=V2_COPY[locale],p=v2Prefix(locale),inst=person.institution||"TOEFL House";
 const route=p+"faculty/"+person.id+"/",url=V2_ORIGIN+route;
 const facultyLabel={en:"Faculty",fa:"استادان",ps:"استادان"}[locale];
 const ctaFallback={en:{courses:"View TOEFL Courses",consultation:"Book a Consultation",contact:"Contact TOEFL House"},fa:{courses:"مشاهدهٔ دوره‌های تافل",consultation:"رزرو مشاوره",contact:"تماس با TOEFL House"},ps:{courses:"د تافل دورې وګورئ",consultation:"مشوره ونیسئ",contact:"له TOEFL House سره اړیکه ونیسئ"}}[locale];
 const cta=info.cta||ctaFallback;
 const navLabel={en:"Profile actions",fa:"اقدامات پروفایل",ps:"د پروفایل کړنې"}[locale];
 const backLabel={en:"All instructors",fa:"بازگشت به فهرست استادان",ps:"د استادانو لړلیک ته بېرته لاړ شئ"}[locale];
 const title=info.name+" — "+info.role+" | "+inst;
 const shortBioText=(info.shortBio||[]).join(" ").replace(/\s+/g," ").trim();
 const desc=info.metaDescription||shortBioText.slice(0,159);
 const cms=await v2Cms(env).catch(()=>null);
 const photoAlt=info.name+" — "+inst;
 const imageObj=person.photo?.og?{"@type":"ImageObject","url":V2_ORIGIN+person.photo.og,"width":person.photo.width,"height":person.photo.height,"encodingFormat":/\.jpe?g$/i.test(person.photo.og)?"image/jpeg":/\.png$/i.test(person.photo.og)?"image/png":"image/webp","caption":photoAlt}:null;
 const profilePage={"@context":"https://schema.org","@type":"ProfilePage","@id":url+"#webpage","url":url,"name":title,"description":desc,"inLanguage":site.lang,"isPartOf":{"@id":V2_ORIGIN+"/#website"},"about":{"@id":V2_ORG_ID},"mainEntity":{"@id":url+"#person"}};
 const personSchema={"@context":"https://schema.org","@type":"Person","@id":url+"#person","name":info.name,"jobTitle":info.role,"description":shortBioText,"url":url,"mainEntityOfPage":{"@id":url+"#webpage"},...(imageObj?{"image":imageObj}:{}),"worksFor":{"@id":V2_ORG_ID,"@type":"EducationalOrganization","name":inst,"url":V2_ORIGIN+"/"},...(person.affiliation?{"affiliation":{"@type":person.affiliation.type,"name":person.affiliation.name}}:{}),...(person.knowsAbout?.length?{"knowsAbout":person.knowsAbout}:{})};
 const breadcrumbs={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":site.name,"item":V2_ORIGIN+p},{"@type":"ListItem","position":2,"name":facultyLabel,"item":V2_ORIGIN+p+"faculty/"},{"@type":"ListItem","position":3,"name":info.name,"item":url}]};
 const head=v2SubpageHead(locale,route,title,desc,[profilePage,personSchema,breadcrumbs]);
 const crumb='<nav class="breadcrumbs" aria-label="'+v2T(v2BreadcrumbLabel(locale))+'"><a href="'+p+'">'+v2T(site.name)+'</a><span aria-hidden="true">/</span><a href="'+p+'faculty/">'+v2T(facultyLabel)+'</a><span aria-hidden="true">/</span><span aria-current="page">'+v2BidiText(info.name,locale,160)+'</span></nav>';
 const hero='<section class="guide-hero faculty-hero"><div class="shell">'+crumb+'<div class="faculty-hero-inner">'+v2FacultyPhoto(person,photoAlt,"faculty-hero-photo",false)+'<div class="faculty-hero-copy"><p class="eyebrow"><bdi lang="en" dir="ltr">'+v2T(inst,100)+'</bdi></p><h1>'+v2BidiText(info.name,locale,160)+'</h1><p class="faculty-hero-role">'+v2BidiText(info.role,locale,200)+'</p></div></div></div></section>';
 const paragraphs=(info.fullProfile||[]).map(para=>'<p>'+v2BidiText(para,locale,2000)+'</p>').join("");
 const actions='<section class="faculty-cta" aria-label="'+v2T(navLabel)+'"><div class="faculty-cta-actions"><a class="button button-primary button-xl" href="'+p+'courses/toefl-preparation/">'+v2T(cta.courses,120)+' <span aria-hidden="true">↗</span></a><a class="button button-quiet button-xl" href="'+v2AdmissionHref(locale,person.program)+'">'+v2T(cta.consultation,120)+' <span aria-hidden="true">↗</span></a><a class="button button-quiet button-xl" href="#contact"><span>'+v2BidiText(cta.contact,locale,120)+'</span></a></div></section>';
 const back='<p class="faculty-back"><a class="text-link" href="'+p+'faculty/"><span aria-hidden="true">'+(locale==="en"?"←":"→")+'</span> '+v2T(backLabel)+'</a></p>';
 return v2SubpageResponse(request,head+'<main id="main" class="editorial-guides faculty-profile-page">'+hero+'<section class="guide-body faculty-body"><div class="shell"><div class="faculty-article-wrap"><article class="growth-article faculty-bio">'+paragraphs+'</article>'+actions+back+'</div></div></section></main>'+v2Footer(site,locale,cms,false,person.program)+'</body></html>',locale);
}
async function v2TeachingTeam(locale,hub=false){
 const c=(await v2LoadTeachingTeam())[locale],prefix=v2Prefix(locale);
 return '<section class="journey-section section" id="teaching-team" aria-labelledby="teaching-team-title"><div class="shell"><div class="section-head"><div><p class="eyebrow">'+v2T(c.label)+'</p><h2 id="teaching-team-title">'+v2T(c.title)+'</h2></div><p class="section-intro">'+v2T(c.intro)+'</p></div><div class="journey-grid">'+c.facts.map(([heading,description],i)=>'<article class="journey-step"><div class="faculty-mark" aria-hidden="true">'+(i+2)+'</div><h3>'+v2T(heading)+'</h3><p>'+v2T(description)+'</p><a class="faculty-course" href="'+prefix+'courses/'+["general-english","academic-english"][i]+'/">'+v2T(V2_COPY[locale].courseDetail)+' <span aria-hidden="true">↗</span></a></article>').join("")+'</div>'+(hub?v2FacultyDirectory(locale):"")+'<p><a class="text-link" href="'+prefix+'admissions/">'+v2T(c.cta)+' <span aria-hidden="true">↗</span></a></p>'+(hub?"":'<p><a class="text-link" href="'+prefix+'faculty/">'+v2T({en:"Explore our teaching team",fa:"با تیم آموزشی آشنا شوید",ps:"زموږ ښوونیز ټیم وپېژنئ"}[locale])+' ↗</a></p>')+'</div></section>';
}
async function v2Home(request,env,locale){
 if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{"Allow":"GET, HEAD"}});
 try{
  await v2LoadCopy();
  const [data,campusDesign]=await Promise.all([v2Cms(env),v2CampusDesignAvailable(request,env)]);
  const url=new URL(request.url),preview=noindex(url.hostname);
  // Public ownership verification tags; canonical root only.
  const verification=!preview&&url.pathname==="/"&&locale==="en"?'<meta name="google-site-verification" content="7VpVk0oXF52ka_rLJz8o3fd-W4lEyYgDW86t4HMrL7I"><meta name="business-profile-verification" content="W7mg82Z2NGZCpxsmukjrYb-NNKrjeclYyJeoQF2xOxY"><meta name="facebook-domain-verification" content="mr17w2rf5s71kjcmdhgoq4bu5dut0r">':"";
  const html=v2DariEditorial(await v2Page(locale,data,campusDesign),locale).replace("</head>",v2EditorialStyles()+verification+"</head>");
  const headers=new Headers({"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-cache, no-store, must-revalidate","Strict-Transport-Security":"max-age=31536000; includeSubDomains","Cross-Origin-Opener-Policy":"same-origin","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","X-Frame-Options":"DENY","Permissions-Policy":"camera=(), microphone=(), geolocation=()","Content-Language":V2_COPY[locale].lang,"Content-Security-Policy":"default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self'; font-src 'self'; img-src 'self' data:; media-src 'self' https://d2ol7oe51mr4n9.cloudfront.net; connect-src 'self' https://toefl-house-conversions.alfrotan2.workers.dev https://static.cloudflareinsights.com https://cloudflareinsights.com; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://wa.me"});
  if(preview)headers.set("X-Robots-Tag","noindex, nofollow, noarchive");
  return new Response(request.method==="HEAD"?null:html,{status:200,headers});
 }catch(error){
  console.error("V2 CMS page render unavailable; retaining original",String(error));
  return null;
 }
}
// Branded 404 page. No CMS dependency, so it renders even when the CMS is down.
// Locale comes from the URL prefix (/fa/, /ps/); anything else is English.
// No canonical or hreflang: a missing page must not present itself as a real URL.
async function v2NotFound(request){
 await v2LoadCopy();
 const url=new URL(request.url);
 const locale=url.pathname==="/fa"||url.pathname.startsWith("/fa/")?"fa":url.pathname==="/ps"||url.pathname.startsWith("/ps/")?"ps":"en";
 const c=V2_COPY[locale],prefix=v2Prefix(locale);
 const title=c.notFoundTitle+" | TOEFL House";
 const html='<!doctype html><html lang="'+c.lang+'" dir="'+c.dir+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+v2T(title,200)+'</title><meta name="description" content="'+v2T(c.notFoundText,400)+'"><meta name="robots" content="noindex, nofollow"><meta name="theme-color" content="#faf9f8"><link rel="icon" href="'+V2_LOGO+'"><link rel="stylesheet" href="/__th/v2/site.css?v='+V2_REV+'"><script defer src="/__th/v2/site.js?v='+V2_REV+'"></script><script defer src="/__th/engagement-v1.js?v='+V2_ENG_REV+'"></script></head><body>'
 +v2Header(c,locale,"404/")
 +'<main id="main"><section class="notfound-section"><div class="shell"><div class="notfound-inner"><span class="notfound-code" dir="ltr" aria-hidden="true">404</span><h1>'+v2T(c.notFoundTitle)+'</h1><p>'+v2T(c.notFoundText)+'</p><div class="notfound-actions"><a class="button button-primary button-xl" href="'+prefix+'">'+v2T(c.notFoundHome)+'</a><a class="button button-quiet button-xl" href="'+prefix+'#programs">'+v2T(c.navPrograms)+'</a></div></div></div></section></main>'
 +v2Footer(c,locale,undefined)+'</body></html>';
 const headers=new Headers({"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-cache, no-store, must-revalidate","Strict-Transport-Security":"max-age=31536000; includeSubDomains","Cross-Origin-Opener-Policy":"same-origin","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","X-Frame-Options":"DENY","Permissions-Policy":"camera=(), microphone=(), geolocation=()","Content-Language":c.lang,"X-Robots-Tag":"noindex, nofollow, noarchive","Content-Security-Policy":"default-src 'self'; script-src 'self' https://static.cloudflareinsights.com; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://toefl-house-conversions.alfrotan2.workers.dev https://static.cloudflareinsights.com https://cloudflareinsights.com; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://wa.me"});
 return new Response(request.method==="HEAD"?null:v2DariEditorial(html,locale),{status:404,headers});
}

const V2_BORDERS={
  "fa": {
    "label": "آموزش آنلاین · تافل هاوس",
    "title": "آموزش زندهٔ انفرادی در هر کجا که هستید",
    "lead": "فاصلهٔ جغرافیایی نباید مانع یادگیری منظم زبان انگلیسی شود.",
    "paragraphs": [
      "زبان‌آموزان داخل افغانستان و مهاجران مقیم اروپا، کانادا، امریکا و سایر کشورها می‌توانند تمام برنامه‌های آموزشی تافل هاوس—از سطح آغازین Pre-Starter در انگلیسی عمومی تا مکالمهٔ ویژه، چهار سطح EAP و آمادگی آزمون TOEFL iBT—را به‌صورت زنده و انفرادی از طریق Google Meet دنبال کنند.",
      "در صنف‌های انفرادی آنلاین، استاد تمرکز کامل بر سطح فعلی، سرعت پیشرفت و هدف آموزشی شما دارد؛ چه هدف شما مکالمهٔ روزمره و کاری باشد، چه آمادگی برای پذیرش دانشگاهی یا امتحان بین‌المللی.",
      "پیش از ثبت‌نام، تعیین سطح رایگان انجام می‌شود و نصاب درسی، روز و ساعت صنف متناسب با منطقهٔ زمانی شما، دسترسی استاد و فیس دوره به‌روشنی از سوی بخش پذیرش تأیید می‌گردد."
    ],
    "signature": "تافل هاوس · آموزش منظم حضوری در کابل و صنف‌های زندهٔ انفرادی آنلاین.",
    "read": "جزئیات صنف‌های آنلاین",
    "programs": "مشاهدهٔ برنامه‌ها",
    "apply": "درخواست ثبت‌نام"
  },
  "en": {
    "label": "Online learning · TOEFL House",
    "title": "How private 1-to-1 online study works",
    "lead": "Structured live instruction when you cannot attend campus in Kabul.",
    "paragraphs": [
      "Learners across Afghanistan and abroad—including Europe, North America and the Gulf—can study any TOEFL House pathway in live, one-to-one Google Meet lessons, from zero-English Pre-Starter foundations to Special Speaking, four-level EAP and 2026 TOEFL iBT preparation.",
      "Private instruction adapts pacing, homework and speaking feedback to your current level and schedule while following the same structured textbooks and curriculum milestones taught on campus in Dasht-e-Barchi.",
      "Before registration, admissions arranges a free diagnostic placement check and confirms your instructor's availability, time-zone schedule and tuition details via WhatsApp or phone."
    ],
    "signature": "TOEFL House · In-person classes in Kabul and live 1-to-1 instruction worldwide.",
    "read": "Online study details",
    "programs": "Explore programs",
    "apply": "Request placement"
  },
  "ps": {
    "label": "آنلاین زده‌کړه · تافل هاوس",
    "title": "په هر ځای کې ژوندۍ انفرادي آنلاین زده‌کړه",
    "lead": "واټن باید د انګلیسي ژبې د منظمې زده‌کړې خنډ نه شي.",
    "paragraphs": [
      "په افغانستان او بهر کې مېشت زده‌کوونکي—د اروپا، کاناډا او نورو هېوادونو په ګډون—کولای شي د تافل هاوس ټول ښوونیز پروګرامونه، له لومړنۍ Pre-Starter کچې او عمومي انګلیسي څخه تر ځانګړو خبرو، څلورکچیز EAP او ۲۰۲۶ TOEFL iBT چمتووالي پورې، د Google Meet له لارې په ژوندیو انفرادي ټولګیو کې تعقیب کړي.",
      "په انفرادي آنلاین درسونو کې ښوونکی ستاسو پر اوسنۍ کچې، د زده‌کړې پر چټکتیا او موخې تمرکز کوي او هماغه منظم درسي کتابونه او معیارونه کاروي چې په کابل کې تدریسېږي.",
      "له نوم‌لیکنې مخکې د سویې وړیا ارزونه ترسره کېږي او درسي نصاب، ستاسو د سیمه‌ییز وخت مناسب مهالوېش، د ښوونکي شتون او فیس د نوم‌لیکنې څانګې له خوا په روښانه ډول تاییدېږي."
    ],
    "signature": "تافل هاوس · په کابل کې حضوري زده‌کړه او په ټوله نړۍ کې ژوندۍ انفرادي آنلاین ټولګي.",
    "read": "د آنلاین زده‌کړې جزئیات",
    "programs": "پروګرامونه وګورئ",
    "apply": "د نوم‌لیکنې غوښتنه"
  }
};
function v2BeyondBorders(locale,borders){
 const c=borders[locale];
 return '<details class="beyond-borders-card"><summary>'+v2T(c.title)+'</summary><p class="beyond-borders-lead">'+v2T(c.lead)+'</p>'+c.paragraphs.map(p=>'<p>'+v2T(p,1000)+'</p>').join("")+'<p class="beyond-borders-signature"><strong>'+v2T(c.signature)+'</strong></p></details>';
}

function v2EditorialStyles(){
 return '';
}

const V2_HUB_COPY={
  "en": {
    "faculty": {
      "title": "Our teaching team",
      "desc": "Meet our teaching team and discover how we organize General English and Academic English instruction in Dasht-e-Barchi, Kabul.",
      "lead": "A coordinated team of instructors, with a clear focus on each stage of your learning.",
      "heading": "Our approach to teaching",
      "items": [
        [
          "Structured lessons",
          "We organize lessons around the curriculum and the level of each class."
        ],
        [
          "Speaking practice",
          "Dedicated speaking practice helps students use what they learn."
        ],
        [
          "Academic skills",
          "Our EAP program develops reading, listening, speaking and writing together."
        ]
      ],
      "cta": "Find your class"
    },
    "students": {
      "title": "Student success and resources",
      "desc": "Explore learner achievements, practical study resources, class schedules and TOEFL preparation at TOEFL House in Kabul.",
      "lead": "Celebrate our students’ achievements and explore resources for your next step.",
      "heading": "Keep learning",
      "items": [
        [
          "Set a weekly goal",
          "Choose one skill to develop and discuss it with your teacher."
        ],
        [
          "Practise regularly",
          "Use our study guides to reinforce your classroom learning."
        ],
        [
          "Share your success",
          "Tell our team about your achievements."
        ]
      ],
      "cta": "Start your learning journey"
    },
    "programs": {
      "title": "English programs",
      "desc": "Compare General English, Academic English, speaking, TOEFL and professional courses at TOEFL House in Kabul.",
      "lead": "Find your program by goal, duration and tuition."
    },
    "about": {
      "title": "About TOEFL House",
      "desc": "Discover our history, academic approach and learning environment in Dasht-e-Barchi, Kabul.",
      "lead": "English language education in Dasht-e-Barchi since 2013."
    },
    "contact": {
      "title": "Contact TOEFL House",
      "desc": "Contact TOEFL House in Dasht-e-Barchi, Kabul: address, hours, WhatsApp, phone and email for admissions and the free placement test.",
      "lead": "Visit us in Dasht-e-Barchi, Kabul, or message admissions on WhatsApp.",
      "heading": "Before you visit",
      "items": [
        [
          "Address",
          "Opposite Jalili Center, Maghaza Station, Dasht-e-Barchi, Kabul, Afghanistan."
        ],
        [
          "Hours",
          "Saturday–Thursday, classes 6:40 AM–5:00 PM; tea break 7:50–8:10 AM. Friday closed."
        ],
        [
          "WhatsApp and phone",
          "+93 79 435 7509 · +93 74 565 1844 · +93 74 799 4244 · Info@toeflhouse.com"
        ]
      ],
      "cta": "Request admission"
    },
    "fees": {
      "title": "Course fees",
      "desc": "TOEFL House course fees in Kabul: General English, Academic English, Special Speaking, TOEFL Preparation and Intensive English.",
      "lead": "Clear published fees. Confirm your level first with the free placement test.",
      "heading": "Published fees",
      "items": [
        [
          "General English",
          "AFN 500 per month."
        ],
        [
          "Academic English (EAP)",
          "AFN 1,000 per month."
        ],
        [
          "Special Speaking",
          "AFN 2,000 per two-month semester."
        ],
        [
          "TOEFL Preparation",
          "AFN 7,000 for the four-month semester."
        ],
        [
          "Intensive English",
          "Intensive General AFN 1,000 per month; Intensive Academic AFN 2,000 per month. Each runs four one-month semesters, two hours a day, six days a week."
        ]
      ],
      "cta": "Take the free placement test"
    },
    "timetable": {
      "title": "Class timetable",
      "desc": "TOEFL House class timetable in Dasht-e-Barchi, Kabul: Saturday to Thursday shifts for men and women.",
      "lead": "Classes run Saturday–Thursday in seven 70-minute shifts, with separate shifts for men and women.",
      "heading": "How shifts work",
      "items": [
        [
          "Teaching days",
          "Saturday–Thursday, including Sunday. Friday closed."
        ],
        [
          "Daily hours",
          "Classes 6:40 AM–5:00 PM; tea break 7:50–8:10 AM. Men and women use the same seven class times."
        ],
        [
          "Your exact shift",
          "Your level and shift are confirmed by admissions after the free placement test."
        ]
      ],
      "cta": "Find your shift"
    },
    "placement-test": {
      "title": "Free placement test",
      "desc": "Take the free English placement test at TOEFL House in Dasht-e-Barchi, Kabul and start at the right level.",
      "lead": "Start at the right level — the placement test is free.",
      "heading": "How it works",
      "items": [
        [
          "1. Message admissions",
          "Contact us on WhatsApp +93 79 435 7509 or visit the campus in Dasht-e-Barchi."
        ],
        [
          "2. Take the test",
          "We assess your current English level at no cost."
        ],
        [
          "3. Join the right class",
          "Admissions confirms your programme, level, shift and fee before you register."
        ]
      ],
      "cta": "Book your free placement test"
    }
  },
  "fa": {
    "faculty": {
      "title": "استادان و تیم آموزشی تافل هاوس",
      "desc": "با تیم آموزشی و شیوۀ تدریس انگلیسی عمومی و اکادمیک ما در دشت برچی کابل آشنا شوید.",
      "lead": "تیم هماهنگ استادان ما، با تمرکز بر هر مرحله از یادگیری شما.",
      "heading": "شیوۀ تدریس ما",
      "items": [
        [
          "درس‌های منظم",
          "درس‌ها را متناسب با نصاب و سطح هر صنف تنظیم می‌کنیم."
        ],
        [
          "تمرین مکالمه",
          "تمرین اختصاصی مکالمه به شاگردان کمک می‌کند آموخته‌های خود را به کار ببرند."
        ],
        [
          "مهارت‌های اکادمیک",
          "در برنامۀ EAP، چهار مهارت خواندن، شنیدن، مکالمه و نگارش را تقویت می‌کنیم."
        ]
      ],
      "cta": "صنف مناسب خود را بیابید"
    },
    "students": {
      "title": "دستاوردها و منابع شاگردان",
      "desc": "دستاوردهای شاگردان، منابع تمرین، تقسیم اوقات و رهنمای آمادگی تافل در تافل هاوس کابل.",
      "lead": "به دستاوردهای شاگردان ما افتخار کنید و از منابع آموزشی برای گام بعدی بهره ببرید.",
      "heading": "یادگیری را ادامه دهید",
      "items": [
        [
          "هدف هفتگی",
          "یک مهارت را برای تقویت انتخاب کنید و با استاد در میان بگذارید."
        ],
        [
          "تمرین منظم",
          "با رهنماهای درسی ما آموخته‌های صنف را تقویت کنید."
        ],
        [
          "دستاوردهای شما",
          "موفقیت‌های خود را با تیم ما شریک سازید."
        ]
      ],
      "cta": "یادگیری را آغاز کنید"
    },
    "programs": {
      "title": "برنامه‌های آموزشی",
      "desc": "برنامه‌های انگلیسی عمومی، اکادمیک، مکالمه، تافل و دوره‌های مسلکی تافل هاوس را در کابل مقایسه کنید.",
      "lead": "برنامۀ مناسب خود را بر اساس هدف، مدت دوره و فیس انتخاب کنید."
    },
    "about": {
      "title": "دربارۀ تافل هاوس",
      "desc": "با پیشینه، رویکرد اکادمیک و محیط آموزشی تافل هاوس در دشت برچی کابل آشنا شوید.",
      "lead": "آموزش زبان انگلیسی در دشت برچی از سال ۲۰۱۳."
    },
    "contact": {
      "title": "تماس با تافل هاوس",
      "desc": "تماس با تافل هاوس در دشت برچی کابل: نشانی، ساعت کاری، واتس‌اپ، تلفن و ایمیل برای پذیرش و تست تعیین سطح رایگان.",
      "lead": "در دشت برچی کابل به ما سر بزنید یا در واتس‌اپ به بخش پذیرش پیام بدهید.",
      "heading": "پیش از آمدن",
      "items": [
        [
          "نشانی",
          "مقابل مرکز جلیلی، ایستگاه مغازه، دشت برچی، کابل، افغانستان."
        ],
        [
          "ساعت کاری",
          "شنبه تا پنج‌شنبه، صنف‌ها ۶:۴۰ صبح تا ۵:۰۰ عصر؛ وقفهٔ چای ۷:۵۰ تا ۸:۱۰ صبح. جمعه تعطیل است."
        ],
        [
          "واتس‌اپ و تلفن",
          "+93 79 435 7509 · +93 74 565 1844 · +93 74 799 4244 · Info@toeflhouse.com"
        ]
      ],
      "cta": "درخواست پذیرش"
    },
    "fees": {
      "title": "فیس دوره‌ها",
      "desc": "فیس دوره‌های تافل هاوس در کابل: انگلیسی عمومی، انگلیسی اکادمیک، مکالمهٔ ویژه، آمادگی تافل و انگلیسی فشرده.",
      "lead": "فیس‌های روشن و منتشرشده. نخست سطح خود را با تست تعیین سطح رایگان مشخص کنید.",
      "heading": "فیس‌های منتشرشده",
      "items": [
        [
          "انگلیسی عمومی",
          "ماهانه ۵۰۰ افغانی."
        ],
        [
          "انگلیسی اکادمیک (EAP)",
          "ماهانه ۱٬۰۰۰ افغانی."
        ],
        [
          "مکالمهٔ ویژه",
          "سمستر دوماهه ۲٬۰۰۰ افغانی."
        ],
        [
          "آمادگی آزمون TOEFL",
          "سمستر چهارماهه ۷٬۰۰۰ افغانی."
        ],
        [
          "انگلیسی فشرده",
          "فشردهٔ عمومی ماهانه ۱٬۰۰۰ افغانی؛ فشردهٔ اکادمیک ماهانه ۲٬۰۰۰ افغانی. هر دو چهار سمستر یک‌ماهه، روزانه دو ساعت، هفته‌ای شش روز."
        ]
      ],
      "cta": "تست تعیین سطح رایگان"
    },
    "timetable": {
      "title": "تقسیم اوقات صنف‌ها",
      "desc": "تقسیم اوقات صنف‌های تافل هاوس در دشت برچی کابل: شیفت‌های شنبه تا پنج‌شنبه برای برادران و خواهران.",
      "lead": "صنف‌ها شنبه تا پنج‌شنبه در هفت شیفت ۷۰ دقیقه‌ای، در شیفت‌های جداگانهٔ برادران و خواهران برگزار می‌شود.",
      "heading": "شیفت‌ها چگونه است",
      "items": [
        [
          "روزهای درسی",
          "شنبه تا پنج‌شنبه، به‌شمول یکشنبه. جمعه تعطیل است."
        ],
        [
          "ساعت روزانه",
          "صنف‌ها ۶:۴۰ صبح تا ۵:۰۰ عصر؛ وقفهٔ چای ۷:۵۰ تا ۸:۱۰ صبح. برادران و خواهران هفت وقت یکسان دارند."
        ],
        [
          "شیفت دقیق شما",
          "سطح و شیفت شما پس از تست تعیین سطح رایگان توسط بخش پذیرش تأیید می‌شود."
        ]
      ],
      "cta": "شیفت خود را بیابید"
    },
    "placement-test": {
      "title": "تست تعیین سطح رایگان",
      "desc": "تست تعیین سطح رایگان زبان انگلیسی در تافل هاوس، دشت برچی کابل؛ از سطح درست آغاز کنید.",
      "lead": "از سطح درست آغاز کنید — تست تعیین سطح رایگان است.",
      "heading": "چگونه انجام می‌شود",
      "items": [
        [
          "۱. به پذیرش پیام بدهید",
          "در واتس‌اپ +93 79 435 7509 پیام بدهید یا به مؤسسه در دشت برچی بیایید."
        ],
        [
          "۲. تست بدهید",
          "سطح فعلی انگلیسی شما را بدون هزینه ارزیابی می‌کنیم."
        ],
        [
          "۳. به صنف درست بپیوندید",
          "بخش پذیرش برنامه، سطح، شیفت و فیس را پیش از ثبت‌نام تأیید می‌کند."
        ]
      ],
      "cta": "تست رایگان را رزرو کنید"
    }
  },
  "ps": {
    "faculty": {
      "title": "د تافل هاوس استادان او ښوونیز ټیم",
      "desc": "د کابل په دشت برچي کې زموږ له ښوونیز ټیم او د عمومي او اکاډمیکې انګلیسي د تدریس له طریقې سره اشنا شئ.",
      "lead": "زموږ همغږی ښوونیز ټیم ستاسو د زده‌کړې پر هر پړاو تمرکز کوي.",
      "heading": "زموږ د تدریس تګلاره",
      "items": [
        [
          "منظم درسونه",
          "درسونه د نصاب او د هر ټولګي د کچې له مخې تنظیموو."
        ],
        [
          "د خبرو تمرین",
          "ځانګړی تمرین له زده‌کوونکو سره مرسته کوي چې خپلې زده‌کړې وکاروي."
        ],
        [
          "اکاډمیک مهارتونه",
          "په EAP پروګرام کې لوستل، اورېدل، خبرې او لیکل یو ځای پیاوړي کوو."
        ]
      ],
      "cta": "مناسب ټولګی ومومئ"
    },
    "students": {
      "title": "د زده‌کوونکو لاسته راوړنې او سرچینې",
      "desc": "په کابل کې د تافل هاوس د زده‌کوونکو لاسته راوړنې، د تمرین سرچینې، مهالویش او د TOEFL چمتووالی وګورئ.",
      "lead": "د خپلو زده‌کوونکو لاسته راوړنې لمانځو او د راتلونکي ګام لپاره درسي سرچینې وړاندې کوو.",
      "heading": "زده‌کړې ته دوام ورکړئ",
      "items": [
        [
          "اوونیزه موخه",
          "یو مهارت وټاکئ او له استاد سره یې شریک کړئ."
        ],
        [
          "منظم تمرین",
          "زموږ لارښودونه وکاروئ او د ټولګي زده‌کړې پیاوړې کړئ."
        ],
        [
          "ستاسو بریاوې",
          "خپلې لاسته راوړنې زموږ له ټیم سره شریکې کړئ."
        ]
      ],
      "cta": "خپلې زده‌کړې پیل کړئ"
    },
    "programs": {
      "title": "ښوونیز پروګرامونه",
      "desc": "په کابل کې د تافل هاوس عمومي او اکاډمیکه انګلیسي، خبرې، TOEFL او مسلکي کورسونه پرتله کړئ.",
      "lead": "د خپلې موخې، مودې او فیس له مخې مناسب پروګرام وټاکئ."
    },
    "about": {
      "title": "د تافل هاوس په اړه",
      "desc": "په کابل، دشت برچي کې زموږ له مخینې، اکاډمیکې تګلارې او ښوونیز چاپېریال سره اشنا شئ.",
      "lead": "له ۲۰۱۳ کال راهیسې په دشت برچي کې د انګلیسي ژبې زده‌کړه."
    },
    "contact": {
      "title": "له تافل هاوس سره اړیکه",
      "desc": "په دشت برچي، کابل کې له تافل هاوس سره اړیکه: پته، کاري ساعتونه، واټس‌اپ، ټیلیفون او بریښنالیک.",
      "lead": "په دشت برچي، کابل کې موږ ته راشئ یا په واټس‌اپ کې د نوم‌لیکنې څانګې ته پیغام واستوئ.",
      "heading": "له راتګ مخکې",
      "items": [
        [
          "پته",
          "د جلیلي مرکز مخې ته، د مغازه تمځای، دشت برچي، کابل، افغانستان."
        ],
        [
          "کاري ساعتونه",
          "شنبه تر پنجشنبې، ټولګي سهار ۶:۴۰ تر ماښام ۵:۰۰؛ د چای دمه سهار ۷:۵۰ تر ۸:۱۰. جمعه رخصتي ده."
        ],
        [
          "واټس‌اپ او ټیلیفون",
          "+93 79 435 7509 · +93 74 565 1844 · +93 74 799 4244 · Info@toeflhouse.com"
        ]
      ],
      "cta": "د نوم‌لیکنې غوښتنه"
    },
    "fees": {
      "title": "د کورسونو فیسونه",
      "desc": "په کابل کې د تافل هاوس د کورسونو فیسونه: عمومي انګلیسي، اکاډمیکه انګلیسي، ځانګړې خبرې، TOEFL چمتووالی او فشرده انګلیسي.",
      "lead": "روښانه خپاره شوي فیسونه. لومړی خپله کچه د سویې په وړیا ازموینه معلومه کړئ.",
      "heading": "خپاره شوي فیسونه",
      "items": [
        [
          "عمومي انګلیسي",
          "میاشتنی ۵۰۰ افغانۍ."
        ],
        [
          "اکاډمیکه انګلیسي (EAP)",
          "میاشتنی ۱٬۰۰۰ افغانۍ."
        ],
        [
          "ځانګړې خبرې",
          "دوه میاشتنی سمستر ۲٬۰۰۰ افغانۍ."
        ],
        [
          "TOEFL چمتووالی",
          "څلور میاشتنی سمستر ۷٬۰۰۰ افغانۍ."
        ],
        [
          "فشرده انګلیسي",
          "عمومي فشرده میاشتنی ۱٬۰۰۰ افغانۍ؛ اکاډمیکه فشرده میاشتنی ۲٬۰۰۰ افغانۍ. دواړه څلور یو میاشتني سمسترونه، هره ورځ دوه ساعته، په اوونۍ کې شپږ ورځې."
        ]
      ],
      "cta": "د سویې وړیا ازموینه"
    },
    "timetable": {
      "title": "د ټولګیو مهالویش",
      "desc": "په دشت برچي، کابل کې د تافل هاوس د ټولګیو مهالویش: شنبه تر پنجشنبې د نارینه او ښځینه شیفتونه.",
      "lead": "ټولګي شنبه تر پنجشنبې په اوو ۷۰ دقیقو شیفتونو کې، د نارینه او ښځینه په جلا شیفتونو کې ترسره کېږي.",
      "heading": "شیفتونه څنګه دي",
      "items": [
        [
          "درسي ورځې",
          "شنبه تر پنجشنبې، یکشنبه هم پکې شامله ده. جمعه رخصتي ده."
        ],
        [
          "ورځني ساعتونه",
          "ټولګي سهار ۶:۴۰ تر ماښام ۵:۰۰؛ د چای دمه سهار ۷:۵۰ تر ۸:۱۰. وروڼه او خویندې اووه یو شان وختونه لري."
        ],
        [
          "ستاسو کره شیفت",
          "ستاسو کچه او شیفت د سویې له وړیا ازموینې وروسته د نوم‌لیکنې څانګه تاییدوي."
        ]
      ],
      "cta": "خپل شیفت ومومئ"
    },
    "placement-test": {
      "title": "د سویې وړیا ازموینه",
      "desc": "په دشت برچي، کابل کې په تافل هاوس کې د انګلیسي سویې وړیا ازموینه؛ له سمې کچې پیل وکړئ.",
      "lead": "له سمې کچې پیل وکړئ — د سویې ازموینه وړیا ده.",
      "heading": "څنګه ترسره کېږي",
      "items": [
        [
          "۱. نوم‌لیکنې ته پیغام واستوئ",
          "په واټس‌اپ +93 79 435 7509 پیغام واستوئ یا په دشت برچي کې مؤسسې ته راشئ."
        ],
        [
          "۲. ازموینه ورکړئ",
          "ستاسو اوسنۍ انګلیسي کچه وړیا ارزوو."
        ],
        [
          "۳. سم ټولګي ته لاړ شئ",
          "د نوم‌لیکنې څانګه له نوم‌لیکنې مخکې پروګرام، کچه، شیفت او فیس تاییدوي."
        ]
      ],
      "cta": "وړیا ازموینه وټاکئ"
    }
  }
};


// Official institutional introduction (owner-approved final Dari text, 18 Dec 2026).
function v2OfficialIntroduction(locale){
 const c={
  en:{label:"Official introduction",title:"TOEFL House — education today, opportunities tomorrow",
   paras:["TOEFL House is a name linked with English language education, academic growth and new opportunities for the young people of Afghanistan. The institute began its work in 2013 in Dasht-e Barchi, Kabul, with one clear goal: standard, professional English teaching in a dynamic environment where learners build communication skills and prepare for educational and professional opportunities.",
   "Over more than a decade, TOEFL House has worked to raise teaching quality and empower learners through experienced instructors and modern teaching approaches. Its record includes more than 6,000 graduates, guidance for more than 500 TOEFL test-takers, and support that helped more than 100 students gain university admission.",
   "What shapes teaching at TOEFL House is not only delivering lessons; it is purposeful teaching, practical practice, active learner participation, continuous assessment and specialist guidance from instructors—an approach that supports effective learning and steady progress. We believe English is not merely a school subject; it is a key to global knowledge, wider horizons, higher education and international opportunities.",
   "The placement test at TOEFL House is free, and classes run Saturday to Thursday in separate shifts for men and women. Address: Opposite Jalili Center, Maghaza Station, Dasht-e-Barchi, Kabul. WhatsApp: +93 79 435 7509."],
   programs:[["General English","Core language skills: grammar, vocabulary, listening, reading, writing and speaking."],["English for Academic Purposes (EAP)","Preparation for academic environments, higher education and university communication."],["TOEFL Preparation","Specialist preparation for the international TOEFL test: test skills, format knowledge and effective answering."],["Special Speaking","Speaking fluency, confidence and effective communication in English."],["Intensive English","Intensive Academic and Intensive General: both four months, two hours of teaching a day, starting 1 Jadi. Intensive Academic AFN 2,000/month; Intensive General AFN 1,000/month."],["Also offered","Academic Writing, Teacher Training and private online one-to-one classes."]]},
  fa:{label:"معرفی رسمی مؤسسه",title:"TOEFL House؛ آموزش امروز، فرصت‌های فردا",
   paras:["TOEFL House؛ نامی پیوندخورده با آموزش زبان انگلیسی، رشد علمی و ایجاد فرصت‌های تازه برای جوانان افغانستان. این مؤسسه فعالیت آموزشی خود را در سال ۲۰۱۳ میلادی در دشت برچی کابل با یک هدف روشن آغاز کرد: ارائهٔ آموزش معیاری و حرفه‌ای زبان انگلیسی و ایجاد محیطی پویا برای رشد علمی، تقویت مهارت‌های ارتباطی و آماده‌سازی نسل جوان برای فرصت‌های تحصیلی و حرفه‌ای.",
   "TOEFL House در طول بیش از یک دهه فعالیت آموزشی، با تکیه بر تجربه، تخصص استادان و رویکردهای نوین آموزشی، همواره در مسیر ارتقای کیفیت آموزش و توانمندسازی زبان‌آموزان تلاش کرده است. دستاوردهای این مجموعه شامل آموزش و فراغت بیش از ۶٬۰۰۰ زبان‌آموز، همراهی با بیش از ۵۰۰ داوطلب آزمون بین‌المللی TOEFL و کمک به فراهم‌شدن زمینهٔ پذیرش بیش از ۱۰۰ تن در دانشگاه‌ها است.",
   "آنچه رویکرد آموزشی TOEFL House را شکل می‌دهد، تنها انتقال مطالب درسی نیست؛ بلکه ترکیبی از آموزش هدفمند، تمرین عملی، مشارکت فعال زبان‌آموز، ارزیابی مستمر و راهنمایی تخصصی استادان است؛ رویکردی که زمینهٔ یادگیری مؤثر و پیشرفت تدریجی را فراهم می‌سازد. باور ما این است که زبان انگلیسی صرفاً یک مضمون درسی نیست؛ بلکه کلیدی برای دسترسی به دانش جهانی، گسترش افق‌های فکری، تحصیلات عالی و فرصت‌های بین‌المللی است.",
   "آزمایش تعیین سطح در TOEFL House رایگان است و صنف‌ها شنبه تا پنج‌شنبه، در شیفت‌های جداگانهٔ مردانه و زنانه برگزار می‌شود. نشانی: مقابل مرکز جلیلی، ایستگاه مغازه، دشت برچی، کابل. واتس‌اپ: ‎+93 79 435 7509‎."],
   programs:[["General English","آموزش زبان انگلیسی عمومی با تمرکز بر تقویت مهارت‌های اساسی زبان، شامل گرامر، واژگان، شنیدن، خواندن، نوشتن و مکالمه."],["English for Academic Purposes (EAP)","آموزش زبان انگلیسی آکادمیک با هدف آماده‌سازی زبان‌آموزان برای محیط‌های علمی، تحصیلات عالی و ارتباطات دانشگاهی."],["TOEFL Preparation","برنامهٔ تخصصی آمادگی آزمون بین‌المللی تافل، با تمرکز بر توسعهٔ مهارت‌های آزمونی، شناخت ساختار آزمون و تقویت توانایی پاسخ‌دهی مؤثر."],["Special Speaking","برنامهٔ ویژهٔ تقویت مهارت مکالمه، روانی بیان، اعتمادبه‌نفس و توانایی برقراری ارتباط مؤثر به زبان انگلیسی."],["دوره‌های فشردهٔ انگلیسی","دورهٔ فشردهٔ آکادمیک و دورهٔ فشردهٔ عمومی؛ هر دو چهار ماهه با روزانه دو ساعت تدریس، با آغاز از اول جدی. فیس ماهانهٔ فشردهٔ آکادمیک ۲٬۰۰۰ افغانی و فشردهٔ عمومی ۱٬۰۰۰ افغانی است."],["برنامه‌های دیگر","Academic Writing، Teacher Training و صنف‌های اختصاصی آنلاین یک استاد و یک شاگرد نیز ارائه می‌شود."]]},
  ps:{label:"د مؤسسې رسمي معرفي",title:"TOEFL House؛ نن زده‌کړه، سبا فرصتونه",
   paras:["TOEFL House هغه نوم دی چې د انګلیسي ژبې له زده‌کړې، علمي ودې او د افغانستان د ځوانانو لپاره له نویو فرصتونو سره تړلی دی. دې مؤسسې خپل ښوونیز فعالیت په ۲۰۱۳ کال کې په دشت برچي، کابل کې په یوه روښانه موخه پیل کړ: معیاري او مسلکي انګلیسي زده‌کړه او داسې خوځنده چاپېریال چې زده‌کوونکي پکې د اړیکو مهارتونه پیاوړي کړي او تحصیلي او مسلکي فرصتونو ته چمتو شي.",
   "TOEFL House له یوې لسیزې زیات وخت راهیسې د استادانو په تجربه او تخصص او نوو ښوونیزو تګلارو تکیه کوي او د زده‌کړې کیفیت او د زده‌کوونکو ځواکمنتیا ته کار کوي. د دې ټولګې لاسته راوړنې له ۶٬۰۰۰ څخه زیات فارغان، له ۵۰۰ څخه زیاتو د TOEFL ازموینې ګډونوالو لارښوونه او له ۱۰۰ څخه زیاتو کسانو سره د پوهنتون داخلې مرسته ده.",
   "د TOEFL House ښوونیزه تګلاره یوازې د درسي مطالبو رسول نه دي؛ موخه‌لرونکې زده‌کړه، عملي تمرین، د زده‌کوونکي فعال ګډون، پرله‌پسې ارزونه او د استادانو تخصصي لارښوونه ده—داسې تګلاره چې اغېزمنه زده‌کړه او تدریجي پرمختګ رامنځته کوي. زموږ باور دا دی چې انګلیسي یوازې یو درسي مضمون نه دی؛ نړیوالې پوهې، پراخو افقونو، لوړو زده‌کړو او نړیوالو فرصتونو ته کیلي ده.",
   "په TOEFL House کې د سویې ازموینه وړیا ده او ټولګي شنبه تر پنجشنبې په جلا نارینه او ښځینه شیفتونو کې ترسره کېږي. پته: د جلیلي مرکز مخې ته، د مغازه تمځای، دشت برچي، کابل. واټس‌اپ: ‎+93 79 435 7509‎."],
   programs:[["General English","د ژبې بنسټیز مهارتونه: ګرامر، لغتونه، اورېدل، لوستل، لیکل او خبرې."],["English for Academic Purposes (EAP)","د علمي چاپېریال، لوړو زده‌کړو او پوهنتوني اړیکو لپاره چمتووالی."],["TOEFL Preparation","د نړیوالې TOEFL ازموینې تخصصي چمتووالی: ازموینیز مهارتونه، د ازموینې جوړښت او اغېزمن ځواب ورکول."],["Special Speaking","د خبرو رواني، باور او په انګلیسي اغېزمنه اړیکه."],["د انګلیسي فشرده کورسونه","فشرده اکاډمیک او فشرده عمومي؛ دواړه څلور میاشتې، هره ورځ دوه ساعته تدریس، پیل له لومړي جدي. فشرده اکاډمیک میاشتنی ۲٬۰۰۰ افغانۍ او فشرده عمومي ۱٬۰۰۰ افغانۍ."],["نور پروګرامونه","Academic Writing، Teacher Training او خصوصي آنلاین یو استاد او یو زده‌کوونکی ټولګي هم وړاندې کېږي."]]}
 }[locale];
 return '<section class="journey-section section" id="official-introduction" aria-labelledby="official-introduction-title"><div class="shell"><div class="section-head"><div><p class="eyebrow">'+v2T(c.label)+'</p><h2 id="official-introduction-title">'+v2T(c.title)+'</h2></div></div>'+c.paras.map(p=>'<p class="section-intro">'+v2T(p,1200)+'</p>').join("")+'<div class="journey-grid">'+c.programs.map(([h,p],i)=>'<article class="journey-step"><span class="step-no" aria-hidden="true">'+(i+1)+'</span><div class="step-line"></div><h3>'+v2T(h)+'</h3><p>'+v2T(p)+'</p></article>').join("")+'</div></div></section>';
}

function v2HubNavigation(locale,kind){
 const labels={
  en:["On this page","Teaching teams","Our teaching approach","Results","Student resources","Study habits"],
  fa:["در این صفحه","تیم‌های آموزشی","شیوۀ تدریس","دستاوردها","منابع شاگردان","عادت‌های یادگیری"],
  ps:["په دې پاڼه کې","ښوونیز ټیمونه","د تدریس تګلاره","لاسته راوړنې","د زده‌کوونکو سرچینې","د زده‌کړې عادتونه"]
 }[locale];
 const links=kind==="faculty"?[["teaching-team",labels[1]],...(V2_FACULTY_PROFILES.length?[["faculty-directory",{en:"Instructors",fa:"فهرست استادان",ps:"د استادانو لړلیک"}[locale]]]:[]),["hub-next",labels[2]]]:[["student-achievements",labels[3]],["student-pathways-title",labels[4]],["hub-next",labels[5]]];
 return '<div class="shell hub-nav-wrap"><nav class="hub-nav" aria-label="'+v2T(labels[0])+'">'+links.map(([id,label])=>'<a href="#'+id+'">'+v2T(label)+'</a>').join("")+'</nav></div>';
}
// Localized "| brand" title suffix; never duplicates a title that already contains the brand.
function v2BrandTitle(locale,title){
 const brand=locale==="en"?"TOEFL House":V2_COPY[locale].localName;
 return title.includes(brand)?title:title+" | "+brand;
}
function v2CanonicalLinks(locale,kind){
 const p=v2Prefix(locale),labels={en:["Fees","Timetable","Free placement test","Contact","Programs","Faculty"],fa:["فیس‌ها","تقسیم اوقات","تست تعیین سطح رایگان","تماس","برنامه‌ها","استادان"],ps:["فیسونه","مهالویش","د سویې وړیا ازموینه","اړیکه","پروګرامونه","استادان"]}[locale];
 const links=[["fees/",0],["timetable/",1],["placement-test/",2],["contact/",3],["programs/",4],["faculty/",5]].filter(([h])=>h!==kind+"/");
 return '<section class="section"><div class="shell"><div class="student-path-grid">'+links.map(([h,i])=>'<article><h3><a href="'+p+h+'">'+v2T(labels[i])+'</a></h3></article>').join("")+'</div><p><a class="button button-primary" href="https://wa.me/93794357509" rel="noopener noreferrer">WhatsApp +93 79 435 7509</a></p></div></section>';
}
async function v2InstitutionHub(request,env,locale,kind){
 if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{Allow:"GET, HEAD"}});
 await v2LoadCopy();
 const copy=(await v2LoadHubCopy())[locale][kind],site=V2_COPY[locale],p=v2Prefix(locale),route=p+kind+"/",url=V2_ORIGIN+route;
 const cms=await v2Cms(env).catch(()=>null);
 const schema={"@context":"https://schema.org","@type":kind==="about"?"AboutPage":kind==="contact"?"ContactPage":["programs","faculty","students"].includes(kind)?"CollectionPage":"WebPage","name":copy.title,"description":copy.desc,"url":url,"inLanguage":site.lang};
 const breadcrumbs={"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":site.name,"item":V2_ORIGIN+p},{"@type":"ListItem","position":2,"name":copy.title,"item":url}]};
 const head=v2SubpageHead(locale,route,v2BrandTitle(locale,copy.title),copy.desc,[schema,breadcrumbs]);
 const content=kind==="programs"?await v2Programs(site,cms||v2FallbackCms(),locale,await v2ProgramComparison(locale)):kind==="about"?v2OfficialIntroduction(locale)+v2HomeAcademicIdentity(site,locale,true)+(await v2CampusDesignAvailable(request,env)?v2CampusDesign(locale):""):kind==="faculty"?await v2TeachingTeam(locale,true):kind==="students"?await v2StudentAchievements(locale,cms,true):v2CanonicalLinks(locale,kind);
 const hero='<section class="guide-hero"><div class="shell"><nav class="breadcrumbs" aria-label="'+v2T(v2BreadcrumbLabel(locale))+'"><a href="'+p+'">'+v2T(site.name)+'</a><span aria-hidden="true">/</span><span aria-current="page">'+v2T(copy.title)+'</span></nav><p class="eyebrow">TOEFL HOUSE</p><h1>'+v2T(copy.title)+'</h1><p>'+v2T(copy.lead)+'</p></div></section>';
 const more=copy.items?'<section class="section hub-next" id="hub-next"><div class="shell"><h2>'+v2T(copy.heading)+'</h2><div class="student-path-grid">'+copy.items.map(([title,description])=>'<article><h3>'+v2T(title)+'</h3><p>'+v2T(description)+'</p></article>').join("")+'</div><a class="button button-primary button-xl" href="'+p+'admissions/">'+v2T(copy.cta)+' <span aria-hidden="true">↗</span></a></div></section>':v2HomeFinalCta(site,p);
 return v2SubpageResponse(request,head+'<main id="main" class="institution-hub editorial-guides">'+hero+(copy.items&&["faculty","students"].includes(kind)?v2HubNavigation(locale,kind):"")+content+more+'</main>'+v2Footer(site,locale,cms)+'</body></html>',locale);
}
