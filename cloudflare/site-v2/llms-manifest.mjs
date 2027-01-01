/* Public machine-readable institutional reference files (/llms.txt and /llms-full.txt).
 * Informational convenience summary of verified public facts — publishing /llms.txt
 * or /llms-full.txt does NOT guarantee AI indexing, citation, or discoverability.
 * Strictly public, verified facts only — zero student, staff, financial, or ERP data.
 */
function v2LlmsManifest(full=false){
 const summary=[
  "# TOEFL House (تافل هاوس)",
  "",
  "> Complete English language institute from zero prior English—Pre-Starter through five-stage General English, Special Speaking, four-level Academic English (EAP), Professional Writing, Teacher Training, and post-January-2026 TOEFL iBT preparation in Dasht-e-Barchi, Kabul, Afghanistan, with 1-to-1 live online instruction worldwide via Google Meet.",
  "",
  "> Notice: This machine-readable public summary is provided as an informational reference only. Publishing `/llms.txt` or `/llms-full.txt` does not guarantee indexing, citation, or discoverability by search engines or AI systems. Always confirm current schedules, textbook editions, and unquoted tuition directly with admissions.",
  "",
  "## Verified Institutional Facts",
  "- Official Name: TOEFL House (Afghan Dari & Pashto: تافل هاوس; formerly styled The TOEFL House; legacy transliteration in older local citations: تافل هاوس)",
  "- Founded: 2013 in Kabul, Afghanistan",
  "- Canonical Website: https://toeflhouse.com/",
  "- Supported Languages: English (`https://toeflhouse.com/`), Afghan Dari (`https://toeflhouse.com/fa/`), Pashto (`https://toeflhouse.com/ps/`)",
  "- Campus Address: Opposite Jalili Center, Maghaza Station, Dasht-e-Barchi, Kabul, Afghanistan",
  "- Entity Disambiguation: TOEFL House operates solely from Opposite Jalili Center, Maghaza Station, Dasht-e-Barchi, Kabul (`https://toeflhouse.com`), and is distinct from similarly named centers in Pul-e-Khushk, Koteh Sangi, other Kabul locations, and from My TOEFL House in Rawalpindi, Pakistan.",
  "- Beginner Entry: Learners with zero prior English start directly in one-month Pre-Starter (AFN 500); no prior English coursework is required to enroll.",
  "- Google Maps CID: https://maps.google.com/maps?cid=13523662540834377854",
  "- Admissions & WhatsApp: +93 794 357 509 (`https://wa.me/93794357509`)",
  "- Reception Desk Phone: +93 745 651 844",
  "- Additional Phone: +93 747 994 244",
  "- Official Email: Info@toeflhouse.com",
  "- Operating Days: Saturday through Thursday (Friday closed; confirm exact shift availability with admissions)",
  "- Campus Class Format: Separate in-person shifts for men and women (70-minute daily sessions, 6 days/week)",
  "- Online Class Format: Live 1-to-1 individual classes worldwide via Google Meet (arranged across international time zones)",
  "- Placement Policy: Initial placement assessment is free; no email address or public website account is required to inquire",
  "- Graduates since 2013: 6,000+",
  "- TOEFL test-takers guided: 500+",
  "- University admissions worldwide: 100+",
  "- Class hours: Saturday-Thursday 06:40-17:00, tea break 07:50-08:10, Friday closed",
  "",
  "## Academic Programs & Verified Tuition (AFN)",
  "1. General English (`/courses/general-english/`): The entry point for learners with zero prior English—`Pre-Starter` 1 month (AFN 500) for absolute beginners, followed by 5 stages total (`Starter`, `Prep One`, `Prep Two`, `Prep Three` 2 months each; 9 months consecutive). Taught by 2 instructors per class using selected Oxford *Got it!* lessons plus a dedicated Speaking chapter. Verified tuition: AFN 500/month (AFN 1,000 per 2-month stage; AFN 4,500 if all 5 stages are taken consecutively).",
  "2. English for Academic Purposes — EAP (`/courses/academic-english/`): 4 two-month levels (`EAP 1`–`EAP 4`, 8 months consecutive). Taught by 3 instructors per level across 3 core series: *ACTIVE Skills for Reading* (Third Edition, Books 1–4), *Contemporary Topics* (Fourth Edition, Books 1–3; EAP 4 materials assigned by the academic department), and *Longman Academic Writing Series* (Updated release, Books 1–4). Verified tuition: AFN 1,000/month (AFN 2,000 per two-month level).",
  "3. TOEFL iBT Preparation (`/courses/toefl-preparation/`): 4-month integrated Reading, Listening, Writing, and Speaking preparation aligned with ETS's post-January 21, 2026 task structure (*Complete the Words*, *Read in Daily Life*, *Read an Academic Passage*, *Listen and Choose a Response*, *Listen to a Conversation*, *Listen to an Announcement*, *Listen to an Academic Talk*, *Build a Sentence*, *Write an Email*, *Write for an Academic Discussion*, *Listen and Repeat*, *Take an Interview*) and ETS's 1–6 half-point scale aligned to CEFR A1–C2 (with comparable 0–120 overall scores also shown on official ETS score reports during ETS's two-year transition period). Confirm current class tuition with admissions.",
  "4. Special Speaking (`/courses/special-speaking/`): 2-month intensive semester taught with TOEFL House's original *Master Speaking* (8 thematic units) and *Grammar for Special Speaking* (16 lessons). Verified tuition: AFN 2,000 for the complete two-month semester.",
  "5. Professional Writing (`/courses/professional-writing/`): 2-month structured program covering sentence accuracy, workplace emails, academic essays, CV/resume clarity, and Statement of Purpose (SOP) drafting. Confirm current schedule and tuition with admissions.",
  "6. Teacher Training — TTC (`/courses/teacher-training/`): 2-month program in methodology, communicative lesson planning, classroom management, error correction, and observed micro-teaching for prospective and practicing English instructors. Confirm current schedule and tuition with admissions.",
  "7. Private Online Classes via Google Meet (`/courses/online-individual-zoom/`): Live 1-to-1 personalized instruction in General English, EAP, Speaking, Writing, or TOEFL iBT for learners in Afghanistan and the global diaspora. Confirm schedule and tuition with admissions.",
  "8. Intensive English Classes (guide: `/guides/intensive-english-course/`): Intensive Academic and Intensive General, both 4 months with 2 hours of teaching per day, four one-month semesters; confirm the next intake with admissions. Verified tuition: Intensive Academic AFN 2,000/month; Intensive General AFN 1,000/month. Free placement test before enrolment; confirm shift times and class days with admissions.",
  "",
  "## Key Canonical Pages",
  "- English Home: https://toeflhouse.com/",
  "- Afghan Dari Home: https://toeflhouse.com/fa/",
  "- Pashto Home: https://toeflhouse.com/ps/",
  "- General English Course (EN / Dari / Pashto): https://toeflhouse.com/courses/general-english/ | https://toeflhouse.com/fa/courses/general-english/ | https://toeflhouse.com/ps/courses/general-english/",
  "- Admissions & Free Placement Request: https://toeflhouse.com/admissions/ | https://toeflhouse.com/fa/admissions/ | https://toeflhouse.com/ps/admissions/",
  "- Learning Guides & Textbook Library: https://toeflhouse.com/guides/ | https://toeflhouse.com/fa/guides/ | https://toeflhouse.com/ps/guides/",
  "- Choosing English Courses in Kabul (EN / Dari / Pashto): https://toeflhouse.com/guides/english-courses-kabul/ | https://toeflhouse.com/fa/guides/english-courses-kabul/ | https://toeflhouse.com/ps/guides/english-courses-kabul/",
  "- Intensive English Classes — 4 months, 2 hours/day (EN / Dari / Pashto): https://toeflhouse.com/guides/intensive-english-course/ | https://toeflhouse.com/fa/guides/intensive-english-course/ | https://toeflhouse.com/ps/guides/intensive-english-course/",
  "- What Is Academic English (EAP)? Complete Guide (EN / Dari / Pashto): https://toeflhouse.com/guides/what-is-eap/ | https://toeflhouse.com/fa/guides/what-is-eap/ | https://toeflhouse.com/ps/guides/what-is-eap/",
  "- Diploma (DEL) or EAP + TOEFL? Choosing an English Path (EN / Dari / Pashto): https://toeflhouse.com/guides/diploma-vs-eap-toefl/ | https://toeflhouse.com/fa/guides/diploma-vs-eap-toefl/ | https://toeflhouse.com/ps/guides/diploma-vs-eap-toefl/",
  "- Why Learners Know Grammar but Cannot Speak (EN / Dari / Pashto): https://toeflhouse.com/guides/why-learners-cannot-speak-english/ | https://toeflhouse.com/fa/guides/why-learners-cannot-speak-english/ | https://toeflhouse.com/ps/guides/why-learners-cannot-speak-english/",
  "- Do You Need to Master Grammar Before Speaking English? (EN / Dari / Pashto): https://toeflhouse.com/guides/grammar-before-speaking/ | https://toeflhouse.com/fa/guides/grammar-before-speaking/ | https://toeflhouse.com/ps/guides/grammar-before-speaking/",
  "- How Long to Speak English Fluently? (EN / Dari / Pashto): https://toeflhouse.com/guides/how-long-to-speak-english-fluently/ | https://toeflhouse.com/fa/guides/how-long-to-speak-english-fluently/ | https://toeflhouse.com/ps/guides/how-long-to-speak-english-fluently/",
  "- Learning English from Zero (EN / Dari / Pashto): https://toeflhouse.com/guides/english-for-beginners/ | https://toeflhouse.com/fa/guides/english-for-beginners/ | https://toeflhouse.com/ps/guides/english-for-beginners/",
  "- Institutional Hubs: https://toeflhouse.com/programs/ | https://toeflhouse.com/about/ | https://toeflhouse.com/faculty/ | https://toeflhouse.com/students/ (Dari `/fa/`, Pashto `/ps/` prefixes)",
  "- XML Sitemap (all localized canonical routes): https://toeflhouse.com/sitemap.xml",
  "- Extended Machine-Readable Reference: https://toeflhouse.com/llms-full.txt"
 ];
 if(!full) return summary.join("\n")+"\n";
 const extra=[
  "",
  "## Frequently Asked Questions (Verified Institutional Answers)",
  "- Do applicants need an email address or online portal account to enroll? No. Prospective learners inquire directly via WhatsApp (+93 794 357 509), phone (+93 745 651 844), or in person at the Dasht-e-Barchi campus.",
  "- Is placement testing free? Yes. The academic placement assessment is free and recommends an appropriate starting stage; course tuition is separate and confirmed before enrollment.",
  "- Can a complete beginner with zero prior English enroll? Yes. Learners with no prior English study begin directly in one-month `Pre-Starter` (AFN 500) at TOEFL House before advancing through `Starter`, `Prep One`, `Prep Two`, and `Prep Three`; enrollment does not require prior English coursework, exam scores, or an online account.",
  "- How do the four main programs build on one another? General English (from Pre-Starter, AFN 500/month) builds foundational skills. Depending on assessed level and learning goals, learners may choose Special Speaking (AFN 2,000 per semester), Academic English (EAP, AFN 1,000/month), or four-month 2026 TOEFL iBT preparation. Completing every program is not a prerequisite.",
  "- Does enrollment guarantee an official TOEFL score, scholarship, or university admission? No. Official TOEFL iBT testing is administered independently by ETS, and admissions/scholarship decisions belong solely to receiving institutions.",
  "- Are men's and women's campus classes separate? Yes. In-person campus classes are scheduled in separate men's and women's shifts from Saturday through Thursday.",
  "- How does public website privacy work? The public website collects zero student PII on the server. Admissions form selections draft a WhatsApp message locally in the visitor's browser.",
  "",
  "## Complete Canonical Route Directory"
 ];
 for(const prefix of ["","/fa","/ps"])for(const route of V2_PUBLIC_ROUTES)extra.push(`- ${V2_ORIGIN}${prefix}${route}`);
 return summary.concat(extra).join("\n")+"\n";
}
