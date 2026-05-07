// lib/stripe.js — Stripe Checkout + webhook glue.
//
// All product prices are server-side. Stripe metadata.book_id / metadata.kind
// is the bridge from a Checkout session back to the entitlement we should
// grant in the shared accounts DB.
//
// IMPORTANT: never trust client-side price/qty inputs. Stripe products and
// price_data values come from PRICING in lib/catalog.js, full stop.

import Stripe from 'stripe';
import { PRICING } from './catalog.js';
import { setStripeCustomer, getStripeCustomer } from './db.js';

const KEY = process.env.STRIPE_SECRET_KEY || null;

export const stripe = KEY ? new Stripe(KEY, { apiVersion: '2024-10-28.acacia' }) : null;

export function isConfigured() { return !!stripe; }

// ─────────────────────────────────────────────────────────────────
// Customer helpers — find-or-create one Stripe customer per Mansion user.
// The same customer is used by Kalopaideia (one wallet, two storefronts).
// ─────────────────────────────────────────────────────────────────
export async function findOrCreateCustomer(user) {
  if (!stripe) throw new Error('Stripe not configured');
  const cached = getStripeCustomer(user.id);
  if (cached) {
    try {
      const c = await stripe.customers.retrieve(cached);
      if (!c.deleted) return c.id;
    } catch (_) { /* fall through and recreate */ }
  }
  const c = await stripe.customers.create({
    email: user.email,
    name: user.display_name || undefined,
    metadata: { ncv_user_id: user.id },
  });
  setStripeCustomer(user.id, c.id);
  return c.id;
}

// ─────────────────────────────────────────────────────────────────
// Checkout session creators
// ─────────────────────────────────────────────────────────────────
function origin(req) {
  const proto = req.protocol || 'https';
  const host  = req.get('host');
  return `${proto}://${host}`;
}

export async function createLodestarBookCheckout({ user, book, req }) {
  if (!stripe) throw new Error('Stripe not configured');
  const customerId = await findOrCreateCustomer(user);
  return stripe.checkout.sessions.create({
    mode: 'payment',
    customer: customerId,
    line_items: [{
      price_data: {
        currency: 'usd',
        unit_amount: PRICING.lodestar_book_cents,
        product_data: {
          name: `${book.title} — Lodestar Editions`,
          description: book.author + (book.year ? ` (${book.year})` : ''),
        },
      },
      quantity: 1,
    }],
    metadata: {
      kind: 'lodestar_book',
      product_id: book.id,
      ncv_user_id: user.id,
    },
    success_url: `${origin(req)}/mansion/page/lodestar/${encodeURIComponent(book.id)}?bought=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:  `${origin(req)}/mansion/lodestar/${encodeURIComponent(book.id)}`,
    allow_promotion_codes: false,
  });
}

export async function createLodestarBundleCheckout({ user, size, bookIds, req }) {
  if (!stripe) throw new Error('Stripe not configured');
  const customerId = await findOrCreateCustomer(user);
  const priceMap = {
    5:   PRICING.lodestar_bundle_5_cents,
    10:  PRICING.lodestar_bundle_10_cents,
    all: PRICING.lodestar_bundle_all_cents,
  };
  const cents = priceMap[size];
  if (!cents) throw new Error('invalid bundle size');
  const label = size === 'all' ? 'The Whole Catalog' : `Pick ${size}`;
  return stripe.checkout.sessions.create({
    mode: 'payment',
    customer: customerId,
    line_items: [{
      price_data: {
        currency: 'usd',
        unit_amount: cents,
        product_data: {
          name: `Lodestar Editions — ${label}`,
          description: size === 'all' ? '20 classics, with introductions and unified covers' : `${size} classics from the Lodestar catalog`,
        },
      },
      quantity: 1,
    }],
    metadata: {
      kind: 'lodestar_bundle',
      bundle_size: String(size),
      book_ids: bookIds.join(','),  // grant these on webhook
      ncv_user_id: user.id,
    },
    success_url: `${origin(req)}/mansion/holdings?bundle=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:  `${origin(req)}/mansion/lodestar`,
  });
}

export async function createStoaBookCheckout({ user, book, req }) {
  if (!stripe) throw new Error('Stripe not configured');
  const customerId = await findOrCreateCustomer(user);
  return stripe.checkout.sessions.create({
    mode: 'payment',
    customer: customerId,
    line_items: [{
      price_data: {
        currency: 'usd',
        unit_amount: PRICING.stoa_book_cents,
        product_data: {
          name: `${book.title} — The Stoa`,
          description: `${book.author} · ${book.language} · line-by-line with English`,
        },
      },
      quantity: 1,
    }],
    metadata: {
      kind: 'stoa_book',
      product_id: book.id,
      ncv_user_id: user.id,
    },
    success_url: `${origin(req)}/mansion/wanderings/stoa/${encodeURIComponent(book.id)}?bought=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:  `${origin(req)}/mansion/wanderings/stoa/${encodeURIComponent(book.id)}`,
  });
}

export async function createStoaPassCheckout({ user, req }) {
  if (!stripe) throw new Error('Stripe not configured');
  const customerId = await findOrCreateCustomer(user);
  return stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: [{
      price_data: {
        currency: 'usd',
        recurring: { interval: 'month' },
        unit_amount: PRICING.stoa_pass_monthly_cents,
        product_data: {
          name: 'Stoa Pass',
          description: 'Every classical work in the Stoa, present and future. Cancel any time.',
        },
      },
      quantity: 1,
    }],
    metadata: {
      kind: 'stoa_pass_subscription',
      ncv_user_id: user.id,
    },
    subscription_data: {
      metadata: { ncv_user_id: user.id, tier: 'classics_monthly' },
    },
    success_url: `${origin(req)}/mansion/account?subscribed=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url:  `${origin(req)}/mansion/wanderings/stoa`,
  });
}

// ─────────────────────────────────────────────────────────────────
// Customer Portal (manage / cancel subscription)
// ─────────────────────────────────────────────────────────────────
export async function createPortalSession({ user, returnUrl }) {
  if (!stripe) throw new Error('Stripe not configured');
  const customerId = await findOrCreateCustomer(user);
  return stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: returnUrl,
  });
}
