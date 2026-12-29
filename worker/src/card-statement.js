import { getPlatformName } from './provider-config.js';
import {
  cardStatementFields, cardStatementSettings as statementSettings,
  normalizeCardSuffix, suggestCardName
} from '../../shared/dust-wave-platform/packages/worker-core/src/card-statement.js';

export function cardStatementSettings(env, prefix) {
  return statementSettings(prefix, getPlatformName(env));
}

export function cardSuffix(env, campaign) {
  return normalizeCardSuffix(campaign?.statement_descriptor_suffix)
    || suggestCardName(campaign?.title, cardStatementSettings(env, '').fallback);
}

export function cardPaymentFields(env, campaign) {
  return {
    ...cardStatementFields(cardSuffix(env, campaign)),
    ...(campaign?.title && { description: `${campaign.title} - ${getPlatformName(env)}`.slice(0, 500) })
  };
}
