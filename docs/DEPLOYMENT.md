# Deployment

This guide owns first-time production wiring and the site/Worker release
workflow. Use [Podman](PODMAN.md) for local containers,
[Contributing](CONTRIBUTING.md) for development, and
[Merge Smoke](MERGE_SMOKE_CHECKLIST.md) for operator sign-off.

## Configure a Fork

1. Initialize the recorded submodules and install the locked dependencies as described in [Contributing](CONTRIBUTING.md).
2. Set the [private recovery secret](SECURITY.md#private-admin-recovery) in the Worker. Set identity, site/Worker URLs and provider options in `_config.yml` using [Customization](CUSTOMIZATION.md). Keep `_config.local.yml` limited to local overrides.
3. Set the fork's Pages custom domain in `CNAME` and GitHub Pages settings, configure its DNS mapping to the GitHub Pages host, and enable HTTPS.
4. Preview the setup helper with `npm run setup:deploy -- --mode=production --dry-run`. Review its account, namespace, secret, repository, and deployment plan before applying it.
5. Configure payment and webhook credentials through [Payment Processor](PAYMENT_PROCESSOR.md), sender/domain verification through [Email](EMAIL.md), and any enabled shipping/tax provider through [Shipping](SHIPPING.md) and [Tax Calculator](TAX_CALCULATOR.md).
6. Verify [Security](SECURITY.md), [Backup and Restore](BACKUP_RESTORE.md), and the release evidence requirements before a live launch.

The setup helper lives in [`scripts/setup-deploy.mjs`](../scripts/setup-deploy.mjs).
It provides dependency-free Node setup for local and production modes. Its
fake-provider tests validate the helper's behavior; actual account provisioning
and provider readiness require separate evidence.

Worker runtime secrets belong in Cloudflare. GitHub repository secrets supply
Actions; they do not automatically become Worker secrets. Keep local signing
and provider values in ignored `worker/.dev.vars`, not a backup of production
credentials. Required KV bindings include `PLEDGES`, `VOTES`, and `RATELIMIT`;
write paths fail closed if rate-limit storage is unavailable.

## Verify a release

A release tag identifies a version. Use the run history to identify the
revision each service actually received. For a [tax data change](TAX_CALCULATOR.md#refresh-and-review),
check the Worker’s pinned dependency and compare a local match with a
fallback using synthetic inputs. A successful Pages refresh verifies only
the site half of that change.

| Event | What it changes | How to verify |
| --- | --- | --- |
| Draft-only push | The saved Git working copy. The Pages push trigger ignores `_campaign_drafts/**` alone. | Inspect the working-copy revision and protected preview. |
| Other push to `main` | [Refresh Production Pages](../.github/workflows/deploy.yml) builds and publishes the site. | Compare the run commit to the expected revision and [check the campaign feed](ARCHITECTURE.md#verify-a-published-campaign). |
| Scheduled refresh | Pages refreshes at 06:00 and 07:00 UTC to cover the Mountain time daylight-saving change. | Check the configured campaign timezone and the built lifecycle state. This is separate from Worker cron. |
| [Release Provider Evidence](../.github/workflows/release-provider-evidence.yml) | DNS and admin policy evidence. | Check the result separately from either deployment. |
| Manual [Deploy Production](../.github/workflows/deploy-production.yml) | The selected revision supplies the Worker and Pages. | Inspect the input ref, Worker deploy, Pages publish, purge, admin policy and crawl checks individually. |

The two publication workflows share the `production-operations` concurrency
group. A pending run may be waiting for a Pages refresh. Inspect the active
run before dispatching another one.

If a coordinated release stops after the Worker step, the two services can
serve different revisions. Record the successful steps and verify the public
feed and API behavior separately. For a code rollback, choose an approved,
compatible prior commit and follow the same coordinated release path. Preserve
payment checkpoints, claims, pledge history and email state. [Data recovery](BACKUP_RESTORE.md)
requires a separate decision. Decide whether a [diary check](#post-deploy-diary-check)
is intended before every maintenance dispatch.

## Release Workflow

Merge a reviewed pull request into `main` for an ordinary Pages refresh.

Worker releases use the manually dispatched **Deploy Production** GitHub Actions
workflow with a reviewed branch, tag, or commit in its `ref` input. Both jobs
check out that input, so use an exact commit when the site and Worker must
reproduce the same immutable revision. That workflow deploys both:

- the GitHub Pages site
- the Cloudflare Worker from `worker/wrangler.toml`

Routine **Refresh Production Pages** runs, including scheduled campaign-state
refreshes, do not deploy the Worker. The manual Worker-only fallback from the
repository root is `npm run deploy:worker`.

For maintenance releases, set the boolean `skip_diary_check` input to `true`
when dispatching either deployment workflow. This publishes the selected
revision without invoking the post-deploy diary check or its supporter
broadcasts. For example:

```bash
gh workflow run deploy-production.yml --ref main \
  -f ref=REVIEWED_COMMIT_SHA -f reason=maintenance -f skip_diary_check=true
```

Automatic main-branch Pages pushes invoke the diary check only when published
content under `_campaigns/` changed between the push's exact before and after
commits. Tooling, application code and saved drafts alone do not trigger it.
The comparison fetches an exact missing commit when a checkout is shallow and
fails the build if that comparison cannot be established. Scheduled refreshes
and ordinary manual/campaign dispatches retain the diary check; the manual
skip input defaults to `false`. A maintenance skip does not pause later
scheduled diary checks or other existing notification processing.

The image-optimization workflow explicitly dispatches its Pages refresh with
`skip_diary_check=true`. Publishing optimized media therefore refreshes the site
without initiating a diary broadcast.

Campaign publishing dispatches **Refresh Production Pages** with the saved
commit in its optional `ref` input. Both jobs use that revision; the run title
records it as `Deploy <sha>` so dashboard progress can track the correct build
even when the branch advances. If GitHub cancels a pending duplicate, tracking follows a replacement for the same immutable revision and allows up to 30 seconds for it to appear in the run list. Runs for a different revision never count as publication success. Draft-only pushes under `_campaign_drafts/` do not start a Pages build. The Worker GitHub credential needs Actions read
access as well as its existing dispatch/write access. See
[Dashboard](DASHBOARD.md) for Saved, Deploying, and Live behavior.

The Pages build runs Jekyll first, then `npm run assets:minify` against generated `_site/assets` CSS/JavaScript and the generated copies of the pinned Site Shell browser scripts before uploading the artifact. The selected roots are explicit and traversal-safe; source files stay readable in the repository. Cloudflare still handles gzip/Brotli/Zstandard compression at the edge, so Cloudflare Auto Minify stays disabled.

GitHub repository credentials used by deployment and related workflows:

- `CLOUDFLARE_API_TOKEN` from a **user API token** created under **My Profile -> API Tokens**, using the **Edit Cloudflare Workers** template and scoped to this account and the `dustwave.xyz` zone. Do not use an account-owned API token; Wrangler still calls user-scoped endpoints such as memberships during deploy.
- `CLOUDFLARE_ACCOUNT_ID`
- `ADMIN_SECRET` for the post-deploy diary check
- optional `ADMIN_BROADCAST_SECRET` for the post-deploy diary check when the Worker uses scoped broadcast credentials
- optional `CLOUDFLARE_CACHE_PURGE_TOKEN` with zone cache-purge permissions if you want cache purging to use a token narrower than the deploy token. This is recommended; otherwise the deploy token must also be allowed to purge cache.
- optional `CLOUDFLARE_DNS_API_TOKEN`, `CLOUDFLARE_ZONE_ID`, and `CLOUDFLARE_ZONE` for the Release Provider Evidence workflow. The DNS token uses read-only Zone / DNS / Read access for the production zone.
- `CLOUDFLARE_CACHE_RULES_API_TOKEN` plus `CLOUDFLARE_ZONE_ID` for applying/reconciling the path-scoped admin response rule. Use a dedicated token with Cache Rules Edit; public post-deploy verification does not need credentials.
- optional `DIARY_CHECK_BYPASS_SECRET` if Cloudflare WAF challenges the post-deploy diary check

For a guided first-time setup, run:

```bash
npm run setup:deploy -- --mode=production --dry-run
npm run setup:deploy -- --mode=production --deploy
```

Review the dry run before applying changes. The helper automates the repetitive setup but does not replace reviewing Cloudflare token scopes, GitHub repository permissions, Stripe webhook endpoints, Resend sender verification, Turnstile widgets, USPS/ZIP.TAX provider credentials, and the merge smoke checklist.

Set the matching `ADMIN_BROADCAST_SECRET` or `ADMIN_SETTLEMENT_SECRET` in Cloudflare Worker secrets before relying on scoped route enforcement in production. Add `ADMIN_SETTLEMENT_SECRET` to GitHub repository secrets only if a GitHub Actions or operator workflow actually calls settlement endpoints. Keep separate local-only values in `worker/.dev.vars`; do not copy production values there as a backup.

The workflow also needs GitHub Pages deployment permissions. Keep `pages: write` and `id-token: write` explicit on the Pages deploy job if you copy or refactor `.github/workflows/deploy.yml`.

Dashboard uploads request the separate **Optimize dashboard media** workflow.
It validates image-only output, runs the reusable Merge Smoke gate, and
automatically fast-forwards the tested commit onto current main. It then
explicitly dispatches Pages and removes its temporary branch. It does not
deploy Worker code. See [Performance](PERFORMANCE.md#media-optimization) and
[Dashboard Media](DASHBOARD.md#media) for the media pipeline.

## Post-deploy Diary Check

If the diary check logs an HTTP `403` Cloudflare challenge page, the request is being stopped before it reaches the Worker. Add a Cloudflare WAF custom rule that skips managed challenges for:

- host equals `pledge.dustwave.xyz`
- path equals `/admin/diary/check`
- method equals `POST`
- header `X-Pool-Diary-Check` equals the `DIARY_CHECK_BYPASS_SECRET` value

Suggested expression:

```text
(http.host eq "pledge.dustwave.xyz" and http.request.method eq "POST" and http.request.uri.path eq "/admin/diary/check" and any(http.request.headers["x-pool-diary-check"][*] eq "your-bypass-secret"))
```

The Worker still requires `Authorization: Bearer ADMIN_BROADCAST_SECRET` when scoped broadcast credentials are configured, otherwise `Authorization: Bearer ADMIN_SECRET`; the bypass header only lets the GitHub Actions automation reach that authenticated endpoint.

## Verification and Artifact Boundary

Use [Testing](TESTING.md) for the local gate and
[Merge Smoke](MERGE_SMOKE_CHECKLIST.md) for the exact operator checklist and
sign-off template. Record environment, revision, required provider checks,
omissions, and results in [release evidence](release-evidence/). A local build
or workflow dispatch does not establish deployed/provider acceptance.

The public artifact excludes `docs/`, `AGENTS.md`, and `CHANGELOG.md`, alongside
README, LICENSE, tests, tooling, and generated temporary media. The root About,
Terms, Admin, and creator-checklist Markdown files remain site sources; their
localized URLs and indexing rules are verified separately from maintainer docs.
