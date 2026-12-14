const selectionFields = [
  'tierId', 'tierQty', 'additionalTiers', 'supportItems', 'bundleAddOns',
  'customAmount', 'amount', 'subtotal', 'goalTrackingSubtotal', 'shipping', 'tax', 'tipAmount'
];

function validBalance(p) {
  return p.currency === 'usd' && p.charged === false && !p.stripeChargeId && !p.stripePaymentIntentId &&
    p.stripeCustomerId && [p.subtotal, p.shipping, p.tax, p.tipAmount, p.amount].every(n => Number.isSafeInteger(n) && n >= 0) &&
    p.amount > 0 && p.amount === p.subtotal + p.shipping + p.tax + p.tipAmount &&
    Number.isFinite(p.tipPercent) && Math.round(p.subtotal * p.tipPercent / 100) === p.tipAmount;
}

function sameAddress(a, b) {
  const fields = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  fields.delete('name');
  return [...fields].every(key => a?.[key] === b?.[key]);
}

export function duplicateWithdrawalConflict(duplicate, kept, campaignSlug, failedPair = false) {
  if (!duplicate || !kept || duplicate.orderId === kept.orderId ||
      duplicate.campaignSlug !== campaignSlug || kept.campaignSlug !== campaignSlug ||
      !duplicate.email || duplicate.email.toLowerCase() !== kept.email?.toLowerCase() ||
      !(Date.parse(duplicate.createdAt) > Date.parse(kept.createdAt))) {
    return 'Select the later duplicate and the earlier pledge for the same supporter and campaign.';
  }
  if (duplicate.charged !== false || duplicate.stripeChargeId || duplicate.stripePaymentIntentId ||
      !(duplicate.pledgeStatus === 'payment_failed' ||
        (duplicate.pledgeStatus === 'cancelled' && duplicate.duplicateWithdrawal?.keptOrderId === kept.orderId))) {
    return 'The later pledge needs payment reconciliation.';
  }
  if (failedPair) {
    const fields = [...selectionFields, 'shippingOption', 'bundleAddOnSubtotal', 'taxDetails']
      .filter(key => key !== 'amount' && key !== 'tipAmount');
    if (kept.pledgeStatus !== 'payment_failed' || !validBalance(kept) || !validBalance(duplicate) ||
        duplicate.paymentRecovery || (kept.paymentRecovery && (kept.paymentRecovery.duplicateOrderId !== duplicate.orderId ||
          kept.paymentRecovery.amount !== kept.amount)) ||
        !kept.tierId || kept.tierQty !== 1 || !sameAddress(duplicate.shippingAddress, kept.shippingAddress) ||
        fields.some(key => JSON.stringify(duplicate[key]) !== JSON.stringify(kept[key]))) {
      return 'Both unpaid pledges must have the same reward and delivery details. Only the tip may differ.';
    }
    return '';
  }
  if (kept.charged !== true || kept.pledgeStatus !== 'charged' || !kept.stripePaymentIntentId ||
      !kept.stripeChargeId || !kept.stripeCustomerId || !duplicate.stripeCustomerId ||
      !Number.isSafeInteger(kept.amount) || kept.amount <= 0 ||
      selectionFields.some(key => JSON.stringify(duplicate[key]) !== JSON.stringify(kept[key]))) {
    return 'The paid pledge and reward selection must match.';
  }
  return '';
}

export async function verifyRetainedCharge(stripe, kept) {
  const paid = await stripe.paymentIntents.retrieve(kept.stripePaymentIntentId, { expand: ['latest_charge'] });
  const charge = paid.latest_charge;
  const paidOrders = paid.metadata?.orderIds?.split(',') || [paid.metadata?.orderId];
  if (paid.status !== 'succeeded' || paid.amount_received !== kept.amount || paid.currency !== 'usd' ||
      paid.customer !== kept.stripeCustomerId || paidOrders.length !== 1 || paidOrders[0] !== kept.orderId ||
      charge?.id !== kept.stripeChargeId || !charge.paid || charge.amount_refunded !== 0 || charge.disputed) {
    return 'The retained payment could not be verified.';
  }
  return '';
}

function zeroCollected(intent) {
  return ['requires_payment_method', 'canceled'].includes(intent.status) && intent.amount_received === 0;
}

export async function verifyDuplicatePaymentEvidence(stripe, duplicate, kept, groups, listIntents) {
  if (!listIntents) {
    const conflict = await verifyRetainedCharge(stripe, kept);
    if (conflict) return conflict;
  }
  const ids = [duplicate.orderId, kept.orderId];
  const attempts = groups.filter(g => g.orderIds?.includes(duplicate.orderId) || (listIntents && g.orderIds?.includes(kept.orderId)));
  if (!attempts.length) return 'No recorded failed settlement for the duplicate.';
  for (const group of attempts) {
    if (group.status !== 'processor_failed' || !group.paymentIntentId) return 'A settlement needs reconciliation.';
    const intent = await stripe.paymentIntents.retrieve(group.paymentIntentId);
    const orders = intent.metadata?.orderIds?.split(',') || [];
    if (listIntents && (group.orderIds.length !== 2 || orders.length !== 2 ||
        ids.some(id => !group.orderIds.includes(id) || !orders.includes(id)) || intent.currency !== 'usd' ||
        ![kept.stripeCustomerId, duplicate.stripeCustomerId].includes(intent.customer) ||
        group.amount !== kept.amount + duplicate.amount)) return 'The combined settlement does not match.';
    if (!zeroCollected(intent) ||
        intent.amount !== group.amount || intent.metadata?.campaignSlug !== duplicate.campaignSlug ||
        !intent.metadata?.orderIds?.split(',').includes(duplicate.orderId)) return 'A settlement needs reconciliation.';
  }
  for (const customer of new Set([duplicate.stripeCustomerId, kept.stripeCustomerId])) {
    if (listIntents) {
      const record = await stripe.customers.retrieve(customer);
      if (record.deleted || record.email?.trim().toLowerCase() !== kept.email.toLowerCase()) return 'Check the Stripe customer.';
      const intents = await listIntents(customer);
      if (intents.some(pi => !zeroCollected(pi) && (pi.metadata?.campaignSlug === kept.campaignSlug ||
          ids.includes(pi.metadata?.orderId) || pi.metadata?.orderIds?.split(',').some(id => ids.includes(id)) ||
          !pi.metadata?.campaignSlug))) return 'A prior payment needs reconciliation.';
    }
    const sessions = await stripe.checkout.sessions.list({ customer, status: 'open', limit: 10 });
    if (sessions.has_more || !Array.isArray(sessions.data) || sessions.data.some(s =>
      !listIntents || !kept.paymentRecovery || !matchesRecoverySession(s, kept) ||
      (kept.paymentRecovery.sessionId && kept.paymentRecovery.sessionId !== s.id))) {
      return 'There is an open checkout for this supporter.';
    }
  }
  return '';
}

export function matchesRecoverySession(session, pledge) {
  return !!session?.id && session.mode === 'payment' && session.metadata?.recovery === 'failed_pair' &&
    session.metadata.orderId === pledge.orderId && session.metadata.campaignSlug === pledge.campaignSlug &&
    session.currency === 'usd' && session.amount_total === pledge.amount && session.customer === pledge.stripeCustomerId;
}

export async function recoveryCheckout(stripe, pledge, title, successUrl) {
  const hold = pledge.paymentRecovery;
  let id = hold.sessionId;
  if (!id) {
    if (!(Date.now() - hold.startedAt < 23 * 3600000)) return null;
    const { orderId, campaignSlug } = pledge;
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer: pledge.stripeCustomerId,
      payment_method_types: ['card'],
      metadata: { recovery: 'failed_pair', campaignSlug, orderId },
      payment_intent_data: { metadata: { campaignSlug, orderIds: orderId, pledgeCount: '1' } },
      line_items: [{ quantity: 1, price_data: {
        currency: 'usd', unit_amount: pledge.amount,
        product_data: { name: `${title} — ${pledge.tierName || pledge.tierId}` }
      } }],
      success_url: successUrl
    }, { idempotencyKey: `pool:failed-pair:${orderId}:${hold.startedAt}` });
    id = session.id;
  }
  const verified = await stripe.checkout.sessions.retrieve(id);
  if (verified.id !== id || !matchesRecoverySession(verified, pledge) || verified.status !== 'open' ||
      verified.payment_status !== 'unpaid' || !(verified.expires_at * 1000 > Date.now()) ||
      !verified.url?.startsWith('https://checkout.stripe.com/')) return null;
  return verified;
}
