// A checkout can disappear between any two awaits. Record the work before the
// pledge write and resolve its recipient and amounts from committed pledge truth.
import { checkMilestones, getSentMilestones, markMilestoneSent } from './stats.js';
import { getEffectiveState } from './campaigns.js';
import { campaignDeadlineDate } from './timezone.js';
import { readPoolPledgeBatch } from './admin-pool-read-model.js';

export const NOTICE_PREFIX = 'pool:pledge-notice:v1:';
export const DISPATCH_PREFIX = 'pool:milestone-dispatch:v1:';
const PLEDGE_VISIBILITY_DELAY_MS = 90_000;
const UNCOMMITTED_GRACE_MS = 86_400_000;
const RECIPIENT_BATCH = 10;

export async function recordPledgeNotice(env, pledge, kind) {
  const at = kind === 'modified' ? pledge.modifiedAt : pledge.createdAt;
  const key = NOTICE_PREFIX + pledge.orderId + ':' + kind + (kind === 'modified' ? ':' + at : '');
  await env.PLEDGES.put(key, JSON.stringify({
    orderId: pledge.orderId, campaignSlug: pledge.campaignSlug, kind, at,
    readyAt: Date.now() + PLEDGE_VISIBILITY_DELAY_MS
  }));
}

export async function activePledges(env, campaignSlugs) {
  const campaigns = new Map([...campaignSlugs].map(slug => [slug, []]));
  let cursor;
  do {
    const page = await env.PLEDGES.list({ prefix: 'pledge:', limit: 100, cursor });
    const pledges = await readPoolPledgeBatch(env.PLEDGES, page.keys.map(key => key.name.slice('pledge:'.length)));
    for (const pledge of pledges) {
      if (pledge && pledge.pledgeStatus !== 'cancelled') campaigns.get(pledge.campaignSlug)?.push(pledge);
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return campaigns;
}

export function fundingAmounts(campaign, pledges) {
  const goalAmount = Math.round(campaign.goal_amount * 100);
  const pledgedAmount = pledges.reduce((total, p) => total + (p.goalTrackingSubtotal ?? p.subtotal ?? p.amount ?? 0), 0);
  return { goalAmount, pledgedAmount };
}

async function eligibleForFundingNotice(env, campaign, occurredAt, now) {
  if (campaign.charged) return false;
  const state = getEffectiveState(campaign, env);
  if (state === 'live') return true;
  if (state !== 'post' || !occurredAt || !campaign.goal_deadline) return false;
  const deadline = campaignDeadlineDate(campaign.goal_deadline, env).getTime();
  return Date.parse(occurredAt) <= deadline && now >= deadline && now - deadline <= UNCOMMITTED_GRACE_MS &&
    !(await env.PLEDGES.get('campaign-charged:' + campaign.slug));
}

export async function prepareMilestoneDispatches(env, campaign, pledges, occurredAt = new Date().toISOString()) {
  const { goalAmount, pledgedAmount } = fundingAmounts(campaign, pledges);
  const milestones = await checkMilestones(env, campaign.slug, pledgedAmount, goalAmount, campaign);
  for (const item of milestones) {
    await scheduleMilestoneDispatch(env, campaign, pledges, {
      id: item.id || item, milestone: item.type || item, stretchGoalName: item.name,
      pledgedAmount, goalAmount, occurredAt
    });
  }
  return milestones;
}

export async function scheduleMilestoneDispatch(env, campaign, pledges, milestone) {
  const key = DISPATCH_PREFIX + campaign.slug + ':' + milestone.id;
  if (await env.PLEDGES.get(key)) return;
  const audience = new Map();
  for (const pledge of pledges) {
    const email = String(pledge.email || '').trim().toLowerCase();
    if (!email) continue;
    if (!audience.has(email)) audience.set(email, []);
    audience.get(email).push(pledge.orderId);
  }
  await env.PLEDGES.put(key, JSON.stringify({
    campaignSlug: campaign.slug, ...milestone, audience: [...audience.values()]
  }));
}

// A failed or not-yet-visible record must not starve later pages.
async function visitPage(env, prefix, limit, visit) {
  const cursorKey = 'pool:notice-cursor:v1:' + prefix;
  const cursor = await env.PLEDGES.get(cursorKey);
  const page = await env.PLEDGES.list({ prefix, limit, cursor: cursor || undefined });
  const errors = [];
  for (const { name } of page.keys) {
    try {
      const value = await env.PLEDGES.get(name, { type: 'json' });
      if (value) await visit(name, value);
    } catch (error) {
      errors.push(error);
    }
  }
  if (!page.list_complete && page.cursor) await env.PLEDGES.put(cursorKey, page.cursor);
  else if (cursor) await env.PLEDGES.delete(cursorKey);
  return errors;
}

export async function processPledgeNotifications(env, { getCampaign, confirm, sendMilestone }, now = Date.now()) {
  const due = [];
  const errors = await visitPage(env, NOTICE_PREFIX, 8, async (key, notice) => {
    if (notice.readyAt > now) return;
    const pledge = await env.PLEDGES.get('pledge:' + notice.orderId, { type: 'json' });
    if (!pledge || pledge.campaignSlug !== notice.campaignSlug ||
        (notice.kind === 'modified' && !(pledge.modifiedAt >= notice.at))) {
      if (now - notice.readyAt > UNCOMMITTED_GRACE_MS) await env.PLEDGES.delete(key);
      return;
    }
    due.push({ key, notice, pledge });
  });

  const campaigns = new Map();
  async function campaignFor(slug) {
    if (!campaigns.has(slug)) {
      const campaign = await getCampaign(env, slug);
      if (!campaign) throw new Error('Campaign catalog unavailable for pending notification');
      campaigns.set(slug, campaign);
    }
    return campaigns.get(slug);
  }

  if (due.length) {
    const groups = await activePledges(env, new Set(due.map(row => row.pledge.campaignSlug)));
    for (const [slug, pledges] of groups) {
      try {
        const campaign = await campaignFor(slug);
        const notices = due.filter(row => row.pledge.campaignSlug === slug);
        // Listing and a single-key read can briefly disagree across KV locations.
        if (notices.some(({ pledge }) => pledge.pledgeStatus !== 'cancelled' &&
            !pledges.some(p => p.orderId === pledge.orderId && p.modifiedAt === pledge.modifiedAt))) continue;
        const live = getEffectiveState(campaign, env) === 'live' && !campaign.charged;
        const changes = notices.filter(({ notice }) => ['created', 'modified'].includes(notice.kind));
        if (changes.length) {
          const occurredAt = changes.map(({ notice }) => notice.at).sort()[0];
          if (await eligibleForFundingNotice(env, campaign, occurredAt, now)) {
            await prepareMilestoneDispatches(env, campaign, pledges, occurredAt);
          }
        }
        for (const { key, notice, pledge } of notices) {
          try {
            if (pledge.pledgeStatus === 'active' && !pledge.charged) {
              if (['created', 'confirmation-recovery'].includes(notice.kind) && !pledge.emailSent && !pledge.emailQueued) {
                await confirm(env, campaign, pledge);
              }
              // Only an operator-reconciled recipient can repair a legacy, already marked broadcast.
              if (notice.kind === 'goal-recovery' && live && (await getSentMilestones(env, slug)).includes('goal')) {
                const amounts = fundingAmounts(campaign, pledges);
                if (amounts.goalAmount > 0 && amounts.pledgedAmount >= amounts.goalAmount) {
                  await sendMilestone(env, campaign, { id: 'goal', milestone: 'goal', ...amounts }, pledge);
                }
              }
            }
            await env.PLEDGES.delete(key);
          } catch (error) {
            errors.push(error);
          }
        }
      } catch (error) {
        errors.push(error);
      }
    }
  }

  errors.push(...await visitPage(env, DISPATCH_PREFIX, 2, async (key, job) => {
    const campaign = await campaignFor(job.campaignSlug);
    const sent = await getSentMilestones(env, job.campaignSlug);
    if (sent.includes(job.id) || !(await eligibleForFundingNotice(env, campaign, job.occurredAt, now))) {
      await env.PLEDGES.delete(key);
      return;
    }
    const higher = job.id === 'one-third' ? ['two-thirds', 'goal'] : job.id === 'two-thirds' ? ['goal'] : [];
    for (const id of higher) {
      if (sent.includes(id) || await env.PLEDGES.get(DISPATCH_PREFIX + job.campaignSlug + ':' + id)) {
        await env.PLEDGES.delete(key);
        return;
      }
    }
    const retries = [];
    const end = Math.min(RECIPIENT_BATCH, job.audience.length);
    for (const ids of job.audience.slice(0, end)) {
      try {
        const candidates = await readPoolPledgeBatch(env.PLEDGES, ids);
        const pledge = candidates.find(p => p?.campaignSlug === job.campaignSlug && p.email && p.pledgeStatus !== 'cancelled');
        if (pledge) await sendMilestone(env, campaign, job, pledge);
        else if (candidates.some(p => !p)) throw new Error('Milestone recipient pledge is not visible');
      } catch (error) {
        retries.push(ids);
        errors.push(error);
      }
    }
    if (end < job.audience.length || retries.length) {
      await env.PLEDGES.put(key, JSON.stringify({ ...job, audience: [...job.audience.slice(end), ...retries] }));
      return;
    }
    const skipped = job.id === 'goal' ? ['one-third', 'two-thirds'] : job.id === 'two-thirds' ? ['one-third'] : [];
    // One write also avoids competing same-key updates for skipped milestones.
    await markMilestoneSent(env, job.campaignSlug, job.id, skipped);
    await env.PLEDGES.delete(key);
  }));
  if (errors.length) throw errors[0];
}
