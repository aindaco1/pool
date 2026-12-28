# Email System

The Pool sends transactional and campaign-support email through Resend from the Cloudflare Worker. Templates live in `worker/src/email.js`, shared localized copy lives in `_data/i18n/*.yml`, and scheduling / audience selection lives mostly in `worker/src/index.js`.

The email system is Worker-owned so pledge state, localization, branding, magic links, campaign scope, and resend/retry behavior stay in one path.

## Source Files

- `worker/src/email.js` builds and sends email payloads.
- `worker/src/email-outbox.js` owns durable enqueue, frozen rendering, retries, Resend event verification, and suppression.
- `worker/src/index.js` calls email helpers from checkout, pledge management, scheduler, admin, report, and Blast routes.
- `_data/i18n/en.yml` and `_data/i18n/es.yml` hold shared UI/runtime/email copy.
- `assets/i18n.json` is the generated catalog the Worker can fetch for localized email copy.
- `_config.yml` holds non-secret sender identity and email branding inputs.
- `worker/wrangler.toml` receives mirrored non-secret email vars.

## Senders

Current sender roles:

- `PLEDGES_EMAIL_FROM` sends pledge lifecycle email: confirmation, modification, cancellation, payment failure, and charge success.
- `UPDATES_EMAIL_FROM` sends updates and operational email: launch reminders, abandoned-checkout reminders, diary updates, milestones, Blast, admin access, campaign assignment, protected previews, and reports.
- `SUPPORT_EMAIL` becomes the default reply-to address when configured.

These values come from `_config.yml`:

```yml
platform:
  support_email: support@example.com
  pledges_email_from: "The Pool <pledges@pool.example.com>"
  updates_email_from: "The Pool <updates@pool.example.com>"
```

The sender domains must be authorized in Resend. For the live Dust Wave deployment, the sender domain is `pool.dustwave.xyz`, so `pledges@pool.dustwave.xyz` and `updates@pool.dustwave.xyz` require that Resend domain to be verified.

## Setup

### 1. Configure Sender Identity

Set the sender fields in `_config.yml`, then sync the Worker mirror:

```bash
npm run sync:worker-config
```

The main dev/test/deploy scripts run this sync automatically, but running it directly is useful after manual config edits.

### 2. Verify The Resend Domain

In Resend:

1. Add the exact sending domain used by `PLEDGES_EMAIL_FROM` and `UPDATES_EMAIL_FROM`.
2. Add the DNS records Resend provides.
3. Wait for verification.
4. Confirm the API key is allowed to send from that domain.

Authorizing `example.com` does not automatically authorize `pool.example.com`, and authorizing `pool.example.com` does not automatically authorize `example.com`.

### 3. Store The API Key

Local development:

```bash
npm run secrets:dev
```

Production:

```bash
wrangler secret put RESEND_API_KEY
```

Do not store `RESEND_API_KEY` in `_config.yml`, campaign front matter, dashboard drafts, or committed docs.

### 4. Configure Branding

Email branding uses a curated mirror of `platform.*` and `design.*`:

- `EMAIL_LOGO_PATH`
- `EMAIL_FONT_FAMILY`
- `EMAIL_HEADING_FONT_FAMILY`
- `EMAIL_COLOR_TEXT`
- `EMAIL_COLOR_MUTED`
- `EMAIL_COLOR_SURFACE`
- `EMAIL_COLOR_BORDER`
- `EMAIL_COLOR_PRIMARY`
- `EMAIL_BUTTON_RADIUS`

When `SITE_BASE` is localhost, embedded email images fall back to the public site asset base so inbox clients do not receive broken localhost image URLs.

### 5. Configure Delivery Webhooks

Production delivery does not require Resend Contacts or Broadcasts. Pool remains the audience and consent source of truth and sends one `/emails` request per recipient.

Create a Resend webhook endpoint for:

```text
https://pledge.dustwave.xyz/webhooks/resend
```

Subscribe to delivered, bounced, complained, failed, and suppressed email events, then store the returned Svix signing secret as `RESEND_WEBHOOK_SECRET`. The Worker verifies the raw body, `svix-id`, timestamp, and signature before updating delivery state. Open/click tracking is not used for payment or audience truth.

## Email Types

### Admin Magic Link

Sent when an admin requests sign-in from `/admin/` or `/es/admin/`.

- Uses a short-lived login nonce.
- May require Cloudflare Turnstile before the email is sent.
- Local development can expose the login URL in the browser only for localhost/test paths.
- Sender values are normalized to avoid email-header injection.

### Admin User Created

Sent when a super admin creates a dashboard user and notification delivery is enabled for that action.

- Explains what access was added.
- Points the user to the dashboard sign-in page.
- Does not include a password.
- Uses Resend only when `RESEND_API_KEY` is configured.

### Campaign Assignment

Sent when campaign users are assigned during new campaign creation or related admin flows.

- Identifies the campaign access.
- Points to the admin dashboard.
- Uses the shared admin email path.

### Protected Campaign Preview

Sent when an authorized dashboard user invites reviewers to a protected campaign preview.

- Reviewer links are signed and expire after 24 hours.
- Preview access email addresses live only in short-lived Worker KV allowlists.
- Previewer emails are not committed to campaign Markdown, public JSON, sitemap output, or generated metadata.

### Pledge Confirmation

Sent after a setup-mode Stripe checkout session is confirmed and the Worker persists the pledge.

Includes:

- campaign title and pledge items
- expected card statement suffix for this campaign, when available
- subtotal, tip, tax, shipping, and total where applicable
- Manage Pledge magic link
- supporter community link when the campaign has decisions
- localized copy based on stored `preferredLang`

For bundled multi-campaign checkout, the Worker persists campaign-scoped pledges and sends campaign-specific supporter email. For a delayed confirmation, compare the order’s outbox and provider evidence before attempting recovery. See [Recovering interrupted checkout notifications](#recovering-interrupted-checkout-notifications).

### Pledge Modified

Sent when a supporter changes an active pledge.

Includes:

- previous and new pledge context
- cent-accurate deltas
- updated items
- Manage Pledge link

Same-price structural changes, such as add-on variant swaps, still count as real changes and can send an update email.

### Pledge Cancelled

Sent after an active pledge is cancelled before deadline.

Includes:

- confirmation that the saved card was not charged
- final pledge breakdown
- campaign link for re-pledging if the campaign remains live

Cancellation also removes the supporter from future campaign-update audiences when no active pledge remains for that email/campaign.

### Payment Failed

Sent when an off-session settlement PaymentIntent fails.

Includes:

- amount due
- campaign and pledge details
- Update Card call to action through Manage Pledge

Payment method updates remain available after the campaign deadline so supporters can recover failed cards.

### Corrected pledge

A super admin can request one transactional `payment_recovery` email per [corrected pair](PAYMENT_PROCESSOR.md#recovering-one-of-two-failed-pledges). It shows the original reward, tax, shipping, tip and amount due, explains the retry hold and links to the signed Manage Pledge page. It contains no Stripe checkout URL. The outbox checks the unpaid original and canceled duplicate again before delivery. A queued request is separate from provider acceptance, delivery and payment confirmation.

### Charge Success

Sent when settlement successfully charges a pledge.

Includes:

- final amount charged
- card statement text calculated by Stripe, or the returned suffix when available
- campaign/tier breakdown
- tax, shipping, and tip where applicable

### Diary Update

Sent when new campaign diary entries are broadcast.

- Parses the diary Markdown before truncating the excerpt to 200 visible characters. Bold, italic, and underline survive in HTML; plain-text email remains readable without formatting markers. Raw HTML and unsafe links remain inert.
- Links to `#diary-entry-<id>` on the localized campaign page. Opening the link selects the containing phase and scrolls to that entry. Legacy entries without IDs retain phase links.
- Tracks sent entries in KV so the same diary entry is not broadcast repeatedly.
- Updating existing diary metadata does not send a new email when the entry ID is stable.

### Milestone

Sent when a pledge pushes a campaign across configured milestone thresholds.

- Triggered from pledge persistence.
- Uses the shared Resend path.
- Keeps milestone copy short and campaign-scoped.

### Blast / Announcement

Sent from Campaigns -> Blast or the legacy announcement endpoint.

Current behavior:

- Campaign users can send only for assigned campaigns.
- Super admins can send for any campaign.
- Dry runs validate subject, content, CTA, and indexed audience before sending.
- Test sends go only to the signed-in admin.
- Live sends require a matching dry-run hash.
- Live sends write an admin audit event after dispatch.
- Sent history reads recent audit records.

Blast content supports email-safe WYSIWYG blocks:

- headings
- text
- quotes
- lists
- links
- campaign-hosted images from `/assets/images/...`
- existing campaign images selected from the media picker
- YouTube/Vimeo links rendered as email-safe links/buttons

Arbitrary remote image hotlinks, iframes, and embedded video players are omitted from email payloads.

### Launch Reminder

Sent once when an upcoming campaign becomes live, only to people who explicitly signed up.

Current behavior:

- Public signup forms can use Cloudflare Turnstile.
- Signups dedupe by campaign/email hash.
- Suppression markers are checked before send.
- Sent markers prevent duplicate delivery.
- Unsubscribe links are signed and campaign-scoped.
- The dispatch queue uses a queue-state marker so idle cron ticks skip namespace scans.

### Abandoned Checkout Reminder

Sent only when the supporter explicitly opts into one checkout reminder.

Current behavior:

- The Worker queues the reminder only after Stripe successfully creates a Checkout Session.
- Successful pledge persistence deletes the pending reminder for that order.
- Before sending, the Worker checks campaign pledge indexes to avoid emailing supporters who completed through another order.
- Reminder links use signed unsubscribe and resume tokens.
- Resume links restore a sanitized checkout/cart snapshot and start a fresh Stripe session.
- The snapshot never stores Stripe secrets in the URL.

`ABANDONED_CART_TOKEN_SECRET` is preferred for reminder signing and falls back to `MAGIC_LINK_SECRET` when omitted.

### Campaign Runner Reports

Sent on the configured schedule to users explicitly assigned to the campaign,
plus additional campaign `runner_report_emails`. The Worker resolves current
assignments from the effective admin-user store when building or sending a
report; removing an assignment removes that default subscription. Super-admin
access alone does not subscribe a person to every campaign. Additional
addresses remain explicit recipients until removed.

In Campaigns settings, **Campaign user reports** checks assigned users by
default. Uncheck a user, then Save and Publish to stop their reports for that
campaign; check them again to resume. This stores
`runner_report_excluded_emails` in the existing campaign authoring model.
Exclusions override both assigned and additional recipients, survive later
edits and reassignment, and do not change dashboard access. **Additional
report emails** accepts recipients beyond assigned users. Addresses are
normalized and deduplicated. An empty effective list skips daily reports.

For a missing report, use the [campaign-runner report dry run](WORKER_API.md#post-adminreportcampaign-runner)
to check the effective recipients, campaign state, row count, and
sent marker before investigating provider delivery. Reports become due at the
configured local time and remain eligible for the rest of that local day.
Delayed or missed cron ticks and transient enqueue failures retry on subsequent
ticks. `cron:campaign-runner-reports:<local-date>` records a complete pass for
two days, so later ticks skip campaign/pledge reads. A failed or empty catalog
load does not consume the day. Per-campaign errors remain retryable and appear
in `cron:lastError`.

Saving recipients after a completed daily pass takes effect on the next
scheduled day; same-day additions and earlier missed dates require an explicit
manual send. Automatic retries do not reconstruct historical snapshots.

Report types:

- daily campaign pledge ledger during live campaigns
- one-time post-deadline fulfillment export

Current behavior:

- Timing uses `platform.timezone`.
- Report sent markers record durable enqueue, not provider delivery. Confirm
  delivery separately in outbox delivery evidence or Resend.
- Scheduled daily outbox identities use campaign, report date, and recipient; fulfillment
  identities use campaign, audience, and recipient. Retrying after a partial
  enqueue or sent-marker write failure reuses the queued payload. Explicit manual
  reports retain their payload-based identities and `markAsSent` behavior.
- CSV attachments are optional by config.
- Daily pledge summaries include the campaign share of Stripe fees and the campaign amount after fees, using the [shared Analytics calculation and actual/estimated labels](DASHBOARD.md#daily-pledge-summary).
- Campaign-runner recipients receive campaign-fulfilled rows.
- `platform.support_email` can receive separate platform-fulfillment rows when platform add-ons need fulfillment.
- Dashboard Reports previews/downloads are read-only and do not send email or write sent markers.

## Delivery And Retry

Production sends use `pool:email-outbox:v1:*` records. The canonical
`email.outbox_enabled` setting mirrors to `EMAIL_OUTBOX_ENABLED`; keep it enabled
for production delivery. Test mode can use immediate fixture sends unless the
outbox is explicitly enabled. Persistence happens before the Resend side
effect, and the minute scheduler drains bounded batches. Each job:

- has a deterministic Pool job ID and Resend `Idempotency-Key`
- renders once, freezes the exact provider payload, and records a content hash
- uses a processing lease so crashed work can resume
- respects `Retry-After`, quota responses, and bounded exponential delay
- retries with the original key and frozen payload only before 23 hours from the first possible provider send
- at or after that cutoff, makes no further send and preserves known provider evidence or records an ambiguous outcome for reconciliation. Re-enqueuing the same job does not restart the window.
- expires transient payload data after 30 days and retains only minimal `email-delivery:v1:*` evidence for 400 days

The pending-job prefix and `pool:email-outbox-queue:v1` marker are Pool-specific,
including when another product shares the PLEDGES namespace. Pool never drains
the legacy unqualified queue. Existing job IDs, provider idempotency keys, and
`email-delivery:v1:*` evidence remain stable across this storage-key change.

For an upgrade with pending legacy jobs, inspect only verified Pool job IDs and
check delivery evidence plus Resend before moving them. Preserve the complete
job record (including its frozen payload and attempt history), copy it to the
Pool prefix, verify the copy, then remove that exact legacy key. Rebuild the
Pool queue marker from those jobs. Do not scan-and-adopt another product's jobs,
reset attempt history, recreate accepted messages, or change the shared legacy
queue marker. Keep private recovery evidence outside the repository.

`sendPreparedResendEmail` is the central provider helper. It:

- posts to `https://api.resend.com/emails`
- uses `Authorization: Bearer ${RESEND_API_KEY}`
- includes HTML and plain-text bodies
- applies reply-to when `SUPPORT_EMAIL` is configured
- summarizes Resend provider errors
- returns normalized retryability, ambiguity, status, and provider error type on non-OK responses

The older `supporter-email-retry:*` queue remains readable during migration, but retries hand final delivery to the shared outbox. Admin sign-in magic links and explicit test sends remain immediate because delaying them would make the interaction unusable.

Diary, milestone, and live announcement mail carries a signed campaign-scoped `List-Unsubscribe` URL and RFC 8058 `List-Unsubscribe-Post` header. GET shows a human confirmation; POST returns a blank success and writes an indefinite hashed campaign suppression. Transactional pledge/payment mail is not suppressed by campaign marketing preferences.

Permanent bounces, complaints, and provider suppressions create a hashed local `email-suppression:v1:*` marker. The outbox checks both global and campaign suppression immediately before provider delivery.

## Consent And Trust

Email changes follow the [Ethical Risk review](./ETHICAL_RISK.md) when they add new audiences, triggers, reminders, reports, or marketing surfaces.

Rules:

- Send supporter communications only from an explicit pledge, explicit signup, admin-authorized campaign scope, or documented operational need.
- Keep launch reminders and abandoned-checkout reminders opt-in, bounded, deduped, and suppressible.
- Run dry-run or no-send evidence before new bulk-send paths.
- Do not use urgency, scarcity, or personalization in a way that misrepresents campaign state, inventory, deadlines, tax, shipping, fees, or pledge totals.
- Keep plain-text bodies, localized links, sender identity, and support/reply-to behavior understandable without requiring the recipient to inspect HTML.
- Treat Blast, diary, milestone, preview, and assignment emails as trust-sensitive surfaces; review who receives them, what data they reveal, and how a mistaken send can be contained.

## Copy And Localization

Human-facing copy stays short, direct, and localizable.

Rules:

- Put shared email copy in `_data/i18n/en.yml` and `_data/i18n/es.yml`.
- Let `worker/src/email.js` keep fallback English strings for missing keys.
- Preserve `preferredLang` from checkout/signup flows where available.
- Use localized `/manage/` and `/community/:slug/` links when the locale route exists.
- Avoid adding long campaign-authored copy to translation YAML; campaign content belongs in campaign files.

## Content Safety

Email content has stricter constraints than campaign-page content:

- Strip control characters from configurable header values.
- Escape campaign/user-controlled text before rendering HTML.
- Generate plain text from HTML for clients that need it.
- Use only site-hosted images in Blast emails.
- Convert YouTube and Vimeo content to links/buttons, not embeds.
- Avoid SVG attachments and active-content attachment patterns.
- Keep tokenized links scoped, signed, and time-limited where possible.

## Reminder Runtime Overrides

`LAUNCH_REMINDER_TURNSTILE_REQUIRED` fails closed when a reminder widget is
expected but its verification configuration is unavailable.
`LAUNCH_REMINDER_DISPATCH_BATCH_SIZE` and `LAUNCH_REMINDER_DISPATCH_JOB_LIMIT`
bound dispatch batch size and jobs processed per scheduled tick. These are
advanced Worker overrides; use the canonical launch-reminder settings in
[Customization](CUSTOMIZATION.md) for routine fork configuration.

## Testing

Focused unit coverage:

```bash
npm run test:unit -- \
  tests/unit/email-tip.test.ts \
  tests/unit/email-security.test.ts \
  tests/unit/email-broadcasts.test.ts \
  tests/unit/email-outbox.test.ts \
  tests/unit/worker-ops-integrity.test.ts
```

Useful broader checks:

```bash
npm run test:unit
npm run test:i18n
npm run test:secrets
npm run release:payment-smoke -- --no-dev-vars
```

For release evidence that renders email payloads without calling Resend, set `POOL_EMAIL_DRY_RUN=true` or `RESEND_EMAIL_DRY_RUN=true`. The shared send path returns a dry-run id and skips the provider request, which lets pledge, report, launch-reminder, abandoned-checkout, and Blast-adjacent smoke checks prove payload construction without sending mail.

Manual smoke:

1. Start the Podman stack with `./scripts/dev.sh --podman`.
2. Complete a test checkout.
3. Confirm pledge persistence and supporter confirmation behavior.
4. Trigger a pledge modification and cancellation on a local test campaign.
5. Test Campaigns -> Blast dry-run and test-send from the dashboard.
6. Preview/download Reports and confirm no email is sent by dashboard downloads.
7. Review Resend dashboard errors if delivery fails.

## Troubleshooting

If email does not send:

- Confirm `RESEND_API_KEY` is set in the Worker runtime.
- Confirm the sender domain matches `PLEDGES_EMAIL_FROM` / `UPDATES_EMAIL_FROM`.
- Check Resend domain verification status.
- Check Worker logs for the summarized provider error.
- Confirm local development is not relying on a production-only secret.
- Run `npm run test:secrets` before committing local secret changes.

If images are broken in received email:

- Confirm the image path is site-hosted under `/assets/images/...`.
- Confirm the deployed public site can serve that path.
- Avoid localhost-only URLs in email payloads.

If localized copy is missing:

- Run `npm run test:i18n`.
- Check `_data/i18n/{lang}.yml` for the missing key.
- Confirm the Worker can fetch `SITE_BASE/assets/i18n.json` or has `I18N_CATALOG_JSON` in tests.

### Recovering interrupted checkout notifications

With the production outbox enabled, checkout records a notification intent before saving a new pledge. Funding increases on an existing pledge also record an intent. The minute scheduler waits briefly for committed pledge state to become visible, then reconciles confirmations by order ID. Duplicate checkout callbacks can safely return success even after the original request stopped. A failed or rolled-back checkout without a matching pledge produces no email.

When there are eligible intents, the scheduler reads canonical pledges in batches, because the campaign index and totals may still be incomplete after an interrupted checkout. It freezes the eligible audience and funding amounts per reached milestone, queues up to ten recipients per dispatch per pass, and rechecks cancellations. Each recipient has one outbox identity per campaign and milestone. Existing campaign unsubscribe and global suppression checks run at delivery. The sent marker is written after the entire audience has been accounted for. Higher milestones supersede pending lower percentage messages. A manual milestone check with the outbox enabled schedules the same dispatch work.

For historical recovery, reconcile each proposed order with its current pledge, its deterministic confirmation outbox job and delivery evidence, and Resend recipient history before scheduling a targeted intent. An operator can stage a confirmation-recovery intent for a verified missing confirmation or a goal-recovery intent for a specific supporter omitted from a marked goal broadcast. Both require a current active, uncharged pledge. Goal recovery also requires a live, funded campaign. Recovery uses the outbox and delivery records as its receipt without rewriting historical pledge data. Older pledges without email flags are not automatically backfilled. Saved work uses the existing localized supporter and milestone templates. Check Resend or delivery evidence for final outcomes.

## Related Docs

- [PAYMENT_PROCESSOR.md](./PAYMENT_PROCESSOR.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [CUSTOMIZATION.md](./CUSTOMIZATION.md)
- [DASHBOARD.md](./DASHBOARD.md)
- [SECURITY.md](./SECURITY.md)
- [TESTING.md](./TESTING.md)
- [worker/README.md](../worker/README.md)
