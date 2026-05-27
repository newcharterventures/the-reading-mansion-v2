// routes/checkout.js — real Stripe Checkout sessions + webhook.
//
// All POST /checkout/* routes require the user to be signed in. They build a
// Checkout session server-side (price comes from PRICING in lib/catalog.js)
// and 303-redirect the browser to Stripe's hosted page.

import { Router } from 'express';
import express from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { lodestarById, stoaById, LODESTAR_BOOKS } from '../lib/catalog.js';
import {
  isConfigured,
  createLodestarBookCheckout,
  createLodestarBundleCheckout,
  createStoaBookCheckout,
  createStoaPassCheckout,
  createPortalSession,
} from '../lib/stripe.js';
import { parseEvent, handleEvent } from '../lib/stripe-webhook.js';

const router = Router();

function notConfiguredPage(res, summary) {
  const body = `
<div style="max-width: 540px; margin: 80px auto; text-align:center;">
  <p class="kicker">Stripe Checkout</p>
  <h1 class="page-title" style="font-size: 36px;">Almost ready</h1>
  <p class="page-subtitle">Set <code>STRIPE_SECRET_KEY</code> and <code>STRIPE_WEBHOOK_SECRET</code> to enable purchases.</p>
  <p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-2);">${escapeHtml(summary)}</p>
  <a class="btn" href="javascript:history.back()" style="margin-top: 20px;">← Back</a>
</div>`;
  res.send(layout({ title: 'Checkout', body, user: null }));
}

function requireUser(req, res) {
  if (req.user) return req.user;
  res.redirect(`/mansion/login?next=${encodeURIComponent(req.originalUrl)}`);
  return null;
}

// ───── Lodestar (per book) ─────
router.post('/checkout/lodestar/:id', async (req, res, next) => {
  try {
    const b = lodestarById(req.params.id);
    if (!b) return res.status(404).send('Not found');
    if (!isConfigured()) return notConfiguredPage(res, `${b.title} — $0.99`);
    const user = requireUser(req, res); if (!user) return;
    const session = await createLodestarBookCheckout({ user, book: b, req });
    return res.redirect(303, session.url);
  } catch (e) { next(e); }
});

// ───── Lodestar bundles ─────
router.post('/checkout/lodestar-bundle/:size', async (req, res, next) => {
  try {
    const size = req.params.size; // '5' | '10' | 'all'
    if (!['5', '10', 'all'].includes(size)) return res.status(400).send('bad size');
    if (!isConfigured()) return notConfiguredPage(res, `Lodestar bundle (${size})`);
    const user = requireUser(req, res); if (!user) return;

    // For v1, bundles 5/10 take the user-picked book_ids from the form;
    // 'all' just grabs every book in the catalog.
    let bookIds;
    if (size === 'all') {
      // The 'all' bundle is the launch-20 collection only — the Guardian-100
      // additions are sold individually at $0.99 each.
      bookIds = LODESTAR_BOOKS.filter(b => b.collection === 'launch-20').map(b => b.id);
    } else {
      const want = size === '5' ? 5 : 10;
      const raw = req.body?.book_ids;
      const ids = Array.isArray(raw) ? raw : (raw ? [raw] : []);
      const valid = ids.filter(id => lodestarById(id));
      if (valid.length !== want) {
        return res.status(400).send(`Pick exactly ${want} books for this bundle.`);
      }
      bookIds = valid;
    }

    const session = await createLodestarBundleCheckout({ user, size, bookIds, req });
    return res.redirect(303, session.url);
  } catch (e) { next(e); }
});

// ───── Stoa (per work) ─────
router.post('/checkout/stoa-book/:id', async (req, res, next) => {
  try {
    const w = stoaById(req.params.id);
    if (!w) return res.status(404).send('Not found');
    if (!isConfigured()) return notConfiguredPage(res, `${w.title} — $9.99`);
    const user = requireUser(req, res); if (!user) return;
    const session = await createStoaBookCheckout({ user, book: w, req });
    return res.redirect(303, session.url);
  } catch (e) { next(e); }
});

// ───── The Akousma (subscription) ─────
// Per Jae 2026-05-12: rebranded from "Stoa Pass" to "The Akousma".
// Backend route /checkout/stoa-pass kept to avoid breaking deployed buttons.
router.post('/checkout/stoa-pass', async (req, res, next) => {
  try {
    if (!isConfigured()) return notConfiguredPage(res, 'The Akousma — $11.99/month');
    const user = requireUser(req, res); if (!user) return;
    const session = await createStoaPassCheckout({ user, req });
    return res.redirect(303, session.url);
  } catch (e) { next(e); }
});

// ───── Customer portal (manage / cancel subscription) ─────
router.post('/billing/portal', async (req, res, next) => {
  try {
    if (!isConfigured()) return notConfiguredPage(res, 'Billing portal');
    const user = requireUser(req, res); if (!user) return;
    const proto = req.protocol;
    const host = req.get('host');
    const session = await createPortalSession({ user, returnUrl: `${proto}://${host}/mansion/account` });
    return res.redirect(303, session.url);
  } catch (e) { next(e); }
});

// ───── Webhook ─────
// Mounted with express.raw() — Stripe signature verification needs the raw body.
router.post(
  '/webhooks/stripe',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const sig = req.headers['stripe-signature'];
    if (!sig) return res.status(400).send('missing signature');
    let event;
    try {
      event = parseEvent(req.body, sig);
    } catch (e) {
      console.error('[stripe webhook] verify failed:', e.message);
      return res.status(400).send(`webhook error: ${e.message}`);
    }
    try {
      await handleEvent(event);
      res.status(200).send('ok');
    } catch (e) {
      console.error('[stripe webhook] handle failed:', e);
      res.status(500).send('handler error');
    }
  }
);

export default router;
