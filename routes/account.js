// routes/account.js — sign-in status, subscription state, billing portal.
import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { isConfigured as stripeConfigured } from '../lib/stripe.js';

const router = Router();

router.get('/account', (req, res) => {
  const user = req.user;
  if (!user) {
    return res.redirect('/mansion/login');
  }

  const sub = user.sub_status;
  const periodEnd = user.sub_period_end ? new Date(user.sub_period_end).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : null;

  let subBlock;
  if (sub === 'active') {
    subBlock = `
<section style="border: var(--hairline); padding: 28px 32px; background: var(--paper); margin-bottom: 32px;">
  <p class="kicker">Stoa Pass</p>
  <h2 style="font-family: var(--serif-display); font-weight: 400; font-size: 28px; margin: 0 0 8px;">Active</h2>
  <p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-2); margin-bottom: 22px;">
    Every classical work in the Stoa, present and future, is open to you.${periodEnd ? ` Renews on ${escapeHtml(periodEnd)}.` : ''}
  </p>
  <form method="POST" action="/mansion/billing/portal" style="display:inline;">
    <button class="btn" type="submit">Manage subscription</button>
  </form>
</section>`;
  } else if (sub === 'past_due') {
    subBlock = `
<section style="border: var(--hairline); border-left: 3px solid var(--accent); padding: 28px 32px; background: var(--paper); margin-bottom: 32px;">
  <p class="kicker" style="color: var(--accent)">Stoa Pass</p>
  <h2 style="font-family: var(--serif-display); font-weight: 400; font-size: 28px; margin: 0 0 8px;">Payment past due</h2>
  <p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-2); margin-bottom: 22px;">
    Stripe couldn't charge your card. Update payment to keep your access.
  </p>
  <form method="POST" action="/mansion/billing/portal" style="display:inline;">
    <button class="btn btn-primary" type="submit">Update payment</button>
  </form>
</section>`;
  } else {
    subBlock = `
<section style="border: var(--hairline); padding: 28px 32px; background: var(--paper-warm); margin-bottom: 32px;">
  <p class="kicker">Stoa Pass</p>
  <h2 style="font-family: var(--serif-display); font-weight: 400; font-size: 28px; margin: 0 0 8px;">Not subscribed</h2>
  <p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-2); margin-bottom: 22px;">
    $12.99 a month opens every classical work in the Stoa. Cancel any time. The works you already own stay yours.
  </p>
  <form method="POST" action="/mansion/checkout/stoa-pass" style="display:inline;">
    <button class="btn btn-primary" type="submit">Subscribe — $12.99/mo</button>
  </form>
  <a class="btn btn-quiet" href="/mansion/wanderings/stoa" style="margin-left: 8px;">Browse the Stoa</a>
</section>`;
  }

  const body = `
<p class="kicker">Account</p>
<h1 class="page-title">${escapeHtml(user.display_name || user.email.split('@')[0])}</h1>
<p class="page-subtitle">${escapeHtml(user.email)}</p>

${subBlock}

<section style="margin-bottom: 32px;">
  <h3 class="section-title">Sign out</h3>
  <form method="POST" action="/mansion/logout" style="display:inline;">
    <button class="btn btn-quiet" type="submit">Sign out</button>
  </form>
</section>

<hr class="section-rule">

<section style="max-width: var(--maxw-text); font-family: var(--serif-text); font-size: 16px; line-height: 1.7; color: var(--ink-2);">
  <h3 class="section-title">What you pay for</h3>
  <p>Books at Lodestar are <b style="color:var(--ink)">$0.99 each</b>. They're yours forever. Cancel any subscription, switch devices, switch email — they remain in your Holdings.</p>
  <p>Single works in the Stoa are <b style="color:var(--ink)">$9.99 each</b>. Same rule: yours forever, independent of any subscription.</p>
  <p>The <b style="color:var(--ink)">Stoa Pass</b> is $12.99 per month. While it's active, every Stoa work is open. Cancel any time.</p>
  <p style="margin-top: 22px; font-family: var(--serif-old); font-style: italic; color: var(--ink-3);">We don't offer refunds. We deliver instantly, the books are public-domain text we don't have to manufacture, and a refund policy creates more problems than it solves at this price point. If you were charged in error — duplicate payment, accidental subscription — contact us and we'll fix it.</p>
</section>
`;

  res.send(layout({ title: 'Account', body, user, surface: 'account' }));
});

export default router;
