# Worker API

This is the endpoint reference for contributors and operators integrating with
the Pool Worker. It consolidates the route examples previously spread across
the architecture and component guides. The handlers in
[`worker/src/index.js`](../worker/src/index.js) and
[`worker/src/routes/`](../worker/src/routes/) are authoritative; this is a guide
to the documented integration routes, not a generated inventory of every handler.

## Troubleshoot a pledge

Use a redacted order reference, campaign slug, environment and timestamp.
Keep bearer tokens, complete management links, email addresses, secrets and
provider payloads out of reports. The [payment guide](PAYMENT_PROCESSOR.md)
owns reconciliation and recovery operations.

| Symptom | Check first | What to do with the result |
| --- | --- | --- |
| Supporter saved a card but sees no pledge | Compare the checkout summary with verified completion and the stored campaign pledge. | A card setup alone does not establish persistence. Use the existing status/recovery path before considering another checkout. |
| One checkout has several campaign records | Match each record to the selected campaign and order. | Multiple campaigns settle independently. Check the campaign and provider evidence before identifying a duplicate. |
| A limited tier looks available but checkout refuses it | Compare the exact tier with coordinator reservations and the public inventory projection. | A cached count can lag. Never edit KV to force a claim. |
| Totals differ between the cart and campaign progress | Compare the campaign share, platform add-ons, tip, shipping and tax. | Follow [money and inventory](ARCHITECTURE.md#money-and-inventory). Inspect `coverage`, `dataVersion` and `sourceUpdatedAt` for a regional tax fallback. |
| A funded campaign has a pending or failed payment | Check the platform-local deadline, settlement lock, saved attempt and matching Stripe outcome. | Resolve an unknown payment before retrying. A missing email or stale report cannot establish a failed charge. |
| A confirmed pledge has no receipt | Inspect the [email outbox](EMAIL.md), retry state and suppression rules. | Recover the message independently of the pledge and charge. |

For a local reproduction, start with the [focused tests](TESTING.md#choose-a-test-by-change).
For production, separate diagnosis from actions that can reserve stock, charge
a card, send mail or publish content.

## Campaign working copies

`GET /admin/campaigns/draft?campaignSlug=<slug>` returns the editable content and
`baseRevision`, `hasWorkingCopy`, `isPublished`, `hasUnpublishedChanges`, `savedAt`,
and the current admin’s active preview link. `GET /admin/settings?working=true`
returns campaign fields from the same saved working copy and includes its revision
in each campaign section’s `workingCopy`. Both require campaign-scoped admin access
and remain private/no-store; draft files never enter the public campaign catalog.

`POST /admin/campaigns/draft` requires campaign-editor permission, CSRF, a matching
`baseRevision`, and `intent: "save"` or `"publish"`. Its JSON body is capped at 512 KiB;
media uses the existing bounded upload endpoints. Save accepts `campaignSlug`,
`draft: { title, shortBlurb, longContent }`, and `changes` using the existing settings
change format. Every change must belong to that slug; `settingsRevision` must match
when settings changes are present. The Worker validates the merged candidate,
including featured-tier references, and commits one `_campaign_drafts/<slug>.md`
file. It does not write public campaign data, send invitations, or delete media.

Publish accepts the slug and saved revision, verifies that public authoring fields
still match the working copy’s base, and promotes only authoring fields into the
current `_campaigns/<slug>.md`. It preserves runtime/settlement fields, sets
`published: true`, `preview_only: false`, and `visibility: public`, and requests a
rebuild. Title, ordered valid dates, and a positive goal are required. Both actions
return the updated working-copy status and reject stale revisions with HTTP 409
`campaign_revision_conflict`. The local repo helper implements the same revision
precondition with serialized atomic file replacement.

Production publish also returns `repositoryMode` and `deployment: { commitSha, requestedAt, triggered }`. The Pages dispatch receives the immutable saved revision. `GET /admin/campaigns/deployment?campaignSlug=<slug>&commitSha=<40-character-sha>&requestedAt=<timestamp>&runId=<optional-id>` requires read access to that campaign and returns private/no-store workflow status and build/deploy phases. Tracking reads GitHub only; it never retries a publication or sends email. A missing run remains requested, and a mismatched commit/workflow is rejected. Local publication returns no production tracking coordinates.

Protected preview publishing accepts optional `workingRevision` and
`preserveLinks: true` from the current dashboard. A stale working revision fails;
active links retain their original token and expiry while new invitations are
added within the existing reviewer limit. Preview reads the latest saved working
copy. Legacy content/settings publishing endpoints remain supported for open older
dashboards; a public edit through those paths causes a conflicting draft Publish
to fail rather than overwrite it.


## Authentication and Related Runbooks

Browser dashboard routes use role-scoped sessions and CSRF/origin checks.
Supporter routes verify the order-scoped magic-link token against pledge truth.
Operator routes require the applicable admin credential; scoped settlement and
broadcast secrets override the general fallback on their respective routes.
Examples use placeholders. See [Security](SECURITY.md) for authentication and
private-cache rules.

[Payment Processor](PAYMENT_PROCESSOR.md) owns checkout, settlement,
reconciliation, and recovery procedures. [Email](EMAIL.md) owns provider
configuration, delivery, consent, and suppression. [Dashboard](DASHBOARD.md)
owns the browser operating workflow. [Deployment](DEPLOYMENT.md) owns Actions
and post-deploy setup. A dry run or enqueue response is not provider delivery
or payment acceptance.

## Routes

### POST /address/check

Check optional `billing` and `shipping` objects containing `country`,
`postalCode`, `state`, and `city`. Known US ZIPs return `checked`, `postalCode`,
`states`, `stateMismatch`, and an optional `suggestedCity`; unknown/international
addresses return `{ "checked": false, "stateMismatch": false }`. A city suggestion
is advisory. This is not street/deliverability validation.

Requires a trusted storefront Origin, the standard JSON body-size limit, and
the existing tax rate limit. Responses are private/no-store. The lookup does
not persist addresses or call a third party. Canonical tax, shipping and checkout
requests independently reject known ZIP/state conflicts; this feedback endpoint
cannot authorize payment.

### POST /checkout-intent/start
Canonicalize the first-party cart payload and create a Stripe setup-mode Checkout Session for a new pledge.

```json
{
  "campaignSlug": "hand-relations",
  "items": [
    { "id": "hand-relations__producer-credit", "quantity": 1 }
  ],
  "customAmount": 0,
  "email": "supporter@example.com",
  "tipPercent": 5,
  "shippingAddress": {
    "country": "US",
    "postalCode": "87120"
  },
  "shippingOption": "standard"
}
```

Returns either a custom-session bootstrap (`checkoutUiMode`, `sessionId`, `clientSecret`, `publishableKey`, `orderId`, `statementNames`) or a hosted fallback URL.
The display-only `statementNames` array contains the distinct card suffixes
from published campaigns. The Worker ignores client-supplied statement names.

If the browser already has a billing tax destination, it can also include `billingAddress` in that payload so the final checkout quote does not have to fall back to shipping-only tax destination rules.

The Worker rebuilds tier, bundle add-on, custom-support, shipping, and subtotal state from first-party cart items, validates campaign state and inventory, signs a short-lived checkout snapshot, reserves scarce inventory for limited tiers before the payment step completes, and confirms those reservations when the pledge is actually persisted. For physical pledges or physical add-ons, shipping is Worker-calculated from destination plus campaign/item shipping metadata, using USPS live quotes when available and deployment or campaign fallback rates when not.

When a pledge qualifies for shipping upgrades, the Worker also persists the selected limited delivery option (`standard`, `signature_required`, or `adult_signature_required`) so the cart, Manage Pledge, stored pledge total, and supporter emails stay aligned.

Limited-tier reservations and claims are serialized through a per-campaign Durable Object coordinator before the KV inventory snapshot is updated, so concurrent checkout starts, retries, modifications, and webhook completions cannot oversell scarce rewards.

### POST /checkout-intent/abandon

Body: `{ "orderId": "pool-intent-..." }`.
Releases pending scarce-inventory reservations before editing or leaving checkout.
The expiring quote remains available for an already-completed Stripe setup to be
reconciled. Success and validation/rate-limit responses use the configured site
CORS origin and `private, no-store, max-age=0`, including local and fork origins.
The browser waits for successful release before preparing replacement payment fields.

### POST /checkout-intent/complete

Body: `{ "orderId": "pool-intent-...", "sessionId": "cs_..." }`.
Trusted-origin, per-order rate-limited completion of the existing Stripe setup session.
A `200` response with `persisted: true` confirms persistence without a further summary
read. A concurrent completion or a Stripe session still marked open returns
`409` with `retryable: true`. Expired sessions and verification failures stop
automatic completion. This route does not charge the supporter.

A persisted pledge, or a confirmed bundle with a matching saved session ID, returns
`persisted: true` without a Stripe lookup. Older bundles use Stripe session verification.

### GET /checkout-intent/summary?orderId={orderId}

Returns a private, non-cacheable summary. A saved quote has `persisted: false` and
`pledgeStatus: "pending"`; only persisted pledges/confirmed bundles return
`persisted: true`. An absent quote or pledge returns `404`.

### GET /pledges?token={token}
Get the pledge(s) authorized by a magic link token.

Current behavior: the token returns only its own authorized order.

### GET /pledge?token={token}
Read pledge details for magic link management page.

If the token is valid but its pledge record no longer exists, this route returns `404` instead of synthesizing a placeholder pledge.

**Response:**
```json
{
  "campaignSlug": "hand-relations",
  "orderId": "xxx",
  "email": "backer@example.com",
  "amount": 5000,
  "tierId": "producer-credit",
  "pledgeStatus": "active",
  "canModify": true,
  "canCancel": true,
  "canUpdatePaymentMethod": true,
  "deadlinePassed": false
}
```

**Status values:** `active`, `cancelled`, `charged`, `payment_failed`

**Flag logic:**
- `canModify` / `canCancel`: `true` only if `pledgeStatus === 'active'` AND `!charged` AND deadline not passed
- `canUpdatePaymentMethod` is true for uncharged pledges unless canceled or on a payment recovery hold. Eligible card updates remain available after the deadline.
- `canPay` appears only as `true` for an eligible [corrected pledge](PAYMENT_PROCESSOR.md#recovering-one-of-two-failed-pledges) when on-site Checkout is enabled. The Worker rechecks eligibility at `POST /pledge/recovery/start`.
- `deadlinePassed`: `true` if campaign deadline has passed in the platform timezone

### POST /pledge/cancel
Cancel an active pledge.

```json
{
  "token": "magic-link-token",
  "orderId": "pool-intent-abc123"
}
```

### POST /pledge/modify
Change tiers, quantity, or custom support for an active pledge.

```json
{
  "token": "magic-link-token",
  "orderId": "pool-intent-abc123",
  "newTierId": "sfx-slot",
  "newTierQty": 2,
  "addTiers": [{ "id": "frame", "qty": 5 }],
  "customAmount": 25
}
```

All fields except `token` are optional. Changes are tracked in the pledge's `history` array with `type: "modified"` entries that include tier state, bundle add-on changes, `customAmount`, shipping deltas, and any selected shipping option.

The Worker validates the requested order against the token payload and recalculates totals from stored pledge state plus campaign definitions. Same-price structural changes, such as an add-on variant swap, still count as real pledge changes for persistence and supporter email purposes.

### POST /stats/:slug/check
Run a read-only projection drift check for one campaign.

Requires admin auth and returns whether the stored campaign index, stats projection, and tier inventory projection are still in sync with active pledge truth.

### POST /admin/projections/check
Run the same read-only drift check across all campaigns.

This is the Worker-side endpoint that powers [`scripts/check-projections.sh`](../scripts/check-projections.sh) and the newer mutable-pledge smoke assertions.

### POST /pledge/payment-method/start
Start a Stripe session to update payment method.

```json
{
  "token": "magic-link-token"
}
```

Returns either a custom-session bootstrap for the on-site `Update Card` flow or a hosted fallback URL.

### GET /share/campaign/:slug.png
Return a public PNG share card for one campaign.

Optional query params:

- `lang=en|es` to localize campaign UI copy

The rendered card uses live campaign data, including current state, pledged total, goal progress, creator/category metadata, and the campaign's square `hero_image` as the embedded preview image. The Worker rasterizes the same SVG card design into PNG so social crawlers get a compatible image without losing the richer preview styling. Campaign pages use this crawler-friendly PNG route for `og:image` / `twitter:image` metadata unless a campaign explicitly provides a static `social_image`. The visible card does not print the campaign URL; the URL remains available through the surrounding Open Graph metadata.

### GET /share/campaign/:slug.svg
Return the same campaign share-card concept as SVG for internal preview/debug tooling. Use the PNG route for public social metadata because some external crawlers reject SVG images.

### POST /webhooks/stripe
Handle `checkout.session.completed`:
- Extract `payment_method` and `customer` from SetupIntent
- Fetch `supportItems`, `customAmount`, and additional tiers from temp KV when needed
- Store one pledge per campaign in KV with status `active` (includes support items, custom amount, shipping fee, tip, and shipping address)
- Update live stats (pledgedAmount, tierCounts, supportItems)
- Confirm held limited-tier reservations, or claim through the serialized coordinator if the pledge predates reservation-aware checkout start
- Generate magic link token
- Send campaign-specific supporter confirmation email(s)

Webhook idempotency is committed only after successful pledge persistence so transient failures can retry safely.

### POST /webhooks/resend
Resend/Svix webhook endpoint for delivered, bounced, complained, failed, and suppressed events. Requires `RESEND_WEBHOOK_SECRET`, verifies the raw request body and timestamp, deduplicates `svix-id`, updates privacy-minimized delivery state, and hashes recipients before local permanent-bounce/complaint suppression.

### GET or POST /campaign-email/unsubscribe?t={token}
Signed campaign-scoped unsubscribe for diary, milestone, and live announcement mail. RFC 8058 POST returns a blank success response; browser GET returns a no-store confirmation page. The stored preference is an email hash and does not suppress transactional pledge/payment email.

### POST /film/stripe-summary
Server-to-server Film adapter for summary-only Stripe aggregates. Requires `Authorization: Bearer <FILM_STRIPE_SUMMARY_ADAPTER_SECRET>`, `dataBoundary: "summary_only"`, `source: "pool"`, and mapped campaign slugs in `mappedRefs`. The response is limited to aggregate money/count fields, mapped-ref counts, status, generated timestamp, and currency. It does not return supporter emails, payment intent IDs, charge IDs, balance transaction IDs, or card/payment-method data, and it writes a metadata-only admin audit event.

### POST /tax/quote
Return a Worker-calculated tax preview for cart / checkout UI.

```json
{
  "subtotalCents": 1000,
  "shippingCents": 300,
  "billingAddress": {
    "country": "US",
    "postalCode": "80205",
    "state": "CO"
  }
}
```

The current browser flow uses this for provisional cart / custom-checkout tax display. It is same-origin protected, rate limited, and intended for first-party UI previews rather than public third-party use.

If the payload does not include enough destination detail for the configured provider, the Worker can return a provisional/no-tax-result response and let the browser keep displaying `--` until checkout has a better billing or shipping destination.

### POST /launch-reminders
Save a public launch reminder signup for an upcoming campaign.

```json
{
  "campaignSlug": "their-love",
  "email": "supporter@example.com",
  "preferredLang": "en",
  "consent": true,
  "turnstileToken": "optional-widget-token"
}
```

The endpoint is enabled by `LAUNCH_REMINDERS_ENABLED`, accepts only upcoming campaigns, requires explicit consent, rate limits by IP, and verifies Cloudflare Turnstile when a reminder or shared Turnstile secret is configured. Signup records are campaign scoped and deduped by a normalized email hash, so refreshing or submitting again updates one active reminder instead of creating a list of duplicates.

### GET /launch-reminders/unsubscribe?t={token}
Suppress a campaign-scoped launch reminder.

The token is signed by `LAUNCH_REMINDER_TOKEN_SECRET` or the `MAGIC_LINK_SECRET` fallback, and it only authorizes the campaign/email hash encoded in the token. The unsubscribe path marks the signup unsubscribed, writes a suppression marker, and returns a noindex/no-store HTML response.

Launch reminder dispatch is scheduler-driven: when a campaign becomes live, the daily lifecycle pass queues one dispatch job; minute-level scheduled runs drain that job in bounded batches. Each recipient gets a per-campaign sent marker before the job advances, and email delivery uses the existing `sendLaunchReminderEmail` helper in `worker/src/email.js`, the shared Resend payload builder, and `UPDATES_EMAIL_FROM`.

### GET /admin/observability/webhooks?days=2
Admin-only webhook observability summary.

Returns recent per-day webhook delivery counts, outcomes, event-type rollups, duration stats, and a short recent-event window for debugging retries, signature failures, and unexpected traffic spikes.

### GET /admin/observability/performance?days=2
Admin-only sampled performance summary.

Returns sampled wall-clock timings for key mutation routes such as checkout start, checkout completion, Manage Pledge writes, shipping quotes, and checkout abandon. This is intended as a tuning aid for the deployed `cpu_ms` cap, not as a high-cardinality tracing system.

### Browser Admin Dashboard

The private `/admin/` and `/es/admin/` shells use cookie-backed Worker routes instead of exposing `ADMIN_SECRET` in browser code:

- `POST /admin/auth/start` verifies Cloudflare Turnstile first when `TURNSTILE_SECRET_KEY` is configured, then sends a short-lived localized magic link for an authorized admin email. Deployed Workers email the link through Resend; local development may expose the link in the JSON response only for localhost/test setups or explicit `ADMIN_EXPOSE_LOGIN_LINK=true`.
- `POST /admin/auth/exchange` exchanges that one-time token for the `pool_admin_session` cookie
- `GET /admin/session` reads the current session without refreshing or writing it
- `POST /admin/logout` clears the session
- `GET /admin/dashboard/summary` reads role-scoped campaign summaries
- `GET /admin/settings` reads a role-scoped settings/config snapshot for the dashboard. Its `cardStatement` object supplies the preview prefix (empty if unavailable), suffix `maxLength`, automatic name limit `defaultLength`, validation `pattern` and platform `fallback`.
- `POST /admin/settings/preview` validates settings changes without publishing
- `POST /admin/settings/logo-upload`, `POST /admin/settings/image-upload`, `POST /admin/settings/audio-upload`, and `POST /admin/settings/video-upload` stage dashboard uploads through the same GitHub-backed publish path as their owning settings/content fields; image/video uploads request the **Optimize dashboard media** workflow with `scope=changed` after commit, while native image optimization and video transcoding still run in the repository media pipeline rather than inside the Worker
  - Video uploads accept a raw binary body with `Content-Type: video/mp4`, `video/webm`, or `video/quicktime`. Query parameters carry `filename`, `size` (exact bytes), `kind`, `campaignSlug`, and optional `collection`, `fieldPath`, `filenameBase`, `replaceGithubPath`, and `replaceSha`. The limit is 100,000,000 file bytes; metadata is limited to 8,192 URL-query characters. Session and CSRF authorization precede reading video bytes. The Worker verifies the actual streamed length against `size` and, when present, `Content-Length`, then streams base64 JSON to GitHub with a ten-minute deadline and a bounded response. Invalid/truncated streams cannot complete the GitHub JSON document; redirects and automatic write retries are prohibited. Success retains the existing path/SHA/processing response shape and reports the exact byte count.
  - Images, audio, and logos use JSON/base64 requests. File limits are 8 MiB, 25 MiB, and 512 KiB respectively, including the GitHub write; request-body limits are 12 MiB, 36 MiB, and 1 MiB to accommodate encoding and metadata. Oversized bodies return `413`; a decoded file above its media limit returns `400` before any provider write. General GitHub text operations retain their separate default bound.
  - Legacy JSON/base64 video requests remain supported within a 12 MiB request-body limit for older tabs. Full-size uploads require the binary format; deploy the Worker before refreshing Pages.
- `POST /admin/settings/publish` validates and publishes platform settings, platform add-ons, campaign variables, and campaign structured data through GitHub-backed commits
- The browser remembers dashboard tab/subtab context locally across reloads; this restoration does not call a Worker route and does not write KV or GitHub state
- `POST /admin/users` saves dashboard-managed admin users directly to `admin-users:v1` in Worker KV and emails newly created users sign-in instructions when Resend is configured
- `POST /admin/campaigns/create` lets super admins create preview-only campaigns through the GitHub-backed campaign source path, optionally assign existing/new campaign users in `admin-users:v1`, email assigned users the admin dashboard link, and record an audit event. Assignments are additive; unrelated existing users, including unassigned users, are preserved. A failed campaign file write leaves users unchanged and sends no assignment email.
- `POST /admin/campaigns/archive` lets super admins archive non-live campaigns locally in dev or by dispatching `.github/workflows/archive-campaign.yml` in production; the Worker validates CSRF, role, slug, campaign existence, and effective state, records an audit event, and moves campaign source/media through the dev repo helper or GitHub Actions
- `POST /admin/campaign-preview/publish` lets super admins and assigned campaign users publish a protected preview, stores the publishing admin plus optional reviewer emails in `campaign-preview-reviewers:{slug}` with a 24-hour TTL, returns a signed dashboard preview link for the publishing admin, sends signed links to optional reviewers, writes only preview flags to campaign Markdown, and records an audit event
- `GET /admin/campaign-preview/:slug` returns a private/no-store full campaign page preview payload with campaign fonts/media embeds and read-only pledge controls when the requester has an authorized admin session or a valid reviewer token whose email is still on the 24-hour KV allowlist
- `GET /admin/analytics` reads role-scoped pledge-derived revenue, status, language, referral, UTM source/medium/campaign/content, and campaign/platform split metrics without writing analytics state; dashboard currency presentation keeps exact cents
- `GET /admin/plan-usage` lets super admins load Cloudflare and Resend plan usage from provider APIs without exposing provider tokens to the browser or writing KV state; the dashboard loads it automatically when Settings -> Plan usage is opened
- `POST /admin/analytics/stripe-financials/backfill` lets super admins backfill actual Stripe fee/net values from Stripe balance transactions for charged pledges, using campaign pledge indexes instead of KV list scans
- `POST /pledge/recovery/start` takes the signed Manage Pledge `token`, `orderId` and expected `amount` in cents from the trusted site. For the verified held original with `canPay: true`, it returns a private, uncached custom Checkout client secret and publishable key. The supporter confirms separately. See [duplicate recovery](PAYMENT_PROCESSOR.md#recovering-one-of-two-failed-pledges).
- `POST /admin/reconciliation/:slug/withdraw-duplicate` requires a super-admin session and CSRF. For two unpaid orders use `failedPair: true`, `supporterEmail` and `mode: preview`. Repeat with `mode: apply`, the preview's `orderId`, `keptOrderId`, `keptAmount` and `expectedAmount` equal to the preview's `amount` in cents. The private result contains a sensitive hosted checkout URL and Unix expiry. When `canEmail` is true, `mode: email` with the same verified IDs, email and amounts queues one corrected payment request without applying changes again. Check `queued` and `deduped` before reviewing delivery. See [duplicate recovery](PAYMENT_PROCESSOR.md#recovering-one-of-two-failed-pledges) for safeguards and the separate paid-original flow.
- `GET /admin/reconciliation/:slug` reads stored campaign payment breaks; CSRF-protected super-admin `POST` runs bounded pledge/Stripe/settlement reconciliation without KV namespace scans
- `POST /film/stripe-summary` exposes Film-facing Pool aggregates only after bearer adapter auth; mapped refs are campaign slugs, and the response stays summary-only
- `GET /admin/content/campaign?campaignSlug=...` loads role-scoped campaign content into the browser editor without persisting a draft
- `POST /admin/content/preview` validates and renders role-scoped campaign content drafts without publishing, auditing, or writing KV
- `POST /admin/content/publish` validates the same draft, updates the campaign Markdown file through GitHub, triggers the normal rebuild workflow, and writes one audit event
- `GET /admin/supporters?campaignSlug=...` reads campaign-scoped supporter rows from `campaign-pledges:{slug}` only; dashboard amount presentation keeps exact cents
- `GET /admin/reports/campaign-runner/preview?campaignSlug=...&reportType=pledge|fulfillment` previews shared campaign-runner report output without sending email or writing markers
- `GET /admin/reports/campaign-runner.csv?campaignSlug=...&reportType=pledge|fulfillment` downloads the same shared report CSV without sending email or writing markers
- `GET /admin/marketing/referrals?campaignSlug=...` lists saved campaign referral codes without writing or scanning pledge truth
- `POST /admin/marketing/referrals` explicitly saves or updates a campaign referral code with CSRF protection and one campaign-scoped KV write
- `DELETE /admin/marketing/referrals` explicitly deletes a saved campaign referral code with CSRF protection and one campaign-scoped KV write
- `GET /admin/marketing/draft?campaignSlug=...&surface=marketing|blast`, `POST /admin/marketing/draft`, and `DELETE /admin/marketing/draft` provide explicit shared Marketing/Blast draft load/save/clear with 7-day TTLs, revision conflict protection, and one campaign-scoped KV write only on save/clear
- `GET /admin/media/library?campaignSlug=...` lists existing campaign images for WYSIWYG image blocks through GitHub directory reads; campaign users stay campaign-scoped, and super admins may also see shared/default images
- `GET /admin/abandoned-checkout/health?campaignSlug=...` reads aggregate abandoned-checkout reminder health without KV lists; admin-created suppression outcomes include the suppressed email so campaign admins can clear them from the recent outcomes table
- `POST /admin/abandoned-checkout/suppression` and `DELETE /admin/abandoned-checkout/suppression` explicitly set or clear campaign-scoped abandoned-checkout reminder suppression with CSRF protection, hashed email identifiers, audit events, and bounded KV writes
- `GET /abandoned-cart/resume?t=...` verifies a signed resume token, reads the short-lived `abandoned-cart-resume:{orderId}` snapshot created after a reminder sends, and returns only sanitized cart/contact draft data so the browser can start a fresh checkout session
- `GET /admin/marketing/announcements?campaignSlug=...` reads recent sent Blast history from bounded admin-audit records for the selected campaign
- `POST /admin/marketing/announcement` dry-runs, test-sends, or live-sends a Campaigns -> Blast message with dashboard session, CSRF/origin checks, indexed-audience validation, matching dry-run hash enforcement for live sends, and one audit write after dispatch
- `GET /admin/add-ons/inventory` reads platform add-on baseline, sold, remaining, and override state for super admins
- `POST /admin/add-ons/inventory` explicitly sets, restocks, or resets platform add-on inventory baseline overrides with CSRF protection and audit logging

Normal dashboard reads, supporter filters, pagination, pledge-derived analytics, marketing referral lists, abandoned-checkout health, media-library picker loads, report previews, CSV downloads, content loads, protected preview payload reads, content previews, Blast dry runs, and local editor drafts are designed to add zero KV writes and zero KV list operations. Plan usage loads are also KV read-only, but intentionally call Cloudflare and Resend provider APIs once when a super admin opens Settings -> Plan usage. Browser-initiated user saves, marketing referral saves, shared draft saves/clears, scoped abandoned-checkout suppression mutations, live Blast sends, content publishes, preview publishes, new campaign creation, campaign archive operations, and inventory changes are explicit mutations: user saves write `admin-users:v1`, referral saves write one campaign-scoped referral list, shared draft saves write one 7-day draft record, scoped reminder suppressions write/delete one suppression record plus audit/health updates, live Blast sends write one audit event after dispatch, content publishes commit to GitHub, trigger the rebuild workflow, and write one audit event, preview publishes write one short-lived `campaign-preview-reviewers:{slug}` access allowlist plus one audit event, new campaign creation may write `admin-users:v1` plus one audit event in addition to the campaign file write, and archive writes one audit event while local dev or `.github/workflows/archive-campaign.yml` moves source/media into `archive/campaigns/<slug>/`. Abandoned-checkout reminder sends also write one short-lived `abandoned-cart-resume:{orderId}` record so the signed email CTA can restore a sanitized browser checkout draft without adding queue scans. If an older campaign is missing its `campaign-pledges:{slug}` projection, dashboard read endpoints return zero rows or a non-blocking missing-index notice instead of falling back to a namespace scan; run the existing projection repair/rebuild tools explicitly when that happens.

Admin auth starts/exchanges and browser-admin mutations are rate limited through the `RATELIMIT` binding and return private/no-store failures when throttled. Normal authenticated reads such as session checks, dashboard summaries, supporter filters, report previews, analytics views, and content previews are intentionally not KV-rate-limited. Magic-link login tokens are one-time use, and session reads do not refresh near-expiry sessions or clean up expired sessions on the read path. Cookie-backed admin mutations require both the session CSRF token and a trusted same-site `Origin`/`Referer` or non-cross-site fetch context before durable writes.

When `TURNSTILE_SECRET_KEY` is configured, `POST /admin/auth/start` verifies the Cloudflare Turnstile challenge before sending magic-link email. Keep that protection on the submit path only so it does not add dashboard pageview or typing-time KV writes.

Platform add-on inventory uses `_config.yml` as the configured baseline, optional `add-on-inventory-overrides` KV state for operator restocks, and `add-on-inventory-sold:v1` for sold counts derived from saved pledge truth. Admin inventory page views do not load the inventory table automatically; the super-admin inventory read is explicit and uses the sold-count projection after bootstrap, while set/restock/reset actions write only the override state plus an audit event.

The marketing-tool slice keeps campaign URL building, UTM/referral parameters, embed-builder shortcuts, local field preferences, QR previews/downloads, and unsaved field edits in browser state. Saved referral codes and shared drafts are separate: referral listing is read-only, referral saves and shared draft saves are explicit campaign-scoped KV mutations, and stale shared-draft saves fail on revision mismatch. Referral/UTM performance reporting belongs to Analytics and stays read-only. Blast local edits remain browser-local unless explicitly saved as a shared draft; image upload is an explicit GitHub-backed media mutation before test/live sends, dry runs use the campaign pledge index without KV lists or writes, and live sends write only the required audit event after dispatch.

### POST /admin/broadcast/diary
Send diary update notification to all campaign supporters. Requires `x-admin-key` header.

```json
{
  "campaignSlug": "hand-relations",
  "diaryTitle": "Week 3 Update",
  "diaryExcerpt": "Optional preview text...",
  "dryRun": true  // Set to true to preview recipients without sending
}
```

### POST /admin/diary/check
Check all campaigns for new diary entries and broadcast them automatically. Called by GitHub Actions after deploy. Requires `Authorization: Bearer {ADMIN_BROADCAST_SECRET}` when the scoped broadcast secret is configured, otherwise `Authorization: Bearer {ADMIN_SECRET}`.

If Cloudflare zone security challenges the GitHub Actions request before it reaches the Worker, set a repository secret named `DIARY_CHECK_BYPASS_SECRET` and add a Cloudflare WAF skip rule for `POST /admin/diary/check` when `X-Pool-Diary-Check` matches that secret. Keep the Worker admin or broadcast secret enabled; the bypass header is only an edge-rule signal, not Worker authentication.

```json
{
  "dryRun": true  // Optional: preview without sending
}
```

Returns:
```json
{
  "success": true,
  "checked": 2,
  "newEntries": [
    { "campaignSlug": "...", "campaignTitle": "...", "date": "2026-01-15", "title": "..." }
  ],
  "sent": 10,
  "failed": 0,
  "errors": []
}
```

### POST /admin/broadcast/milestone
Send milestone notification to all campaign supporters. Requires `x-admin-key` header.

```json
{
  "campaignSlug": "hand-relations",
  "milestone": "one-third",  // "one-third", "two-thirds", "goal", or "stretch"
  "stretchGoalName": "Director's Commentary",  // Required for "stretch" milestone
  "dryRun": true
}
```

### POST /admin/milestone-check/:slug

Requires broadcast authorization. Use `?dryRun=true` to inspect thresholds and existing markers. With the production outbox enabled, a live check schedules resumable recipient work from canonical pledges. A successful scheduling response is separate from provider delivery. See the [email operations guide](EMAIL.md#recovering-interrupted-checkout-notifications).

### POST /admin/report/campaign-runner
Preview or manually send a campaign-runner report for one campaign. Requires `x-admin-key` header.

```json
{
  "campaignSlug": "hand-relations",
  "reportType": "pledge",   // "pledge" or "fulfillment"
  "dryRun": true,
  "markAsSent": false
}
```

Notes:

- `dryRun: true` returns recipients, row counts, filename, and marker status without sending
- omitting `markAsSent` defaults it to `true` for live sends so the matching scheduled run does not immediately duplicate the report
- automatic retries reuse scheduled outbox identities; explicit manual sends retain their existing payload-based deduplication, so `markAsSent: false` does not consume the scheduled report
- campaign recipients are current assigned campaign users plus front matter `runner_report_emails`, excluding `runner_report_excluded_emails`; previews, scheduled sends, and manual sends use the same resolution
- `reportType: "pledge"` is the daily live-campaign ledger report
- `reportType: "fulfillment"` is the one-time post-deadline shipment/export report
- report emails use short, emoji-free, deliverability-first subjects with the configured prefix plus report kind and campaign title
- daily pledge emails and campaign-scoped previews include campaign-only totals, allocated Stripe fees and the campaign amount after fees with explicit actual/estimated labels (see [Daily pledge summary](DASHBOARD.md#daily-pledge-summary)); emails also include a short momentum/coaching note
- pledge CSVs append current per-pledge fee source, whole Stripe fee, campaign fee share, and campaign amount after fees; the [daily pledge summary contract](DASHBOARD.md#daily-pledge-summary) defines the once-per-pledge ledger placement
- fulfillment sends split by fulfiller:
  - campaign-runner recipients get only the campaign-fulfilled rows
  - `platform.support_email` gets a separate platform-fulfillment email when platform rows exist
- fulfillment emails use a fulfillment-specific summary/body note rather than reusing the daily pledge-report summary
- fulfillment dry runs/report responses expose `campaignRowCount`, `platformRowCount`, and `platformRecipient`

Dry-run example:

```bash
curl -X POST https://pledge.dustwave.xyz/admin/report/campaign-runner \
  -H "Content-Type: application/json" \
  -H "x-admin-key: YOUR_ADMIN_SECRET" \
  -d '{"campaignSlug":"hand-relations","reportType":"pledge","dryRun":true}'
```

Manual send example:

```bash
curl -X POST https://pledge.dustwave.xyz/admin/report/campaign-runner \
  -H "Content-Type: application/json" \
  -H "x-admin-key: YOUR_ADMIN_SECRET" \
  -d '{"campaignSlug":"hand-relations","reportType":"fulfillment","dryRun":false,"markAsSent":true}'
```

Operational guidance:

- prefer `dryRun: true` first when checking a new campaign, recipient list, or customization change
- set `markAsSent: false` only when you intentionally want a manual send without consuming the scheduled-send marker
- deployment-wide behavior comes from `_config.yml` under `reports.campaign_runner`; assignments come from the effective admin-user store, while additional recipients and opt-outs use campaign front matter (see [Email](EMAIL.md#campaign-runner-reports))
- for fulfillment, validate both the runner and platform slices before sending if a campaign includes platform add-ons

### POST /test/email
Send a test email of any type. In test mode (`APP_MODE=test`), no auth required. In production, requires `x-admin-key` header.

```json
{
  "type": "supporter",  // See types below
  "email": "test@example.com",
  "campaignSlug": "hand-relations"
}
```

Valid types:
- `supporter` - Pledge confirmation (with sample pledge items)
- `modified` - Pledge modification (with sample pledge items)
- `payment-failed` - Payment failure (with subtotal/tax breakdown and pledge items)
- `charge-success` - Charge success (with subtotal/tax breakdown and pledge items)
- `diary` - Diary update notification
- `milestone-one-third` - 1/3 goal milestone
- `milestone-two-thirds` - 2/3 goal milestone
- `milestone-goal` - Goal reached
- `milestone-stretch` - Stretch goal unlocked

**Production usage:**
```bash
curl -X POST https://pledge.dustwave.xyz/test/email \
  -H "Content-Type: application/json" \
  -H "x-admin-key: YOUR_ADMIN_SECRET" \
  -d '{"email": "test@example.com", "type": "supporter", "campaignSlug": "hand-relations"}'
```


## Live Data and Operator Helpers

### GET /stats/:campaignSlug
Get live pledge statistics for a campaign.


### GET /live/:campaignSlug
Get the combined public live snapshot for a campaign.

**Response shape:**
```json
{
  "stats": { "pledgedAmount": 1200, "pledgeCount": 3 },
  "inventory": {
    "tiers": {
      "frame-slot": { "limit": 1000, "claimed": 2, "remaining": 998 }
    }
  }
}
```

Campaign pages and the Manage Pledge UI prefer this endpoint so cold loads burn one Worker request instead of separate `stats` and `inventory` reads. The browser then caches the result in `localStorage` for the configured TTL.

**Response:**
```json
{
  "campaignSlug": "hand-relations",
  "pledgedAmount": 380000,
  "pledgeCount": 42,
  "tierCounts": { "producer-credit": 10, "frame-slot": 32 },
  "goalAmount": 25000,
  "percentFunded": 15,
  "updatedAt": "2025-01-15T12:00:00Z"
}
```


### POST /stats/:campaignSlug/recalculate
Recalculate stats from all pledges in KV (admin only).

**Headers:** `Authorization: Bearer ADMIN_SECRET`


### POST /admin/rebuild
Trigger a GitHub Pages rebuild (for state transitions).

**Headers:** `Authorization: Bearer ADMIN_SECRET`

**Request:** `{ "reason": "campaign-state-change" }` (optional)


### POST /admin/marketing/announcement
Dry-run, test-send, or live-send a Campaigns -> Blast supporter email from the browser dashboard.

The browser route requires a dashboard session, CSRF/origin checks, campaign scope, and an indexed `campaign-pledges:{slug}` audience. Dry runs validate the exact subject/content/CTA/audience and return a `dryRunHash` without sending email, writing audits, or listing KV namespaces. Test sends go only to the signed-in admin. Live sends require the matching dry-run hash and write one admin-audit event after dispatch.

**Request:**
```json
{
  "campaignSlug": "worst-movie-ever",
  "subject": "Submissions close March 6th!",
  "content": [
    { "type": "text", "body": "The deadline is this Thursday at midnight in the platform timezone." }
  ],
  "ctaLabel": "Submit Your Reward",
  "ctaUrl": "https://example.com/submit",
  "dryRunHash": "required-for-live-send"
}
```


### POST /admin/broadcast/announcement
Legacy shared-secret operator endpoint for a custom announcement email with optional CTA link to all campaign supporters.

**Headers:** `Authorization: Bearer ADMIN_BROADCAST_SECRET` when configured, otherwise `Authorization: Bearer ADMIN_SECRET`
**Request:**
```json
{
  "campaignSlug": "worst-movie-ever",
  "subject": "Submissions close March 6th!",
  "heading": "Last call for submissions!",
  "body": "The deadline is this Thursday at midnight in the platform timezone.",
  "ctaLabel": "Submit Your Reward",
  "ctaUrl": "https://example.com/submit",
  "dryRun": true
}
```
**Response:** `{ success, campaignSlug, subject, sent, failed, errors }`

**Fields:**
- `subject` (required) — Email subject line body; delivery formats it as `{Subject} | {Campaign Title}`
- `heading` (optional) — Email heading (defaults to subject if omitted)
- `body` (required) — Message body text
- `ctaLabel` + `ctaUrl` (optional) — Adds a prominent button linking to the URL
- `dryRun` (optional) — Returns recipient list without sending


### POST /admin/recover-checkout
Recover a missed Stripe webhook by manually creating a pledge from a completed checkout session.

**Headers:** `Authorization: Bearer ADMIN_SECRET`

**Request:** `{ sessionId: "cs_test_..." }` or `{ orderId: "pledge-..." }`

**Response:**
```json
{
  "success": true,
  "message": "Pledge recovered from Stripe checkout session",
  "pledge": { ... },
  "stripeSessionId": "cs_test_..."
}
```

**Use case:** When local development misses a webhook (Worker wasn't running, Stripe CLI not forwarding, etc.), use this to recover:
```bash
curl -X POST http://localhost:8787/admin/recover-checkout \
  -H 'Authorization: Bearer YOUR_ADMIN_SECRET' \
  -H 'Content-Type: application/json' \
  -d '{"sessionId": "cs_test_abc123..."}'
```

---
