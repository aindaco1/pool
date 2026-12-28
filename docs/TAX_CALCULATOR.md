# Tax Calculator

This document covers The Pool's current tax-calculation model, including
provider selection, fork-facing configuration, browser behavior, Worker
endpoints, and the checks operators should run before shipping tax-related
changes.

Tax is a first-class Worker concern rather than one fixed configured rate
everywhere. A deployment can stay on a flat rate or switch to provider-backed
or vendored location-aware calculation without forking checkout math across
the browser, Worker, pledge management, emails, and reports.

## What The Tax Layer Owns

The tax layer keeps one consistent answer across:

- cart previews
- custom checkout UI
- final checkout canonicalization
- Manage Pledge recalculation
- stored pledge totals
- supporter emails
- reports and exports

Provider transport uses Cloudflare-compatible manual redirect mode and rejects
3xx responses explicitly. This keeps live lookups usable in the Worker runtime
without forwarding provider credentials or address queries to redirect targets.

The shared provider deadline covers both response headers and body consumption,
so a stalled body cannot leave a quote waiting indefinitely. Timeouts surface as
`tax_provider_timeout`; Pool retains the provider-specific fallback and estimate
policy described below. This does not add automatic retries or cache tax quotes.

The Worker remains the source of truth. The browser can request previews, but
persisted totals come from Worker-side calculation. The accepted first-party
checkout quote is hash-verified at completion and its totals are retained. Completion
does not recalculate tax from Stripe's enriched address after card setup. New quotes
use the full supplied billing or shipping tax destination.

## Current Provider Modes

The supported operator-facing provider modes are:

| Provider | What it does | Best fit |
| --- | --- | --- |
| `flat` | Uses the configured `pricing.sales_tax_rate` | Simple deployments that want one configured rate |
| `offline_rules` | Uses vendored VAT/GST and state-level fallback rules | Forks that want location-aware behavior without a live local-jurisdiction request for every quote |
| `nm_grt` | Uses the vendored New Mexico starter dataset and can refine complete New Mexico addresses with the EDAC GRT API | New Mexico-focused deployments that need stronger local GRT accuracy |
| `zip_tax` | Uses ZIP.TAX for US and Canadian jurisdiction lookups and falls back to `offline_rules` for other countries | Deployments that want provider-backed local tax precision |

The Worker still accepts the legacy provider value `external` as an alias for
`zip_tax`, but new configuration and dashboard edits should use `zip_tax`.

## Configuration Surface

Fork-facing tax config lives in [`_config.yml`](../_config.yml) and is described
in [CUSTOMIZATION.md](./CUSTOMIZATION.md).

Current keys:

- `tax.provider`
- `tax.origin_country`
- `tax.use_regional_origin`
- `tax.nm_grt_api_base`
- `tax.zip_tax_api_base`

Example:

```yml
tax:
  provider: nm_grt
  origin_country: US
  use_regional_origin: false
  nm_grt_api_base: https://grt.edacnm.org
  zip_tax_api_base: https://api.zip-tax.com
```

The compatibility baseline remains available:

- `pricing.sales_tax_rate` is used by `flat`
- `SALES_TAX_RATE` mirrors that configured rate into the Worker

## Worker Mirror And Secrets

The non-secret tax settings mirror from site config into the Worker
environment:

- `TAX_PROVIDER`
- `TAX_ORIGIN_COUNTRY`
- `TAX_USE_REGIONAL_ORIGIN`
- `NM_GRT_API_BASE`
- `ZIP_TAX_API_BASE`
- `SALES_TAX_RATE` for `flat`

If you enable `zip_tax`, also set `ZIP_TAX_API_KEY`. Keep that key out of
`_config.yml`; set it as a Worker secret or in ignored `worker/.dev.vars` for
local work.

Refresh the vendored New Mexico starter dataset with:

```bash
node ./scripts/update-nm-grt-starter.mjs
```

## Browser And Checkout Behavior

The browser can show a provisional state before it has enough destination
detail.

Current behavior:

- cart and checkout can show tax as `--`
- the browser requests a preview through `POST /tax/quote`
- canonical checkout runs through `POST /checkout-intent/start`
- a location-aware provider can require billing or shipping destination detail
  before returning a quote
- `nm_grt` tries the EDAC API only when a New Mexico address includes a
  parseable street plus city and postal code; otherwise it uses the starter
  dataset or configured flat fallback

A tax preview can therefore remain incomplete early in checkout and resolve
once billing or shipping details are present.

Manage Pledge uses the same validated `/tax/quote` amount for its updated page
summary and confirmation modal. A zero amount or effective rate is an explicit
quote, not a missing value; both displays retain it, including the rate label.
If a refresh fails or returns an invalid amount, both displays use the existing
fallback based on the pledge's effective rate (including zero), or the configured
rate when no saved rate is available. Delayed responses from earlier edits do
not overwrite the current summary. The Worker still recalculates authoritative
totals when the supporter confirms a modification. Both paths select a normalized
stored billing address first, then the stored shipping address, then the historical
quote destination. An incomplete historical snapshot must not shadow a usable
shipping address. Historical accepted quotes remain unchanged until a supporter
confirms an update. Rate labels retain up to four decimal places (for example,
7.5625%).

## Main Endpoints

### `POST /tax/quote`

This endpoint returns a Worker-calculated tax preview for the first-party cart
and checkout UI.

Use it for:

- provisional cart display
- custom checkout summaries
- recalculation after destination changes

Operational rules:

- the request must come from the trusted site origin
- the route is rate limited and body-size limited
- the response is private and non-cacheable
- the route is for first-party UI previews, not third-party public use
- missing required destination detail returns an error instead of a guessed
  location-aware tax result

### `POST /checkout-intent/start`

This is the authoritative checkout bootstrap. It:

- canonicalizes the cart
- validates campaign and inventory state
- computes final checkout totals
- persists the signed checkout snapshot used by Stripe and the Worker

If browser tax looks wrong, determine whether the problem affects only
`/tax/quote` preview state or the canonical `/checkout-intent/start` result too.

## Local Development

For normal local work:

```bash
npm run podman:doctor
./scripts/dev.sh --podman
```

Important behavior:

- restart the local stack after changing `_config.yml` so the Worker mirror is
  refreshed
- mutable-pledge smoke coverage supports provider-driven setups such as
  `tax.provider: nm_grt`
- a fixture without enough billing or shipping detail can produce an expected
  provisional state rather than a product bug

See [PODMAN.md](./PODMAN.md), [TESTING.md](./TESTING.md), and the
[Worker README](../worker/README.md) for the surrounding runtime.

## Verification

When tax config, provider code, checkout destination handling, or pricing
display changes, verify:

- cart preview updates when destination detail changes
- provisional `--` behavior appears only when expected
- `POST /tax/quote` returns the expected shape for the configured provider
- `POST /checkout-intent/start` returns final totals that match deployment rules
- Manage Pledge keeps subtotal, tax, shipping, tip, and total coherent
- stored pledge totals, emails, and reports use the same tax answer
- localized tax helper copy remains correct
- `npx vitest run tests/unit/tax.test.ts` passes
- affected cart, Manage Pledge, Worker business-logic, and dashboard tests pass

## Troubleshooting

### Tax always looks flat

Check:

- `tax.provider` in `_config.yml`
- mirrored Worker values in `worker/wrangler.toml`
- whether the local stack was restarted after config changes

### Tax stays `--`

Check:

- whether the provider needs more destination detail
- whether the browser sends the billing or shipping fields the provider uses
- whether the issue affects preview only or canonical checkout too

### ZIP.TAX is unavailable

Check:

- `tax.provider: zip_tax`
- `tax.zip_tax_api_base`
- `ZIP_TAX_API_KEY`

### New Mexico results are too broad

Check:

- whether the destination includes a parseable street, city, and postal code
- whether the starter dataset needs a refresh
- whether `nm_grt` is the right provider for the deployment

## Related Documentation

- [CUSTOMIZATION.md](./CUSTOMIZATION.md)
- [PAYMENT_PROCESSOR.md](./PAYMENT_PROCESSOR.md)
- [TESTING.md](./TESTING.md)
- [PODMAN.md](./PODMAN.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md)
- [worker/README.md](../worker/README.md)


## Shared US postal and local-rate data

[Platform Tax Core 0.6.0](../shared/dust-wave-platform/packages/tax-core/refresh/README.md)
checks 19 state sources. Only ZIPs with a current, unambiguous general
rate qualify. The [Platform source table](../shared/dust-wave-platform/packages/tax-core/refresh/README.md#sources-and-meaning)
lists each source. Alaska uses the remote seller commission's paired sheets.
Virginia requires agreement with its general locality schedule. Streamlined
Sales Tax states require a full ZIP record and agreement across every
applicable address and ZIP+4 record. Competing state claims block the ZIP.
The Apache-2.0 OpenSalesTax crosswalk, license and notice stay in Platform.

For subtotal-only quotes, the local lookup stops above $500 in Alaska
and $300 in Tennessee to avoid applying rates beyond local limits.
A local match does not authorize collection. Under the existing US origin
settings the sales-tax library returns `charge.direct = false` for Alaska.
A matched Alaska quote keeps the source and a zero charge.
The Worker records
`state_agency_zip_snapshot`, the version digest and original source timestamp.

Local quotes are estimates. ZIP data cannot establish street-level jurisdiction.
A quote needs an active edition less than 90 days old. Incomplete matches,
unsupported destinations and gaps between releases use the existing regional
estimate. The legacy source cannot gain a new date from another state's update.

Pool's `offline_rules`
and non-New-Mexico `nm_grt` path try that snapshot before the existing regional
fallback. New Mexico retains its address provider; flat, paid ZIP.TAX and
international policies remain Pool-owned.

All bundled local quotes are estimates. Missing, ambiguous or expired local
coverage retains the state-only rate and displays "local taxes may be missing",
including zero rates. This is partial ZIP coverage, not street-level taxability,
nexus or nationwide local-rate accuracy. Sources, exclusions, licenses and
90-day source-age expiry are documented in
[Platform tax-core](../shared/dust-wave-platform/packages/tax-core/README.md).
Canonical pledge tax details retain estimate, coverage and source-version metadata.
Existing confirmed pledges and settlement behavior are unchanged.

`POST /address/check` uses country, ZIP, state and city only, is private/no-store,
origin-checked and rate-limited. Known ZIP/state conflicts block canonical quotes
and checkout. City alternatives remain optional; unknown and international
addresses receive no new consistency restriction. No customer data is retained
by this lookup. The reference files are bundled into the Worker and excluded
from the static site.

Platform checks agency files Mondays at 09:17 UTC and on manual
dispatch. The read-only job uploads validated changes for review. For a
local candidate, follow the [Python setup and data review guide](../shared/dust-wave-platform/packages/tax-core/refresh/README.md),
then run `npm run tax:update -- --output=/absolute/candidate.json`.
The command leaves the bundled data and submodule pin untouched.

Review dates, coverage and rate changes before releasing Platform. Advance
each app's exact pin and version expectations, run the tax tests and
`npm run test:premerge`, then follow its Worker release process.
Revert the pin and expectations together for rollback. Expired data still
uses the labeled regional fallback.

Tax estimate metadata (`estimated`, `coverage`, `dataVersion`, and `sourceUpdatedAt`) survives the Worker response and storage sanitizer. Public quote regressions cover both local ZIP references and the state-only fallback.
