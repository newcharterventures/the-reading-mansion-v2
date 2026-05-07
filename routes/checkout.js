// routes/checkout.js — Stripe Checkout sessions (placeholders until STRIPE_SECRET_KEY is set)
import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { lodestarById, stoaById, PRICING } from '../lib/catalog.js';

const router = Router();

const STRIPE_KEY = process.env.STRIPE_SECRET_KEY;

function notConfiguredPage(res, summary) {
  const body = `
<div style="max-width: 540px; margin: 80px auto; text-align:center;">
  <p class="kicker">Stripe Checkout</p>
  <h1 class="page-title" style="font-size: 36px;">Almost ready</h1>
  <p class="page-subtitle">Set <code>STRIPE_SECRET_KEY</code> to enable purchases.</p>
  <p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-2);">${escapeHtml(summary)}</p>
  <a class="btn" href="javascript:history.back()" style="margin-top: 20px;">← Back</a>
</div>`;
  res.send(layout({ title: 'Checkout', body, user: null }));
}

router.post('/checkout/lodestar/:id', (req, res) => {
  const b = lodestarById(req.params.id);
  if (!b) return res.status(404).send('Not found');
  if (!STRIPE_KEY) return notConfiguredPage(res, `${b.title} — $${(b.price_cents / 100).toFixed(2)}`);
  res.send('Stripe not yet wired in this commit; placeholder.');
});

router.post('/checkout/lodestar-bundle/:size', (req, res) => {
  if (!STRIPE_KEY) return notConfiguredPage(res, `Lodestar bundle (${req.params.size})`);
  res.send('Stripe not yet wired in this commit; placeholder.');
});

router.post('/checkout/stoa-book/:id', (req, res) => {
  const w = stoaById(req.params.id);
  if (!w) return res.status(404).send('Not found');
  if (!STRIPE_KEY) return notConfiguredPage(res, `${w.title} — $9.99`);
  res.send('Stripe not yet wired in this commit; placeholder.');
});

router.post('/checkout/stoa-pass', (req, res) => {
  if (!STRIPE_KEY) return notConfiguredPage(res, 'Stoa Pass — $12.99/month');
  res.send('Stripe not yet wired in this commit; placeholder.');
});

router.post('/webhooks/stripe', (req, res) => {
  // Real impl: verify signature, parse event, idempotency check, grant entitlements.
  res.status(200).send('ok');
});

export default router;
