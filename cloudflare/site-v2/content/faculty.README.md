# Public faculty directory

The website uses `cloudflare/site-v2/content/faculty.json` as a reviewed publication-only roster. It is intentionally empty until the institute supplies actual staff profiles and confirms publication permission. Do not copy private HR data or add example/fictitious instructors to this file.

Each published record requires an approved flag (`true`), a stable lowercase identifier, a valid program slug, and an `en`, `fa`, and `ps` localized object containing name, role and short biography (the biography may be empty). All names, positions and credentials must be confirmed. The supported program slugs are general-english, academic-english, toefl-preparation, special-speaking, professional-writing and teacher-training.

The build validates the roster and includes only the public fields in the website. The faculty page groups profiles by their program, displays no empty groups, and shows the directory navigation only when approved profiles exist. The current verified teaching-team model remains visible even when the roster is empty.

No photos are required; photos and dedicated profile URLs may be added after approval and a separate accessibility/privacy review. This file is a release-time content source, not a live CMS management UI.
