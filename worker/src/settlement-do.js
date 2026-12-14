const DEFAULT_SETTLEMENT_LOCK_TTL_MS = 15 * 60 * 1000;
const MAX_OWNER_LENGTH = 128;
const MAX_REASON_LENGTH = 80;
const LOCK_KEY = 'settlement-lock';

export class SettlementCoordinator {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse({ ok: true });
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed' }, 405);
    }

    let body;
    try {
      body = await request.json();
    } catch (_err) {
      return jsonResponse({ error: 'Invalid JSON body' }, 400);
    }

    const payload = validatePayload(body);
    if (!payload.ok) {
      return jsonResponse({ error: payload.error }, 400);
    }

    if (url.pathname === '/claim') {
      return this.handleClaim(payload.value);
    }

    if (url.pathname === '/hold-pair') {
      return this.holdPair(payload.value, body.orderIds);
    }

    if (url.pathname === '/recovery-session') {
      return this.recoverySession(payload.value, body);
    }

    if (url.pathname === '/release') {
      return this.handleRelease(payload.value);
    }

    if (url.pathname === '/status') {
      return this.handleStatus(payload.value);
    }

    return jsonResponse({ error: 'Not found' }, 404);
  }

  // KV replicas can lag behind a correction. Keep both IDs out of collection
  // even if a different region immediately runs settlement or an old callback.
  async holdPair(payload, orderIds) {
    if (!Array.isArray(orderIds) || orderIds.length !== 2 || orderIds[0] === orderIds[1] ||
        !orderIds.every(id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id))) {
      return jsonResponse({ ok: false }, 400);
    }
    const result = await this.ctx.storage.transaction(async storage => {
      const lock = await storage.get(LOCK_KEY);
      if (lock?.owner !== payload.owner || lock.expiresAt <= Date.now()) return { ok: false };
      const holds = await storage.get('collection-holds') || [];
      const existing = holds.find(pair => pair.orderIds.some(id => orderIds.includes(id)));
      if (existing) return { ok: existing.orderIds.every((id, i) => id === orderIds[i]), startedAt: existing.startedAt };
      const startedAt = Date.now();
      await storage.put('collection-holds', [...holds, { orderIds, startedAt }]);
      return { ok: true, startedAt };
    });
    return jsonResponse(result, result.ok ? 200 : 409);
  }

  // Keep the current on-site checkout strongly consistent across tabs and regions.
  // The immutable KV binding still identifies the initial hosted session.
  async recoverySession(payload, { orderId, duplicateOrderId, action, previousId, sessionId }) {
    const result = await this.ctx.storage.transaction(async storage => {
      const lock = await storage.get(LOCK_KEY);
      if (lock?.owner !== payload.owner || lock.campaignSlug !== payload.campaignSlug ||
          lock.expiresAt <= Date.now()) return { ok: false };
      const holds = await storage.get('collection-holds') || [];
      if (!holds.some(pair => pair.orderIds[0] === orderId && pair.orderIds[1] === duplicateOrderId)) {
        return { ok: false };
      }
      const key = `recovery:${orderId}`;
      let state = await storage.get(key) || null;
      if (action === 'read') return { ok: true, state };
      const valid = id => typeof id === 'string' && /^cs_[a-zA-Z0-9_]{1,240}$/.test(id);
      if (!valid(previousId)) return { ok: false };
      if (action === 'reserve') {
        if (state && !state.sessionId) return { ok: state.previousId === previousId, state };
        if (state && state.sessionId !== previousId) return { ok: false };
        state = { previousId, startedAt: Date.now(), sessionId: null };
      } else if (action === 'bind' && valid(sessionId) && sessionId !== previousId &&
          state?.previousId === previousId && (!state.sessionId || state.sessionId === sessionId)) {
        state = { ...state, sessionId };
      } else return { ok: false };
      await storage.put(key, state);
      return { ok: true, state };
    });
    return jsonResponse(result, result.ok ? 200 : 409);
  }

  async handleClaim(payload) {
    const result = await this.ctx.storage.transaction(async (storage) => {
      const now = Date.now();
      const existing = await storage.get(LOCK_KEY);

      if (existing && existing.expiresAt > now && existing.owner !== payload.owner) {
        return {
          ok: false,
          locked: true,
          owner: existing.owner,
          reason: existing.reason || '',
          acquiredAt: existing.acquiredAt,
          expiresAt: existing.expiresAt
        };
      }

      const lock = {
        campaignSlug: payload.campaignSlug,
        owner: payload.owner,
        reason: payload.reason,
        acquiredAt: existing?.owner === payload.owner ? existing.acquiredAt : now,
        refreshedAt: now,
        expiresAt: now + payload.ttlMs
      };

      await storage.put(LOCK_KEY, lock);

      return {
        ok: true,
        locked: false,
        heldOrderIds: (await storage.get('collection-holds') || []).flatMap(pair => pair.orderIds),
        owner: lock.owner,
        reason: lock.reason,
        acquiredAt: lock.acquiredAt,
        expiresAt: lock.expiresAt
      };
    });

    return jsonResponse(result, result.ok ? 200 : 409);
  }

  async handleRelease(payload) {
    const result = await this.ctx.storage.transaction(async (storage) => {
      const existing = await storage.get(LOCK_KEY);
      if (!existing || existing.expiresAt <= Date.now()) {
        await storage.delete(LOCK_KEY);
        return { ok: true, released: false };
      }

      if (existing.owner !== payload.owner) {
        return {
          ok: false,
          error: 'Settlement lock owned by another run',
          owner: existing.owner,
          expiresAt: existing.expiresAt
        };
      }

      await storage.delete(LOCK_KEY);
      return { ok: true, released: true };
    });

    return jsonResponse(result, result.ok ? 200 : 409);
  }

  async handleStatus(_payload) {
    const existing = await this.ctx.storage.get(LOCK_KEY);
    if (!existing || existing.expiresAt <= Date.now()) {
      if (existing) await this.ctx.storage.delete(LOCK_KEY);
      return jsonResponse({ ok: true, locked: false });
    }

    return jsonResponse({
      ok: true,
      locked: true,
      owner: existing.owner,
      reason: existing.reason || '',
      acquiredAt: existing.acquiredAt,
      expiresAt: existing.expiresAt
    });
  }
}

function validatePayload(body) {
  const campaignSlug = String(body?.campaignSlug || '').trim();
  const owner = String(body?.owner || '').trim();
  const reason = String(body?.reason || '').trim().slice(0, MAX_REASON_LENGTH);
  const ttlMs = Number(body?.ttlMs || DEFAULT_SETTLEMENT_LOCK_TTL_MS);

  if (!campaignSlug || !/^[a-z0-9-]+$/.test(campaignSlug)) {
    return { ok: false, error: 'Invalid campaign slug' };
  }

  if (!owner || owner.length > MAX_OWNER_LENGTH) {
    return { ok: false, error: 'Invalid lock owner' };
  }

  if (!Number.isFinite(ttlMs) || ttlMs < 30_000 || ttlMs > DEFAULT_SETTLEMENT_LOCK_TTL_MS) {
    return { ok: false, error: 'Invalid lock TTL' };
  }

  return {
    ok: true,
    value: {
      campaignSlug,
      owner,
      reason,
      ttlMs: Math.floor(ttlMs)
    }
  };
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json'
    }
  });
}
