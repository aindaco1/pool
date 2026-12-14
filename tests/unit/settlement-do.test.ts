import { describe, expect, it } from 'vitest';
import { SettlementCoordinator } from '../../worker/src/settlement-do.js';

class MockDurableObjectStorage {
  store = new Map<string, unknown>();

  async get(key: string) {
    return this.store.get(key);
  }

  async put(key: string, value: unknown) {
    this.store.set(key, value);
  }

  async delete(key: string) {
    this.store.delete(key);
  }

  async transaction<T>(callback: (storage: MockDurableObjectStorage) => Promise<T>) {
    return callback(this);
  }
}

class MockDurableObjectState {
  storage = new MockDurableObjectStorage();
}

async function callCoordinator(coordinator: SettlementCoordinator, path: string, body: Record<string, unknown>) {
  const response = await coordinator.fetch(new Request(`https://settlement.test${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      campaignSlug: 'hand-relations',
      owner: 'owner-a',
      ...body
    })
  }));
  return {
    status: response.status,
    body: await response.json()
  };
}

describe('SettlementCoordinator', () => {
  it('holds one pair across lock releases without allowing a rival or conflicting hold', async () => {
    const coordinator = new SettlementCoordinator(new MockDurableObjectState() as never, {} as never);
    const pair = { orderIds: ['original', 'later'] };
    await callCoordinator(coordinator, '/claim', {});
    expect((await callCoordinator(coordinator, '/hold-pair', { ...pair, owner: 'rival' })).status).toBe(409);
    const hold = await callCoordinator(coordinator, '/hold-pair', pair);
    expect(hold.status).toBe(200);
    expect((await callCoordinator(coordinator, '/hold-pair', pair)).body).toEqual(hold.body);
    expect((await callCoordinator(coordinator, '/hold-pair', { orderIds: ['original', 'other'] })).status).toBe(409);
    await callCoordinator(coordinator, '/release', {});
    expect((await callCoordinator(coordinator, '/claim', { owner: 'next' })).body.heldOrderIds).toEqual(pair.orderIds);
  });

  it('pins a pending payment to the held original and rejects stale replacements', async () => {
    const coordinator = new SettlementCoordinator(new MockDurableObjectState() as never, {} as never);
    const call = (action: string, options = {}) => callCoordinator(coordinator, '/recovery-session', {
      orderId: 'original', duplicateOrderId: 'later', action, previousId: 'cs_old', ...options
    });
    await callCoordinator(coordinator, '/claim', {});
    expect((await call('reserve')).status).toBe(409);
    await callCoordinator(coordinator, '/hold-pair', { orderIds: ['original', 'later'] });
    expect((await call('reserve', { owner: 'rival' })).status).toBe(409);
    expect((await call('reserve', { orderId: 'later', duplicateOrderId: 'original' })).status).toBe(409);
    const pending = await call('reserve');
    expect(pending.status).toBe(200);
    expect(await call('reserve')).toEqual(pending);
    expect((await call('bind', { sessionId: 'cs_next' })).status).toBe(200);
    expect((await call('bind', { sessionId: 'cs_wrong' })).status).toBe(409);
    expect((await call('reserve')).status).toBe(409);
    expect((await call('read')).body.state.sessionId).toBe('cs_next');
    expect((await call('reserve', { previousId: 'cs_next' })).status).toBe(200);
  });

  it('serializes settlement claims per campaign owner', async () => {
    const coordinator = new SettlementCoordinator(new MockDurableObjectState() as never, {} as never);

    const first = await callCoordinator(coordinator, '/claim', { reason: 'settle-dispatch' });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ ok: true, owner: 'owner-a', locked: false });

    const competing = await callCoordinator(coordinator, '/claim', { owner: 'owner-b' });
    expect(competing.status).toBe(409);
    expect(competing.body).toMatchObject({ ok: false, locked: true, owner: 'owner-a' });

    const refresh = await callCoordinator(coordinator, '/claim', { owner: 'owner-a' });
    expect(refresh.status).toBe(200);
    expect(refresh.body).toMatchObject({ ok: true, owner: 'owner-a' });

    const release = await callCoordinator(coordinator, '/release', { owner: 'owner-a' });
    expect(release.status).toBe(200);
    expect(release.body).toMatchObject({ ok: true, released: true });

    const afterRelease = await callCoordinator(coordinator, '/claim', { owner: 'owner-b' });
    expect(afterRelease.status).toBe(200);
    expect(afterRelease.body).toMatchObject({ ok: true, owner: 'owner-b' });
  });
});
