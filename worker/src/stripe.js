/**
 * Pool's Stripe policy adapter over the shared, characterized Worker client.
 */

import {
  StripeApiError,
  createStripeClient as createPlatformStripeClient,
  verifyStripeSignature
} from '../../shared/dust-wave-platform/packages/worker-core/src/stripe.js';
import { WORKER_USER_AGENT } from './version.js';
import { fetchProviderResponse } from '../../shared/dust-wave-platform/packages/worker-core/src/provider-response.js';

export const DEFAULT_STRIPE_API_VERSION = '2026-02-25.clover';

export { StripeApiError, verifyStripeSignature };

export function createStripeClient(secretKey, clientOptions = {}) {
  return createPlatformStripeClient(secretKey, {
    ...clientOptions,
    stripeVersion: clientOptions.stripeVersion || DEFAULT_STRIPE_API_VERSION,
    userAgent: clientOptions.userAgent || WORKER_USER_AGENT
  });
}

// The shared client has no account read. Only the public prefix leaves this
// adapter. A restricted key or slow Stripe response must not block editing.
export async function readCardPrefix(secret) {
  if (!secret) return '';
  try {
    return await fetchProviderResponse('https://api.stripe.com/v1/account', {
      method: 'GET',
      headers: { Authorization: `Bearer ${secret}`, 'Stripe-Version': DEFAULT_STRIPE_API_VERSION }
    }, 1500, fetch, async response => {
      if (!response.ok) return '';
      const { settings } = await response.json();
      const prefix = settings?.card_payments?.statement_descriptor_prefix || settings?.payments?.statement_descriptor;
      return typeof prefix === 'string' && prefix.trim().length >= 2 ? prefix.trim().slice(0, 10) : '';
    });
  } catch {
    return '';
  }
}

// The shared client does not yet expose paymentIntents.list. A settlement
// group retains only its latest attempt, so also check older provider records.
export async function listCustomerIntents(secret, customer) {
  const query = new URLSearchParams({ customer, limit: '100' });
  const response = await fetch(`https://api.stripe.com/v1/payment_intents?${query}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${secret}`, 'Stripe-Version': DEFAULT_STRIPE_API_VERSION }
  });
  if (!response.ok) throw new Error('Stripe payment history is unavailable.');
  const page = await response.json();
  if (page.has_more !== false || !Array.isArray(page.data)) throw new Error('Incomplete Stripe payment history.');
  return page.data;
}
