# Owner-supplied campus showcase — 29 November 2026

Use the exact supplied 1536x864 WebP, unchanged, plus its uncropped 640x360 responsive derivative. This is a design visualization; do not represent it as an independently verified current photograph or replace the existing authentic campus hero. The localized section is hidden unless both assets resolve as WebP.

Required assets (recovered exact original bytes, independently SHA-256 checked):

| File | Bytes | SHA-256 |
|---|---:|---|
| toefl-campus-1536.webp | 171346 | 4047738117299f7102f9faee0242f0e3a2b1fe459a429797c762a055ae57f17f |
| toefl-campus-640.webp | 70286 | 2e4d83b3f39f44cce6e5e0ec921fcaa69f132d77496b33a7447290a714388464 |

Deploy only after verifying these assets, preserving every existing manifest entry and adding the two /assets/campus/ paths. Require exact isolated preview and successful image decode at 320,390,768,1440, three locales, WCAG and Lighthouse checks. The files are present in this directory; deployment must preserve their hashes and MIME. No production CMS changes.

## Internal delivery fallback
When Pages Direct Upload cannot send the scoped asset JWT, use the dedicated read-only `toeflhouse-campus-assets` Worker with the exact two binary modules. Bind it as `CAMPUS_ASSETS` in preview, then in production only after staged checks. No public Worker route, external origin, credentials, or database access is needed. Existing ASSETS remains a fallback. Preserve the existing 25-file Pages manifest in this alternative; the images are served by the separate verified service, not represented as Pages-uploaded files. Keep all existing CMS bindings. Do not alter plan or billing.
