import { getPlatformName } from './provider-config.js';
import campaignCardName from '../../assets/js/card-statement.js';

// A conservative subset of Stripe's Latin characters. Leave room for the
// account prefix (2–10 characters) and Stripe's "* " separator.
const suffixPattern = /^[A-Za-z0-9 -]*[A-Za-z][A-Za-z0-9 -]*$/;
const maxSuffix = prefixLength => 22 - prefixLength - 2;
export const guaranteedLength = maxSuffix(10);

export function normalizeCardSuffix(value, limit = maxSuffix(2)) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return '';
  return text.length <= limit && suffixPattern.test(text) ? text.toUpperCase() : null;
}

function platformFallback(env) {
  return normalizeCardSuffix(getPlatformName(env).slice(0, guaranteedLength)) || '';
}

export function cardStatementSettings(env, prefix) {
  return {
    prefix,
    maxLength: prefix ? maxSuffix(prefix.length) : guaranteedLength,
    defaultLength: guaranteedLength,
    pattern: suffixPattern.source,
    fallback: platformFallback(env)
  };
}

export function cardSuffix(env, campaign) {
  return normalizeCardSuffix(campaign?.statement_descriptor_suffix)
    || campaignCardName(campaign?.title, platformFallback(env), guaranteedLength);
}

export function cardPaymentFields(env, campaign) {
  const suffix = cardSuffix(env, campaign);
  return {
    ...(suffix && { statement_descriptor_suffix: suffix }),
    ...(campaign?.title && { description: `${campaign.title} - ${getPlatformName(env)}`.slice(0, 500) })
  };
}
