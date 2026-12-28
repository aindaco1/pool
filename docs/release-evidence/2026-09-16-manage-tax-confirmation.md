# Manage Pledge tax confirmation — 2026-09-16

## Findings and change

The pledge page and confirmation dialog disagreed about tax and the total.
Two defects combined.

- The page used `taxQuote.taxCents || newTax`, replacing a quoted zero with
  its local estimate. The modal retained zero. Related rate fallbacks treated
  an explicit zero rate as missing.
- An incomplete historical quote destination took precedence over the complete
  saved shipping address in preview requests and Worker modification totals.
  Missing state caused the New Mexico provider to use the offline zero result.

Both displays now retain validated quoted amounts, including zero, and use the
same existing fallback for malformed or failed quotes. A delayed tax response
cannot replace a newer selection. New preview and modification quotes select
the normalized billing address, then shipping address, then historical quote
destination. Legacy shipping aliases remain supported. Rate labels retain up
to four decimal places. Accepted historical totals and quote history are preserved.

## Address-specific rate verification

A live EDAC lookup agreed with the jurisdiction and rate in the published
New Mexico GRT dataset.
The team verified the rounded tax and total privately.

## Regression verification

The new browser and Worker destination tests failed against the old selection
logic: the provider received a country/postal-only destination and returned the
wrong source/rate. They pass with the fix. Synthetic fixture addresses are used.

- Focused Manage Pledge, Worker business logic, and tax suites: 147 passed.
- Worker modification coverage checks billing precedence, complete legacy shipping
  fields, historical-only fallback, and invalid billing fallback. It verifies
  canonical persisted tax and retained original history.
- English/Spanish browser cases compare page and modal totals at zero tax,
  provider and fallback rates, verify the complete outgoing destination, and preserve
  the exact four-decimal label. No modification is sent by preview checks.
- Display regressions cover zero-rate fallbacks, malformed quote amounts,
  cached reuse, and responses arriving after a newer edit.

The local full pre-merge run passed every non-browser phase: 1,012 unit tests
(one existing skip), 127 security tests, secret/template/syntax checks,
production build/minification/SEO, release-command checks, host Worker smoke,
and isolated Podman pledge modification/cancellation smoke.

The browser phase passed all six new tax cases and 126 cases immediately,
with three existing cases passing on retry, three skipped, and one unrelated
Spanish admin layout case failing. All four affected existing cases passed
on an isolated single-worker rerun (4/4), without code changes. The 7.5625%
confirmation screenshot was visually inspected and showed $196.37.

[Hosted Merge Smoke](https://github.com/aindaco1/pool/actions/runs/35146503793)
passed the complete pre-merge gate, including the full browser phase, and all
four root/Worker production/full dependency audits passed on `cdd6c2b`.
[PR #55](https://github.com/aindaco1/pool/pull/55) merged as
`c8df219985cd1c02262d49342665789eb709d1ca`. The merge-triggered
[Release Provider Evidence](https://github.com/aindaco1/pool/actions/runs/35147351053)
workflow also passed; this is distinct from the address-specific lookup above.

## Ethical review and acceptance boundary

Supporters are reviewing a financial commitment. Inconsistent totals or a stale
address can misstate that commitment. The fix uses existing saved address data,
keeps the canonical Worker calculation aligned with the preview, preserves
historical accepted quotes, and retains the supporter confirmation step. It
collects no new data and changes no permission, indexing, localization routing,
or payment authority. Production verification does not submit a pledge update.


## Production runtime follow-up

The first [deployment](https://github.com/aindaco1/pool/actions/runs/35147362880)
successfully published the page/Worker address-selection fix and passed its
public security/crawl checks. The live preview then exposed an additional
provider transport defect: Cloudflare rejects `fetch` with `redirect: 'error'`
before making the request. The shared provider caught that error and Pool
silently used the configured 7.625% fallback (`nm_grt_fallback_flat`).

An isolated remote Worker using the production compatibility date and flags
reproduced that exact exception. Tax Core 0.3.1 switches to `redirect: 'manual'`
and explicitly rejects every 3xx response before reading a body or following
the redirect. The isolated Worker then returned the expected rate and
jurisdiction without production bindings or stored pledge data.

Provider regressions reproduce Cloudflare's supported redirect modes and reject
300–399 responses without following them or exposing request credentials.
The adapter regression distinguishes a live provider response from a fallback.
Platform's security, dependency, package, and recipe checks passed.

Pool pins Platform 0.39.1 / Tax Core 0.3.1 at `51f552d02fe0f888ffdefcc556a4059067f0f3d4`.
The prior independent rollback pin is
`6b82237e926137b6062f9dd454bd6598280e7353`; reverting it also restores the runtime
defect. Other consumers retain their existing immutable pins.


## Final production verification

- [Platform PR #45](https://github.com/aindaco1/dust-wave-platform/pull/45)
  merged after Node 22/24 security and test jobs and the Jekyll recipe job passed.
  Local Platform checks passed 340 package tests plus consumer recipe checks.
- [Pool PR #56](https://github.com/aindaco1/pool/pull/56) merged as
  `565400ddfd7379af2165a1ad18c2250b2075c35f` after the complete
  [hosted Merge Smoke gate and four dependency audits](https://github.com/aindaco1/pool/actions/runs/35148548101)
  passed. The final focused Pool suites passed 155 tests.
- [Deploy Production](https://github.com/aindaco1/pool/actions/runs/35149305374)
  successfully deployed that exact revision to the Worker and GitHub Pages.
  The public admin security policy and crawl audit passed.
- A production `POST /tax/quote` returned HTTP 200 and retained private,
  non-cacheable response headers. The preview and confirmation totals matched.
  Read-only verification confirmed no pledge update or payment.
