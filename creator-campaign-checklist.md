---
layout: default
title: Campaign Creator Checklist
description: Prepare your campaign on The Pool. Check rewards, shipping, the name on card statements, private previews, promotion, pledge status and fulfillment.
permalink: /creator-campaign-checklist/
lang: en
indexable: false
translation_key: creator_campaign_checklist
last_modified_at: 2026-12-28
---

<div class="creator-checklist-layout">
<article class="creator-checklist-article" markdown="1">

# Campaign Creator Checklist

Start with [the short version](#the-short-version) to gather your materials. If your page is already built, go to the [final checks](#readiness-checklist). For a question from a supporter, see [payments and pending pledges](#tax-and-checkout-expectations).

## Current Platform Notes

*Reviewed December 28, 2026 · The Pool {{ site.platform.release_label }}*

1. **Get access.** Send the project title and your editors’ names and emails to the platform team. A super admin creates a private campaign. Open [Campaigns in the dashboard](/admin/) and select the project assigned to you.
2. **Prepare the page.** Work across all nine campaign tabs. Use the header **Save** to share a working copy with your team. **Save draft** in Content only backs up that editor in your current browser.
3. **Review privately.** Use **Preview** to invite reviewers for 24 hours. Check the page on a phone, then review the [card statement name](#card-statement-name) in Settings. Reviewers cannot pledge in a preview.
4. **Publish and verify.** Wait for **Live** and open the public link in a signed-out browser. A future start date makes the campaign public as upcoming. Pledging opens at midnight on the start date and closes at 11:59:59 p.m. on the deadline in the platform time zone ({{ site.platform.timezone }}).
5. **After the deadline**, check [payment status and fulfillment records](#campaign-reports-and-fulfillment-handoff) before sending rewards. A campaign can reach its goal even if a supporter’s card later fails.

## The Short Version

**To publish**, the dashboard checks for a title, a positive funding goal and valid start and end dates in order. A complete launch also needs the materials below.

### Required at launch

- Approve the campaign title, permanent URL, creator name, category and one-sentence pitch.
- Confirm the goal in US dollars, launch date, deadline and time zone with your team.
- Prepare a square cover for the campaign card and a wide image or pitch video for the campaign page.
- Give each reward a name, price, description, availability and delivery plan. Choose one to feature.
- Review the [name supporters may see on their card](#card-statement-name), especially if your title is long or similar to another project.
- Choose who can edit, who will publish, who gets reports and who handles delivery problems.

### Strongly recommended

- Prepare a creator photo, a longer pitch, a short video and three to eight stills with useful descriptions.
- Plan a small set of distinct tiers. A single clear reward can work well. Add support items or campaign extras only when they meet a specific need.
- List any private reviewers. If you publish early, check whether the upcoming page offers the optional one-time launch reminder.
- Prepare [tracked links, QR codes, Instagram artwork and an embed](#promotion-and-embeds) for the places you plan to promote the campaign. Draft your first supporter update.

### Required if anything is physical

- identify the reward as physical
- provide a shipping preset or explicit shipping metadata
- decide whether shipping is free, carrier-rated, manually flat-rated, or allowed to use the platform fallback
- provide inventory counts
- provide variation details, if applicable
- provide a realistic expected availability or delivery window
- confirm that sizing, fit, final-sale, and fulfillment-problem copy agrees with the public Terms
- provide fulfillment owner and any packing/handling notes

If the optional Shopping product page will be enabled, the featured physical tier also needs a positive price, image, description, and exact expected availability date.

<figure class="creator-checklist-screenshot creator-checklist-screenshot--narrow">
  <img src="/assets/images/checklists/creator-campaign-checklist/campaign-card.png" alt="A campaign card showing title, blurb, progress, and featured tier." loading="lazy">
  <figcaption>A finished campaign card needs a readable image, crisp blurb, progress context, and one clear next action.</figcaption>
</figure>

## What Makes a Campaign Feel Complete

A complete campaign on The Pool usually has four things working together:

1. a clear premise
2. a strong visual identity
3. a persuasive pitch video or hero visual
4. rewards that are easy to understand and genuinely appealing

The best campaigns do not overwhelm people with information. They make it easy to understand:

- what the project is
- why it matters
- why this creator is the right person to make it
- what a supporter gets
- why someone has a reason to join now

<figure class="creator-checklist-screenshot">
  <img src="/assets/images/checklists/creator-campaign-checklist/campaign-hero-progress.png" alt="Campaign hero media with progress and goal markers beneath it." loading="lazy">
  <figcaption>The campaign hero makes the project feel real before the supporter reaches the tier list.</figcaption>
</figure>

## Core Campaign Information

| Field | What to check |
|---|---|
| Title | Aim for 30 characters or fewer so the title fits on the card. |
| Slug | Check the permanent URL before sharing it. The dashboard creates a lowercase, hyphenated slug from the original title, such as `midnight-picnic`. |
| Creator and category | Choose your public name and a short category such as Short Film, Album or Zine. |
| Goal and dates | Set the goal in whole dollars. Confirm the public start date and final day for pledges. |
| Short blurb | Write one sentence. Aim for 80 characters or fewer. |
| [Card statement name](#card-statement-name) | Review the automatic name. An override is optional. |
| Featured tier | Choose the clearest entry point. Enable the optional [Shopping page](#optional-featured-reward-shopping-page) only for an eligible physical reward. |
| Editors and reviewers | Give editors campaign access. Invite other reviewers through Preview. |
| [Reports](#campaign-reports-and-fulfillment-handoff) | Confirm the recipient list and who will deliver each reward. |

<figure class="creator-checklist-screenshot creator-checklist-screenshot--compact">
  <img src="/assets/images/checklists/creator-campaign-checklist/creator-facts.png" alt="Creator facts panel showing creator image, name, category, and embed link." loading="lazy">
  <figcaption>The creator facts panel pulls from the core metadata, so missing basics become visible on the public page.</figcaption>
</figure>

## Admin Dashboard Handoff

Give each editor their own account. A campaign user can work on assigned projects, review reports and contact supporters. Send a protected preview link to someone who only needs to review the page. The platform team manages access and can archive a campaign once it is no longer live.

Before sharing any links, agree on the permanent campaign URL, the person who can approve pricing and shipping changes, and who will publish. Use the help icon beside a field to check what it controls. You can paste a list of emails into the preview invitation and additional report recipient fields.

### Card statement name

In **Campaigns → Settings**, look for **Card statement name**. If the field is available, leave it blank to follow the campaign title automatically. Check the preview again after a title change. Choose a name a supporter will recognize weeks later, even on a shared card.

- The automatic name keeps up to 10 letters and digits from the title. It adds `-POOL` or `POOL` if the whole name still fits in 10 characters. For example, *Tubers* becomes `TUBERSPOOL` and *Human Error* becomes `HUMANERROR`.
- The preview includes the shared Stripe prefix when available. The counter measures your part. If it reads **10 / 10**, `TUBERSPOOL` fits and `TUBERS-POOL` is one character too long. Banks may shorten what they show.
- To override the suggestion, enter only your campaign’s part. Use A–Z, numbers, spaces or hyphens and include at least one letter. A custom name stays fixed when the title changes. Clear the field to restore automatic naming.

**Save** keeps the change in the draft. **Publish** applies it to future charges, including existing pledges awaiting collection. If you change it during fundraising, tell supporters what to look for.

### Short Blurb Guidance

Aim for one sentence of about 80 characters. Give readers a sense of the premise, format and tone, then check the card on a phone.

> A haunted community-access broadcast returns as a 14-minute sci-fi short.

## Save, Preview, and Publish

Open [the dashboard](/admin/), select **Campaigns**, and choose your campaign. The header actions cover Settings, Content, Tiers, Support Items, Add-Ons, Stretch Goals, Ongoing Items, Diary Entries, and Decisions together.

| Action | Who can see the result |
|---|---|
| **Save draft** in Content | Only you, in this browser profile and editor language. It saves text and existing media references. Upload new files with **Save**. |
| **Save** | Your team and anyone with an active preview link see the shared copy, including uploaded Content and Diary media. The public page and checkout stay unchanged. |
| **Preview** | Saves your edits and opens the sharing controls. Only reviewers you invite receive a link. The page is read-only and links expire after 24 hours. |
| **Publish** | Saves the project and makes it public once the site updates. The dates determine when supporters can pledge. |

1. Click **Save** and keep the editor open until the upload count finishes and the header says **Saved**. If you kept typing during the save, check whether you need to save again.
2. Open **Preview**. On a phone and a computer, test the hero video, backgrounds, gallery and links. Check each tier, price and shipping promise. A new campaign may need its first site build to finish before the preview opens.
3. Invite reviewers. Each active link shows the latest successful save. Saving again neither sends invitations nor extends the 24-hour window.
4. Click **Publish** when everyone has approved the same version. Follow **Deploying** through **Live**. If publication fails or the dashboard cannot confirm it, use **View deployment** when available and check the public page before trying again.
5. Open the campaign outside the dashboard. Check both language routes, the campaign card, reward availability, the social preview and any embeds. A countdown to launch is correct for a future start date.

**If someone else saved first**, keep your tab open and copy any unsaved text. Compare it with the team’s latest version before reapplying your edits. If content appears missing, keep the original browser profile and editor language, leave site data intact and contact the platform team. Re-select any files that never finished uploading.

## Image Deliverables

Prepare a square crop for the campaign card and a wide crop for the page. Keep important details away from the edges. Check both crops at phone size before exporting the rest of your artwork.

The dashboard accepts PNG, JPEG, WebP and GIF images up to **8 MiB each**. Keep your originals and give each file a descriptive name.

<div class="creator-checklist-example-grid">
  <figure class="creator-checklist-example creator-checklist-example--square">
    <img src="/assets/images/checklists/creator-campaign-checklist/examples/square-hero-example.webp" alt="A centered revolver illustration on a pale background." loading="lazy">
    <figcaption><strong>Square hero:</strong> centered subject, strong contrast, readable at card size.</figcaption>
  </figure>
  <figure class="creator-checklist-example creator-checklist-example--wide">
    <img src="/assets/images/checklists/creator-campaign-checklist/examples/wide-hero-example.webp" alt="A wide illustrated scene with a large white hand and office objects." loading="lazy">
    <figcaption><strong>Wide hero:</strong> cinematic composition with room for responsive cropping.</figcaption>
  </figure>
  <figure class="creator-checklist-example creator-checklist-example--square">
    <img src="/assets/images/checklists/creator-campaign-checklist/examples/creator-image-example.webp" alt="A clean red circular Maiz production company mark." loading="lazy">
    <figcaption><strong>Creator image:</strong> simple mark that still reads in a small sidebar.</figcaption>
  </figure>
  <figure class="creator-checklist-example creator-checklist-example--square">
    <img src="/assets/images/checklists/creator-campaign-checklist/examples/tier-image-example.webp" alt="A black campaign T-shirt product mockup." loading="lazy">
    <figcaption><strong>Tier image:</strong> actual reward imagery beats a vague mood image.</figcaption>
  </figure>
  <figure class="creator-checklist-example creator-checklist-example--wide">
    <img src="/assets/images/checklists/creator-campaign-checklist/examples/gallery-still-example.webp" alt="A warm low-angle film still of a person lying in bed." loading="lazy">
    <figcaption><strong>Gallery still:</strong> specific, tonal, and useful for communicating the finished work.</figcaption>
  </figure>
</div>

### 1. Square Hero Image

This is the most important still image in the package.

- **Use:** campaign cards, fallback hero image, share cards, social/share contexts
- **Recommended dimensions:** `1200 × 1200 px`
- **Minimum dimensions:** `1000 × 1000 px`
- **Aspect ratio:** `1:1`
- **Recommended formats:** `WebP`, `JPG`, `PNG`
- **Recommended file size:** ideally under `500 KB`

Best practices:

- keep the main subject centered
- avoid dense text baked into the image
- make sure it still reads well at small sizes
- prioritize mood, clarity, and strong contrast
- remember that the generated share card uses this image, so it remains legible when cropped into a social preview

### 2. Wide Hero Image

This is the main fallback visual at the top of the campaign page and the poster frame for self-hosted video.

- **Use:** campaign hero, video poster, social/share fallback
- **Recommended dimensions:** `1600 × 900 px`
- **Minimum dimensions:** `1400 × 788 px`
- **Aspect ratio:** `16:9`
- **Recommended formats:** `WebP`, `JPG`, `PNG`
- **Recommended file size:** ideally under `700 KB`

Best practices:

- leave breathing room near the edges
- avoid placing critical details in the extreme corners
- treat it like a cinematic banner, not a stretched poster

### 3. Creator Image

Optional, but strongly recommended for creator-led campaigns.

- **Use:** creator card in the campaign sidebar
- **Recommended dimensions:** `800 × 800 px`
- **Minimum dimensions:** `400 × 400 px`
- **Aspect ratio:** `1:1`
- **Recommended formats:** `WebP`, `JPG`, `PNG`
- **Recommended file size:** ideally under `300 KB`

Best practices:

- use a clear portrait or project-appropriate studio image
- keep the face or main subject readable at smaller sizes
- avoid text overlays

### 4. Tier Images

Optional, but useful for premium, physical, or highly visual rewards.

- **Use:** individual tier cards
- **Recommended dimensions:** `1200 × 1200 px`
- **Minimum dimensions:** `1000 × 1000 px`
- **Aspect ratio:** `1:1` source master
- **Recommended formats:** `WebP`, `JPG`, `PNG`
- **Recommended file size:** ideally under `500 KB`

Best practices:

- show the actual reward when possible
- otherwise use the clearest visual shorthand
- keep the image simple enough that the tier name and price still do the real work
- keep the subject centered and leave safe space because campaign cards and focused product pages may crop the source differently

### 5. Long-Form Content and Gallery Images

Use these for concept art, stills, behind-the-scenes images, moodboards, process images, or reward previews.

- **Recommended quantity:** `3 to 8`
- **Recommended width:** `1600 px` on the long edge
- **Minimum width:** `1200 px`
- **Aspect ratio:** flexible, though a consistent set often looks better
- **Recommended formats:** `WebP`, `JPG`, `PNG`
- **Recommended file size:** ideally under `500 to 600 KB` each

The dashboard preserves uploaded sources. Image optimization can compress them losslessly and generate smaller `320w`, `480w`, `640w`, `960w`, and `1600w` WebP variants, then publish the validated results automatically. Video uploads retain their originals; conversions need separate review. Audio uploads remain source-preserved. The media library reports optimization state, missing derivatives, known references, broken references, and placement-specific size/aspect warnings. Export images near the recommended dimensions and crops before upload, and review warnings before launch.

For each meaningful public-facing image, provide:

- alt text
- optional caption

A purely decorative image may use empty alt text only when the editor's **Decorative image** control is selected. Do not mark an image decorative merely to skip writing a description.

#### Alt Text Guidance

- **Ideal length:** `6 to 18 words`
- describe what matters most
- do not use filler like “image of”
- do not repeat nearby copy unless the repetition is necessary to understand the image

Good example:

> Lead actor standing in an empty grocery aisle under green fluorescent light.

## Campaign Pitch Video

The campaign video is not just a fundraising tool. It is the fastest way to build trust, tone, and momentum.

You do not need expensive gear or a huge budget. You do need:

- clarity
- authenticity
- visual care
- a compelling reason to join

The best pitch videos answer three things:

- **Who** are you and the team?
- **What** is the project?
- **Why** this project, why now, and why does it matter?

### Pitch Video Goals

A strong pitch video:

- communicate the project’s tone quickly
- make the creator feel real and trustworthy
- explain why the campaign exists
- show what the finished work could feel like
- end with a clear call to action

### Recommended Video Specs

- **Recommended resolution:** `1920 × 1080`
- **Minimum resolution:** `1280 × 720`
- **Aspect ratio:** `16:9`
- **Best runtime:** `2:00 to 3:30`
- **Hard max target:** `5:00`

If self-hosting:

- **Preferred format in this repo:** `.webm`
- **Poster image:** use the wide hero image
- **Compression target:** web-friendly, fast-loading
- **Accepted uploads:** MP4, WebM, or MOV, up to `100 MB` per video in Hero, Content, Diary, and media replacement
- **Playback:** use browser-compatible codecs and test the uploaded file on desktop and mobile; accepting a MOV file does not guarantee playback on every browser
- **Optimization:** uploads retain the original video. A generated WebM is used only after review; a larger conversion can be skipped. Keep the original export and do not rely on automatic video conversion to make an oversized upload usable

You can also use a supported YouTube or Vimeo URL. YouTube hero players load after the visitor presses play, so review the poster as well as playback.

### Media Review After Saving

- Check where an image appears in the media library before replacing it. Replacing the source at the same address can change every published use. Upload a new file in the campaign editor to review a change privately first.
- **Remove image** clears the selection and any pending replacement. Check the caption, description and fallback image, then save and preview the result.
- Review both the local upload preview and the deployed image or video. The editor can show a thumbnail while the public asset is still deploying.
- Image optimization runs after upload and can publish smaller sources and responsive WebP sizes automatically after validation and the full site checks. It does not publish your saved campaign copy or prices.
- Video conversions continue through a separate review step. Some image sizes or video derivatives are intentionally skipped when they would be larger than the source; ask the platform team about persistent warnings rather than repeatedly uploading the same file.
- Meaningful image descriptions are recommended and never block Save or Publish. Use **Decorative image** only for images that convey no information.

### Video Best Practices

#### 1. The first 15 seconds matter most

Start with the **feeling** of the project.

- if it is comedy, make the opening playful or funny
- if it is horror, make the opening unsettling
- if it is drama, make us feel the stakes immediately
- if it is music- or performance-based, let us hear or see that energy fast

People decide very quickly whether to keep watching. Open with the thing the audience is most likely to get excited about first.

#### 2. Lead with tone, then context

Once the viewer is hooked, explain:

- what the project is
- who it is about
- what is at stake
- why this creator is making it now

#### 3. Show, don’t just tell

Talking directly to the camera can help build trust, but an uninterrupted talking head is rarely the strongest approach.

Use visual variety:

- test footage
- concept footage
- stills
- rehearsal or workshop footage
- storyboards
- location scouts
- past work
- graphics
- text cards
- props
- behind-the-scenes material

The pitch video works as a tiny piece of storytelling, not just an explanation.

#### 4. Be on camera if you can

Audiences back people, not just projects.

It helps to see the creator or team on camera, even briefly. That said, no one needs to “perform” if that does not suit the project. A simple, grounded presence is often more convincing than something over-rehearsed.

If a creator truly does not want to appear on camera, the video still needs a clear personal quality.

#### 5. A pitch video is not just a trailer

A trailer sells the finished work.

A pitch video needs to do more:

- sell the project
- sell the creator’s ability to make it
- explain the campaign
- build trust
- create urgency to join now

#### 6. End with a clear ask

Do not end vaguely.

Tell the audience what to do next:

- pledge
- join
- share
- follow along

### Pitch Video Starter Structure

This is a useful default structure, even if the final video becomes more inventive than this.

| Time | Purpose |
|------|---------|
| `00:00–00:15` | Hook us with footage, tone, energy, or world |
| `00:15–00:45` | Explain the story or project clearly |
| `00:45–01:10` | Introduce the creator/team and why they are the right people for it |
| `01:10–01:30` | Explain why support matters now |
| `01:30–end` | Call to action and strong closing image or moment |

### Low-Budget Production Tips

#### Sound

Audio quality matters more than camera prestige. A simple microphone setup or clean phone-recorded audio can work well if it is close to the speaker and captured clearly.

#### Picture

Good natural light can do most of the work. A clean frame, decent exposure, and intentional background matter more than expensive gear.

#### Energy

Supporters take emotional cues from the video. Calm conviction works better than flatness. If someone is uncomfortable on camera, keep their part brief and specific.

## Campaign Copy

The strongest campaign copy works in layers:

- short blurb
- long-form campaign description
- tier copy
- optional support item, stretch goal, and diary copy

The editor and public previews support inline bold, italic, nested emphasis, and underline. Reward descriptions retain supported formatting in the cart, including restored carts. Review the mobile preview and cart text for readability; use the editor's formatting controls rather than pasted HTML or scripts.

### Best Practice Examples

These examples are culled from existing campaigns and shortened where needed. The point is not to copy the voice, but to notice what each example does quickly.

<div class="creator-checklist-copy-examples">
  <section class="creator-checklist-copy-example">
    <h4>Short Blurb</h4>
    <blockquote>
      <p>In 1873, a witch marks a family for death.</p>
    </blockquote>
    <p>Works because it gives period, threat, and genre in one sentence.</p>
  </section>
  <section class="creator-checklist-copy-example">
    <h4>Project Premise</h4>
    <blockquote>
      <p>mina's not a bad person, but when it really counted, she made a terrible choice.</p>
    </blockquote>
    <p>Works because it opens with character conflict instead of production logistics.</p>
  </section>
  <section class="creator-checklist-copy-example">
    <h4>Why Support Matters</h4>
    <blockquote>
      <p>Principal photography on TECOLOTE is wrapped -- but that doesn't mean it can get out into the world without you.</p>
    </blockquote>
    <p>Works because it explains the campaign gap: the film exists, but finishing and release still need support.</p>
  </section>
  <section class="creator-checklist-copy-example">
    <h4>Creator Voice</h4>
    <blockquote>
      <p>Traditional financing wanted us to soften the satire. We refused.</p>
    </blockquote>
    <p>Works because it gives the campaign a point of view, not just a budget request.</p>
  </section>
</div>

<figure class="creator-checklist-example creator-checklist-example--wide creator-checklist-example--standalone">
  <img src="/assets/images/checklists/creator-campaign-checklist/examples/gallery-still-example.webp" alt="A warm low-angle film still of a person lying in bed." loading="lazy">
  <figcaption>Strong campaign copy gets easier when the next image reinforces the same tone, stakes, or world.</figcaption>
</figure>

### 1. Campaign Title

- **Ideal length:** `2 to 8 words`
- Aim for 30 characters or fewer so the title fits on the card.

### 2. Long-Form Campaign Description

This is the main body of the campaign page.

- **Ideal total length:** `300 to 900 words`
- **Short minimum:** about `200 words`
- **Upper comfort zone:** about `1200 words`

Good sections include:

- what the project is
- why it matters
- what funding supports
- what the audience can expect
- where the project currently stands

Strong section headings:

- `The Project`
- `Why We’re Making It`
- `What Funding Supports`
- `The Visual Approach`
- `Where We Are Now`

### 3. Content Blocks

The long-form campaign body can include rich blocks.

#### Text blocks

- **Ideal length:** `80 to 250 words`
- keep most blocks to `1 to 4 short paragraphs`

#### Quote blocks

- **Ideal length:** `10 to 35 words`

#### Image blocks

Provide:

- image file
- alt text
- optional caption

#### Gallery blocks

Provide:

- `3 to 8 images`
- alt text for each image
- optional caption

#### Video blocks

Provide:

- video file or approved video URL
- poster image, if available
- title
- optional caption

#### Audio blocks

Provide:

- audio file (MP3, M4A, WAV, OGG, AAC or WebM, up to **25 MiB** each)
- title
- optional caption

#### Embed blocks

Provide:

- exact approved embed URL
- title
- optional caption

Approved structured embeds must use exact trusted `https://` URLs from supported providers: YouTube, Vimeo, or Spotify. Instagram can be used as a social/profile link or email CTA where configured, but it is not a structured embed provider. If a creator wants to include a different embed provider, flag it before launch so it can be reviewed for security, layout, and mobile behavior.

## Reward and Tier Strategy

Rewards are one of the clearest opportunities to turn a campaign from pure fundraising into audience-building.

Good incentives feel:

- specific
- easy to understand
- aligned with the project
- worth sharing

<figure class="creator-checklist-screenshot creator-checklist-screenshot--compact">
  <img src="/assets/images/checklists/creator-campaign-checklist/tier-card.png" alt="A campaign tier card with a reward image, tier name, price, description, and disabled ended-state button." loading="lazy">
  <figcaption>Tier cards work best when the name, price, image, and description can be understood at a glance.</figcaption>
</figure>

### Supporter Psychology

Supporters usually want some mix of the following:

- to feel special
- to feel included
- to feel recognized
- to avoid complicated fulfillment

That means strong rewards often:

- feel personal
- feel limited or exclusive
- are easy to deliver
- make the supporter feel like part of the project

### How Many Tiers?

Start with the smallest set of rewards you can deliver well. If you have one clear offer, consider **Single tier mode**. For a wider range, sketch five to seven options and cut any that a supporter would struggle to tell apart. Choose a featured tier with a short name that fits the campaign card, ideally within 40 characters.

### Useful Price Anchors

These are not hard rules, but they are useful planning anchors:

- `$10 to $20` entry-level support
- `$25` high-priority tier to get right
- `$50`
- `$100`
- `$250`
- `$500+`

### The $25 Tier Matters

The $25 range is often the most common support amount. It is worth treating as a strategy tier, not an afterthought.

For many campaigns, the strongest $25 tier is:

- digital
- specific
- on-brand
- visually appealing
- easy to share

For some projects, that might be:

- early access
- a digital zine
- a themed download bundle
- a personalized graphic
- a supporter-only digital extra

### Tier Deliverables

For each tier, provide:

- a stable tier ID (the dashboard can generate one for a new tier)
- tier name
- tier price
- tier description
- whether it is digital or physical
- whether it is limited
- whether it is stackable
- whether it stays available in late support
- optional image
- optional unlock threshold

### Tier Copy Guidance

#### Tier name

- **Ideal length:** `2 to 6 words`
- **Maximum target:** about `40 characters`

#### Tier description

- **Ideal length:** `8 to 25 words`
- **Maximum target:** about `35 words`

Each description answers:

- what the supporter gets
- when relevant, when or how they get it

Good example:

> DRM-free download and supporter-only production updates when the film is complete.

### Tier Image Guidance

If a tier has its own image:

- keep it visually distinct
- keep it on-brand with the campaign
- use original graphics or clear reward imagery when possible

## Support Items

Support items are optional, but useful when the creator wants supporters to fund specific needs directly.

For each support item, provide:

- a stable item ID (the dashboard can generate one)
- label
- target amount
- short explanation of what it funds
- whether it remains available in late support
- whether it is digital or physical

### Support Item Copy Guidance

#### Label

- **Ideal length:** `2 to 5 words`

#### Need / explanation

- **Ideal length:** `4 to 14 words`

Good examples:

- `Festival submission fees`
- `Studio time + session musicians`
- `Archival footage licensing`

## Add-On Products

Add-ons are best for fixed-price extras, merch, or optional upgrades that use a product-card UI instead of becoming a pledge tier.

The platform supports two add-on scopes:

- **Campaign add-ons** belong to one campaign and count toward that campaign's funding subtotal.
- **Platform add-ons** belong to The Pool operator and do not count toward any campaign goal.

Campaign creators usually only need to define campaign add-ons. Platform add-ons are useful when The Pool itself is selling global merch alongside pledges.

### When to use a campaign add-on

Use a campaign add-on when:

- the item is fixed-price
- the item is campaign-owned
- supporters may want it in addition to a tier
- it appears in cart and Manage Pledge as a product card
- it counts toward the campaign's funding progress

Examples:

- poster
- soundtrack download
- zine
- sticker pack
- signed script
- prop replica
- extra ticket

<figure class="creator-checklist-example creator-checklist-example--square creator-checklist-example--standalone">
  <img src="/assets/images/checklists/creator-campaign-checklist/examples/tier-image-example.webp" alt="A black campaign T-shirt product mockup." loading="lazy">
  <figcaption>Add-on images show the actual item or the clearest possible product mockup.</figcaption>
</figure>

### Campaign add-on deliverables

For each campaign add-on, provide:

- a stable add-on ID (the dashboard can generate one)
- name
- description
- price
- category: `digital` or `physical`
- image
- inventory count, if limited
- variant list, if applicable
- per-variant inventory, if applicable
- the base price each variant inherits, plus an explicit price override for any variant with a different amount
- shipping preset or explicit shipping metadata, if physical
- fulfillment owner

### Add-on copy guidance

#### Add-on name

- **Ideal length:** `2 to 6 words`
- **Maximum target:** about `45 characters`

#### Add-on description

- **Ideal length:** `8 to 22 words`
- explain what the supporter receives
- mention format, size, or delivery method if that affects expectations

### Add-on accounting and fulfillment notes

- campaign add-ons count toward the campaign subtotal and funding progress
- platform add-ons stay separate as platform merch
- physical campaign add-ons ship with the owning campaign's shipment rules
- physical platform add-ons combine into a separate platform shipment
- a blank variant price inherits the product base price; an explicit `$0` override is a real free variant, not a blank value
- blank product or variant inventory means unlimited; enter `0` only when that product or variant should be sold out, and use a positive count for limited stock
- assigned campaign users can upload photos for both existing and new campaign add-ons, including on published campaigns; use **Save**, review, then **Publish** to release product edits
- selecting a different variant uses its current catalog price, while an unchanged variant on an existing pledge can keep its valid saved historical unit price
- price changes are not a safe way to rewrite already-saved supporter expectations; review public copy, inventory, and fulfillment implications before publishing them
- fulfillment reports separate campaign rows from platform rows so the right person receives the right work

## Optional Featured Reward Shopping Page

The Pool can publish a focused, localized product page for one campaign reward. Use this optional page only for a fully specified physical reward that is suitable for product search.

The page reuses the campaign's existing featured tier rather than creating a second product catalog. Before enabling it, confirm:

- the featured tier is physical
- the tier has a positive price
- the tier has a clear product image and description
- the exact expected availability date is on or after the campaign deadline and within one year of the site build date
- the visible campaign timeline, manufacturing plan, shipping treatment, and availability date agree
- the reward copy does not promise returns or exchanges that conflict with The Pool's default final-sale policy
- size, format, materials, included items, and other purchase-critical details are unambiguous

While the campaign is live, the focused page describes the reward as a preorder. Outside the live window it is shown as out of stock. The page includes the price, seller/brand, expected availability, shipping treatment, final-sale disclosure, and links to the public shipping and fulfillment-problem policies.

Enabling this page can make the reward eligible for product-search features, but it does not guarantee Google Shopping placement. Merchant Center verification, a matching product feed, shipping/return settings, destination approval, and platform-operator review are separate work. Keep **Shopping product enabled** off until the creator has supplied the complete facts and the operator is ready to maintain the same values everywhere.

## Stretch Goals

List each upgrade in funding order with its dollar target, title and full description. Give each paragraph its own line. In Settings, **Hide locked stretch goals** controls when supporters see the details.

Suppose you set a **$5,000** base goal and stretch goals at **$6,000** and **$8,000**. With locked goals hidden, each milestone reveals the next upgrade.

- At $5,000, supporters can see what the $6,000 upgrade will fund.
- At $6,000, that upgrade is marked reached and the $8,000 upgrade appears.
- If edits or cancellations bring the total back to $5,800, the first upgrade loses its reached label and the second is hidden again.

Turn off **Hide locked stretch goals** to show all public goals from the start. Goals individually marked hidden stay out of view. Check the total again after closing before committing to an upgrade.

### Stretch Goal Copy Guidance

#### Title

- **Ideal length:** `2 to 6 words`

#### Description

- **Ideal length:** `8 to 25 words`

Good examples:

<div class="creator-checklist-guidance-examples">
  <section class="creator-checklist-guidance-example">
    <h4>Meaningful Upgrade</h4>
    <blockquote>
      <p><strong>Extra Sound Design Week:</strong> More Foley and ambience layers.</p>
    </blockquote>
    <p>Works because the extra money buys a clear improvement to the finished work.</p>
  </section>
  <section class="creator-checklist-guidance-example">
    <h4>Audience Participation</h4>
    <blockquote>
      <p><strong>Silly Accent:</strong> Directors must give all notes in a supporter-chosen accent for one scene.</p>
    </blockquote>
    <p>Works because the reward is specific, playful, and easy for supporters to picture.</p>
  </section>
</div>

## Community Decisions

Optional. Best used for questions that are fun, specific, and genuinely flexible.

For each decision, provide:

- a stable decision ID (the dashboard can generate one)
- title
- 2 to 5 options
- who can take part, either campaign supporters or only those whose payments succeeded
- whether this is a deciding vote or an advisory poll
- deadline, which determines when the decision closes

### Decision Copy Guidance

- **Decision title:** `4 to 10 words`
- **Option length:** `1 to 5 words`

Good example:

<div class="creator-checklist-guidance-examples">
  <section class="creator-checklist-guidance-example">
    <h4>Main Villain's Name</h4>
    <blockquote>
      <p>Options: Dr. Badguy McEvilface, The Dark Inconvenience, Susan</p>
    </blockquote>
    <p>Works because the choice is low-risk, funny, and meaningfully tied to the project’s tone.</p>
  </section>
</div>

Good decisions are:

- concrete
- low-friction
- creatively flexible

<figure class="creator-checklist-screenshot creator-checklist-screenshot--medium">
  <img src="/assets/images/checklists/creator-campaign-checklist/community-decision.png" alt="A supporter community decision card with poll options and a submit vote button." loading="lazy">
  <figcaption>Community decisions are specific enough for supporters to vote quickly without extra context.</figcaption>
</figure>

Bad decisions are:

- vague
- overly technical
- essential to the integrity of the project and therefore not appropriate to crowdsource

## Production Diary

Give each entry a title, date, time and content. Pick **Launch**, **Fundraising**, **Production**, **Post-Production** or **Fulfillment** so readers can find it in the right phase. Diary emails link directly to that entry.

Keep the same entry ID when correcting an update. If your delivery date or reward changes, publish a clear update that explains what changed, who it affects and when supporters will hear from you again.

Once fundraising ends, use **Ongoing Items** to describe remaining needs and amounts. Decide separately which rewards and support items, if any, will remain available for late support after a successful campaign.

### Diary Copy Guidance

#### Entry title

- **Ideal length:** `3 to 10 words`

#### Entry body

- **Ideal length:** `60 to 250 words`

Diary entries read like real updates, not press releases.

Use diary or announcement updates to disclose material changes to the schedule, creative plan, reward specifications, availability, or fulfillment approach. Keep stable entry IDs when editing an existing update so a metadata correction is not treated as a new broadcast.

Good examples:

<div class="creator-checklist-guidance-examples">
  <section class="creator-checklist-guidance-example">
    <h4>Milestone Update</h4>
    <blockquote>
      <p><strong>We hit $1K!</strong> Thanks to all our backers for your support.</p>
    </blockquote>
    <p>Works because it celebrates progress, thanks supporters, and creates momentum for the next share.</p>
  </section>
  <section class="creator-checklist-guidance-example">
    <h4>Final Stretch Update</h4>
    <blockquote>
      <p>We have reached the final week of our fundraiser, and we only need $400 left to go.</p>
    </blockquote>
    <p>Works because it gives supporters a concrete number and a reason to act now.</p>
  </section>
  <section class="creator-checklist-guidance-example">
    <h4>Next-Step Update</h4>
    <blockquote>
      <p>Now comes the fun part -- YOUR part. If you backed a reward tier, it's time to submit your materials.</p>
    </blockquote>
    <p>Works because it turns campaign success into a clear supporter action.</p>
  </section>
</div>

## Promotion and Embeds

### Share the right link

1. Open the published campaign in the language your audience reads. Share buttons for Bluesky, X, Threads, Facebook, SMS and email keep the language, referral code and supported UTM tags. Send the public URL to a teammate and check the image, title and blurb that appear.
2. In **Marketing**, give each partner a referral code and choose a consistent UTM medium such as `social` or `email`. Save the referral link, download the QR code as PNG or SVG and scan it with a phone before printing. A downloaded image alone does not save the referral code.
3. On the campaign page, use **Instagram** to prepare a **Story** (1080 × 1920) or **Post** (1080 × 1350). Check the crop and download or share the image. Add the campaign URL separately with Instagram’s link sticker for Stories.
4. In **Analytics**, compare pledge counts and amounts under **Top campaign channels**. These groups use the saved UTM medium and can include cancelled pledges. Use the report’s payment status to reconcile collections.

### Embed the campaign on a website {#embed-expectations}

Use the embed builder in **Marketing** or open `/embed/campaign/?slug=your-campaign-slug`. For Spanish, use `/es/embed/campaign/?slug=your-campaign-slug`. Replace the example slug with the one in your campaign URL.

The widget shows live progress, campaign state and a call to action. Paste the iframe into a site that accepts HTML and try it on a phone. If the host removes the iframe, share the public campaign link instead.

<figure class="creator-checklist-screenshot">
  <img src="/assets/images/checklists/creator-campaign-checklist/embed-builder.png" alt="The campaign embed builder with layout, theme, media, call-to-action controls, embed code, and preview area." loading="lazy">
  <figcaption>The embed builder turns promotion planning into concrete choices: layout, theme, media visibility, CTA, and destinations.</figcaption>
</figure>

### Promotion materials to prepare

Creators provide or confirm:

- primary campaign URL
- embed-code destinations, such as personal site, venue site, newsletter page, partner blog, or press page
- QR-code destinations, such as posters, table cards, venue signage, programs, postcards, or QR-friendly social bios
- referral-code names for partners, press, venues, cast/crew, or campaign-runner channels
- preferred embed mode: full or compact
- preferred embed theme: default, warm, or ocean
- whether the embed shows campaign media
- whether the embed shows the campaign call to action
- launch-day social copy
- 3 to 5 short share captions
- state-specific share copy:
  - upcoming: invite people to watch for launch
  - live: ask people to pledge now
  - final push: name the remaining gap or deadline
  - funded: thank supporters and point to next steps
  - ended: describe the result and where people can follow updates
- 1 short email/newsletter blurb
- 1 short Blast subject and body for launch or final-push supporters
- CTA Button Label and CTA Button URL for any Blast that needs a clear next action
- press or partner contacts, if relevant

Good examples:

<div class="creator-checklist-guidance-examples">
  <section class="creator-checklist-guidance-example">
    <h4>Share Caption</h4>
    <blockquote>
      <p>Every share counts. Let's bring this thing home.</p>
    </blockquote>
    <p>Works because it is short, direct, and easy to paste into a launch-week post.</p>
  </section>
  <section class="creator-checklist-guidance-example">
    <h4>Email Blurb</h4>
    <blockquote>
      <p>Principal photography is wrapped, but finishing the film and getting it in front of audiences still needs support.</p>
    </blockquote>
    <p>Works because it explains why the campaign exists after production is already underway.</p>
  </section>
</div>

### Send a supporter update

Use **Campaigns → Blast** to reach eligible supporters of the selected campaign. Write a clear subject and a short message. If you add a button, provide its label and destination. Choose a hosted campaign image. YouTube and Vimeo links open outside the email.

Use **Save shared draft** in Blast or Marketing when another editor needs your work. Each tool has its own shared draft that expires after seven days. The campaign’s main **Save** does not save those drafts.

Check the audience count and send a test to yourself. Recheck the links and audience after any edit before confirming a live send. An accepted message can still be waiting for delivery. Check sent history before trying again.

Supporters can unsubscribe from campaign announcements, diary entries and milestone emails while still receiving essential pledge and payment notices. A one-time launch reminder and an optional abandoned-checkout reminder each have their own consent. Keep these addresses out of other mailing lists.

## Physical Rewards and Shipping

Physical rewards can work well, but only when they are intentional.

They add:

- inventory management
- shipping complexity
- fulfillment overhead
- real cost risk

### When physical rewards make sense

They usually make the most sense when:

- demand is real
- the item is truly on-brand
- the creator has budgeted for production and shipping
- the physical object actually adds meaning, not just clutter

### For any physical tier or add-on, provide:

- physical/digital category
- shipping preset, if it fits an existing preset
- or explicit shipping metadata:
  - weight
  - dimensions
  - any handling notes
- inventory count
- variant list, if applicable
- per-variant inventory, if applicable
- realistic expected availability and delivery timing
- whether the item is eligible for free shipping
- whether it needs a campaign-specific flat shipping override
- whether it can use the deployment fallback shipping rate if USPS is unavailable
- whether to offer domestic signature or adult-signature delivery options
- fulfillment owner and shipping-from constraints
- accurate sizing, fit, materials, included-item, final-sale, and fulfillment-problem copy

### Physical reward guidance

- keep lower-cost physical rewards simple and inexpensive to fulfill
- envelope-friendly items are much easier to justify than bulky items
- shipping and manufacturing cost must be priced in
- physical tiers work best when paired with a digital reward layer so supporters receive something sooner
- charged rewards are final sale by default, with no returns or exchanges for change of mind, preference, fit, or sizing
- damaged, defective, incorrect, or missing items still require a real remedy process; supporters are asked to report problems promptly and ordinarily within seven calendar days after carrier-marked delivery
- delivery and availability dates are good-faith estimates, not guarantees, but material schedule or fulfillment changes must be communicated honestly

### Shipping model for creators

The Pool calculates shipping using the selected items and the supporter’s destination.

The current platform can support:

- USPS-backed live shipping quotes
- configured fallback flat rates when USPS is unavailable or returns no usable rate
- campaign-specific flat-rate overrides
- manual preset rates for simple envelope-friendly items
- deployment-wide free-shipping defaults
- item-level or campaign-level free-shipping decisions
- domestic delivery upgrades when configured, such as signature-required options

The important planning rule:

> Do not promise a shipping price in campaign copy unless the campaign configuration actually enforces it.

If a creator wants free shipping, make it explicit during setup. Carrier-rated shipping requires item weights, dimensions, origin, and destination assumptions complete enough for a reliable quote.

Review the public [Shipping policy](/terms/#shipping-policy) and [No returns, fulfillment problems, and refunds policy](/terms/#returns-refunds) before finalizing campaign copy. Campaign-specific terms may add detail, but they must not contradict the platform policy or promise remedies the fulfillment team cannot provide.

### Mixed carts and add-on shipping

In multi-item carts:

- campaign tiers and campaign add-ons follow the owning campaign's shipping rules
- physical platform add-ons use a separate platform shipment
- digital rewards and digital add-ons do not affect shipping
- saved pledge totals, Manage Pledge, emails, reports, and fulfillment exports all use the shipping amount saved with the pledge

## Tax and Checkout Expectations

### What to tell supporters

> When you pledge, Stripe saves your payment method. You can change or cancel your pledge from the secure link in your confirmation email until the deadline, even if we have reached our goal. We only collect payment after the campaign ends and only if it reaches its goal.

Different campaigns settle separately, even if the supporter backed them in one checkout. Pledges under the same email for one successful campaign may be combined into one charge. When checkout shows a statement name, supporters can use it to recognize the charge later. See [Card statement name](#card-statement-name).

Reward tiers, support items, direct and custom campaign support, and campaign add-ons count toward the goal. Shipping, tax, platform add-ons and optional platform tips stay outside that total. The Pool charges no platform commission. Budget for payment processing, production and fulfillment.

### When someone needs help

- **The amount changed.** Editing an email or destination refreshes payment setup. The Pool recalculates tax and shipping with the destination. Correct a US ZIP code and state mismatch before continuing. A suggested city is optional. A state-only tax estimate can omit local taxes even with a complete address or a zero estimate. Avoid promising a tax rate in your pitch.
- **Confirmation is pending.** Ask the supporter to keep the checkout or return page open. After 20 seconds it explains the delay. When automatic checks stop, use **Check pledge status** on that attempt. If it remains unresolved, send the reference to [support](mailto:{{ site.platform.support_email }}). A delayed email alone is no reason to pledge again.
- **The cart still has items.** Once confirmed, only the submitted quantities leave the cart. Check the confirmation before placing another order. If two entries look like duplicates, ask the platform team to verify payment status before anyone tries another payment.
- **A card failed after closing.** Direct the supporter to their secure **Manage Pledge** link. Saving a new card can immediately retry the failed payment. If the team has corrected a duplicate, ask the supporter to check the amount on the secure page before paying. Never request card details by email.

See [How The Pool works](/about/) and the [Terms](/terms/) for supporter-facing wording.

## Campaign Reports and Fulfillment Handoff

### Before launch

In **Campaigns → Settings**, review **Campaign user reports**. Assigned campaign users are selected by default. Deselect anyone who does not need supporter data and check **Additional report emails**. Save and publish. Adding a report recipient does not give them dashboard access.

Name one person to handle packing and delivery questions. Give them the expected dates, shipping notes and an agreed way to handle damaged, incorrect, missing or delayed items.

### During fundraising

The **Daily pledge report** shows pledge history. A supporter who changes a pledge can appear more than once. The summary uses the current pledge amount and counts each Stripe fee once. Check which fees are actual, estimated or a mix. The amount after fees can include unpaid pledges, so reconcile it with payment status before spending.

In **Reports**, check the campaign and report type each time. **Rows** and **Load more** control the preview. **Download CSV** includes all matching report rows. If a scheduled email is missing, download the report and ask the platform team to check delivery.

### After the deadline

1. Open the **Fulfillment report** for the campaign. It combines current selections by supporter. You can download a fresh copy after payment updates, even if you already received the one-time export.
2. Confirm each payment succeeded before releasing rewards. Set aside unpaid or uncertain entries for the platform team. A reached goal or a row in the export alone does not confirm payment.
3. Use the saved variant, quantity, price, shipping address and delivery option. Pack campaign add-ons with the campaign shipment as appropriate. The platform team handles platform add-ons separately.
4. Keep exports with the people responsible for fulfillment. Tell supporters promptly about changes to the reward or delivery window and give them a contact for problems.

## Recommended Asset Bundle for a Strong Campaign

If a creator wants a simple target package, this is a strong one:

- `1` square hero image
- `1` wide hero image
- `1` creator image
- `1` campaign pitch video
- `3 to 8` gallery or inline images
- `1` short blurb
- `1` long-form campaign description of `300 to 900 words`
- one clear reward or `5 to 7` tiers if each offers something distinct
- `0 to 3` support items
- `0 to 5` campaign add-ons, if fixed-price extras make sense
- `0 to 3` stretch goals
- `0 to 2` launch-ready community decisions
- report recipient emails and fulfillment owner
- expected delivery windows and a fulfillment-problem contact/process for physical rewards
- dashboard editor emails, if creators need direct campaign access
- optional preview reviewer emails for pre-launch private review
- embed/promotion destinations for launch week
- QR/referral destinations and any partner codes needed before launch
- Blast subject/body/CTA copy for the first campaign supporter email
- an explicit decision to leave the featured-reward Shopping page disabled or supply its complete physical-product and availability facts

## Delivery Recommendations

To keep implementation clean, creators ideally deliver:

- final copy in a shared document or markdown file
- web-ready exported images
- one folder per campaign
- consistent file naming

Suggested naming patterns:

- `project-square.webp`
- `project-wide.webp`
- `creator-headshot.webp`
- `tier-poster-wide.webp`
- `gallery-01.webp`
- `gallery-02.webp`
- `campaign-pitch.webm`
- `addon-poster.webp`
- `addon-shirt.webp`

## Readiness Checklist

### Before you publish

- Read the title and blurb on the campaign card. Check the slug and the [card statement name](#card-statement-name) after your last title edit.
- Confirm the goal, dates and time zone. Ask a teammate to explain when a card will be charged after reading your page.
- Open a protected preview on a phone and a computer. Play the video, check the gallery and backgrounds, and review alt text and decorative images.
- Check each reward, its price, stock and variants. Try the $0 override and sold-out cases if you use them. Check that the first stretch goal appears when you intend.
- Confirm shipping costs, sizing, delivery dates and the contact for problems. Leave Shopping off unless the featured physical reward meets [all requirements](#optional-featured-reward-shopping-page).
- Review report recipients and assign someone to handle failed payments and fulfillment questions.

### Once the public page is live

- Open the published link signed out. Check the language, countdown, reward availability and public share image. If pledging is open, check cart prices and shipping choices without submitting a test pledge.
- Scan each QR code and test the embed where it will appear. Check the Instagram crop and include a working link.
- Send yourself a test before any supporter Blast. Check the audience and every link in the message.

### After the deadline

- Use the latest [fulfillment report](#campaign-reports-and-fulfillment-handoff), verify payments and assign each shipment.
- Confirm the final stretch goals. Post a diary entry with the next production milestone, expected delivery window and a contact for questions.

## Fast Creator Worksheet

Copy these prompts into your team’s planning document. Keep reviewer addresses, report recipients and other personal details private.

### Campaign basics {#required}

- **Project.** Title, public URL, creator, category and a one-sentence pitch.
- **Funding.** Goal in dollars, start and end dates, time zone, and what each stretch goal pays for.
- **Card statement.** Automatic name as previewed or the short name you want to use.
- **Media.** Square and wide images, creator photo, video, gallery, descriptions and captions.
- **Rewards.** Featured tier and a row per reward or add-on with price, variants, stock, eligibility, delivery method and timing.
### If anything is physical

- **Physical items.** Packed weight and size or shipping preset, shipping cost policy, delivery options, sizing, issue contact and any Shopping availability date.
### Team and outreach {#strongly-recommended-1}

- **People.** Editors, private reviewers, publishing lead, report recipients and fulfillment lead.
- **Promotion.** Partner links, QR destinations, embed locations, social images, first supporter message and first diary update.

</article>

<nav class="creator-checklist-toc" aria-labelledby="creator-checklist-toc-title">
  <h2 id="creator-checklist-toc-title">Contents</h2>
  <ol>
    <li><a href="#current-platform-notes">Current Platform Notes</a></li>
    <li><a href="#the-short-version">The Short Version</a></li>
    <li><a href="#what-makes-a-campaign-feel-complete">What Makes a Campaign Feel Complete</a></li>
    <li><a href="#core-campaign-information">Core Campaign Information</a></li>
    <li><a href="#admin-dashboard-handoff">Admin Dashboard Handoff</a></li>
    <li><a href="#card-statement-name">Card Statement Name</a></li>
    <li><a href="#save-preview-and-publish">Save, Preview, and Publish</a></li>
    <li><a href="#image-deliverables">Image Deliverables</a></li>
    <li><a href="#campaign-pitch-video">Campaign Pitch Video</a></li>
    <li><a href="#campaign-copy">Campaign Copy</a></li>
    <li><a href="#reward-and-tier-strategy">Reward and Tier Strategy</a></li>
    <li><a href="#support-items">Support Items</a></li>
    <li><a href="#add-on-products">Add-On Products</a></li>
    <li><a href="#optional-featured-reward-shopping-page">Optional Featured Reward Shopping Page</a></li>
    <li><a href="#stretch-goals">Stretch Goals</a></li>
    <li><a href="#community-decisions">Community Decisions</a></li>
    <li><a href="#production-diary">Production Diary</a></li>
    <li><a href="#promotion-and-embeds">Promotion and Embeds</a></li>
    <li><a href="#physical-rewards-and-shipping">Physical Rewards and Shipping</a></li>
    <li><a href="#tax-and-checkout-expectations">Tax and Checkout Expectations</a></li>
    <li><a href="#campaign-reports-and-fulfillment-handoff">Reports and Fulfillment</a></li>
    <li><a href="#recommended-asset-bundle-for-a-strong-campaign">Recommended Asset Bundle</a></li>
    <li><a href="#delivery-recommendations">Delivery Recommendations</a></li>
    <li><a href="#readiness-checklist">Readiness Checklist</a></li>
    <li><a href="#fast-creator-worksheet">Fast Creator Worksheet</a></li>
  </ol>
</nav>
</div>
