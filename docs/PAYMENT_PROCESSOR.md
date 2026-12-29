# Payment Processor

The Pool uses Stripe as its payment processor, with the Cloudflare Worker as the canonical checkout, pledge, webhook, and settlement boundary. The public site can collect cart intent, but the Worker rebuilds the money shape, creates Stripe sessions, persists pledges, and later charges saved payment methods only when an all-or-nothing campaign succeeds.

This document describes the current implementation from setup through integration. Payment-specific snapshot reconciliation and the gates required before settlement resumes after recovery are documented in [BACKUP_RESTORE.md](./BACKUP_RESTORE.md). It also folds in relevant fintech engineering practices from Voytek Pitula's [Fintech Engineering Handbook](https://w.pitula.me/fintech-engineering-handbook/) as operating guidance for The Pool.

## Current Model

The Pool is not a stored-value wallet, marketplace ledger, or bank-like balance system. It is a crowdfunding pledge system:

- Supporters save a card through Stripe Checkout in `setup` mode.
- The Worker stores pledge records in Cloudflare KV after Stripe confirms the setup session.
- Cards are not charged at pledge time.
- After the campaign deadline, funded campaigns are settled by creating off-session Stripe PaymentIntents against saved payment methods.
- One multi-campaign checkout fans out into one campaign-scoped pledge record per campaign after confirmation.
- Shipping, tax, and platform tip are charged dollars but do not all count toward campaign funding progress.

Stripe owns card data and PCI-sensitive payment fields. The Pool owns pledge intent, campaign accounting, emails, dashboard reporting, and settlement orchestration.

## Engineering Principles

Payment code optimizes for boring correctness over cleverness.

### No Invented Money

Runtime money values that enter pledge storage, reports, emails, and Stripe requests are represented as integer cents. Campaign authors and config files may use dollars or rates for usability, but Worker records and processor calls use cents at the boundary.

Rules for new payment code:

- Do not store pledge amounts as floats.
- Pair every amount with its meaning: `subtotal`, `tax`, `shipping`, `tipAmount`, `amount`.
- Keep currency assumptions explicit. The current deployment is USD-oriented; do not silently introduce multi-currency fields.
- Round only at controlled boundaries, then store the rounded cent value.
- Campaign progress uses campaign subtotal, not total charged amount.

### No Lost State

The Worker must be able to explain what happened to a pledge even when an external callback is delayed, duplicated, or retried.

Current state surfaces:

- `pledge:{orderId}` stores the pledge record and `history`.
- `campaign-pledges:{slug}` indexes order IDs for reports, settlement, backfills, and dashboard reads.
- `stats:{slug}` and `tier-inventory:{slug}` are rebuildable projections.
- `stripe-event:{event.id}` prevents duplicate webhook processing.
- `processor-event:v1:*` retains redacted Stripe request/webhook evidence for 400 days.
- `checkout-intent:{orderId}` stores the checkout manifest used to persist bundled checkouts.
- `settlement-job:{slug}` tracks batched settlement progress.
- `settlement-group:v1:{slug}:*` records the durable pre-charge state for one deterministic supporter/campaign charge group.
- `reconciliation-break:v1:{slug}:*` records explicit open or resolved differences between pledge truth, settlement work, and Stripe.
- webhook and performance observability summaries live in `PLEDGES` KV for operator review.

The current system does not maintain a double-entry ledger. If The Pool later holds balances, splits payouts, supports refunds, or handles multi-party money movement, add a true append-only ledger with derived balances instead of extending pledge projections into accounting truth.

### No Blind Trust

The browser, Stripe webhook delivery order, and external API success are all treated as untrusted inputs.

Current controls:

- `/checkout-intent/start` rebuilds totals from first-party cart items, campaign definitions, shipping rules, tax provider output, and configured tip limits.
- Checkout intent tokens are HMAC-signed and short-lived.
- Limited-tier reservation and settlement are serialized through Durable Objects.
- Stripe webhook signatures are verified over the raw request body.
- Stripe calls use idempotency keys where repeat execution could create duplicate money movement.
- Stripe API requests pin `2026-02-25.clover` until an intentional tested upgrade changes the shared client constant.
- Settlement uses deterministic idempotency keys per campaign/supporter charge group.
- Sensitive checkout responses are `private, no-store`.
- Checkout and payment-method POST routes require the trusted site origin.

## Setup

Use the repo-root setup helper whenever possible:

```bash
npm run setup:deploy -- --mode=local
npm run setup:deploy -- --mode=production --dry-run
```

The helper syncs public config into the Worker, creates or reuses KV namespaces, checks provider CLIs where possible, and writes secrets only after confirmation.

### Required Worker Bindings

Production and dev Worker environments need:

- `PLEDGES` KV namespace
- `RATELIMIT` KV namespace
- `CHECKOUT_INTENTS` Durable Object binding
- `TIER_INVENTORY_COORDINATOR` Durable Object binding
- `SETTLEMENT_COORDINATOR` Durable Object binding

`VOTES` is not payment-specific, but most complete deployments also configure it.

### Public Config

These values are non-secret and live in `_config.yml`, then mirror into `worker/wrangler.toml` through `npm run sync:worker-config`:

- `platform.site_url` -> `SITE_BASE`
- `platform.worker_url` -> `WORKER_BASE`
- `platform.timezone` -> `PLATFORM_TIMEZONE`
- `checkout.stripe_publishable_key` -> `STRIPE_PUBLISHABLE_KEY`
- `pricing.sales_tax_rate` -> `SALES_TAX_RATE`
- `pricing.default_tip_percent` -> `DEFAULT_PLATFORM_TIP_PERCENT`
- `pricing.max_tip_percent` -> `MAX_PLATFORM_TIP_PERCENT`
- `tax.*` -> `TAX_*`
- `shipping.*` -> `SHIPPING_*` and `USPS_*`

Stripe publishable keys are browser-visible and may be stored in config or Worker vars. Secret keys and webhook secrets must not be stored in `_config.yml`.

### Required Secrets

Local development secrets live in ignored `worker/.dev.vars`. Production secrets belong in Cloudflare Worker secrets:

```bash
wrangler secret put STRIPE_SECRET_KEY_LIVE
wrangler secret put STRIPE_SECRET_KEY_TEST
wrangler secret put STRIPE_WEBHOOK_SECRET_LIVE
wrangler secret put STRIPE_WEBHOOK_SECRET_TEST
wrangler secret put CHECKOUT_INTENT_SECRET
wrangler secret put MAGIC_LINK_SECRET
wrangler secret put ADMIN_SECRET
wrangler secret put ADMIN_SESSION_SECRET
wrangler secret put RESEND_API_KEY
```

Recommended scoped secrets:

```bash
wrangler secret put ADMIN_SETTLEMENT_SECRET
wrangler secret put ABANDONED_CART_TOKEN_SECRET
wrangler secret put TURNSTILE_SECRET_KEY
```

Optional provider secrets:

```bash
wrangler secret put USPS_CLIENT_SECRET
wrangler secret put ZIP_TAX_API_KEY
```

When a GitHub Actions workflow calls settlement or other protected routes, add the matching scoped secret to GitHub repository secrets too. GitHub repository secrets do not automatically become Worker runtime secrets.

### Stripe Webhooks

Create Stripe webhook endpoints for test and live mode.

Production endpoint:

```text
https://pledge.dustwave.xyz/webhooks/stripe
```

Events:

- `checkout.session.completed`
- `payment_intent.payment_failed`

Copy each endpoint signing secret into the matching Worker secret:

- `STRIPE_WEBHOOK_SECRET_TEST`
- `STRIPE_WEBHOOK_SECRET_LIVE`

For local work, prefer:

```bash
./scripts/dev.sh --podman
```

That path can run the Stripe listener, forward events to `127.0.0.1:8787/webhooks/stripe`, and write the listener's `whsec_...` value into `worker/.dev.vars`.

## Checkout Integration

### 1. Browser Cart

The static site owns the cart UI and stores cart structure. It may collect contact, shipping, billing, tip, and cart selections, but it does not decide final totals.

The browser calls:

```text
POST /checkout-intent/start
```

Important fields include:

- `campaignSlug`
- `items`
- `email`
- `tipPercent`
- `shippingAddress`
- `billingAddress`
- `shippingOption`
- `abandonedCartConsent`

### 2. Worker Canonicalization

The Worker rebuilds the order from trusted inputs:

- campaign tier definitions
- campaign add-ons and platform add-ons
- support items and custom amounts
- campaign state and threshold gates
- limited-tier availability
- shipping presets and USPS/fallback policy
- tax provider result
- configured tip bounds

The resulting checkout manifest stores cent values and a hash of the canonical cart. For limited inventory, the Worker reserves scarce tiers through the per-campaign Durable Object before creating the Stripe session.

### 3. Stripe Setup Session

The Worker creates a Stripe Checkout Session in `setup` mode. The normal path returns a custom on-site checkout bootstrap:

```json
{
  "checkoutUiMode": "custom",
  "sessionId": "cs_test_...",
  "clientSecret": "cs_test_..._secret_...",
  "publishableKey": "pk_test_...",
  "orderId": "pool-intent-..."
}
```

If custom checkout is unavailable because the publishable key is missing, the Worker falls back to a hosted Stripe Checkout URL instead of failing the supporter.

New custom pledge sessions leave `customer_email` unset so the on-site contact
field can supply and correct the email through Stripe.js before confirmation.
The browser supplies its draft email as the payment UI opens so Stripe Link
can recognize returning users before they choose a payment method.
Hosted fallback sessions still receive `customer_email`. The shared browser
helper reads Stripe's current session and skips `updateEmail` when the address
already matches; Stripe locks emails preset at creation, including existing
customers used for card updates. A different address still goes through Stripe
validation, and provider errors remain visible.

The Stripe session metadata includes order and integrity context such as:

- `orderId`
- `campaignSlug`
- `checkoutProvider`
- `checkoutNonce`
- `checkoutCartHash`
- `amountCents`
- `tipPercent`
- `hasPhysical`
- `preferredLang`

### 4. Completion And Webhook

Stripe sends `checkout.session.completed`. The Worker:

1. Reads the raw request body.
2. Verifies the Stripe signature with the correct webhook secret.
3. Checks `stripe-event:{event.id}` idempotency.
4. Retrieves Stripe session, SetupIntent, customer, and payment method details as needed.
5. Loads the saved checkout manifest.
6. Verifies the saved Worker quote against the Stripe metadata hash, including the shipping option.
7. Serializes webhook/recovery completion per order through `CHECKOUT_INTENTS` and persists one `pledge:{orderId}` record per campaign with the accepted quote totals.
8. Updates campaign indexes and projections.
9. Confirms limited-tier reservations.
10. Sends supporter confirmation email through Resend.
11. Deletes or marks transient checkout/reminder state.
12. Marks the Stripe event processed only after persistence succeeds.

This makes duplicate webhooks safe and transient failures retryable.

Browser completion and webhook completion use the same customer-creation and
payment-method attachment idempotency keys. When a saved payment method already
belongs to a Stripe customer, Pool reuses that attachment. If Stripe reports
`idempotency_key_in_use` and the immediate lookup finds no attached customer,
Pool waits one second and reads the payment method once more. If it still
cannot verify the attachment, Pool leaves the pledge unsaved and returns an
error so completion can retry.


The custom checkout sidecar also has a guarded recovery path:

```text
POST /checkout-intent/complete
```

That route retrieves the existing Stripe session and creates the pledge if the
webhook is delayed or missed, in production or development. It is origin-checked,
order-scoped, and retry-limited. Its successful persistence response is authoritative;
the browser does not require a second eventually consistent KV read to show success.
A concurrent completion returns a retryable conflict. The per-order coordinator
retains completion evidence for 24 hours and expires its storage by alarm.

Card setup does not authorize a different total. Completion uses the verified saved
quote instead of recalculating tax/shipping from Stripe's fuller address or a changed
provider response. New checkout quotes retain the supplied shipping address and use
its full tax destination. Fulfillment reads both `collected_information.shipping_details`
and legacy `shipping_details`, with the saved address as fallback. For custom setup
sessions that omit shipping from the current API representation, recovery retrieves
the same session using the webhook's legacy `2022-11-15` representation; this is a
read-only compatibility exception to the default API pin.

When Stripe returns a session ID, checkout and the result page call completion
immediately. An existing pledge or a confirmed bundle with a matching recorded
session can return success from storage. If completion is inconclusive, the browser checks the order summary
for a webhook that finished concurrently. A return URL with only an order ID
uses the summary directly. The result page checks automatically before showing
the manual status button, reference and support contact. During an active check,
the checkout drawer shows a compact status directly below the pledge summary.
After 20 seconds of continuous checking, the drawer and return page show
**Confirmation is taking longer** and continue checking the same pledge. Success
appears as soon as persistence is verified. If automatic checks end without
confirmation, **Check pledge status** becomes available immediately, including
when checks stop within the first 20 seconds. A manual check restarts the timer.
Both the drawer and result page show a spinner that respects reduced motion and
disappears when the check ends.

The browser keeps the order/session reference and the submitted cart's line IDs
and quantities in tab-scoped session storage for up to 24 hours. Bounded automatic retries and **Check pledge status**
resume that order without invoking Stripe confirmation or starting another checkout.
An unresolved attempt shows that the pledge is unconfirmed, that no charge happened
at setup, its reference, and the configured support contact. Closing/reopening the
drawer or reloading the tab preserves this state. Closing a drawer releases scarce
reservations but retains the quote's existing 24-hour expiry for delayed webhooks.

English and Spanish result pages hide success copy and preserve the cart until a
successful completion receipt or persisted summary is available.
After confirmation, the browser removes the submitted quantities from the shared
cart. A revision marker refreshes already-open tabs and pages restored with Back.
Items added since submission remain available. The shared marker contains no
supporter or Stripe information. Stripe redirect URLs carry the existing session
ID for recovery. The page removes it from the address bar and retains the
same tab-scoped reference. A missing/expired first-party manifest
fails closed rather than reconstructing different totals from current configuration.

For an incident, inspect Stripe setup-session status, canonical pledge records, and
webhook outcomes separately. Multiple setup sessions can be repeat attempts at one
intended pledge. Do not recover every session blindly: reconcile the intended order,
quoted total, existing records, and inventory first. Never create a charge to repair
checkout confirmation.

## Manage Pledge And Update Card

Supporters manage pledges through order-scoped magic links, not accounts.

Payment method updates call:

```text
POST /pledge/payment-method/start
```

The Worker creates another setup-mode Stripe Checkout Session. In custom mode, the Manage Pledge modal mounts Stripe's secure payment UI on-site. The webhook then updates the stored pledge's customer/payment method IDs.

For an eligible `payment_failed` pledge on a funded campaign after the deadline, the Worker attempts an immediate off-session retry after the new payment method is saved. [Corrected pairs](#recovering-one-of-two-failed-pledges) block card updates and automatic retries.

## Settlement

Settlement runs only after a campaign deadline has passed in the configured platform timezone and the campaign is funded.

Preferred path:

```text
POST /admin/settle-dispatch/:slug
POST /admin/settle-batch
```

Current behavior:

- `SETTLEMENT_COORDINATOR` locks one campaign at a time.
- `settlement-job:{slug}` tracks batched progress.
- Each batch processes a bounded set of pledge order IDs.
- Batch order IDs must be distinct. Pledges are re-read under the campaign lock;
  already-charged and cancelled pledges are excluded before grouping.

- Active uncharged pledges are grouped by supporter email within the campaign.
- The most recent saved payment method for the supporter/campaign group is used.
- The Worker creates one off-session Stripe PaymentIntent per supporter/campaign group.
- Stripe idempotency keys are deterministic for the campaign/supporter charge group.
- Before Stripe is called, `settlement-group:v1:*` is persisted as `submitted`; successful processor IDs and statuses are written back to the same record.
- Retries inside the 24-hour Stripe idempotency horizon reuse the same key. A successful stored PaymentIntent is retrieved instead of recreated.
- A no-response attempt older than 23 hours becomes `needsAttention`; settlement does not invent a new key or blindly recharge the supporter.
- `settlement-job:{slug}` stores the current batch checkpoint before self-dispatch and marks stale resumptions for operator evidence.
- Successful pledges are marked `charged`.
- Failed pledges are marked `payment_failed` and emailed an Update Card link.
- `campaign-charged:{slug}` is written only when no active pledge remains unresolved.

The legacy monolithic settlement route still exists for small/manual cases:

```text
POST /admin/settle/:slug
```

Use `ADMIN_SETTLEMENT_SECRET` for settlement automation when configured. It is narrower than `ADMIN_SECRET`.

### Card statements

Platform Worker Core supplies the card name rules and Stripe prefix read.
Admin Shell uses the same rules for its live preview. The Pool owns the
campaign title, platform branding, saved override and settlement snapshot.

The Worker reads the active Stripe account's shortened descriptor from
`GET /v1/account` for the private campaign editor. When Stripe has no shortened
descriptor, the preview uses the first 10 characters of the static descriptor.
The account settings stay unchanged across projects.

[Stripe's card format](https://docs.stripe.com/get-started/account/statement-descriptors)
allows 22 characters including the prefix and `* `. The editor counts the
remaining space and uses a 10-character limit if the prefix is unavailable.
If a restricted key cannot read account settings, the editor still works.
Stripe or the issuer may shorten the displayed text.

The Worker takes the suffix from the published campaign at the first charge
attempt. Without a valid override, the editor and Worker use the same
10-character automatic name so checkout and settlement agree even without
account access. They uppercase the title, fold accents and keep letters A–Z
and digits. They add the short platform name with a hyphen when possible,
then without the hyphen if that fits. Longer titles keep their first 10
letters and digits. If the result has no letters, the platform name or
Stripe account default applies.

For example, if the static descriptor is `DUSTWAVE MERCH` and Stripe has no
separate shortened descriptor, Tubers previews as `DUSTWAVE M* TUBERSPOOL`.

The setup session only saves the card. Both settlement paths
and updated-card retries set `statement_descriptor_suffix` on the PaymentIntent.
Corrected payment sessions use `payment_intent_data.statement_descriptor_suffix`.
The campaign title and platform name go in the separate payment description.

Settlement groups and corrected-payment holds retain these parameters so
retries with the same idempotency key survive later edits. Older in-flight
requests keep their original parameters. No account lookup is required to
charge. For a sandbox check, compare the preview with the resulting Charge's
`calculated_statement_descriptor`. Verify each funded campaign separately.

### Repairing a missing customer link

`POST /admin/backfill-customers/:slug` requires admin authorization and shares the
campaign settlement lock. It repairs only active, uncharged pledges with a saved
payment method and no customer ID. It preserves the rest of each pledge record.

For an investigated set, pass `orderIds` (1–5 IDs from that campaign),
`existingOnly: true`, and `dryRun: true`. The response lists the customer already
attached to each saved payment method in Stripe. Dry runs never create customers,
attach methods, or charge payments. If the attachment is missing, the result
contains an error requiring investigation. Repeat with `dryRun: false` to save
only those verified links. `existingOnly: true` prevents customer creation during
the repair; omitting it allows creation for a genuinely unattached payment method.

Before settlement, reconcile each selected order against Stripe payments and
persisted settlement groups, including any separate paid orders for the same
email. Preview the exact order list with `/admin/settle-batch` and `dryRun: true`,
then submit the same list. Repair does not itself charge or send emails. Normal
settlement queues receipts on success or a card-update email on payment failure.

## Data Model

### Pledge Record

Persisted subtotal, tax, shipping, tip amount, and total fields are integer cents:

```json
{
  "orderId": "pool-intent-abc123",
  "email": "supporter@example.com",
  "campaignSlug": "hand-relations",
  "subtotal": 5000,
  "tax": 394,
  "shipping": 300,
  "tipPercent": 5,
  "tipAmount": 250,
  "amount": 5944,
  "currency": "usd",
  "valueTime": "2026-01-15T12:00:00Z",
  "bookedAt": "2026-01-15T12:00:01Z",
  "stripeCustomerId": "cus_...",
  "stripePaymentMethodId": "pm_...",
  "stripeSetupIntentId": "seti_...",
  "pledgeStatus": "active",
  "charged": false,
  "history": [
    {
      "type": "created",
      "subtotal": 5000,
      "tax": 394,
      "shipping": 300,
      "tipAmount": 250,
      "amount": 5944,
      "at": "2026-01-15T12:00:00Z"
    }
  ]
}
```

Charged pledges may also store actual Stripe financial data:

- `stripePaymentIntentId`
- `stripeChargeId`
- `stripeBalanceTransactionId`
- `stripeFinancials.grossAmount`
- `stripeFinancials.feeAmount`
- `stripeFinancials.netAmount`
- `stripeFinancials.source`

Dashboard analytics prefer actual Stripe balance transaction data where present and label estimates when actuals are missing.

Older records without `currency` are read as USD. This is a compatibility default, not multi-currency support. `valueTime` describes when the supporter/processor event occurred, `bookedAt` describes Worker persistence, and `processorAvailableAt` is populated only when Stripe balance data exposes availability timing.

### Pledge Items and History

Pledges can store `tierId` / `tierQty`, `additionalTiers` (`id`, `qty`),
`supportItems` (`id`, dollar `amount`), dollar `customAmount`, and `bundleAddOns`.
The selected `tipPercent` is separate from the integer-cent `tipAmount`.
Multi-campaign checkout creates separate campaign-scoped records.
[Add-on Products](ADD_ON_PRODUCTS.md) defines product/variant identity and the
historical saved `unitPrice` rule for unchanged selections.

History entries record the event's tier/add-on state and ISO `at` timestamp:

| Field | Meaning |
| --- | --- |
| `type` | `created`, `modified`, or `cancelled` |
| `subtotal` / `subtotalDelta` | Full created subtotal or later change in cents |
| `tipAmount` / `tipAmountDelta`, `tipPercent` | Tip value/change in cents and selected percentage |
| `tax` / `taxDelta`, `shipping` / `shippingDelta` | Stored charge components or changes in cents |
| `amount` / `amountDelta` | Total including tax, shipping, and tip, or the change in that total |
| `tierId`, `tierQty`, `additionalTiers`, `customAmount`, `bundleAddOns` | Item selection after the event |

Modifications carry positive or negative deltas; cancellation reverses the
pledge amounts. [Dashboard reports](DASHBOARD.md#reports) explains ledger rows,
current-state fulfillment, and the campaign/platform split.

### Projection Records

These are useful state, but they are not accounting truth:

- `stats:{slug}`
- `tier-inventory:{slug}`
- `campaign-pledges:{slug}`
- `add-on-inventory-sold:v1`

Use projection drift checks before repair:

```bash
./scripts/check-projections.sh
./scripts/check-projections.sh --podman
```

Or call:

```text
POST /stats/:slug/check
POST /admin/projections/check
```

### What Is Not Stored

The Pool does not store:

- card numbers
- CVV
- raw Stripe payment form contents
- full payment processor ledgers
- permanent balances

The current implementation does not persist raw Stripe webhook payloads. It verifies over the raw body, stores IDs/status/timing and redacted request intent, and retrieves Stripe objects again when recovery or backfill is needed. Processor journal rows exclude card data, addresses, raw metadata payloads, and supporter email addresses.

## Operations

### Webhook Observability

Use:

```text
GET /admin/observability/webhooks?days=2
```

Or:

```bash
ADMIN_SECRET=... ./scripts/check-observability.sh --local
```

Review duplicate deliveries, signature failures, mode mismatches, skipped events, and recent outcomes.

### Missed Local Webhook

If local checkout completed in Stripe but no pledge appears:

1. Check Stripe CLI forwarding.
2. Confirm the local `STRIPE_WEBHOOK_SECRET*` matches the running listener.
3. Let the checkout sidecar retry `/checkout-intent/complete`.
4. If needed, recover manually:

```bash
curl -X POST http://localhost:8787/admin/recover-checkout \
  -H 'Authorization: Bearer YOUR_ADMIN_SECRET' \
  -H 'Content-Type: application/json' \
  -d '{"sessionId":"cs_test_..."}'
```

### Stripe Financial Backfill

For older charged pledges missing balance transaction details, super admins can use:

```text
POST /admin/analytics/stripe-financials/backfill
```

The backfill uses campaign pledge indexes and grouped Stripe PaymentIntent lookups. It does not scan the entire KV namespace during normal operation.

### Reconciliation Checklist

Reconciliation runs daily in live mode when `PAYMENT_RECONCILIATION_ENABLED=true` and can be invoked by a super admin:

```text
GET  /admin/reconciliation/:slug
POST /admin/reconciliation/:slug
```

It uses `campaign-pledges:{slug}` and bounded PaymentIntent retrievals. It detects charged pledges missing a PaymentIntent, charged/non-succeeded mismatches, succeeded but unbooked intents, amount/currency differences, unavailable processor objects, and stale settlement jobs. Current differences are `open`; an old break absent from a later run is marked `resolved`, preserving first/last seen and occurrence counts.

An open critical break is evidence to stop and investigate, not authority to create a replacement charge. Manual ambiguous charge recovery remains disabled until two distinct super-admin operators are available for a real maker/checker control.

Before and after settlement:

- Confirm the campaign is past deadline in `PLATFORM_TIMEZONE`.
- Run settlement dry-run when possible.
- Check projection drift.
- Review webhook observability.
- Run campaign payment reconciliation and review open critical breaks.
- Review `submitted` settlement groups older than 23 hours; verify Stripe directly before any code or data intervention.
- Check `payment_failed` rows and supporter retry emails.
- Backfill Stripe financials when analytics need actual fee/net values.
- Compare dashboard Reports CSVs with pledge/fulfillment script output for high-stakes fulfillment work.

## Testing

Fast local checks:

```bash
npm run test:unit
npm run test:security
npx vitest run tests/unit/stripe-client.test.ts tests/unit/email-outbox.test.ts tests/unit/worker-ops-integrity.test.ts
```

Payment-focused checks:

```bash
npm run release:payment-smoke -- --no-dev-vars
npx vitest run \
  tests/unit/checkout-intent.test.ts \
  tests/unit/settlement.test.ts \
  tests/unit/worker-business-logic.test.ts \
  tests/unit/worker-ops-integrity.test.ts
```

Local full-flow helpers:

```bash
./scripts/dev.sh --podman
./scripts/test-checkout.sh --podman
./scripts/smoke-pledge-management.sh --podman
./scripts/check-projections.sh --podman
```

For local release evidence that exercises mutable pledge paths without sending email:

```bash
PAYMENT_SMOKE_ALLOW_MUTATION=1 \
PAYMENT_SMOKE_WORKER_URL=http://127.0.0.1:8787 \
PAYMENT_SMOKE_SITE_URL=http://127.0.0.1:4000 \
POOL_EMAIL_DRY_RUN=true \
npm run release:payment-smoke -- --local-mutation
```

The payment smoke refuses production Pool hosts for mutation evidence unless `PAYMENT_SMOKE_ALLOW_PRODUCTION=1` is explicitly set.

Manual Stripe test cards:

- success: `4242 4242 4242 4242`
- 3D Secure: `4000 0000 0000 3220`
- declined/failed cards: use the current Stripe test-card catalog

For processor behavior, prefer Stripe test mode and the Stripe CLI over hand-built webhook payloads. Sandboxes are useful, but they are not a replacement for signature verification, idempotency tests, and recovery/reconciliation checks.

## Related Docs

- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [SECURITY.md](./SECURITY.md)
- [TESTING.md](./TESTING.md)
- [DASHBOARD.md](./DASHBOARD.md)
- [EMAIL.md](./EMAIL.md)
- [worker/README.md](../worker/README.md)


## Editable inline checkout and shared helpers

Custom checkout keeps contact and address inputs mounted while preparing payment.
Complete details trigger preparation after a short pause. Payment fields appear
below those inputs and scroll into the drawer once per checkout visit, without
moving keyboard focus; subsequent edits preserve scroll position. US ZIP/state
conflicts appear once beside the fields, and city corrections remain optional.
Incomplete email/ZIP edits never prepare payment. Editing prepared details
invalidates the old preparation, waits for release, then prepares the new details.
Shipping/tax previews run alongside payment preparation, with identical pending
preview requests shared. They do not block the replacement payment fields;
confirmation stays disabled while preview totals are updating. The Worker still
calculates canonical totals before creating each setup session.
The sidecar mounts Payment Elements before awaiting Stripe session actions, so
their downloads/rendering overlap session loading. If session loading fails, the
sidecar unmounts those elements before the existing release/retry path runs.
Payment readiness also requires the Payment Element's `ready` event and completed
contact synchronization. A returned mount call alone does not enable Save. The
drawer shows the existing localized loading message while Stripe renders; an
element `loaderror` uses the reservation-release/retry path. Events from obsolete
setups are ignored. Store notifications do not restart an in-progress mount just
because its container is still empty.

Opening the cart immediately loads Stripe.js, initializes the configured public
key, and warms the Checkout SDK with a pending client-secret promise. Checkout
route entry also warms it when a restored flow bypasses cart opening. No server
session or speculative Payment Element is created by warmup. A valid canonical
setup consumes that preparation once and supplies its secret; later sessions get
fresh preparations. An unused warmup contains no customer details and can serve a
later visit in the same page. SDK initialization failures remain retryable.
Platform site-shell shares script loading and SDK instance reuse per key/locale;
Pool retains Checkout preparation, Elements, sessions and confirmation. Local test builds
must use the same test publishable key as their Worker in `_config.local.yml`.
Stripe asset downloads can still delay rendering on a cold or slow connection.
Late lookup/preparation responses cannot replace current input. Provider failures
remain visible and offer an explicit retry rather than an automatic retry loop.

Platform site-shell owns email/ZIP readiness, debouncing, stale lookup rejection,
detail signatures and first-reveal scrolling. Platform tax-core owns postal/local
rate references; design-core supplies mobile inputs at least 16px. Each consumer
owns its form markup, localized messages, routes, canonical totals and recovery.

Pool continues to use Stripe Checkout Sessions in setup mode and confirms the
pledge only after card setup succeeds. Preparing/repreparing does not charge or
confirm a pledge. Confirmation recovery remains read-only/idempotent; campaign
settlement and reservation policy stay in Pool. Store's PaymentIntent flow is
not used. A failed reservation release blocks a replacement setup and can be
retried from the same form.


### Withdrawing a confirmed unpaid duplicate after the deadline

A signed-in super admin can POST to `/admin/reconciliation/<campaign>/withdraw-duplicate` with the dashboard CSRF header. Supply the later `orderId`, the paid `keptOrderId`, the `expectedAmount` in cents and `mode` set to `preview`. Before using `apply`, confirm the supporter's request and reconcile both customers' full payment histories in live Stripe. A second successful or ambiguous payment requires separate reconciliation. The Worker verifies the paid charge, failed settlement groups, open checkout sessions, queued failure notices, matching selections and continued funding under the campaign settlement lock. Limited-inventory rewards require separate inventory review.

Applying the withdrawal records a cancellation and the operator, removes the duplicate from collection and current fulfillment, and repairs the affected totals. A retry completes interrupted projection writes. Historical exports must be reconciled separately. Order-specific card updates and failure callbacks skip terminal pledges. The withdrawal calls only read operations in Stripe.

### Recovering one of two failed pledges

For a supporter who confirmed the earlier reward, choose the campaign in **Reports → Resolve two failed pledges** as a super admin. Review the email, both totals and the retained tip. Verify the original receipt and the histories of both customers. Preview requires two failed orders with the same reward, delivery address (excluding the recipient name), shipping and tax. Only the tip can differ. An ambiguous payment, other open checkout or incomplete history blocks the operation.

Apply reserves both IDs in the campaign settlement coordinator before changing the ledger. It keeps the first order pending, cancels the second and repairs indexes and totals. Check current fulfillment and correct previously exported packing lists separately. The hold excludes automatic collection, card updates, stale callbacks and new reminders. Other supporters continue through settlement.

Apply creates one card-only hosted Stripe Checkout for the original amount. Repeating Apply can retrieve the same open session. Treat the URL as private. Use **Send payment email** for an on-site payment. The email opens the signed Manage Pledge page. Neither sending the email nor loading the page starts another session.

On **Pay**, the Worker verifies the exact order, original amount, funded campaign, canceled duplicate, coordinator hold and Stripe history. It expires the hosted checkout before opening a card-only custom session. This session disables Link enrollment so supporters can pay without a phone prompt. A completed payment, conflicting session or inconclusive expiration blocks replacement. The coordinator stores the predecessor before creation and the verified replacement ID before exposing the form. An interrupted creation can resume with the same Stripe idempotency key for up to 23 hours. Reopening a current form reuses its session. Only verified unpaid expiration allows a replacement. Leave ambiguous work on hold for reconciliation.

The supporter explicitly confirms the amount on the page. The signed completion webhook checks the session binding, total, customer and successful payment, records one settlement and queues a deduplicated receipt. The browser waits for the ledger. Verify payment and fulfillment before shipping.
