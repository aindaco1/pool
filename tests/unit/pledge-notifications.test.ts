import { describe, expect, it } from 'vitest';
import { DISPATCH_PREFIX, NOTICE_PREFIX, processPledgeNotifications, recordPledgeNotice } from '../../worker/src/pledge-notifications.js';
import { enqueueEmailOutbox, EMAIL_OUTBOX_PREFIX } from '../../worker/src/email-outbox.js';

class MemoryKV {
  data = new Map<string, string>();
  async get(key: string, options?: {type: string}) {
    const value = this.data.get(key);
    return value === undefined ? null : options?.type === 'json' ? JSON.parse(value) : value;
  }
  async put(key: string, value: string) { this.data.set(key, value); }
  async delete(key: string) { this.data.delete(key); }
  async list({ prefix, limit, cursor }: { prefix: string, limit: number, cursor?: string }) {
    const names = [...this.data.keys()].filter(k => k.startsWith(prefix) && (!cursor || k > cursor)).sort();
    const page = names.slice(0, limit);
    return { keys: page.map(name => ({ name })), list_complete: page.length === names.length, cursor: page.at(-1) };
  }
}

function setup() {
  const env = { PLEDGES: new MemoryKV() };
  const campaign = { slug: 'film', state: 'live', goal_amount: 100 };
  const getCampaign = async () => campaign;
  const sendMilestone = async (_env, _campaign, job, pledge) => {
    await enqueueEmailOutbox(env, { kind: 'milestone', dedupeKey: JSON.stringify(['milestone', 'film', job.id, pledge.email]),
      payload: { email: pledge.email, campaignSlug: 'film', milestone: job.milestone } });
  };
  const confirmations: string[] = [];
  const handlers = { getCampaign, sendMilestone, confirm: async (_env, _campaign, p) => { confirmations.push(p.orderId); } };
  const now = Date.now() + 180_000;
  const run = (overrides = {}) => processPledgeNotifications(env, { ...handlers, ...overrides }, now);
  const save = async (id: string, cents: number, email = id + '@example.test') => {
    const pledge = { orderId: id, campaignSlug: 'film', email, goalTrackingSubtotal: cents,
      pledgeStatus: 'active', createdAt: new Date().toISOString(), modifiedAt: new Date().toISOString() };
    await env.PLEDGES.put('pledge:' + id, JSON.stringify(pledge));
    return pledge;
  };
  const jobs = () => [...env.PLEDGES.data].filter(([key]) => key.startsWith(EMAIL_OUTBOX_PREFIX)).map(([, raw]) => JSON.parse(raw));
  return { env, save, run, jobs, confirmations, handlers };
}

describe('durable pledge notifications', () => {
  it('uses committed contributions after an increase, even with stale totals and an incomplete index', async () => {
    const { env, save, run, confirmations, jobs } = setup();
    await save('a', 4000);
    const raised = await save('b', 6000);
    await env.PLEDGES.put('stats:film', JSON.stringify({ pledgedAmount: 4000 }));
    await env.PLEDGES.put('campaign-pledges:film', JSON.stringify(['a']));
    await recordPledgeNotice(env, raised, 'modified');
    await run();
    expect(confirmations).toEqual([]);
    expect(jobs().map(j => j.payload.email).sort()).toEqual(['a@example.test', 'b@example.test']);
    expect(jobs().every(j => j.payload.milestone === 'goal')).toBe(true);
    expect(await env.PLEDGES.get('milestones:film', { type: 'json' })).toEqual(['one-third', 'two-thirds', 'goal']);
  });

  it('retries a partial queue and checkpoints the audience, including when the first recipient was already queued', async () => {
    const { env, save, run, jobs, handlers } = setup();
    for (let i = 0; i < 12; i++) await save('p' + String(i).padStart(2, '0'), 1000);
    const extra = await save('repeat', 0, 'p00@example.test');
    await recordPledgeNotice(env, extra, 'created');
    let interrupted = false;
    await expect(run({ sendMilestone: async (...args) => {
      await handlers.sendMilestone(...args);
      if (!interrupted) { interrupted = true; throw Error('lost enqueue acknowledgment'); }
    } })).rejects.toThrow('lost enqueue acknowledgment');
    expect(await env.PLEDGES.get('milestones:film')).toBeNull();
    await save('late', 100);
    const cancelled = await env.PLEDGES.get('pledge:p11', { type: 'json' });
    await env.PLEDGES.put('pledge:p11', JSON.stringify({ ...cancelled, pledgeStatus: 'cancelled' }));
    await run();
    await run();
    expect(jobs()).toHaveLength(11);
    expect(jobs().map(j => j.payload.email)).not.toContain('late@example.test');
    expect(jobs().map(j => j.payload.email)).not.toContain('p11@example.test');
    expect(await env.PLEDGES.get(DISPATCH_PREFIX + 'film:goal')).toBeNull();
    expect(await env.PLEDGES.get('milestones:film', { type: 'json' })).toContain('goal');
  });

  it('repairs only the reconciled recipient of an already marked goal and deduplicates a repeated repair', async () => {
    const { env, save, run, confirmations, jobs } = setup();
    const missing = await save('missing', 6000);
    await save('already-got-goal', 5000);
    await env.PLEDGES.put('milestones:film', JSON.stringify(['one-third', 'two-thirds', 'goal']));
    for (let pass = 0; pass < 2; pass++) {
      await recordPledgeNotice(env, missing, 'goal-recovery');
      await run();
    }
    expect(jobs().map(j => j.payload.email)).toEqual(['missing@example.test']);
    expect(confirmations).toEqual([]);
  });

  it('does not consume an invisible audience member or block the other recipients', async () => {
    const { env, save, run, jobs } = setup();
    const first = await save('temporarily-invisible', 5000);
    await save('visible', 5000);
    await env.PLEDGES.put(DISPATCH_PREFIX + 'film:goal', JSON.stringify({
      campaignSlug: 'film', id: 'goal', milestone: 'goal', pledgedAmount: 10000, goalAmount: 10000,
      audience: [[first.orderId], ['visible']], occurredAt: first.createdAt
    }));
    await env.PLEDGES.delete('pledge:' + first.orderId);
    await expect(run()).rejects.toThrow('not visible');
    expect(jobs().map(j => j.payload.email)).toEqual(['visible@example.test']);
    expect(await env.PLEDGES.get('milestones:film')).toBeNull();
    await env.PLEDGES.put('pledge:' + first.orderId, JSON.stringify(first));
    await run();
    expect(jobs()).toHaveLength(2);
    expect(await env.PLEDGES.get('milestones:film', { type: 'json' })).toContain('goal');
  });

  it('never confirms an abandoned write or a cancelled pledge', async () => {
    const { env, save, run, jobs, confirmations } = setup();
    const p = await save('uncommitted', 12000);
    await recordPledgeNotice(env, p, 'created');
    await env.PLEDGES.delete('pledge:uncommitted');
    await run();
    expect(await env.PLEDGES.get(NOTICE_PREFIX + 'uncommitted:created')).toBeTruthy();
    await env.PLEDGES.put('pledge:uncommitted', JSON.stringify({ ...p, pledgeStatus: 'cancelled' }));
    await run();
    expect(confirmations).toEqual([]);
    expect(jobs()).toEqual([]);
  });
});
