# Video upload investigation — 2026-10-13

## Status

Investigation only. A creator reported an approximately 85 MB promotional video
that would not save and a message asking them to contact an administrator. The
operator believes the attempt was the main campaign video earlier on October 13
(America/Denver). The attachment contains the creator's description, not the
dashboard's actual error or network response. The cause remains unconfirmed;
no application fix or deployment is claimed.

## Context reviewed

Read the project entry points and architecture, dashboard media and Save/Publish
contracts, Worker upload API, content model, security, deployment, testing, and
ethical-risk guidance. Reviewed the September 16 video-upload and shared-feedback
evidence, the upload implementations, authentication/scope checks, and nearby
runtime/API/browser tests.

- The dashboard and Worker allow MP4, WebM, and MOV files through 100,000,000
  bytes. An approximately 85 MB file is within that limit even if the report used
  MiB instead of decimal MB.
- The current browser sends binary video to `/admin/settings/video-upload`.
  The Worker checks session, CSRF, campaign access, MIME type, declared size,
  and actual stream length, then streams base64 JSON to GitHub's Contents API.
- Success requires GitHub content and commit SHAs. Only then does the Worker
  dispatch media optimization and return the new path. Campaign Save/Publish
  remains separate; a failed upload does not replace the saved media reference.
- Shared feedback maps both HTTP 403 and server failures to messages containing
  “contact an administrator.” The report alone cannot distinguish these cases.
  Provider diagnostics remain on the caught error's `rawData`, while the UI
  displays localized feedback.
- The earlier video release verified 100 MB against a simulated receiver and
  recorded creator confirmation of a real 24 MB upload. It explicitly left live
  near-limit upload acceptance unverified.

## Live read-only checks

- The reporting account exists in the authoritative `admin-users:v1` record as
  a campaign user with access to all three assigned campaigns, including the
  campaign with today's saved draft. No account/assignment edits were made.
- GitHub history shows that draft saved at 12:06:07 MDT. No video-upload commit
  appears in today's history, and that campaign's video directory is absent.
  This does not prove which campaign or session was used in the failed attempt.
- The latest successful Deploy Production run is
  [38007186805](https://github.com/aindaco1/pool/actions/runs/38007186805), using
  `2154eb2c9ed8966e805f8bd6f1dd80b32cfc02ef`. The public dashboard currently
  serves the binary video uploader.
- Cloudflare's Worker settings response contains no enabled observability
  configuration and reports `logpush: false`. Read-only queries over today's
  records found no `video-upload` or `pledge-worker` events. Existing application
  performance summaries do not instrument the video-upload route. No historical
  failed-request status or provider response was recovered.

## Verification and limitations

- `npx vitest run tests/unit/github-video-runtime.test.ts`: 13 passed, including
  exact 100,000,000-byte transport integrity in workerd with a simulated provider.
- `npx vitest run tests/unit/admin-dashboard.test.ts -t 'video'`: 14 passed;
  108 unrelated tests filtered out. These cover binary/legacy uploads and
  rejection before provider writes for invalid scope, session, CSRF, type,
  length, or size.
- Live transport probes used a Git-invalid branch name containing `..`, so they
  could not create a commit or modify any campaign. They used synthetic bytes,
  not the creator's video, and a local GitHub CLI credential rather than the
  production Worker's GitHub credential.
- A one-byte request reached GitHub and returned the expected missing-branch
  response. Unpaced 24 MB and 85 MB requests encountered local TLS/socket
  failures. A paced 24 MB request sent its entire base64 JSON body and returned
  the expected HTTP 404 missing-branch response. A paced 85 MB request reset the
  connection after approximately 74 MB of encoded body had been sent.
- These probes establish neither a GitHub size threshold nor the reason for the
  creator's failure. The invalid branch prevents persistence acceptance; local
  transport errors cannot be equated with the deployed Cloudflare request path.
- No creator content, account, permissions, production configuration, or remote
  branch was changed. No messages were sent. No broad release gate was needed
  for this investigation-only documentation.

## Evidence needed next

### Later production observation

The production sync at 22:50 UTC found a successful Human Error upload commit,
`3f8517862b6a8050c265783c249a1ca005944bf2`, created at 22:29:50 UTC
(4:29:50 p.m. MDT). It stores an 11,761,223-byte MP4, and the latest saved draft
references that file as `hero_video`. This confirms a later smaller upload was
saved; it does not establish the cause of the earlier reported 85 MB failure.

Capture the actual dashboard error and the failed `/admin/settings/video-upload`
request's status, response `code`/`error`, file byte count and MIME type, campaign,
and attempt time. Exclude cookies, CSRF headers, authentication tokens, and full
HAR exports. If the error occurs on Save after upload, capture that failing
endpoint instead. A live tail during a coordinated retry can resolve Worker
runtime errors when no retained logs exist.

Until that evidence is available, do not lower the advertised limit, change
campaign permissions, claim that refreshing fixes it, or replace the repository
upload architecture based on this report alone. The existing YouTube/Vimeo URL
field remains an available way to attach an externally hosted promo.
