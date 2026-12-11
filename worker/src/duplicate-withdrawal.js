const selectionFields = [
  'tierId', 'tierQty', 'additionalTiers', 'supportItems', 'bundleAddOns',
  'customAmount', 'amount', 'subtotal', 'goalTrackingSubtotal', 'shipping', 'tax', 'tipAmount'
];

export function duplicateWithdrawalConflict(duplicate, kept, campaignSlug) {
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
  if (kept.charged !== true || kept.pledgeStatus !== 'charged' || !kept.stripePaymentIntentId ||
      !kept.stripeChargeId || !kept.stripeCustomerId || !duplicate.stripeCustomerId ||
      !Number.isSafeInteger(kept.amount) || kept.amount <= 0 ||
      selectionFields.some(key => JSON.stringify(duplicate[key]) !== JSON.stringify(kept[key]))) {
    return 'The paid pledge and reward selection must match.';
  }
  return '';
}

export async function verifyDuplicatePaymentEvidence(stripe, duplicate, kept, groups) {
  const paid = await stripe.paymentIntents.retrieve(kept.stripePaymentIntentId, { expand: ['latest_charge'] });
  const charge = paid.latest_charge;
  const paidOrders = paid.metadata?.orderIds?.split(',') || [paid.metadata?.orderId];
  if (paid.status !== 'succeeded' || paid.amount_received !== kept.amount || paid.currency !== 'usd' ||
      paid.customer !== kept.stripeCustomerId || paidOrders.length !== 1 || paidOrders[0] !== kept.orderId ||
      charge?.id !== kept.stripeChargeId || !charge.paid || charge.amount_refunded !== 0 || charge.disputed) {
    return 'The retained payment could not be verified.';
  }
  const attempts = groups.filter(group => group.orderIds?.includes(duplicate.orderId));
  if (!attempts.length) return 'No recorded failed settlement for the duplicate.';
  for (const group of attempts) {
    if (group.status !== 'processor_failed' || !group.paymentIntentId) return 'A settlement needs reconciliation.';
    const intent = await stripe.paymentIntents.retrieve(group.paymentIntentId);
    if (!['requires_payment_method', 'canceled'].includes(intent.status) || intent.amount_received !== 0 ||
        intent.amount !== group.amount || intent.metadata?.campaignSlug !== duplicate.campaignSlug ||
        !intent.metadata?.orderIds?.split(',').includes(duplicate.orderId)) return 'A settlement needs reconciliation.';
  }
  for (const customer of new Set([duplicate.stripeCustomerId, kept.stripeCustomerId])) {
    const sessions = await stripe.checkout.sessions.list({ customer, status: 'open', limit: 1 });
    if (sessions.data?.length !== 0) return 'There is an open checkout for this supporter.';
  }
  return '';
}
