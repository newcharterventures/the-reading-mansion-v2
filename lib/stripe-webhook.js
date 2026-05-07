// lib/stripe-webhook.js — process Stripe events and grant entitlements.
//
// CRITICAL: this is the ONLY code path that writes to the `holdings` /
// `subscriptions` tables. Never trust the client. Verify the signature,
// dedupe by event id (stripe_events table), then act.

import { stripe } from './stripe.js';
import {
  grantHolding,
  setSubscription,
  isStripeEventSeen,
  markStripeEventSeen,
  setStripeCustomer,
} from './db.js';

const WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET || null;

/**
 * Verify and parse a Stripe webhook request.
 * @param {Buffer|string} rawBody - raw body bytes (Express must use a raw body parser for this route)
 * @param {string} signature - value of the 'stripe-signature' header
 * @returns Stripe.Event
 */
export function parseEvent(rawBody, signature) {
  if (!stripe) throw new Error('Stripe not configured');
  if (!WEBHOOK_SECRET) throw new Error('STRIPE_WEBHOOK_SECRET not set');
  return stripe.webhooks.constructEvent(rawBody, signature, WEBHOOK_SECRET);
}

/**
 * Process a verified Stripe event.
 * Idempotent: a duplicate event id is a no-op.
 * @param {Stripe.Event} event
 */
export async function handleEvent(event) {
  if (isStripeEventSeen(event.id)) {
    return { duplicate: true };
  }

  const type = event.type;
  const obj  = event.data.object;

  switch (type) {
    case 'checkout.session.completed':
      await handleCheckoutCompleted(obj);
      break;

    case 'customer.subscription.created':
    case 'customer.subscription.updated':
      await handleSubscriptionUpsert(obj);
      break;

    case 'customer.subscription.deleted':
      await handleSubscriptionDeleted(obj);
      break;

    case 'invoice.payment_failed':
      // Stripe will retry; reflect status on next subscription update.
      break;

    default:
      // We don't act on other event types but we still mark them seen.
      break;
  }

  markStripeEventSeen(event.id, type);
  return { ok: true };
}

async function handleCheckoutCompleted(session) {
  const meta = session.metadata || {};
  const userId = meta.ncv_user_id;
  if (!userId) {
    console.warn('[stripe] checkout.completed without ncv_user_id', session.id);
    return;
  }

  // remember the customer mapping (subscriptions and per-buy share it)
  if (session.customer) {
    setStripeCustomer(userId, session.customer);
  }

  switch (meta.kind) {
    case 'lodestar_book':
      grantHolding(userId, 'lodestar_book', meta.product_id);
      break;

    case 'lodestar_bundle':
      (meta.book_ids || '').split(',').filter(Boolean).forEach(bid => {
        grantHolding(userId, 'lodestar_book', bid);
      });
      break;

    case 'stoa_book':
      grantHolding(userId, 'stoa_book', meta.product_id);
      break;

    case 'stoa_pass_subscription':
      // Subscription session: actual subscription state arrives via
      // customer.subscription.created — handled below. Do nothing here.
      break;

    default:
      console.warn('[stripe] unknown kind in checkout.completed', meta.kind, session.id);
  }
}

async function handleSubscriptionUpsert(sub) {
  const userId = sub.metadata?.ncv_user_id;
  if (!userId) {
    console.warn('[stripe] subscription event without ncv_user_id', sub.id);
    return;
  }
  setSubscription({
    userId,
    stripe_subscription_id: sub.id,
    status: sub.status,
    tier: sub.metadata?.tier || 'classics_monthly',
    current_period_end: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
    cancel_at_period_end: !!sub.cancel_at_period_end,
  });
}

async function handleSubscriptionDeleted(sub) {
  const userId = sub.metadata?.ncv_user_id;
  if (!userId) return;
  setSubscription({
    userId,
    stripe_subscription_id: sub.id,
    status: 'canceled',
    tier: sub.metadata?.tier || 'classics_monthly',
    current_period_end: sub.current_period_end ? new Date(sub.current_period_end * 1000).toISOString() : null,
    cancel_at_period_end: false,
  });
}
