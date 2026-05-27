// routes/support.js — /mansion/support
//
// The patron / sponsor CTA page. Per Jae 2026-05-20, the Mansion's
// patron CTA sits ALONGSIDE the $12.99/mo subscription (not instead of
// it). This page lays out both options side by side.
//
// The patron component itself is the vanilla-JS widget at
// /mansion/components/support-epic.js + .css. The Stripe Payment Link
// URLs are placeholders until Jae creates them in the Stripe Dashboard.

import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';

const router = Router();

// Display prices. Per Jae 2026-05-20: $12.99/mo + $99.99/yr for both
// sites. The Mansion code today still serves $11.99 in places — that
// price-change is a separate work item awaiting new Stripe Price IDs.
// This page renders the NEW target prices so the patron CTA copy is
// coherent; existing $11.99 checkout flows stay live until cutover.
const SUB_MONTHLY = '$12.99 a month';
const SUB_ANNUAL  = '$99.99 a year';

router.get('/', (req, res) => {
  const user = req.user || null;
  const body = `
<article class="support-page-intro">
  <h1>Two ways to keep the doors open.</h1>
  <p class="lead">
    The Reading Mansion is sustained by readers who choose to support
    independent literary publishing — and by patrons who choose to do
    more on top. Either supports the work.
  </p>

  <section class="support-options">
    <div class="support-option">
      <div class="support-option-eyebrow">Option I &mdash; Subscription</div>
      <h2>The Resident</h2>
      <p>
        ${SUB_MONTHLY} or ${SUB_ANNUAL} (save $56). Full access to the
        Akousma audio library, the East Wing rooms, and the Footnote.
        Cancel any time.
      </p>
      <div class="support-option-ctas">
        <!-- TODO: replace with Stripe Payment Link for $12.99/mo -->
        <a class="btn btn-primary" href="https://buy.stripe.com/PLACEHOLDER_MANSION_MONTHLY">
          Subscribe &mdash; $12.99 / mo
        </a>
        <!-- TODO: replace with Stripe Payment Link for $99.99/yr -->
        <a class="btn btn-ghost" href="https://buy.stripe.com/PLACEHOLDER_MANSION_ANNUAL">
          Subscribe &mdash; $99.99 / yr
        </a>
      </div>
    </div>

    <div class="support-option">
      <div class="support-option-eyebrow">Option II &mdash; Sponsor / patron (optional, additive)</div>
      <h2>Go further</h2>
      <p>
        Choose any tier below. Your sponsorship funds new editions, new
        essays, and improvements to the reader. It is in addition to a
        subscription, not a replacement for one.
      </p>
    </div>
  </section>
</article>

<div data-support-epic
     data-site="mansion"
     data-site-name="The Reading Mansion"
     data-mission="Help us expand our reach, grow our library, improve our site by becoming a sponsor."
     data-blurb="Pick any of the three monthly tiers below, or contribute a one-time amount of your choice."
     data-onetime-link="https://buy.stripe.com/PLACEHOLDER_MANSION_ONETIME"
     data-monthly-5-link="https://buy.stripe.com/PLACEHOLDER_MANSION_READER"
     data-monthly-10-link="https://buy.stripe.com/PLACEHOLDER_MANSION_MEMBER"
     data-monthly-25-link="https://buy.stripe.com/PLACEHOLDER_MANSION_PATRON"
     data-summary-url="/mansion/api/patrons/summary?site=mansion"
     data-tos-url="/mansion/about/terms"></div>
`;

  res.send(layout({
    title: 'Support',
    body,
    user,
    surface: 'support',
    extraHead: `<link rel="stylesheet" href="/mansion/components/support-epic.css?v=1">
<style>
.support-page-intro { max-width: 680px; margin: 48px auto 0; padding: 0 24px; }
.support-page-intro h1 {
  font-family: var(--serif-display, "Fraunces", Georgia, serif);
  font-size: 42px; line-height: 1.15; margin: 0 0 14px;
}
.support-page-intro .lead {
  font-family: var(--serif-text, "Lora", Georgia, serif);
  font-size: 18px; line-height: 1.6; color: var(--ink-2, #524a3e);
  margin: 0 0 28px;
}
.support-options {
  display: grid; grid-template-columns: 1fr; gap: 14px;
  margin: 0 0 36px;
  border-top: 1px solid var(--rule, #d8cfbe); padding-top: 24px;
}
.support-option {
  border: 1px solid var(--rule, #d8cfbe); padding: 22px 24px;
  background: var(--paper, #faf7f2);
}
.support-option-eyebrow {
  font-family: "Cinzel", "Fraunces", Georgia, serif;
  font-size: 11px; letter-spacing: 0.22em; text-transform: uppercase;
  color: var(--accent, #8c2a1e); margin-bottom: 8px;
}
.support-option h2 {
  font-family: var(--serif-display, "Fraunces", Georgia, serif);
  font-style: italic; font-size: 26px; margin: 0 0 10px;
}
.support-option p {
  font-family: var(--serif-text, "Lora", Georgia, serif);
  font-size: 16px; line-height: 1.55; color: var(--ink-2, #524a3e);
  margin: 0 0 18px;
}
.support-option-ctas { display: flex; gap: 12px; flex-wrap: wrap; }
.btn {
  display: inline-block; padding: 10px 22px;
  font-family: "Cinzel", "Fraunces", Georgia, serif;
  font-size: 13px; letter-spacing: 0.18em; text-transform: uppercase;
  text-decoration: none;
}
.btn-primary { background: var(--accent, #8c2a1e); color: var(--paper, #faf7f2); }
.btn-ghost { background: transparent; color: var(--accent, #8c2a1e); border: 1px solid var(--accent, #8c2a1e); }
</style>`,
    extraBody: '<script src="/mansion/components/support-epic.js?v=1"></script>',
  }));
});

export default router;
