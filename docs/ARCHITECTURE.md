# Architecture

This guide is for contributors tracing how The Pool's site, Worker, providers,
and repository state fit together. Endpoint contracts live in
[Worker API](WORKER_API.md); provider operations live in the linked runbooks.

## System map

Follow a tier from the editor to settlement. A creator can save a revision,
a supporter can save a card, and a campaign can reach its goal at different
times. Check the record for the event you need to verify.

```mermaid
flowchart TB
    Admin["Private dashboard"] -->|save| Draft["_campaign_drafts"]
    Draft -->|publish after revision check| Git["_campaigns and repository settings"]
    Git --> Build["Jekyll, Liquid and Sass"]
    Build --> Pages["GitHub Pages"]
    Pages --> Browser["Supporter cart"]
    Pages -->|campaigns.json| Worker["Cloudflare Worker"]
    Browser -->|checkout| Worker
    Rates["Reviewed Platform tax data"] -->|bundled at release| Worker
    Worker -->|serialize critical changes| Coord["Durable Objects"]
    Worker -->|save pledge and projections| KV["PLEDGES KV"]
    Worker -->|card setup, later charge| Stripe
    Stripe -->|signed events| Worker
    Cron["Scheduled handler"] --> Worker
    Worker -->|email outbox| Resend
```

### Verify a published campaign

1. **Find the revision.** A dashboard save creates a working copy.
   [Publish](DASHBOARD.md#saving-and-publishing) checks that the public source
   still agrees with its base before promoting the authoring fields. A conflict
   requires comparing edits. Preserve the local recovery copy.
2. **Check the Pages artifact.** After a [local build](CONTRIBUTING.md#development-setup),
   inspect the public feed from the repository root. The command prints only
   the public slug, lifecycle state and source identifier.

   ```bash
   node --input-type=module <<'JS'
   import { readFileSync } from 'node:fs';
   const { campaigns } = JSON.parse(readFileSync('_site/api/campaigns.json', 'utf8'));
   console.table(campaigns.map(({ slug, state, source_blob_sha }) =>
     ({ slug, state, source_blob_sha })));
   JS
   ```

   Replace `SLUG` with the campaign slug. Compare `source_blob_sha` with
   `git hash-object "_campaigns/SLUG.md"` for
   the corresponding file at the revision you built. The [Jekyll hook](../_plugins/campaign_source_revision.rb)
   identifies the **file contents**. The Actions run identifies the **repository
   commit**. The two identifiers answer different questions.

3. **Check the reader.** [Campaign loading](../worker/src/campaigns.js) reads
   `SITE_BASE/api/campaigns.json`. Each Worker isolate can reuse its copy for
   60 seconds and can keep the last copy on a failed fetch. Inspect a failed
   upstream read before assuming a deploy will fix the problem.

Wrangler runs [build-entry.mjs](../worker/build-entry.mjs) to assemble a
bounded set of source blobs for the private editor and re-export the Worker
and coordinators from [src/index.js](../worker/src/index.js). This helper
does not publish drafts or provide the public campaign feed. Worker settings
take a separate path through [configuration sync](../scripts/sync-worker-config.rb)
and [Wrangler](../worker/wrangler.toml). Check [both release paths](DEPLOYMENT.md#verify-a-release)
after changing shared settings.

## Ownership and Sources of Truth

| Boundary | Owner |
| --- | --- |
| Public pages, localized routes, templates, and browser cart | Jekyll sources and `assets/` |
| Platform identity, catalog, and supported fork settings | `_config.yml`; `_config.local.yml` holds local overrides |
| Published campaign copy, tiers, goals, diary, and campaign add-ons | `_campaigns/` and repository media |
| Saved campaign working copies | `_campaign_drafts/`, excluded from public builds; same Markdown model and Git history |
| Prices, permissions, inventory decisions, pledge persistence, and settlement | Cloudflare Worker |
| Card data, payment methods, and charge processing | Stripe |
| Pledge records, projections, admin users, and operational markers | Worker KV, with serialized coordinators for critical mutations |
| Publication and source history | GitHub-backed commits and Actions, or the local repo helper in development |

The browser proposes state. The Worker resolves the current campaign/catalog,
validates availability, and computes authoritative totals. Normal creator edits
use the [dashboard](DASHBOARD.md); publishable changes write back to Git instead
of creating a second content catalog in KV. Save writes a working copy; Publish promotes its authoring fields to the canonical campaign. Public APIs and checkout never read working copies.

### Shared Foundations

Pool pins Dust Wave Platform and Dust Wave Jekyll Template by commit.
The [Platform pin test](../tests/unit/platform-pin.test.ts) lists the exact
package versions. Admin Shell supplies the block composer, table row controls,
field help and multi-item email fields. Site Shell provides campaign sharing
and checkout utilities. Tax Core provides postal and local rate data, and
Design Core provides mobile input sizing.
Platform supplies characterized Worker, admin, browser, design, build, release,
shipping, tax, inventory, media, test, and local product-video mechanics.
Jekyll Template supplies manifest-bound source-upgrade files whose runtime
copies remain checked into Pool. Neither dependency follows a moving branch
at build time.

Pool owns campaign and pledge models, routes, storage policies, content,
localization, credentials, provider decisions, deployment, and rollback. The
Jekyll Template is excluded from the public build and is never imported by the
Worker. See [Testing](TESTING.md) for pin and template-drift checks.

## Campaign and Pledge Lifecycle

Campaign state is `upcoming` → `live` → `post`. Jekyll computes the initial
state from campaign dates; browser and Worker paths enforce effective state
using the configured IANA `platform.timezone` / `PLATFORM_TIMEZONE`, including
DST. Upcoming campaigns offer launch reminders. Live campaigns accept pledges.
Post-campaign behavior uses the funding outcome and explicit late-support
rules; it must not display an ended campaign as live.

1. The supporter selects tiers, support items, custom support, or add-ons in the first-party cart.
2. `/checkout-intent/start` resolves canonical prices, tax, shipping, campaign state, and limited-tier reservations, then creates a setup-mode Stripe session.
3. The on-site payment sidecar saves a card. A hosted fallback remains available when required by the checkout configuration.
4. Webhook persistence and bounded browser recovery share a per-order completion coordinator and the verified quote to create one pledge per campaign. The browser waits for persistence before showing success and invalidates cached campaign totals afterward.
5. Order-scoped magic links let supporters manage active pledges. The deadline locks edits and cancellations.
6. After a funded campaign's deadline, the Worker schedules settlement and records charge outcomes. Supporters can update a card for eligible failures. [Corrected duplicate pledges](PAYMENT_PROCESSOR.md#recovering-one-of-two-failed-pledges) stay on hold for explicit payment of the retained balance.

### Money and Inventory

Campaign progress includes tiers, campaign support/custom amounts, and campaign
add-ons. Platform add-ons, platform tip, tax, and shipping are excluded.
Stored charge totals include subtotal, tip, tax, and shipping. Tax is resolved
through the configured [tax provider](TAX_CALCULATOR.md), and physical items use
the shared [shipping calculator](SHIPPING.md).

New or changed product/variant selections use current catalog prices. An
unchanged saved product/variant can retain its historical `unitPrice` through
quantity edits. Keep the amount bounds and campaign/platform split described
in [Add-on Products](ADD_ON_PRODUCTS.md) and
[Payment Processor](PAYMENT_PROCESSOR.md).

Limited-tier reservations and claims are serialized through a per-campaign
Durable Object; public inventory remains a KV projection. Settlement uses a
campaign coordinator lock, persisted intent, and deterministic Stripe
idempotency keys. Recovery must reconcile ambiguous old work before resuming;
pledge flags alone do not establish that a charge can safely be retried.

## Storage

| State | Role |
| --- | --- |
| `pledge:{orderId}` in `PLEDGES` | Canonical saved campaign pledge, item selections, totals, status, and history |
| Campaign index, stats, and inventory keys | Repairable projections for bounded reads and public display |
| Per-campaign Durable Objects | Reservation/claim serialization and settlement locks |
| `VOTES` | Supporter decisions, keyed by campaign, decision, and email so multiple pledges do not grant extra votes |
| `RATELIMIT` | Required abuse-protection counters |
| Admin users, temporary editor recovery records, preview access and mail/job markers | Runtime state with feature-specific scope and retention |
| Saved campaign Markdown | Git working copy in `_campaign_drafts/` until publication |

The [payment data model](PAYMENT_PROCESSOR.md#data-model) owns pledge fields,
item units, history semantics, and Stripe financial metadata.
[`config/pool-data-inventory.json`](../config/pool-data-inventory.json) is the
machine-readable key-family, classification, retention, and recovery inventory.
Use [Backup and Restore](BACKUP_RESTORE.md) when adding a durable state family.

Normal reads prefer `campaign-pledges:{slug}` over full namespace scans.
Stats and inventory recalculation can repair a stale campaign index; read-only
projection checks let operators inspect drift before choosing repair. Those
projections must not replace underlying pledge/payment truth.

## Supporter Access

Magic links carry an HMAC-signed order, email, campaign, and expiry payload.
Every protected read verifies the signature and expiry, then checks the real
pledge in KV. A valid token authorizes only its own order; a missing pledge
returns `404`. Token format, lifetime, revocation, admin sessions, and abuse
protection are owned by [Security](SECURITY.md).

## Front-End Pages

### `/campaigns/:slug/`
Campaign detail with tier buttons → first-party cart drawer

### `/campaigns/:slug/pledge-success/`
Post-persistence success page with confirmation + manage link

### `/campaigns/:slug/pledge-cancel/`
User left the payment step before completion (not the pledge itself)

### `/manage/`
Magic link landing page for pledge management:
- Reads `?t=...` token
- Fetches pledge details from Worker
- Shows pledge cards with state-dependent UI
- Groups projects into **Active** and **Closed** sections
- Sorts active cards with the most recent campaigns first
- Displays full breakdown: subtotal, optional The Pool tip, Worker-calculated tax, and stored shipping amount for the pledge, plus total
- Reads pricing labels and rates from shared config so cart UI, Worker totals, emails, and reports stay aligned for forks

**Pledge card states:**

| Status | UI Treatment |
|--------|-------------|
| `active` | Full edit controls (tier selection, support items, cancel button) |
| `active` + deadline passed | Locked badge + locked notice, read-only pledge controls, "Update Card" only |
| `charged` | Muted card, "✓ Successfully charged on {date}" notice |
| `payment_failed` with card updates enabled | Warning with **Update Payment Method** |
| `payment_failed` on a recovery hold | **Pay** with the amount due when `canPay` is true, otherwise a notice directing the supporter to the private payment link |
| `cancelled` | "This pledge has been cancelled" notice |

**Shipping in modify flow:** When a supporter changes tiers or physical support items, the manage page dynamically recalculates shipping. Physical selections can use USPS-backed live quotes, configured fallback rates, free-shipping overrides, and limited domestic signature-option upgrades. The confirmation modal shows the updated shipping and total before the user confirms.

**Tip in modify flow:** The manage page exposes the same 0% to 15% tip slider. During live campaigns, supporters can adjust it and see subtotal / tip / tax / shipping / total update immediately. Once the deadline passes, the tip slider becomes read-only along with the rest of the pledge controls.

**Dev mode:** Add `?dev` to URL for mock pledge data testing

### `/community/:slug/`
Supporter-only community page:
- Always verifies with Worker API (doesn't trust cookies alone)
- On success: Sets a non-sensitive `supporter_{slug}` cookie for UX optimization and stores the raw bearer token only in `sessionStorage`
- On failure (cancelled pledge, expired token): Clears session token state, shows access denied CTA
- Shows voting/polling decisions exclusive to backers
- `/votes` API returns 403 for cancelled pledges (double-checks access)
- `/votes` only accepts campaign-defined decision IDs and campaign-defined option values
- Closed decisions stay readable but reject new votes
- Votes are keyed by **email** (not orderId) — supporters with multiple pledges still get one vote per decision

---

## Scheduling, Delivery, and Recovery

The Worker has a minute-level scheduled handler. It drains bounded email and
reminder work, checks campaign-runner reports, and gates daily campaign
lifecycle work to the configured platform timezone. Idle queue-state markers
avoid repeated namespace scans; heartbeat and job markers support diagnostics.
The scheduler triggers Pages rebuilds for campaign state transitions.

Funded campaigns use self-chaining settlement batches with a per-campaign
coordinator lock and campaign/supporter charge grouping. Manual settlement
uses the same payment machinery. The exact protocol, failure handling,
reconciliation, and retry rules belong in
[Payment Processor](PAYMENT_PROCESSOR.md#settlement).

GitHub Actions builds and publishes static pages and performs post-deploy
diary checks. The **Deploy Production** workflow also deploys the Worker;
routine **Refresh Production Pages** runs do not. See [Deployment](DEPLOYMENT.md).

Production notification side effects use the shared durable email outbox.
Rendering freezes on the first attempt; provider failures retry independently
of canonical pledge state. Admin login and explicit test sends remain
immediate. Campaign mail checks consent/suppression before delivery. See
[Email](EMAIL.md) for the provider and outbox contract.

The repository asset tree remains the media source of truth. Dashboard upload
and editing paths reuse the repository optimizer and read-only media picker.
[Performance](PERFORMANCE.md) owns optimization and caching;
[Backup and Restore](BACKUP_RESTORE.md) owns state classification, retention,
restore ordering, and payment reconciliation before recovery resumes.

## Code Map

| Location | Responsibility |
| --- | --- |
| `_campaigns/` | Campaign source; see [Content Model](CONTENT_MODEL.md) |
| `_layouts/`, `_includes/`, `_plugins/` | Jekyll pages, shared rendering, localization, campaign state, and generated APIs |
| `_data/i18n/` | Shared UI, runtime, and email copy |
| `assets/main.scss`, `assets/partials/` | Theme variables and shared/page-specific Sass |
| `assets/js/cart-provider.js`, `assets/js/cart.js`, `assets/js/cart-runtime-loader.js` | First-party cart state, lazy loading, and checkout handoff |
| `assets/js/live-stats.js` | Live totals, inventory, tier gates, and campaign refresh |
| `assets/js/admin-dashboard.js` | Private dashboard editors and operating flows |
| `worker/src/index.js` | Worker routes and scheduler |
| `worker/src/campaigns.js`, `checkout-intent.js`, `stripe.js` | Campaign validation, checkout integrity, and payment adapter |
| `worker/src/checkout-intent-do.js`, `tier-inventory-do.js`, `settlement-do.js` | Serialized checkout, inventory, and settlement coordination |
| `worker/src/email.js`, `email-outbox.js`, `launch-reminders.js` | Templates, durable delivery, and reminder jobs |
| `worker/src/stats.js`, `reports.js` | Projections and shared pledge/fulfillment exports |
| `worker/src/token.js`, `routes/votes.js` | Supporter access and voting |
| `scripts/`, `tests/`, `.github/workflows/` | Development, audits, verification, and deployment |

For changes involving money, data, messaging, automation, visibility, or admin
power, use [Ethical Risk](ETHICAL_RISK.md) alongside the relevant technical guide.
