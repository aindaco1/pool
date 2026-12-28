import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_STRIPE_API_VERSION, StripeApiError, createStripeClient, readCardPrefix } from '../../worker/src/stripe.js';
import { cardPaymentFields, cardStatementSettings, cardSuffix } from '../../worker/src/card-statement.js';
import { WORKER_USER_AGENT } from '../../worker/src/version.js';

describe('Stripe Worker client integrity', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pins the API version, carries idempotency, flattens metadata, and emits redacted observations', async () => {
    const observations: unknown[] = [];
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ id: 'pi_123', object: 'payment_intent' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Request-Id': 'req_123' }
    }));
    vi.stubGlobal('fetch', fetchMock);
    const stripe = createStripeClient('sk_test_secret', { onRequest: (event: unknown) => observations.push(event) });
    await stripe.paymentIntents.create({ amount: 1200, currency: 'usd', metadata: { orderId: 'order-1' } }, { idempotencyKey: 'settle:order-1' });
    const [, init] = fetchMock.mock.calls[0];
    const headers = new Headers(init?.headers);
    expect(headers.get('Stripe-Version')).toBe(DEFAULT_STRIPE_API_VERSION);
    expect(headers.get('User-Agent')).toBe(WORKER_USER_AGENT);
    expect(headers.get('Idempotency-Key')).toBe('settle:order-1');
    expect(String(init?.body)).toContain('metadata%5BorderId%5D=order-1');
    expect(observations).toEqual([expect.objectContaining({
      path: '/payment_intents', success: true, status: 200, requestId: 'req_123', objectId: 'pi_123'
    })]);
    expect(JSON.stringify(observations)).not.toContain('sk_test_secret');
  });

  it('uses the shortened static descriptor when no prefix is set and tolerates restricted account access', async () => {
    const request = vi.fn()
      .mockResolvedValueOnce(Response.json({ settings: { payments: { statement_descriptor: 'DUSTWAVE MERCH' } } }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockRejectedValueOnce(new Error('timeout'));
    vi.stubGlobal('fetch', request);
    const prefix = await readCardPrefix('sk_test_fixture');
    expect(prefix).toBe('DUSTWAVE M');
    expect(cardStatementSettings({}, prefix).maxLength).toBe(10);
    const payment = cardPaymentFields({}, { title: 'Tubers' });
    expect(payment.statement_descriptor_suffix).toBe('TUBERSPOOL');
    expect(prefix + '* ' + payment.statement_descriptor_suffix).toHaveLength(22);
    expect(await readCardPrefix('sk_test_fixture')).toBe('');
    expect(await readCardPrefix('sk_test_fixture')).toBe('');
    expect(request).toHaveBeenCalledWith('https://api.stripe.com/v1/account', expect.objectContaining({ method: 'GET' }));
  });

  it('derives stable card names from campaign titles and respects overrides', () => {
    expect(cardSuffix({}, { title: 'El Río' })).toBe('ELRIO-POOL');
    expect(cardSuffix({}, { title: 'Human Error', statement_descriptor_suffix: '' })).toBe('HUMANERROR');
    expect(cardSuffix({}, { title: 'POSSESSIONS' })).toBe('POSSESSION');
    expect(cardSuffix({}, { title: 'Tubers', statement_descriptor_suffix: '123*' })).toBe('TUBERSPOOL');
    expect(cardSuffix({}, { title: 'Tubers', statement_descriptor_suffix: 'tubers-pool' })).toBe('TUBERS-POOL');
    expect(cardSuffix({}, { title: '2026 👋' })).toBe('THE POOL');
    expect(cardSuffix({ PLATFORM_NAME: 'Cinema' }, { title: 'One' })).toBe('ONE-CINEMA');
  });

  it('normalizes Stripe decline details for durable recovery decisions', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: {
      type: 'card_error', code: 'card_declined', decline_code: 'insufficient_funds', message: 'Your card was declined.',
      payment_intent: { id: 'pi_failed' }
    } }), { status: 402, headers: { 'Request-Id': 'req_failed' } })));
    const stripe = createStripeClient('sk_test_secret');
    await expect(stripe.paymentIntents.create({ amount: 1200, currency: 'usd' }, { idempotencyKey: 'settle:failed' }))
      .rejects.toMatchObject<Partial<StripeApiError>>({
        name: 'StripeApiError', type: 'card_error', code: 'card_declined', declineCode: 'insufficient_funds',
        statusCode: 402, requestId: 'req_failed', objectId: 'pi_failed', retryable: false
      });
  });

  it('classifies no-response failures as retryable without claiming an object id', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('socket reset'); }));
    const stripe = createStripeClient('sk_test_secret');
    await expect(stripe.customers.create({ email: 'supporter@example.com' }, { idempotencyKey: 'customer:order-1' }))
      .rejects.toMatchObject({ name: 'StripeApiError', type: 'network_error', retryable: true, objectId: '' });
  });

  it('fails missing credentials and object IDs before provider work', () => {
    expect(() => createStripeClient('')).toThrow('Stripe API key is required');
    const fetchMock = vi.fn();
    const stripe = createStripeClient('sk_test_secret', { fetchImplementation: fetchMock });
    expect(() => stripe.paymentIntents.retrieve('')).toThrow('A Stripe object ID is required');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
