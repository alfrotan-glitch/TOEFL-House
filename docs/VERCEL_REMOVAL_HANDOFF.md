# Owner-authorized Vercel removal: operator handoff

The owner has instructed removal of Vercel from TOEFL-House. This is authorization to disconnect this repository's Vercel integration, not to delete unrelated projects, services, domains, Git history or security checks. Removal is **not complete**: this session lacks access to the Vercel account and GitHub App installation settings.

## Findings

- No tracked Vercel configuration, package dependency or workflow was found. The documented primary publishing path is Cloudflare Pages Direct Upload; preserve it and all its bindings.
- GitHub reported a `Vercel` status on commit `15dbc9e` with a deployment URL under `alfrotan-1546/toefl-house`, and a `Vercel Preview Comments` check from the Vercel GitHub App. The status URL identifies a candidate project, not proof that it is the only linked project.
- GitHub's deployment listing included 543 Vercel Preview and 180 Vercel Production records at inspection. These labels do not establish which deployments or domains are live, but mean that production impact must be checked before deleting a project, deployment or domain. GitHub history is retained; old records/statuses may remain after disconnect.
- GitHub reported main as unprotected and returned no repository rulesets, but the detailed protection endpoint and webhook listing were inaccessible. Do not infer all applicable policies or installed integrations have been audited. Vercel account/project settings and all external users/domains remain unverified.

## Authorized administrator steps

1. In Vercel, identify **all projects linked to `alfrotan-glitch/TOEFL-House`**, including the `alfrotan-1546/toefl-house` project suggested by the status URL. Check assigned domains, active deployments, integrations, deploy hooks and any consumers; make sure the Cloudflare canonical path remains intact. If removal of a project or domain would interrupt real users, coordinate migration/rollback before that separate destructive step. Do not delete unrelated projects.
2. For each confirmed project connected to this repository, open **Project → Settings → Git → Connected Git Repository → Disconnect**. See [Vercel Git settings](https://vercel.com/docs/project-configuration/git-settings). Inspect for other project-specific automation or hooks that still deploy this repository; disconnect only those associated with it.
3. In GitHub account or organization settings, open **Applications → Installed GitHub Apps → Vercel → Configure**. Restrict repository access to exclude `TOEFL-House`, retaining all other repositories that need it. If currently set to all repositories, switching to selected repositories requires explicitly retaining each other intended repository; do not uninstall or suspend the app account-wide unless no other project needs it. See [GitHub's installed-app guide](https://docs.github.com/en/apps/using-github-apps/reviewing-and-modifying-installed-github-apps). Review any separate repository webhooks only with sufficient permissions.
4. Inspect actual branch protection and rulesets. If a Vercel-specific status is required, remove only that requirement under the owner's authorization; retain Cloudflare, security, review and all unrelated checks. Do not assume the limited API observation above is a full policy audit.
5. Push a harmless reviewed change on the working branch and confirm no new Vercel deployment, status or preview-comment check appears. Confirm GitHub App access and all matching Vercel project links are absent, and confirm Cloudflare and other checks are unaffected. Record timestamp and results without exposing credentials. Existing historical statuses, comments and deployment records are not evidence of a continuing connection.

No credentials should be shared in PR comments or chat. Deleting historical deployment records or a Vercel project is not required to disconnect and should wait for the domain/consumer review.
