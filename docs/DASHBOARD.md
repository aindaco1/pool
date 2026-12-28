# Admin Dashboard

This document is the operator reference and source of truth for The Pool's
private dashboard-based campaign editing, reporting, analytics, marketing
links, add-ons, and user management.

## Audience

Use this guide if you are:

- a super admin managing platform settings, admin users, platform add-ons, reports, analytics, or all campaigns
- a campaign admin managing assigned campaign settings, campaign content, rewards, diary entries, decisions, and campaign-specific reports
- a fork maintainer deciding which settings belong in `_config.yml`, Worker secrets, KV, or campaign Markdown

## Access

The dashboard is available at:

- `/admin/`
- `/es/admin/`

Admins sign in through a link sent to their email. Use the dashboard to
manage assignments. For local testing, follow [Contributing](CONTRIBUTING.md)
with a test account. For a new deployment, follow the
[private setup guide](SECURITY.md#private-admin-recovery).

Admin sign-in can require Cloudflare Turnstile. Configure the public widget key in `_config.yml` as `admin.turnstile_site_key`, and store the matching `TURNSTILE_SECRET_KEY` as a Worker secret. When the secret is configured, `POST /admin/auth/start` verifies the challenge token before rate-limit writes, login-nonce writes, or magic-link email delivery. `ADMIN_TURNSTILE_BYPASS=true` is available only for local/test automation and must not be enabled on deployed Workers.

Admin users have two roles:

- **Super admin**: can manage platform settings, platform add-ons, all campaigns, analytics, reports, supporters, marketing tools, and admin users.
- **Campaign user**: can manage only the campaigns assigned to that user. Campaign users do not see the top-level Settings or Add-ons tabs.

Admin user edits made in **Settings -> Users** save directly to Worker KV at `admin-users:v1`. They do not publish to GitHub and do not trigger a site deploy. The saved directory takes precedence over recovery settings.

Super-admin operator APIs also provide session and audit review:

- `GET /admin/sessions` lists active and recent sessions with browser/OS/device classes and a keyed network fingerprint; it never stores a full IP address, full user agent, or precise location.
- `POST /admin/sessions/revoke` requires same-origin CSRF protection and revokes one exact session ID while recording an audit event.
- `GET /admin/audit` searches by action, exact admin email, campaign, date, or bounded free-text query. The optional `limit=all` returns all matches within the indexed search window.
- `GET /admin/audit.csv` exports the same filtered event set and prefixes spreadsheet formula-leading values.

Turnstile JavaScript is deferred until the initial `/admin/session` request proves that the sign-in panel is needed. Existing authenticated dashboard visits do not pay for the challenge runtime.

## Local Development

Use the Podman stack so the static site and Worker run together:

```bash
npm run podman:doctor
./scripts/dev.sh --podman
```

Then open:

```text
http://127.0.0.1:4000/admin/
```

The dev stack derives `CORS_ALLOWED_ORIGIN` from the local site origin and uses the test admin/campaign defaults documented in `README.md` and `worker/README.md`.

## Write Model

The dashboard intentionally separates read-only browsing, local drafting, KV writes, and GitHub-backed publishing.

| Action | Storage / side effect |
|--------|------------------------|
| Dashboard summary, analytics, reports, supporters, table filtering, and content preview | Read-only; adds zero KV writes |
| Dashboard preferences | The browser remembers allowed tabs, sections, campaign selections, and table row limits across visits. Saving a preference adds zero Worker, KV, or GitHub writes. |
| Content editor **Save draft** | Browser-local draft only |
| Campaign **Save** | Worker validates the complete selected project and writes `_campaign_drafts/<slug>.md`; public campaign data remains unchanged |
| Campaign **Publish** | Saves current edits, then promotes the saved authoring fields to `_campaigns/<slug>.md`, makes the campaign public, and triggers the normal rebuild/deploy path |
| Protected preview publish | Worker validates campaign scope and base revision, writes only preview flags to GitHub-backed campaign Markdown, stores the publishing admin plus optional reviewer emails in `PLEDGES` KV at `campaign-preview-reviewers:<slug>` with a 24-hour TTL, returns a dashboard-visible signed link for the publisher, sends signed links to optional reviewers, and records an audit event |
| Super-admin campaign creation | Worker creates a preview-only `_campaigns/<slug>.md` file locally in dev or through GitHub in production, optionally saves assigned/new campaign users to `admin-users:v1`, emails assigned campaign users when present, triggers rebuild when GitHub-backed, and records an audit event |
| Super-admin campaign archive | Worker validates super-admin role, CSRF, campaign existence, and non-live state, then archives locally in dev or dispatches `.github/workflows/archive-campaign.yml` in production; the archive move keeps campaign source and campaign-owned media under `archive/campaigns/<slug>/` |
| Platform settings and platform add-ons publish | Worker validates input, writes to GitHub-backed config/assets, triggers the normal rebuild/deploy path, and shows the result as a dashboard platform message |
| Image/video/audio uploads | Worker validates media, commits the asset path through GitHub, and updates the relevant field locally until project Save or platform Publish |
| Marketing referral save/edit/delete | Campaign-scoped KV mutation for saved referral codes |
| Settings -> Users save | Single KV write to `admin-users:v1` |
| Settings -> Plan usage | Read-only Cloudflare/Resend provider API calls; zero KV writes or list operations |
| Settings -> Runtime diagnostics timing | Read-only bounded observability summaries; zero new telemetry stores and no request/customer payloads |
| Settings -> Admin sessions | Read-only active/recent session review; revocation deletes one exact session and records one bounded audit event |
| Settings -> Audit log | Read-only filtered KV lookup; CSV export uses the same filters and remains private/no-store |
| Secrets & credentials | Read-only status only; secret values are never shown, edited, serialized, or published |

Normal dashboard reads must stay within the KV-write budget described in `worker/README.md` and covered by tests.

GitHub-backed publish actions require the deployed Worker to have `GITHUB_TOKEN` plus the repo metadata variables configured. Campaign loading, Save, protected Preview, and Publish require the same GitHub configuration in production; the local development stack uses its configured repository helper. Browser backups do not depend on GitHub. Save becomes disabled when the editor matches the saved working copy; Publish remains enabled while the project has unpublished changes or has never been published.

## Top-Level Tabs

Hover over an info button or focus it with the keyboard to read field help. Tap or click to keep it open. Press Escape, tap again, or click outside to dismiss it.

The top-level dashboard order is:

1. **Settings**: platform configuration, branding/SEO, checkout, pricing, tax, shipping, runner reports, design, users, admin sessions, audit history, plan usage, performance, debug, credential status, and runtime diagnostics.
2. **Add-ons**: platform add-on availability and product details, visible only to super admins.
3. **Campaigns**: role-scoped campaign settings, page content, rewards, campaign add-ons, stretch goals, ongoing items, diary entries, decisions, and supporter email blasts.
4. **Analytics**: pledge-derived campaign and portfolio analytics.
5. **Reports**: CSV preview/download for pledge and fulfillment reports.
6. **Supporters**: role-scoped supporter browsing, filtering, sorting, and CSV export.
7. **Marketing**: referral URL builder, saved referral codes, downloadable campaign QR codes, and embed-builder controls.

On reload, the dashboard restores the last allowed top-level tab from browser-local state. It also restores the last Settings sidebar section and the last selected Campaigns campaign/subtab when those surfaces are still available to the signed-in admin. Role checks still win: campaign users are never restored into super-admin-only Settings or Add-ons tabs, and missing campaigns or subtabs fall back to the first available option.

Reports, Analytics, Supporters, Marketing, and the Settings audit log each remember their campaign in this browser. Filters that offer **All** also remember that choice. A saved campaign must still be in the signed-in admin’s campaign list.

### Table headers and row counts

Record tables start at **25** rows. The **Rows** buttons above each table select **25**, **50**, **100**, or **All** and remember that table’s setting. **Load more** appears below the table when more matching rows are available. It adds another batch at the selected size. A refresh starts again at the saved size. **All** shows every matching row in the result, following the remaining pages automatically in Supporters.

Reports and Analytics sort the full result before displaying the selected rows. The report CSV includes the full report. The Analytics and Supporters CSV buttons export the displayed rows, including any added with **Load more**. The audit log pages through matching events within its existing search window.

Each table header shows the count on the left and the **Rows** buttons on the right. A table with 115 matches starts at **1–25 of 115 rows** and shows **1–50 of 115 rows** after **Load more**. When every match is visible, the header shows the total alone. Analytics counts campaigns and Supporters counts matching supporter records. Loading messages appear in small text beneath the controls. When a long report or supporter list refreshes, the filters stay at the same scroll position.

## Settings

Settings are grouped in a left sidebar. Super admins can edit publishable configuration sections and save runtime-only user management separately.

The sidebar uses the shared cross-project order where the products overlap.
Pool folds the separate **Canonical URLs** fields into **Platform** and uses
**Campaign runner reports** at the global marketing seam. The Worker schema
keeps **Platform add-ons** at the readiness seam, while the browser routes it to
Pool's top-level **Add-ons** tab instead of duplicating it in the Settings
sidebar. Browser automation covers the visible order and the settings contract
test covers the complete Worker order:

1. Platform
2. Brand & SEO
3. Checkout
4. Pricing
5. Tax
6. Shipping
7. Campaign runner reports
8. Design
9. Users
10. Admin sessions
11. Audit log
12. Plan usage
13. Advanced performance
14. Debug
15. Secrets & credentials
16. Runtime diagnostics

### Platform

Platform identity fields include site title, platform name, company, author, default creator name, support email, site description, canonical site/Worker URLs, email sender names, app mode, and the default platform timezone. The canonical URL fields sit below Site Description in the Platform section, one per column on wide viewports.

The pledge and update sender fields must use domains authorized for the configured Resend API key. For this deployment, pledge confirmations use `The Pool <pledges@pool.dustwave.xyz>` so the sender domain matches the authorized `pool.dustwave.xyz` Resend domain. See [EMAIL.md](./EMAIL.md) for the complete sender and delivery setup.

The default timezone field is a select menu backed by supported IANA timezone values. It controls campaign start/deadline boundaries, countdowns, scheduled campaign-runner reports, lifecycle automation, and settlement checks. The default remains `America/Denver` until a super admin changes it.

### Brand & SEO

Brand and search fields include logo, footer logo, favicon, default social image, X handle, default social image alt text, same-as links, merchant return-policy country, and whether the public community hub is indexable.

Pool publishes a no-returns policy in both public Terms and Shopping structured data. The country is editable from Brand & SEO and remains canonical in `_config.yml`; the policy type is read-only as **Returns not permitted**. Do not expose a finite or unlimited return-policy control until the public Terms, JSON-LD fields, validation, and fulfillment operations all support that model together.

Use one same-as URL per line. Use canonical public profile URLs, for example:

```text
https://www.instagram.com/example
https://www.imdb.com/name/nm0000000/
```

The dashboard sends the current preferred language when loading settings. Browser-side row normalization owns most Pool admin label localization, while the request keeps the Worker settings schema compatible with server-localized field labels and option text.

The local stack can override `SITE_BASE` and `WORKER_BASE` from `_config.local.yml`, but `scripts/sync-worker-config.rb` keeps `CANONICAL_SITE_BASE` and `CANONICAL_WORKER_BASE` pinned to the production values from `_config.yml`. That lets the local dashboard show production publish targets without breaking localhost requests.

### Checkout

Checkout exposes the Stripe publishable key used by browser payment UI. This is not a secret, but it must match the current Stripe mode. Secret keys and webhook signing secrets stay in Worker secrets or ignored local env files. See [PAYMENT_PROCESSOR.md](./PAYMENT_PROCESSOR.md) for Stripe setup and settlement operations.

### Pricing, Tax, And Shipping

Pricing covers non-secret platform-tip and default flat-fee values. Tax and shipping sections choose providers and non-secret runtime settings. Provider-specific fields are conditional; for example, ZIP.TAX fields appear only when ZIP.TAX is selected, and USPS fields appear only when USPS is enabled.

Do not store API keys or provider secrets in Settings. Use Worker secrets or ignored local `.dev.vars`.

### Campaign Runner Reports

Campaign runner report settings control the scheduled report system: enabled state, platform-timezone send time, subject prefix, pledge/fulfillment report toggles, summary inclusion, and CSV attachment behavior. Super admins set the default platform timezone in the Platform settings section.

The Reports tab is still the preferred browser UI for generating and downloading on-demand CSVs.

### Advanced Performance

Advanced performance settings expose the safe public intent-prefetch controls:

- enable or disable public document prefetching
- tune the hover/focus delay before prefetching starts
- cap the number of prefetched documents per page view

The defaults are intentionally conservative and apply only to public same-origin document links. Admin, checkout, Manage Pledge, supporter-community, tokenized, external, and sensitive-query links are excluded by the runtime. Publishing these settings updates `_config.yml`, mirrors the `INTENT_PREFETCH_*` Worker vars, and requires the normal static rebuild before public pages use the new values.

### Runtime Diagnostics

Runtime diagnostics shows the effective site/Worker origins and CORS boundary. It also loads a read-only seven-day table of the slowest sampled Worker operations, including bounded p50, p95, p99, maximum duration, date, and sample count. Refreshing the table reuses the existing performance-observability summaries and does not collect request bodies, customer data, or a second set of telemetry records.

### Plan Usage

Plan usage is a super-admin-only read-only section for operational provider limits. It loads automatically when **Settings -> Plan usage** opens and refreshes only when the admin reloads the page.

The Worker calls Cloudflare and Resend with server-side credentials and returns sanitized plan names, usage numbers, limits, severity, and provider links. Provider tokens never reach the browser, and the endpoint does not write KV or list KV namespaces.

Cloudflare usage uses `CLOUDFLARE_USAGE_API_TOKEN` or `CLOUDFLARE_ANALYTICS_API_TOKEN` plus `CLOUDFLARE_ACCOUNT_ID`. Add Billing Read to the usage token to enable Workers plan auto-detection; otherwise set `PLAN_USAGE_CLOUDFLARE_PLAN`. Resend usage uses `RESEND_API_KEY`; optional plan/limit overrides exist because safe Resend probes can expose rate-limit headers without monthly sent-usage headers.

### Admin Sessions

Admin sessions is a super-admin-only review surface. It loads when **Settings -> Admin sessions** opens and shows active sessions plus a 30-day minimized sign-in history. Client labels contain only parsed browser, operating-system, and device classes; network IDs are keyed fingerprints. Full IP addresses, full user-agent strings, and precise location are not stored.

The current session is labeled and cannot be revoked from its own row. Every other active session has a **Revoke** control. Revoking requires confirmation and the existing same-origin CSRF token, invalidates only that session ID, refreshes the list, and writes an audit event. On narrow screens, active sessions and recent logins become labeled record cards so the client, timing, state, and action remain readable without horizontal page scrolling.

### Audit Log

Audit log is a super-admin-only operational history. It loads when **Settings -> Audit log** opens and supports date, action, exact admin email, campaign, and bounded text filters. Date, action, email, campaign, search, and status/change guidance uses the dashboard's shared localized info-button tooltips; action and campaign filters use readable choices while submitting their canonical internal identifiers. Browser rows expose only the minimized audit projection: time, action, admin, campaign/order/product/source target, status, and changed-field names. Known internal action identifiers are presented as localized plain-language descriptions; unknown identifiers receive a readable punctuation-free fallback. Targets likewise resolve campaign titles and describe orders, products, platform surfaces, or event sources while retaining the internal value in the cell's diagnostic title. Generated `local-no-user-<timestamp>` campaign slugs display as **Local test campaign (unassigned)** rather than exposing their implementation timestamp. Raw identifiers remain authoritative for filtering and CSV export.

**Status / changes** explains the outcome an event reported and names any fields it changed. Events are not required to report either value, so **No additional details** is a valid result rather than a loading error. The Film Stripe summary adapter's internal `empty` outcome is shown as **No matching summary data**: the read completed, but none of its mapped Film Stripe references had matching Pool summary metrics.

**Export filtered CSV** reuses the active filters and the authenticated private/no-store download path. Filters reflow within their settings card, and audit rows become labeled record cards on narrow screens instead of widening the page. CSV cells that begin like spreadsheet formulas are escaped. Treat exports as private operational records: they can contain additional stored audit details and must not be attached to public issues or release evidence without review.

### Design

Design settings expose curated theme variables such as body font, heading font, text colors, surface/border/primary colors, and button radius.

Font fields must reference fonts already loaded by the site's CSS. The dashboard does not import arbitrary remote fonts.

### Users

Super admins can create, edit, and delete dashboard users.

Rules:

- You cannot delete your own super-admin account.
- You cannot demote your own super-admin account.
- You can demote or delete other super admins.
- New campaign users must have at least one assigned campaign. An existing unassigned campaign user can remain unassigned while other users are edited; that account has no campaign access until an assignment is added. Clearing an existing assignment still requires removing the account or selecting another campaign.
- Assignments accept unpublished repository campaigns shown in the dashboard, including newly created projects. A campaign does not need to be public before collaborators can be added.
- User changes save to KV immediately through the Users save button; they do not use the Settings publish button.
- Newly created users are emailed sign-in instructions when Resend is configured. Edits to existing users do not resend the email.

### Secrets & Credentials

This section reports configured/missing status for runtime credentials only. It must not display or edit secret values.

### Runtime Diagnostics Overrides

These Worker variables supplement the canonical settings mirror; they do not
create a second editable configuration catalog:

| Variable | Purpose |
| --- | --- |
| `ADMIN_LOCAL_REPO_SERVICE` | Dev-only repository helper URL; `env.dev` uses `http://127.0.0.1:8799`. The Worker itself cannot write host files. |
| `ADMIN_TURNSTILE_REQUIRED` | Fail closed when admin Turnstile configuration is expected. |
| `CLOUDFLARE_WORKER_SCRIPT_NAME` | Filter Cloudflare usage by Worker script; omit for account-wide usage. |
| `PLAN_USAGE_CLOUDFLARE_PLAN`, `PLAN_USAGE_RESEND_PLAN` | Display fallback plans when provider detection is unavailable. |
| `CLOUDFLARE_*_DAILY_LIMIT`, `CLOUDFLARE_*_MONTHLY_LIMIT` | Display quota overrides for Workers/KV metrics when provider data omits limits, such as `CLOUDFLARE_WORKERS_REQUESTS_MONTHLY_LIMIT`. |
| `RESEND_EMAILS_MONTHLY_LIMIT`, `RESEND_EMAILS_DAILY_LIMIT` | Resend display quota overrides. |
| `PLAN_USAGE_WARNING_PERCENT`, `PLAN_USAGE_CRITICAL_PERCENT` | Usage progress warning thresholds. |

These display overrides do not change provider quotas. Keep credentials in
Worker secrets; [Security](SECURITY.md) owns their scopes.

## Cross-Project Dashboard Boundary

The Store dashboard is a source of reusable operational patterns, not a second
product model. The current Pool mapping is:

| Store surface | Pool decision |
| --- | --- |
| Admin sessions | Carried over by exposing Pool's existing privacy-minimized review/revocation APIs in Settings |
| Audit log and filtered CSV | Carried over by exposing Pool's existing searchable audit APIs, with a campaign filter and Pool-specific target fields |
| Settings section order | Shared sidebar sections use the cross-project order; Pool runner reports occupy the marketing seam, while the readiness-seam platform add-ons schema is routed to Pool's top-level Add-ons tab |
| Merchant return policy controls | Adapted to Pool's current no-returns policy: editable country plus read-only policy type; unsupported finite-return fields stay absent |
| Canonical URLs | Already present in Settings -> Platform; no duplicate section |
| Plan usage, secrets, runtime diagnostics, performance settings, users | Already present in Pool and retained |
| Store readiness | Not copied as-is: its product snapshot, downloads, coupons, tickets, R2, and order checks do not map to campaigns; Pool uses Secrets & credentials, Plan usage, Runtime diagnostics, production-posture checks, and release smoke evidence |
| Workers Cache controls | Not copied: Store's authenticated order/catalog caches are domain-specific; Pool keeps its own live stats/inventory TTLs and evidence-gated cache posture |
| Global Store marketing defaults | Not copied: Pool already has campaign-scoped Marketing links, shared drafts, referrals, QR codes, embeds, and reminder controls |
| Products, coupons, downloads, tickets, orders, and reconciliation UI | Not copied: Pool's supported equivalents are Campaigns, Add-ons, Supporters, Reports, settlement, and pledge reconciliation |

When reusing another Dust Wave admin pattern, use Pool's existing auth, request,
status, table, localization, config, and test helpers; do not introduce
Store-named storage or browser-only sources of truth.

## Platform Add-ons

The Add-ons tab manages platform-wide products that can be attached to pledges independently of campaign revenue.

Each product supports:

- name and derived read-only ID
- description
- image upload
- price
- physical/digital category
- shipping preset
- manual weight/dimensions when a physical product has no shipping preset
- inventory
- source URL
- variant option name
- variants with label, derived read-only ID, optional price override, and inventory

Digital add-ons hide shipping fields. Physical add-ons can use a preset or explicit package dimensions.

Leaving a variant price blank inherits the product base price. Publishing writes a variant `price` only for a valid non-negative override; existing product/variant IDs and variants without overrides remain unchanged.

## Campaigns

The read-only **State** field shows the effective lifecycle state from the campaign dates in the platform timezone, including automatic launch and deadline transitions. It does not display a stale `state` value saved in campaign front matter.

Campaigns are shown in a left sidebar. Super admins see all campaigns. Campaign users see only assigned campaigns.

For super admins, the first row of the Campaigns sidebar is an icon-only `+` button for **Create new campaign**. Existing campaigns appear below that row. Campaign users do not see the create button.

Each campaign has these subtabs:

1. **Settings**
2. **Content**
3. **Tiers**
4. **Support Items**
5. **Add-Ons**
6. **Stretch Goals**
7. **Ongoing Items**
8. **Diary Entries**
9. **Decisions**

### Create New Campaign

Create new campaign is super-admin-only. It creates a preview-only campaign that remains invisible from public `/campaigns/:slug/`, localized campaign routes, homepage/community/add-on indexes, `/api/campaigns.json`, share cards, sitemap output, robots crawl intent, embeds, and public prefetch eligibility until the campaign is launched.

The campaign title is required. Campaign user assignment is optional.

Super admins can create a campaign with no assigned campaign users, select multiple existing campaign users, choose **Create new campaign user**, and add one or more new campaign users with required names and emails in the same dialog. New users are saved to `admin-users:v1`; assigned campaign users receive a Resend-powered email with the admin dashboard link when email delivery is configured.

Creation adds the new campaign to selected users' existing assignments and preserves other users. An existing unselected user with no campaigns does not block creation or unrelated edits in **Settings -> Users**. This exception is derived from stored membership, never from a client-supplied allowlist.

The Worker derives the slug from the title, writes `_campaigns/<slug>.md` through the existing GitHub publish path, sets preview-only/public-hidden defaults, triggers the normal rebuild, and records an audit event. The flow does not require launch dates, goal amount, rewards, images, or page content.

### Saving and Publishing

The **Save**, **Preview**, and **Publish** buttons apply to the selected campaign across all nine authoring subtabs. **Save draft** remains the Content editor’s browser-local backup. Saving locally does not clear the main Save button.

Save writes one Git-backed working copy for both unpublished and already-public projects. It uploads staged Content and Diary media before committing the combined campaign settings/content. Uploaded assets use new paths; Save never changes live pages, prices, checkout, or existing live media. Failed saves retain editor changes. Campaign loading accepts wrapped plain-text YAML descriptions and rejects incomplete parses before any write. Featured-tier and unreadable-source failures identify the issue in the action bar while preserving edits. Draft files are excluded from Jekyll output and are included in repository backups; their repository and asset access follows the existing source/media model.

Publish first saves current edits, then promotes the saved copy using the existing campaign-editor permission. Publication requires a title, valid ordered dates, and a positive goal. It clears the hidden flags; fundraising still follows dates. Public-source conflicts stop publication and preserve the working copy. Existing campaigns use their published copy until the first Save; no bulk migration is necessary.

The campaign action bar stays visible while scrolling. Save/Publish reports media upload counts, Saved, Deploying, and Live with an indeterminate activity indicator and elapsed time. Save alone finishes at Saved and leaves the live campaign unchanged. Production Publish tracks the saved commit through the Pages workflow and shows Live only after that run succeeds. If a pending run is replaced, tracking follows the replacement for the same saved revision; a brief GitHub listing delay remains in the waiting state. A cancellation with no replacement is reported separately from a build failure. Failed or unavailable deployment checks preserve the saved copy, expose a run link when known, and leave Publish available to retry. New edits made during a save remain dirty. Local publication is labeled local and never claims a production deployment.

### Protected Preview

Preview saves current edits before opening the sharing dialog, and rechecks the saved revision before sharing. Existing reviewer links show the latest successful Save until they expire. Save sends no invitations, changes no reviewer allowlist, and does not extend link expiry. Reopening Preview preserves existing active links; optional invitations remain explicit. Super admins and assigned campaign users can publish a protected preview for campaigns they can edit.

Preview publication:

- validates the current campaign scope and CSRF token
- rejects stale base revisions when the campaign Markdown changed since the editor loaded
- writes only preview state to GitHub-backed campaign Markdown; previewer emails are not committed
- stores the publishing admin plus optional reviewer allowlist in `PLEDGES` KV under `campaign-preview-reviewers:<slug>` with a 24-hour TTL
- returns a signed preview link for the publishing admin so the dashboard can keep it visible after the modal closes
- emails explicitly invited additional reviewers signed preview links that expire in 24 hours, with that expiry stated in the email copy
- records an admin audit event

Preview pages live at `/campaigns/:slug/preview/` and localized equivalents. Generic static shells are generated for every campaign slug, including sources marked `published: false` that Jekyll excludes from its public campaign collection. A newly created campaign needs its initial Pages build to finish; later preview publishes reuse that shell without waiting for another build. The shell does not embed the campaign title or draft content. The protected Worker reads the saved working copy when present, otherwise the canonical campaign. It fetches a full read-only campaign page preview through the Worker with either the current admin session or a valid reviewer token, loads the campaign stylesheet and font kit, permits approved media-player embeds, and disables pledge controls. The static preview shell is `noindex,nofollow,noarchive`, uses no social metadata, strips the preview token from the address bar after load, and remains outside public sitemap output and public prefetch eligibility.

YouTube Play controls in the protected preview's hero, content, and diary play
in place, at the same position and size as the campaign's video thumbnail.
The surrounding project remains usable during playback. Players stay aligned
through scrolling and responsive layout changes, load only after Play, and send
only the site origin as their referrer. Missing high-resolution YouTube thumbnails fall
back to the standard thumbnail. The dashboard's editing thumbnails continue
to open external video links.

The full-page preview renders the saved **Campaign background** behind the page
and **Progress background** behind the funding bar and support-item bars, using
the published page's decorative-image styles. Clearing either setting removes
it from the next saved preview. Uploaded image URLs still need their normal
static asset deployment before another browser can load them.

### Campaign Settings

Campaign settings include identity, dates, goal amount, charged/read-only state, runner report emails, shipping overrides, hero media, creator image, backgrounds, and other campaign front matter.

**Card statement name** controls what follows the shared Stripe prefix for this
campaign. Focus the field for a title suggestion or enter a short name such as
`TUBERS`. Use letters A–Z, numbers, spaces and hyphens, with at least one letter.
Clear the field to follow the campaign title automatically. The preview and
counter include the generated name even when the field is empty. With a
10-character prefix, Tubers becomes `TUBERSPOOL`. A shorter prefix may allow
a longer custom name such as `TUBERS-POOL`. An override stays in place when
you edit the title.

Choose a name supporters will recognize on a shared card statement. **Save**
keeps it in the draft. **Publish** makes it available for future charges,
including outstanding pledges. See [Card statements](PAYMENT_PROCESSOR.md#card-statements)
for the length limit, fallback and effect on retries.

**Campaign user reports** lists assigned campaign users, selected by default.
Uncheck someone, then Save and Publish to stop their reports for this campaign;
checking them again resumes delivery. **Additional report emails** retains
manual recipients. Report preferences do not change dashboard access. See
[Email](EMAIL.md#campaign-runner-reports) for recipient and scheduling rules.

In **Additional report emails**, reminder suppression and preview invitations,
type an address and press Enter or comma, or paste a comma-separated list.
The last address is included even if you submit while typing. Use the remove
button beside an address or press Backspace in the empty input to remove the
last address.

Slug and URL are read-only derived fields. Existing campaign slugs are preserved. For new repo-created campaigns, keep the slug URL-safe and stable because checkout, reports, magic links, and pledge records depend on it.

Super admins see **Archive campaign** at the bottom of the Settings subtab after **Campaign background** and **Progress background** when the campaign is not currently live. Campaign users never see this control, and live campaigns hide it entirely. Archiving prompts for confirmation, then moves the campaign out of active source without deleting data. In local dev, `ADMIN_LOCAL_REPO_WRITES_ENABLED=true` routes the Worker through a token-protected local repo helper that moves mounted repo files. In production, the Worker starts the repository **Archive campaign** GitHub Action. Both paths move `_campaigns/<slug>.md`, campaign-owned image/video/audio files, and referenced campaign add-on media into `archive/campaigns/<slug>/`, retain the saved working copy under the archive, write an `archive-manifest.json`, and leave media still referenced by other active campaigns in place and listed in the manifest.

### Content

The Content tab edits campaign long-form page content in a WYSIWYG block editor.

Supported block types include:

- text
- quote
- image
- gallery
- video
- audio
- embed
- divider

The editor supports block insertion controls, keyboard undo for block changes, Markdown-style inline formatting, links, unordered/ordered lists, alignment controls, media settings, and mobile preview. Text edits are automatically stored in the current browser. **Save draft** confirms that browser storage accepted the current content; it does not publish. **Publish** stays available for unpublished content and validates and writes through the Worker. Reloading restores a local draft without replacing it with server content. Loading campaign content and rendering the Content editor’s inline preview do not write to draft storage. The header **Preview** action first runs project Save, as described in [Saving and publishing](#saving-and-publishing).

The browser’s leave-page warning remains active for edits not saved to the project, including after **Save draft**. A successful main Save clears it only for the submitted edits; newer typing remains unsaved. Storage failures show an error and leave the save state dirty. A draft changed in another tab or an unreadable draft is left untouched instead of silently overwritten. Selected media files remain in memory until upload: Save draft saves text only. Keep the page open until the main Save completes. Other campaign settings, tiers, and diary forms are not included in the Content editor’s browser draft; the main Save persists them with Content in the saved working copy.

The existing browser draft key and format remain compatible. Loading never rewrites it. Before the new editor first overwrites an existing Content draft, it stores an exact recovery copy at the original key plus `:recovery-v1`. Recovery copies are not automatically deleted. Unreadable storage and changes from another tab prevent overwrite.

Local drafts belong to the exact site origin, browser profile, and editor language. They are not synchronized to another browser or device and are not server backups. An unpublished draft retains its base revision so another author's server changes cannot be silently overwritten. If only preview flags changed and the server content still matches the draft's original baseline, the current server revision is used. A conflict involving changed content requires comparing the preserved draft with the current campaign before reapplying edits; repeatedly reloading does not discard the draft or bypass the conflict.

The draft's revision and original content baseline stay together after a conflict,
including after further typing, browser Save draft, another content load, or a
page refresh. A saved working copy requires the original revision to match;
matching content alone does not authorize replacing a different working-copy
revision. Older browser drafts with a stale or missing revision remain preserved
and cannot overwrite that shared working copy. The editor identifies the conflict
on load, and Save or Preview fails the existing server revision check until the
content is compared and reapplied to the current project. The same-content
preview-metadata exception applies only before a working copy exists.

Uploaded video blocks can include an explicit poster image. When no poster is set, the dashboard and public campaign page generate an in-browser poster from the video's first frame while keeping the playable video itself lazy-loaded until the user presses play.

Content safety rules:

- Prefer Markdown for inline formatting.
- Safe Markdown links are preserved.
- Unsafe schemes such as `javascript:` and `data:` are rejected.
- Raw scripts, event-handler attributes, and unsupported HTML are rejected by the Worker normalization layer.
- Structured embeds must use approved providers and exact trusted origins.

#### Recover a missing browser draft

Keep the affected browser profile and any still-open editor tabs. Do not clear site data, reinstall/reset the browser, or replace the missing content while investigating. Copy any text still visible in an editor first. With the older dashboard, loading the campaign can overwrite its browser draft, so avoid refreshing that editor again during recovery.

1. Check the Git history of both `_campaign_drafts/<slug>.md` (project Save) and `_campaigns/<slug>.md` (published content). The current header Preview saves the project first; creating a campaign or using the older preview-link flow did not save browser-only content. Inline Content preview requests only validate/render. Preview-reviewer KV records contain access information, not draft text.
2. In the **original browser profile**, inspect Local Storage for the exact site origin used to edit (normally `https://pool.dustwave.xyz`). Inspect both `pool-admin-content-draft:en:<slug>` and `pool-admin-content-draft:es:<slug>`, plus each key’s `:recovery-v1` copy. Export the primary and recovery values separately; the reviewed console export helper below exports primary keys and visible editor content only. Opening a public page on that origin allows storage inspection without running the admin editor. Export the raw value before editing it; do not share the entire storage database, cookies, login tokens, or unrelated drafts.
3. A nonempty `longContent` array can contain recoverable text, media paths, captions, and formatting. An empty array does not establish that nothing was authored: the older load path could have overwritten it. Browser-local drafts on another origin/profile/language must be checked separately if that context was used.
4. If neither the saved project nor the primary/recovery keys contain the missing content, preserve a copy of the affected browser profile before any forensic recovery attempt. A device/browser-profile backup from before the refresh may retain it. Ordinary site/server backups cannot recover text that was never stored there, and recovery from overwritten browser database files is not guaranteed. Selected media files must be recovered from the creator's original files.

For Chrome, the reviewed [console export script](../scripts/export-campaign-browser-draft.js) is preconfigured for `deinonychus` on `https://pool.dustwave.xyz`. Run it in the original profile, on the existing editor tab without reloading. If that tab is closed, open the site's public homepage in a new tab. Open the top-page Console with **Cmd+Option+J** on macOS or **Ctrl+Shift+J** on Windows/Linux, review/paste the entire script, and press Enter. It downloads a timestamped JSON file containing the two exact raw draft values and any matching editor text still present. It does not change storage, publish, send a request, read cookies, or export other campaigns. Empty/malformed values are preserved honestly; the script cannot undo an overwritten value. Keep the downloaded file for review before attempting a restore. Adapt the explicit slug and origin only for another authorized campaign investigation.

Only reapply recovered content after saving an independent copy and confirming the campaign and current server revision. Recovery does not authorize launching a campaign or sending preview invitations.

### Tiers

Tiers define pledge reward levels. Existing tier IDs are preserved; new IDs are derived from the name and shown read-only.

Physical tiers can use a shipping preset or explicit package metadata. Digital tiers hide shipping fields. Quantity limit controls total availability; stackable controls whether one supporter can claim more than one unit.

### Support Items

Support items are standalone campaign funding needs. Existing IDs are preserved; new IDs are derived from the name and shown read-only.

Digital support items hide shipping fields. Physical support items can use shipping presets and package metadata.

### Campaign Add-ons

Campaign add-ons are optional products attached only to one campaign. They follow the same product/variant model as platform add-ons but contribute to the campaign's accounting instead of platform add-on revenue.

Published campaigns remain editable. In **Campaigns -> Add-Ons**, assigned
campaign users can upload photos for existing or new campaign products, then
Save and Publish the revision. Uploads inherit the editor's campaign scope;
individual add-on records do not need a campaign slug. The top-level platform
Add-ons editor and its uploads remain restricted to super admins.

### Stretch Goals

Enter stretch goals in funding order. The campaign page reveals the first public goal at the base goal and each following goal at the preceding public threshold. Reaching a goal’s own threshold adds its reached label. Each nonempty description line displays as a paragraph. See the [stretch-goal authoring fields](CONTENT_MODEL.md#stretch-goals) for visibility options.

### Ongoing Items

Ongoing items define post-campaign or ongoing support needs shown by the campaign template.

### Diary Entries

Diary entries are campaign updates sorted newest first. Each entry includes title, date/time, phase, and its own WYSIWYG content editor. Diary content uses the same content block model as the campaign Content tab.

The phase selector offers Launch, Fundraising, Production, Post-Production, and Fulfillment, in that order. Post-Production saves as `post-production`, matching the existing public diary and protected-preview phase. Existing entries with other phase values retain their selection.

### Decisions

Decisions define supporter vote/poll prompts. `vote` means the result is meant to decide an outcome; `poll` means the result is advisory supporter feedback. Both use the same option and tally flow today.

Status is read-only and derived from the deadline. Eligibility is role-scoped to campaign supporters or charged campaign supporters.

## Reports

Super admins can select one campaign and open **Resolve two failed pledges** to [review an unpaid duplicate](PAYMENT_PROCESSOR.md#recovering-one-of-two-failed-pledges). Applying a verified correction pauses retries and prepares a private payment link. To request payment through The Pool, choose **Send payment email** after applying or reviewing the corrected pair. Check the retained total, tip and recipient first. This sends one Manage Pledge link through the outbox. Check delivery separately and avoid sharing a second link.

Reports can preview and download standard CSV exports for the campaigns the signed-in admin can access.

Supported report types:

- daily pledge report
- fulfillment report

Below the campaign and report-type filters, each preview shows its matching row count alongside **Rows**. Pledge and fulfillment reports remember their sizes separately. An empty preview shows **0 rows** and keeps the size controls available. **Download CSV** includes every matching row at any preview size. [Table headers and row counts](#table-headers-and-row-counts)

The browser report UI is download-oriented. It does not need manual email-send or mark-as-sent controls.

### Daily Pledge Summary

Daily pledge emails and campaign-scoped previews show **Stripe fees (campaign
share)** and **Campaign amount after Stripe fees** alongside the gross pledged
total and goal progress. They use the same current-pledge financial calculation
as Analytics. History rows do not add another fee when a pledge is modified.

Recorded Stripe fees are used for charged pledges when available. Active pledges
and charged pledges without recorded fees use the existing planning estimate of
2.9% + $0.30 per pledge. Summaries label these figures **actual**, **estimated**,
or **includes estimates** and explain the estimated rate when used. Cancelled
pledges contribute no revenue or fees; failed payments add no estimated fee,
but their outstanding campaign amount remains included, as in Analytics.

Each fee is allocated proportionally across campaign revenue, platform revenue,
tax, and shipping using integer cents. The summary shows only the campaign
share and the campaign amount after that deduction, not a guaranteed payout.
Campaign add-ons remain campaign revenue; platform add-ons and tips do not.
Gross goal progress and the existing CSV ledger columns retain their meanings.
Disabling the existing stats-summary setting hides these lines along with the rest of the summary.
Previewing reports does not retrieve Stripe data, backfill financials, or write
to KV. See [Analytics](#analytics) for historical Stripe financial backfills.

Pledge CSV attachments, dashboard previews/downloads, and CLI exports append:

| Column | Meaning |
| --- | --- |
| `current_stripe_fee_source` | `actual`, `estimated`, or `not_applicable` when the pledge has no eligible charge/estimate |
| `current_stripe_fee` | The pledge's entire recorded or estimated Stripe fee, in dollars |
| `current_campaign_stripe_fee` | The campaign's allocated share of that fee, in dollars |
| `current_campaign_amount_after_fees` | Current campaign revenue less its fee share, in dollars |

These are current per-pledge snapshots, not historical change amounts. They
appear only on the final exported ledger row for each pledge; earlier rows leave
all four cells blank. A pledge without history uses its sole row. Summing these
columns therefore counts each pledge once and matches Analytics, including
modified pledges. Cancelled pledges show zero; failed payments show zero fees
and retain the outstanding campaign amount. Existing history rows, timestamps,
and fulfillment CSVs are unchanged.

### CLI Pledge Reports

Generate CSV reports of pledges from Cloudflare KV:

```bash
# Remote production/dev reports require Wrangler auth.
(cd worker && npx wrangler login)

# Or, for non-interactive shells and Podman-backed report runs:
export CLOUDFLARE_API_TOKEN="your-token"
export CLOUDFLARE_ACCOUNT_ID="your-account-id"

# All pledges, production KV
./scripts/pledge-report.sh

# Single campaign
./scripts/pledge-report.sh worst-movie-ever

# Dev/preview KV
./scripts/pledge-report.sh --env dev

# Save to file
./scripts/pledge-report.sh worst-movie-ever > pledges.csv
```

For Podman-backed remote reports, put `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the host shell or an ignored local env file such as `.env.local`, `.env.cloudflare`, or `worker/.dev.vars`; the report wrappers pass Cloudflare auth values through to `podman exec`.

Fork setup for production reports:

1. In Cloudflare, go to **My Profile -> API Tokens -> Create Token**.
2. Create a user token with **Account / Workers KV Storage / Read** scoped to the account that owns this fork's `PLEDGES` KV namespace.
3. Store it with the account id in `worker/.dev.vars` or another ignored env file:

```bash
CLOUDFLARE_API_TOKEN=your-token
CLOUDFLARE_ACCOUNT_ID=your-account-id
```

4. Run production exports through the same Podman worker environment used by local tests:

```bash
./scripts/pledge-report.sh --podman --env production --remote > ~/Desktop/pool-pledge-report.csv
./scripts/fulfillment-report.sh --podman --env production --remote > ~/Desktop/pool-fulfillment-report.csv
```

Progress is written to stderr while CSV data is written only to stdout, so file redirects stay clean.

**Output format:** One row per history entry (ledger-style). This means:
- New pledges: 1 row (created)
- Modified pledges: 2+ rows (created + modification deltas)
- Cancelled pledges: 2 rows (created + cancellation with negative amounts)

**Output columns:** `email`, `campaign`, `items`, `add_on_items`,
`campaign_subtotal`, `platform_add_on_subtotal`, `subtotal`, `tip_percent`,
`tip`, `tax`, `shipping`, `total`, `status`, `charged`, `created_at`, `order_id`.

**Status values:**
- `created` — Initial pledge creation (items show full tier list)
- `modified` — Pledge tier/amount change (items show diff: `+Added Tier`, `-Removed Tier`)
- `cancelled` — Pledge cancelled (shows negative amounts)
- `active` — Legacy pledge without history
- `charged` — Legacy charged pledge without history
- `failed` — Legacy failed pledge without history

**Modified row items format:**
```
(modified) +Line of Dialogue; -Writer Credit x2; +Custom Support $5.00
```
- `+Tier` or `+Tier xN` — Tier was added (or quantity increased)
- `-Tier` or `-Tier xN` — Tier was removed (or quantity decreased)
- `+Custom Support $X` or `-Custom Support $X` — Custom support was added/removed
- `; tip updated to N%` — Tip changed during the same modification, even if other pledge fields changed too
- Unchanged tiers don't appear in the diff

**Custom Support in items:**
When a pledge includes custom support, it appears as `Custom Support $X.XX` in the items column (e.g., `Line of Dialogue; Custom Support $25.00`).

**Cancelled row format:**
Cancelled rows show negative amounts (subtotal, tip, tax, shipping, total) so that summing all rows gives the correct campaign total. Items are prefixed with `-` to indicate removal.

**Tier name mapping:**
The report converts tier IDs to human-readable names (e.g., `frame` → `One Frame`, `dialogue` → `Line of Dialogue`).

Use `campaign_subtotal` for campaign-progress accounting; `subtotal` also
includes platform add-ons. History rows encode changes and cancellations as
deltas. `total` includes tip, tax, and shipping; ledger sums describe recorded
pledge amounts and do not prove successful payment collection.

### CLI Fulfillment Reports

Generate aggregated reports showing the **current state** of each backer's pledge (for fulfillment purposes):

```bash
# All pledges, production KV
./scripts/fulfillment-report.sh

# Single campaign
./scripts/fulfillment-report.sh worst-movie-ever

# Dev/preview KV
./scripts/fulfillment-report.sh --env dev

# Save to file
./scripts/fulfillment-report.sh worst-movie-ever > fulfillment.csv
```

**Output format:** Current pledge state is aggregated by backer and campaign,
then split by campaign/platform fulfiller where needed. A backer can therefore
have more than one fulfillment row for a campaign.

**Output columns:** `email`, `campaign`, `fulfiller`, `items`, `add_on_items`,
`campaign_subtotal`, `platform_add_on_subtotal`, `subtotal`, `tip_percent`,
`tip`, `tax`, `shipping`, `total`, `shipping_address`.

**Key differences from pledge-report.sh:**
- Shows **current tier state** (not history)
- **Aggregates** multiple pledges per backer/campaign before splitting by fulfiller
- **Excludes** cancelled pledges
- Lists deliverable items; custom support still participates in the applicable money totals
- **No** status, created_at, or order_id columns
- Items show final quantities (e.g., if backer modified from frame→dialogue, only dialogue appears)
- Includes `shipping_address` for physical tier fulfillment
- `total` is the final charge amount including optional The Pool tip

**Use cases:**
- Fulfillment spreadsheets (what rewards to deliver to each backer)
- Backer counts by tier
- Deliverable tracking

## Supporters

The Supporters tab shows role-scoped supporter rows with live filtering, sorting, campaign scoping, exact-cent dollar amounts, and CSV export for the currently visible result set. Super admins can choose **All** campaigns; campaign users can choose from assigned campaigns.

## Analytics

Analytics is derived from existing pledge indexes and campaign summaries. It does not create analytics-specific KV writes on view.

Top campaign channels groups pledge records by their saved UTM medium. Counts and amounts follow the existing pledge breakdown, including cancelled records. Untagged means the pledge has no recorded medium.

The dashboard shows cards for pledge totals, revenue categories, net revenue after allocated processor fees, tax, shipping, Stripe fees, pledge status, supporters, average pledge, campaign add-ons, referral attribution, UTM source/medium/campaign/content, fulfillment type, language, and other pledge-derived breakdowns. Money values display exact cents.

Choose **All campaigns** to see the campaign comparison table below the summary cards. Its **Rows** buttons sit directly above the table. Selecting an individual campaign shows its cards and hides the table and its controls.

If a campaign is missing its `campaign-pledges:<slug>` projection, Analytics stays read-only, returns a zeroed campaign row, and shows a non-blocking missing-index notice instead of listing pledge truth or failing the Marketing tab.

Gross Campaign revenue and Platform revenue remain visible for reconciliation. Net campaign revenue and Net platform revenue subtract each category's allocated share of actual Stripe processor fees when stored balance transaction data exists. Active pledges and older charged pledge rows without actual Stripe balance data continue to use the standard planning estimate. Super-admin-only backfills can safely retrieve historical balance transaction data from Stripe without KV list scans through `POST /admin/analytics/stripe-financials/backfill`.

## Marketing

The Marketing tab builds campaign URLs with referral and UTM parameters, shows the campaign QR preview/download controls beside the URL output, saves referral codes, exposes the campaign embed-builder UI, loads/saves one shared campaign draft, and shows abandoned-checkout reminder health for the selected campaign. Referral and UTM performance lives in Analytics so campaign performance reporting stays in one place.

Saved referral codes store:

- referrer name
- referral code
- generated URL
- QR code source metadata for the generated URL
- creation timestamp

The URL builder clears after saving and on refresh. Referral saves/edits/deletes are explicit KV mutations.

QR codes are generated in the browser from the current campaign URL builder output or a saved referral URL, including referral and UTM parameters. The current builder preview updates without Worker calls, and PNG/SVG downloads are browser-local file downloads. QR preview and download actions do not read or write KV.

Shared Marketing drafts are explicit: users click **Load shared draft**, **Save shared draft**, or **Clear shared draft**. A draft is one campaign-scoped KV record with a 7-day TTL and a revision token so stale saves fail with a conflict instead of overwriting another admin's work. Loading is read-only; saving or clearing is the only draft write.

The abandoned-checkout panel shows campaign-scoped reminder health from aggregate queue/outcome counters and recent outcomes without KV listing. Admin-created suppression outcomes include the suppressed email address so admins can clear that suppression from the recent outcomes table; suppression mutations still happen only on explicit action and do not include a retry-this-specific-cart action.

## Blast

Campaigns -> Blast sends supporter email blasts for the selected campaign without adding another top-level dashboard view. Campaign users may send blasts for campaigns assigned to them, and super admins may send for any campaign. Blast drafts stay browser-local unless an admin explicitly uses the shared draft buttons; shared Blast drafts use the same 7-day, revision-protected campaign-scoped KV model as Marketing drafts. Blast reuses the campaign WYSIWYG content editor for email-ready headings, text, quotes, lists, links, uploaded campaign-hosted images, existing campaign images from the media picker, and YouTube/Vimeo video links. The dashboard automatically uploads staged Blast images through the same campaign media upload path used by Content and diary blocks before the dry run, so image files are committed under `assets/images/campaigns/<slug>/` and queued for repository media optimization before the email payload is built. The dashboard automatically runs the dry-run validation before Send test or Send blast; failed upload or audience checks explain the reason before any email send is attempted.

Dry runs validate the message, compute the indexed audience count, and return a dry-run hash without rate-limit writes, audit writes, email sends, or KV lists. Test sends go only to the signed-in admin. Live sends require the matching dry-run hash for the exact message and audience, send through the shared Resend updates sender, and write one audit event after dispatch. The Blast tab shows read-only sent history from recent audit records, including subject, content, CTA Button Label, and CTA Button URL.

Blast email rendering only includes hosted site images from `/assets/images/...`; arbitrary remote image URLs are omitted server-side. YouTube and Vimeo blocks render as email-safe links/buttons rather than iframe or video embeds because most email clients block embedded players.

If `campaign-pledges:<slug>` is missing, Blast dry-runs and sends fail closed with `campaign_index_required`; rebuild the campaign index before sending. This avoids falling back to pledge namespace scans on an operator path that can run in production.

## Media

Image optimization publishes automatically after image validation and the full Merge Smoke gate. Temporary branches are removed after each run, so admins do not maintain optimization branches or pull requests. Failures leave published source content unchanged; retry changed-file optimization after resolving the workflow failure. See [Media Optimization](PERFORMANCE.md#media-optimization) for validation, recovery, and publication details.

Images and videos uploaded through the dashboard are validated before persistence, renamed with lowercase slug-style filenames, and committed to the asset directory that matches their use:

- Platform brand images: `assets/images/defaults/`
- Platform add-on product images: `assets/images/add-ons/`
- Campaign add-on product images: `assets/images/campaign-add-ons/`
- Campaign images, content-block images, tier images, diary images, and decision option images: `assets/images/campaigns/<campaign-slug>/`
- Campaign videos: `assets/videos/campaigns/<campaign-slug>/`
- Campaign audio: `assets/audio/campaigns/<campaign-slug>/`
- Platform/default videos: `assets/videos/defaults/`

**Remove image** uses the shared `@dustwave/admin-shell/editor-media` control. It clears the image reference and any staged replacement while preserving the field, captions, descriptions, and collection entries. It is available for brand images, campaign images and backgrounds, tiers, add-ons, decision options, Content/Diary/Blast images, gallery items, and video posters. Save the campaign or publish platform settings to persist the empty field. A late upload response cannot restore a removed image. The control clears the reference without deleting repository files. Existing server publication cleanup policies still apply: legacy Content/Diary publication can remove unused campaign-owned assets, while saved-project references protect those files. Existing public fallback rules still apply to branding and hero selection. Empty content images and gallery slots are omitted from published and protected preview output.

Upload limits apply per file: images accept PNG, JPEG, WebP, or GIF up to
8 MiB (8,388,608 bytes); audio accepts MP3, M4A, WAV, OGG, AAC, or WebM up to
25 MiB (26,214,400 bytes). The dedicated logo uploader accepts PNG, JPEG, or
WebP up to 512 KiB (524,288 bytes). The dashboard labels these binary limits
as MB/KB. Each limit is enforced both during validation and when writing the
file to GitHub. Video uses the decimal 100 MB limit below.

Recommended campaign media:

- Hero image: square, around 1000x1000px
- Hero image wide: 16:9, around 1600x900px
- Creator image: square, around 400x400px
- Default social image: large 16:9 or Open Graph-friendly image
- Hero video: direct MP4/WebM/MOV upload up to 100 MB (100,000,000 bytes), or a YouTube/Vimeo URL

The same video limit applies to Content, Diary, and media-library replacements.
The dashboard sends video files as binary request bodies; the Worker streams
their GitHub encoding without holding the entire file in memory. Campaign
permissions, source preservation, new asset paths, and optimization after a
successful commit apply to these uploads. A failed upload does not replace the
saved media path. Reload older dashboard tabs before uploading large videos.

The campaign Content editor, diary-entry content editors, and Blast image blocks stage selected media in the browser first. The block shows the selected image, video, or audio selection immediately, but the file is not uploaded until the user saves the project or sends/tests a Blast. The mobile preview also shows bounded local thumbnails of staged images; video/audio playback there becomes available after project Save. Empty text placeholders are omitted when saving campaign or diary content. During project Save or Blast send, the dashboard uploads staged media into the campaign asset directory, replaces the temporary browser preview with the final `/assets/...` path, and then commits the campaign YAML or builds the Blast email payload.

Campaign Content, Diary, and Blast blocks can choose existing images, local video/posters, and audio from the scoped media-library dialog. Search, image/video/audio tabs, recent/name sorting, thumbnails, dimensions/duration/file size, campaign/shared scope, reference locations, optimization state, placement warnings, and broken references come from the checked-in rebuildable media manifest. Generated responsive derivatives are described on their source card instead of appearing as standalone choices. Source URL remains available only for repair or advanced path editing, and the picker adds no KV media state.

Alt text is optional and never blocks Save or Publish. Missing descriptions produce accessibility advice; supplied descriptions are normalized to plain text up to 300 characters. Mark a purely decorative image explicitly; an omitted description does not change that state. Common hero, gallery, tier, Blast, and poster placements show advisory file-size/dimension budgets.

Safe replacement is limited to the same campaign, asset directory, and media type, and requires the current GitHub content SHA so stale edits fail instead of overwriting newer work. Campaign replacement creates a new asset URL and shows known references before mutation. Existing references retain their original media; choose Use media and save the project to adopt the replacement. Campaign users may dispatch changed-file optimization; full-repository optimization remains super-admin only.

Campaign-scoped media uploads require access to that campaign. Super admins can upload any campaign media and platform/default media; campaign admins can upload only media for campaigns they manage. Platform add-on and platform brand uploads stay super-admin only.

When a published content media block is removed, or a diary entry with media blocks is removed, the Worker compares the previous campaign data with the normalized draft being committed. Dashboard-owned files under the same campaign media directories are deleted from GitHub when they are no longer referenced anywhere else in that campaign. External URLs, shared/default assets, and campaign media still referenced by another block or field are preserved.

The Worker upload endpoint is source-preserving. It validates type, size, campaign scope, directory, and filename, but it does not run native image optimizers or FFmpeg. For image and video uploads, the Worker dispatches the **Optimize dashboard media** GitHub Actions workflow with `scope=changed` after the GitHub commit succeeds. The workflow automatically publishes validated lossless image compression, smaller responsive image sizes, and the refreshed manifest. Video originals remain available; transcoding is a separate reviewed local operation.

Campaign archive moves are repository-side for the same reason. In local dev, the Worker calls the local repo helper when `ADMIN_LOCAL_REPO_WRITES_ENABLED=true`; in production, the dashboard dispatches the **Archive campaign** workflow after super-admin authorization, and the workflow validates the slug before moving campaign source and campaign-owned media into `archive/campaigns/<slug>/`.

Retry the workflow with `scope=changed` to process pending uploads, or `scope=all` to reprocess all source images. Changed scope uses source hashes and missing sizes instead of relying on the latest commit. Both scopes preserve intentionally skipped derivatives that would be larger than their source. `npm run media:manifest` rebuilds the index without processing binaries. Local commands and the reviewed video workflow are documented in [Performance](PERFORMANCE.md#media-optimization).

### Source image preservation during optimization

The optimizer and release validator use the same decoded-image inspection. A smaller candidate replaces an original only when pixels, dimensions, orientation, aspect-ratio evidence, and animation timing match. Candidates that change that evidence are discarded with a skip reason; the original remains authoritative and responsive derivatives can still be generated. FFmpeg and ffprobe are required for source replacement. The release validator remains an independent final check of the complete patch.

Use meaningful alt text for images that communicate content. Decorative backgrounds can use empty alt text in the public templates.

## Security And Accessibility Guardrails

The dashboard follows these project rules:

- Browser controls are usability aids; Worker validation is authoritative.
- All mutations require a valid admin session and CSRF header.
- Role and campaign scoping are enforced server-side.
- Secrets are never stored in `_config.yml`, campaign YAML, dashboard drafts, KV user records, or GitHub commits.
- Preview access emails are stored only in short-lived Worker KV allowlists, not in campaign Markdown, public JSON, sitemap output, or generated page metadata.
- Changes that add bulk messaging, marketing distribution, analytics, role changes, public visibility, or new data retention require the [Ethical Risk review](./ETHICAL_RISK.md).
- Use shared admin label/help components for new fields.
- Hidden editor chrome is not keyboard-reachable.
- Sortable tables expose `aria-sort`.

See `docs/SECURITY.md` and `docs/ACCESSIBILITY.md` for the detailed standards.

## Testing

Useful focused checks:

```bash
node --check assets/js/admin-dashboard.js
npx vitest run tests/unit/admin-dashboard.test.ts
npm run test:e2e:headless:podman -- tests/e2e/admin-dashboard.spec.ts --project=chromium
```

Use the broader gate before merge when dashboard changes affect Worker behavior, public rendering, or shared config:

```bash
./scripts/pre-merge-regression.sh
```

## Troubleshooting

### Unable To Start Admin Sign-In

Check:

- the Worker is running
- `CORS_ALLOWED_ORIGIN` matches the site origin
- the email appears in the active KV directory or, when no directory exists, in the active [private fallback](SECURITY.md#private-admin-recovery)
- local secrets exist in `worker/.dev.vars`
- if Turnstile is enabled, `_config.yml` has `admin.turnstile_site_key` and the Worker has `TURNSTILE_SECRET_KEY`
- if launch reminder Turnstile is enabled, `_config.yml` has `launch_reminders.turnstile_site_key` and the Worker has `TURNSTILE_SECRET_KEY` or `LAUNCH_REMINDER_TURNSTILE_SECRET_KEY`
- if testing locally with Turnstile enabled, use Cloudflare's test keys or set `ADMIN_TURNSTILE_BYPASS=true` only in a local/test Worker environment

### Changes Do Not Appear On The Public Site

Dashboard publish actions commit to GitHub and start the normal deploy path. Wait for the deploy to finish, then hard refresh. Local browser drafts do not affect the public site until published.

### Worker Settings Look Stale

The supported entry points run `scripts/sync-worker-config.rb` automatically. If you edited `_config.yml` or `_config.local.yml` directly and are checking `worker/wrangler.toml` before restarting the stack, run:

```bash
npm run sync:worker-config
```

### A Campaign Shows Empty Or Missing Data

Check the campaign Markdown front matter and the Worker settings response. Invalid YAML or unsupported field shapes can prevent fields from rendering correctly in the dashboard.

### Reports, Supporters, Or Analytics Show Missing Index Messages

Dashboard read endpoints rely on `campaign-pledges:{slug}` indexes and intentionally do not fall back to expensive namespace scans. Run the projection repair/rebuild tooling explicitly when an old campaign is missing its index.


### Shared editor rendering and feedback

The dashboard and Worker preview use the pinned Platform editor codec for inline
Markdown, including italic text nested inside bold text. Pool retains campaign
block rendering and URL validation. The public Ruby filter has a parity test for
nested emphasis. Shared Design Core mixins provide editor control containment,
long-filename wrapping, open-panel stacking, spacing, and responsive preview media.

Pasting rich text honors explicit font weights, including Google Docs' normal-weight
`<b>` wrapper, so only text marked as bold in the source becomes bold. Text blocks preserve
supported inline emphasis, lists, and links; external fonts, colors, and unsafe HTML
are stripped by the paste sanitizer.
Pasting inside existing paragraph or emphasis text uses the enclosing Text block,
preserving paragraph boundaries through Save and reopening the editor.

Image uploads keep a tab-local preview keyed by the returned repository path.
Hero images and editor blocks stay visible before the new asset reaches the public
site, including after project Save. Sandboxed mobile previews receive bounded
image thumbnails. Save/Publish payloads contain canonical repository paths only;
object URLs and data thumbnails are never saved as campaign content. Logout clears
these previews. Reloading loses the local cache, so unpublished assets still need
the normal static deployment before their public paths can load in another tab.

Request failures use Platform's readable English/Spanish feedback defaults, with
Pool's localized campaign/diary field names. For example, `longContent[0].src`
appears as the source field in content block 1. Known validation reasons give an
actionable message; unknown provider errors use a localized request-status
fallback. Original diagnostics remain on the caught error's `rawData` for debugging
and are not displayed directly. Creator-authored titles are not translated.
Missing alt text remains an advisory notice and cannot prevent Save or Publish.

### Shared block editor ownership

The dashboard uses Platform Admin Shell 0.15.1's `block-editor-browser` composer
for the block model, toolbar, ordering, type changes, alignment, slash insertion
and event routing. The pinned module and classic script share one implementation.
An older editor cleanup cannot detach a newer active binding. The dashboard
retains its field/media controls, URL and clipboard policy, data
projection, preview, save and publish workflow. Upgrading this dependency requires
the editor characterization tests and browser dashboard suite; rollback reverts
the adapter and Platform gitlink together.
