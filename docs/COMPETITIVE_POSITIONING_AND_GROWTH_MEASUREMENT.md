# Competitive Positioning & Growth Measurement

**Institution:** The TOEFL House (`تافل هوس`)
**Canonical Origin:** `https://toeflhouse.com/`
**Last Reviewed:** 2026-12-03

---

## 1. Competitive Landscape (Kabul & Dasht-e-Barchi)

Kabul's English-language market is crowded, and beginner intent is frequently won by centers that foreground zero-to-advanced staged paths, spoken fluency, and separate men's/women's shifts. Based on a 2026 local roundup and verified Wikipedia/directory citations, the following centers compete for English-course traffic in Kabul:

- **Atarud English Center**
- **Kabul Center**
- **Muslim English Center**
- **Ahdaaf**
- **IELA**
- **Kateb University Language Center**
- **Amazon in Dasht-e-Barchi**
- **Spark**
- **Omid**

The TOEFL House is also referenced (`تافل‌هَوز`) alongside Muslim, Star, Amazon, and Kateb University as a major English institution in Dasht-e-Barchi, which validates local search intent but also means local competitors appear on the same SERPs.

**Key competitive differentiators of The TOEFL House:**

1. **Explicit zero-English entry.** General English `Pre-Starter` (1 month, AFN 500) welcomes learners with zero prior English — a path many local centers do not surface explicitly.
2. **Transparent, low-risk tuition.** `AFN 500/month` (General English), `AFN 1,000/month` (EAP), `AFN 2,000` full semester (Special Speaking) are published, verified fees with no invented prices.
3. **Structured 2026 TOEFL iBT alignment.** Four-month TOEFL Preparation is aligned to the post-21-Jan-2026 ETS 1–6 / CEFR A1–C2 format.
4. **Clear NAP + lookalike disambiguation.** Operating solely from **Opposite Jalili Center, Maghaza Station, Dasht-e-Barchi, Kabul**, with explicit separation from TOEFL Academy (Pul-e-Khushk) and Kabul TOEFL School (Koteh Sangi).
5. **Trilingual trust.** Authentic Afghan Dari (`دانشگاه`, `برنامه`, `روبه‌روی`) and Pashto (`پوهنتون`, `د سویې وړیا ارزونه`) that avoids loanwords and retired institutional names.

## 2. Beginner-Intent Positioning Decisions

The following scope decisions are now live across the website and are the basis for all competitive copy:

- **General English is the entry point.** It is explicitly positioned as the first program for zero-English learners, not only for existing speakers.
- **Pre-Starter is named and priced.** One month, `AFN 500`, no prior English required.
- **Progression is visible.** Starter → Prep One → Prep Two → Prep Three (2 months / `AFN 1,000` per stage, `AFN 500/month`) with two instructors and selected Oxford *Got it!* + Speaking chapter.
- **The comparison matrix and Pathway Advisor** explicitly welcome zero-English `Pre-Starter` beginners in all three languages.
- **Guides for beginner intent** (`english-courses-kabul`, `english-for-beginners`) surface the General English zero-entry path alongside Special Speaking, EAP, and 2026 TOEFL iBT.

## 3. Editorial & Register Constraints

- **Natural Kabul Afghan Dari:** use `دانشگاه`, `برنامه`, `روبه‌روی`, `تعیین سطح`, `وقت صنف`; never `پوهنتون`, `پروگرام`, or `خانه موفقیت`.
- **Authentic Afghan Pashto:** use `پوهنتون`, `د سویې وړیا ارزونه`; never Dari-only loanwords.
- **Restrained institutional prose:** no unverified claims, no fake outcomes, no invented fees. Every fee is either a verified published figure or `confirm with admissions`.
- **Zero fabricated ratings/reviews**, no guaranteed scores, admissions, visas, or scholarships.

## 4. Management Participation Checklist

Before closing Issue #94 and publishing any third-party directory claim, the owner must verify each item below:

- [ ] Confirm whether historical phone `+93 747 994 244` is retired or remains a secondary line.
- [ ] Confirm Google Business Profile ownership and the exact map pin for **Opposite Jalili Center, Maghaza Station, Dasht-e-Barchi**.
- [ ] Confirm official Facebook (`facebook.com/thetoeflhouse`) bio alignment to the trilingual General/Academic/TOEFL positioning and whether legacy phone `+93 74 799 4244` is retired.
- [ ] Confirm official Instagram (`the_toefl_house_`) bio links point to `toeflhouse.com`.
- [ ] Authorize (or decline) updates to each third-party directory in `docs/DIGITAL_AUTHORITY_NAP_PLAYBOOK.md` §5.
- [ ] Independently read back each edited directory listing to confirm the NAP matches the master record.
- [ ] Confirm no owner-authored review link was published before independent readback.

## 5. Trilingual Glossary (Locked Term Set)

The following terms are locked in the site copy and must remain consistent:

| Concept | English | Dari (`fa-AF`) | Pashto (`ps-AF`) |
|---|---|---|---|
| The TOEFL House | The TOEFL House | تافل هوس | تافل هوس |
| University | University | دانشگاه | پوهنتون |
| Program | Program | برنامه | پروګرام |
| Facing / opposite | Opposite | روبه‌روی | مخامخ |
| Placement assessment | Placement assessment | تعیین سطح | د سویې ارزونه |
| Class time | Class time | وقت صنف | د ټولګي وخت |
| Free assessment | Free assessment | ارزیابی رایگان | وړیا ارزونه |
| General English | General English | انگلیسی عمومی | عمومي انګلیسي |
| Academic English (EAP) | Academic English (EAP) | انگلیسی اکادمیک (EAP) | اکاډمیکه انګلیسي (EAP) |
| Special Speaking | Special Speaking | مکالمهٔ ویژه | ځانګړې خبرې |
| Pre-Starter | Pre-Starter | Pre-Starter | Pre-Starter |
| Online 1-to-1 | 1-to-1 online | آنلاین یک‌به‌یک | یو په یو آنلاین |
| Google Meet | Google Meet | Google Meet | Google Meet |

> **Note:** `پوهنتون` is Pashto; `دانشگاه` is Dari. Cross-language leakage is a regression and must be caught by tests.

## 6. Repeatable KPI Baseline-vs-Target Measurement

The following KPIs are measured on a **baseline vs. target** basis. Baselines are captured from the live production site before a release; targets are set per release cycle. Results are recorded in `docs/WORLD_CLASS_COMPLETION_TRACKER.md`.

| KPI | Measurement Method | Baseline | Target |
|---|---|---|---|
| Mobile Lighthouse Performance (all 6 core routes) | Lighthouse 13.6.0, `390×844`, simulate throttling | `100 / 100 / 99 / 100 / 100 / 100` | `>= 95` on all, `LCP <= 2.5 s` |
| Route coverage | `production-full-acceptance.mjs` — all 81 canonical routes return 200 | 81 / 81 | 81 / 81 |
| Unit/edge/analytics tests | `node --test` across all test suites | 126 / 127 (1 network-gated live test) | 100% (network test passes in CI with full egress) |
| Accessibility (WCAG A/AA) | `accessibility-audit.cjs` + Axe in real Chrome | 31/31, 0 critical/serious | 0 critical/serious violations |
| General English beginner-entry mention | Live HTML contains `Pre-Starter` + `AFN 500` on GE, homepage, guides, llms | Present | Present in all 3 languages |
| NAP consistency | Exact string match of master NAP across site, JSON-LD, llms | Matched | Matched |
| IndexNow submission | `indexnow-notify.mjs` submits canonical sitemap URLs once post-deploy | 81 URLs | 81 URLs, submitted once per push to `main` |
| Dari register compliance | Scan for `پوهنتون`, `پروگرام`, `خانه موفقیت` in `/fa/` served HTML | Absent | Absent |
| Pashto register compliance | Scan for Dari-only `دانشگاه` leakage in `/ps/` served HTML | Absent | Absent |

**Measurement cadence:** every production push (`toefl-v2-production-quality.yml`), with the live acceptance and IndexNow steps gated on `main` push after `publish-production` success.

## 7. Release Scope

This document describes the competitive and growth-measurement strategy only. It does not modify production data, ERP records, or any third-party directory. All changes ship through the verified PR → `main` Cloudflare Pages release workflow described in `docs/WORLD_CLASS_COMPLETION_TRACKER.md`.
