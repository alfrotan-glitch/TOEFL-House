# Public faculty directory

The website uses `cloudflare/site-v2/content/faculty.json` as a reviewed publication-only roster. Add only actual instructors whose exact trilingual copy and publication permission have been confirmed by the institute. Do not copy private HR data, invent credentials, or add example/fictitious instructors to this file.

Each published record requires:
- `approved`: `true`
- `id`: stable lowercase URL slug matching `^[-a-z0-9]{1,64}$` (must also be registered in `PUBLIC_FACULTY` in `cloudflare/site-v2/public-route-contract.mjs` and `V2_PUBLIC_FACULTY` in `cloudflare/pages-edge/worker.mjs`)
- `program`: one of `general-english`, `academic-english`, `toefl-preparation`, `special-speaking`, `professional-writing`, or `teacher-training`
- `institution`: optional display name (defaults to `TOEFL House`, kept in Latin script)
- `photo`: optional approved portrait object (`{ "src": "/assets/faculty/<file>.webp", "og": "/assets/faculty/<file>.jpg", "width": 800, "height": 800 }`), where both content-hashed files exist under `cloudflare/site-v2/faculty-assets/` (EXIF stripped) and are staged into Cloudflare Pages Direct Upload
- `affiliation`: optional verified institutional affiliation (`{ "type": "CollegeOrUniversity" | "EducationalOrganization" | "Organization", "name": "..." }`)
- `knowsAbout`: optional list of verified teaching/research topics for Schema.org `Person`
- `locales`: `en`, `fa`, and `ps` objects, each containing `name`, `role`, `shortBio` (array of 1–5 verified paragraphs), `fullProfile` (array of 1–20 verified paragraphs), and optional `cta` (`courses`, `consultation`, `contact` labels). Personal email addresses (`@`), phone numbers, and unverified external links are forbidden.

The build validates the roster (including existence of referenced portrait assets), packs only the public fields into the compiled Worker, renders summary cards grouped by program on `/faculty/` (`/fa/faculty/`, `/ps/faculty/`), and publishes dedicated profile routes at `/faculty/<id>/`, `/fa/faculty/<id>/`, and `/ps/faculty/<id>/` with `ProfilePage` + `Person` JSON-LD and `og:type="profile"`. When `photo` is provided, the portrait replaces the placeholder and populates `Person.image` and `og:image`; when absent, a neutral inline geometric SVG avatar placeholder is displayed and `Person.image` is omitted.
