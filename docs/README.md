# Documentation

Use this index to find the guide that owns a task. The root
[README](../README.md) introduces The Pool; these guides describe its current
implementation and operating procedures.

## Where to start when something breaks

- **An estimate appears to be missing local tax** — [read the quote’s coverage](TAX_CALCULATOR.md#reading-a-tax-estimate) and check which data the Worker uses.

- **A saved edit is invisible** — trace the [published campaign revision](ARCHITECTURE.md#verify-a-published-campaign) before rebuilding or overwriting a working copy.
- **A pledge is pending or missing** — use the [pledge checks](WORKER_API.md#troubleshoot-a-pledge) to distinguish card setup, persistence, charging and delivery.
- **Progress differs from the expected charge** — check the [funding calculation](ARCHITECTURE.md#money-and-inventory) and [reporting rules](PAYMENT_PROCESSOR.md).
- **The site changed but checkout looks old** — compare [Pages and Worker releases](DEPLOYMENT.md#verify-a-release).
- **A contributor needs a first test** — use the [system map](ARCHITECTURE.md#system-map) and [focused checks](TESTING.md#choose-a-test-by-change).

## Start Here

| Task | Guide |
| --- | --- |
| Understand ownership, storage, and the pledge lifecycle | [Architecture](ARCHITECTURE.md) |
| Set up development and contribute changes | [Contributing](CONTRIBUTING.md) |
| Run the local site and Worker in containers | [Podman](PODMAN.md) |
| Configure a fork | [Customization](CUSTOMIZATION.md) |
| Prepare or release a deployment | [Deployment](DEPLOYMENT.md) |
| Find repository-wide operating rules | [AGENTS](../AGENTS.md) |

## Create and Operate Campaigns

| Task | Guide |
| --- | --- |
| Prepare creator copy, media, rewards, and fulfillment | [Creator checklist](../creator-campaign-checklist.md) / [Spanish](../es/creator-campaign-checklist.md) |
| Edit campaigns and manage platform operations | [Dashboard](DASHBOARD.md) |
| Save a project, share a preview, or publish changes | [Saving and publishing](DASHBOARD.md#saving-and-publishing) |
| Recover browser-local campaign content | [Draft recovery](DASHBOARD.md#recover-a-missing-browser-draft) |
| Understand campaign Markdown and structured fields | [Content model](CONTENT_MODEL.md) |
| Configure campaign/platform add-ons and variants | [Add-on products](ADD_ON_PRODUCTS.md) |
| Configure shipping, packing, and quote fallback | [Shipping](SHIPPING.md) |
| Configure tax providers and canonical quotes | [Tax calculator](TAX_CALCULATOR.md) |
| Operate checkout, Stripe webhooks, settlement, and payment recovery | [Payment processor](PAYMENT_PROCESSOR.md) |
| Configure senders, consent, suppression, and delivery | [Email](EMAIL.md) |
| Export pledge history and fulfillment rows | [Dashboard reports](DASHBOARD.md#reports) |
| Back up, restore, and reconcile durable state | [Backup and restore](BACKUP_RESTORE.md) |

## Develop and Verify

| Task | Guide |
| --- | --- |
| Work on Worker routes and request/response contracts | [Worker API](WORKER_API.md), [Worker entry point](../worker/README.md) |
| Run automated tests, the advisory Jev pilot, and local verification | [Testing](TESTING.md) |
| Clean stale branches and generated output | [Local workspace cleanup](CONTRIBUTING.md#local-workspace-cleanup) |
| Complete operator checks and record release sign-off | [Merge smoke checklist](MERGE_SMOKE_CHECKLIST.md) |
| Prepare a pull request | [PR template](PULL_REQUEST_TEMPLATE.md) |
| Review security boundaries and credentials | [Security](SECURITY.md) |
| Review money, data, messaging, automation, and admin power | [Ethical risk](ETHICAL_RISK.md) |
| Maintain keyboard, assistive-technology, and responsive behavior | [Accessibility](ACCESSIBILITY.md) |
| Maintain translations and localized routes | [Internationalization](I18N.md) |
| Measure rendering, runtime, caching, and hosting capacity | [Performance](PERFORMANCE.md) |
| Maintain metadata, crawl rules, and share previews | [SEO](SEO.md) |
| Maintain hosted campaign widgets | [Embeds](EMBEDS.md) |
| Capture and render local product-demo media | [Product video workflow](PRODUCT_VIDEO_WORKFLOW.md) |

## History and Prospective Work

- [v1.4.0 upgrade checklist](release-evidence/v1.4.0.md) covers checks and rollback for this release.
- [Changelog](../CHANGELOG.md): completed releases and changes under Unreleased.
- [Release evidence](release-evidence/): dated validation records with environment and provider limitations.
- [Roadmap](ROADMAP.md): prospective work, without implying implementation or release acceptance.

## Documentation Ownership

Keep detailed procedures in the guide that owns them. Other guides can explain
how a feature fits their audience's task and link to the authoritative procedure.
The root README and Worker README are entry points, not parallel runbooks.

Architecture owns system relationships; Content Model owns authoring fields;
Worker API owns endpoint contracts. Customization owns canonical settings and
mirrors. Provider setup belongs in Payment Processor, Tax Calculator, Shipping,
and Email. Deployment owns release wiring, Testing owns test execution, and
Merge Smoke owns operator sign-off.

Maintain links when moving sections, including heading anchors. Preserve
historical release evidence as history; put new proposals only in the roadmap.
README, LICENSE, AGENTS, and CHANGELOG stay at repository root. Component and
shared-submodule READMEs stay beside their code.

The root About, Terms, Admin, and creator-checklist Markdown files are Jekyll
page sources, with localized counterparts. Keep their public URL, locale, and
indexing contracts when editing them. Maintainer docs, AGENTS, and CHANGELOG
are excluded from the public Jekyll artifact in [_config.yml](../_config.yml).

- [Platform reuse migration](platform-reuse-2026-09-14.md): source candidate, characterization, validation limits and independent rollback.

- [Platform reuse batch 2](platform-reuse-batch2-2026-09-14.md): shared primitives, characterization and independent rollback.

## Writing public release notes

Describe what changed, who will notice it and what a fork needs to verify.
Use synthetic examples. Summarize checks and their limits in the release
record. Keep raw logs, screenshots of real accounts, customer records and
deployment-specific settings in private operator records. Review the
rendered Markdown and attachments before publishing.
