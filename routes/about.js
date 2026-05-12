// routes/about.js — /about, /about/billing, /about/pricing
// Static editorial pages: the brand, the prices, the policy.

import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';

const router = Router();

// ───── /about ─────
router.get('/about', (req, res) => {
  const body = `
<p class="kicker">About</p>
<h1 class="page-title">The Reading Mansion</h1>
<p class="page-subtitle">A quiet place for readers.</p>

<div class="about-prose">
  <p>The Reading Mansion is a small house of rooms for people who still read books.</p>

  <p>The <a href="/mansion/lodestar">Bookshop</a> sells classics under the Lodestar Editions imprint — twenty public-domain titles with newly-commissioned introductions and unified covers. The text is in the public domain. You're paying $0.99 for the introduction and the cover.</p>

  <p>The <a href="/mansion/wanderings/stoa">Stoa</a> is the classical-languages room. Greek, Latin, Old English, German, French — line by line, with English in the next column and a word-by-word gloss on click. The Odyssey, Book 1 is free. Other works are $9.99 each, or $11.99 a month for the Stoa Pass which unlocks every work, present and future.</p>

  <p>The same Stoa Pass is sold at our sister site, <a href="https://newcharterventures.com/paideia/store">Kalopaideia</a>, where it's called <em>All-Access</em>. One subscription works at both places. A book bought at one is yours at the other.</p>

  <p>The <a href="/mansion/wanderings">East Wing</a> is a corridor of seven rooms, all free, all small, all finishable: a daily Poet's Corner, a Folio of public-domain plates from the Met, an Oasis of mood-curated paintings, a Kinema of public-domain silent films, six Airs (classical recordings paired to authors), Diversions (Klondike for now, more games coming), and the Stoa.</p>

  <p>Sign in with a magic-link email or with Google or Apple. Your books, your highlights, your bookmarks, your drafts — all wait for you on whatever device you next open. We never share your reading with anyone. We never recommend things to you. We never push notifications. There are no algorithms here.</p>

  <p>This is a brand-new shop. There will be rough edges. If you spot one, tell us at <a href="mailto:info@newcharterventures.com">info@newcharterventures.com</a>.</p>

  <hr class="section-rule">

  <p class="signoff">— The Editors, Lodestar Editions<br><span style="color: var(--ink-3);">A New Charter Ventures imprint</span></p>
</div>

<style>
.about-prose { max-width: var(--maxw-text); font-family: var(--serif-text); font-size: 18px; line-height: 1.75; color: var(--ink); }
.about-prose p { margin: 0 0 1.2em; }
.about-prose a { color: var(--accent); }
.about-prose a:hover { color: var(--ink); }
.about-prose .signoff { font-family: var(--serif-old); font-style: italic; color: var(--ink-2); margin-top: 32px; }
</style>
`;
  res.send(layout({ title: 'About', body, user: req.user || null, surface: 'about' }));
});

// ───── /about/pricing ─────
router.get('/about/pricing', (req, res) => {
  const body = `
<p class="kicker"><a href="/mansion/about" style="color:var(--ink-3)">← About</a></p>
<h1 class="page-title">Pricing</h1>
<p class="page-subtitle">Plain prices. No tiers, no upsells, no "premium" features.</p>

<div class="pricing-table">
  <div class="pricing-row">
    <div class="pricing-name">
      <h2>Lodestar Editions</h2>
      <p>A public-domain classic with a new introduction and a unified cover. Yours forever.</p>
    </div>
    <div class="pricing-price">$0.99 <span>each</span></div>
  </div>

  <div class="pricing-row">
    <div class="pricing-name">
      <h2>Lodestar bundles</h2>
      <p>Pick five for $3.99, ten for $6.99, or the whole launch catalog (twenty books) for $9.99.</p>
    </div>
    <div class="pricing-price">
      <div>$3.99 / $6.99 / $9.99</div>
    </div>
  </div>

  <div class="pricing-row">
    <div class="pricing-name">
      <h2>The Stoa &mdash; per work</h2>
      <p>A single classical work in original + English + word-by-word gloss. Yours forever.</p>
      <p style="color: var(--gold); font-style: italic; margin-top: 6px;">Odyssey, Book 1 is free. Sign in and it's yours.</p>
    </div>
    <div class="pricing-price">$9.99 <span>per work</span></div>
  </div>

  <div class="pricing-row pricing-featured">
    <div class="pricing-name">
      <h2>Stoa Pass</h2>
      <p>Every classical work in the Stoa, present and future. Sold here as <em>Stoa Pass</em>; sold at <a href="https://newcharterventures.com/paideia/">Kalopaideia</a> as <em>All-Access</em>. Same subscription. One sign-in works at both sites.</p>
      <p>Cancel any time. Cancellation takes effect at the end of the billing period. The works you bought separately stay yours.</p>
    </div>
    <div class="pricing-price">$11.99 <span>per month</span></div>
  </div>
</div>

<hr class="section-rule" style="margin-top: 56px;">

<div class="about-prose">
  <p>What you don't see in this list is also part of the offer. There is no "free with ads" tier. There is no "premium" tier with darker themes or unlimited highlights. There is no "family plan" that raises the price for a feature you didn't ask for. There is no annual discount that locks you in.</p>
  <p>The East Wing is free for everyone. The first chapter of every Lodestar book is free for everyone. The Odyssey, Book 1 is free for everyone. Sign in is optional; you can browse the entire Mansion without an account.</p>
  <p>If you want the books, buy the books. If you want all the classical works, subscribe. If you don't want anything, the East Wing is open.</p>
</div>

<style>
.pricing-table { border-top: var(--hairline); margin-top: 32px; max-width: 880px; }
.pricing-row {
  display: grid; grid-template-columns: 1fr auto; gap: 32px;
  padding: 28px 0; border-bottom: var(--hairline); align-items: center;
}
.pricing-row.pricing-featured {
  background: var(--paper-warm);
  border-left: 3px solid var(--gold);
  padding-left: 22px; padding-right: 22px;
  margin-left: -22px; margin-right: -22px;
}
.pricing-name h2 {
  font-family: var(--serif-display); font-weight: 400; font-size: 26px;
  margin: 0 0 6px; line-height: 1.15;
}
.pricing-name p {
  font-family: var(--serif-text); font-size: 15px; color: var(--ink-2);
  margin: 0 0 4px; line-height: 1.55;
}
.pricing-price {
  font-family: var(--serif-display); font-weight: 400; font-size: 32px;
  color: var(--ink); white-space: nowrap;
}
.pricing-price span {
  display: block; font-size: 13px; font-family: var(--sans);
  letter-spacing: 0.6px; text-transform: uppercase; color: var(--ink-3);
  margin-top: 4px;
}
.pricing-price div { font-size: 24px; }
@media (max-width: 700px) { .pricing-row { grid-template-columns: 1fr; gap: 12px; } .pricing-price { font-size: 28px; } }

.about-prose { max-width: var(--maxw-text); font-family: var(--serif-text); font-size: 17px; line-height: 1.75; color: var(--ink); }
.about-prose p { margin: 0 0 1.1em; }
</style>
`;
  res.send(layout({ title: 'Pricing — About', body, user: req.user || null, surface: 'about' }));
});

// ───── /about/billing ─────
router.get('/about/billing', (req, res) => {
  const body = `
<p class="kicker"><a href="/mansion/about" style="color:var(--ink-3)">← About</a></p>
<h1 class="page-title">Billing</h1>
<p class="page-subtitle">What you pay for, and what we don't refund.</p>

<div class="about-prose">
  <h2>What you pay for</h2>
  <p>Books at <a href="/mansion/lodestar">Lodestar</a> are <strong>$0.99 each</strong>. They're yours forever. Cancel any subscription, lose your laptop, switch to a new email — they remain in your <a href="/mansion/holdings">Holdings</a> whenever you sign back in.</p>

  <p>Single works in <a href="/mansion/wanderings/stoa">The Stoa</a> are <strong>$9.99 each</strong>. Same rule: yours forever. Owning a work is independent of any subscription.</p>

  <h2>The Stoa Pass</h2>
  <p>The Stoa Pass is <strong>$11.99 per month</strong>. While it's active, every work in the Stoa is open to you — present and future.</p>

  <p>Cancel any time. Cancellation takes effect at the end of the current billing period. You don't lose access for the rest of the month you've paid for. The works you bought separately stay yours; you only lose access to the works you didn't buy outright.</p>

  <p>The same subscription works at our sister site <a href="https://newcharterventures.com/paideia/">Kalopaideia</a>, where it's called <em>All-Access</em>. One billing relationship. One sign-in works at both sites. Subscribe at either site; access at both.</p>

  <h2>Refunds</h2>
  <p>We don't offer refunds. We deliver instantly. The books are public-domain text we don't have to manufacture. A refund policy at this price point creates more problems than it solves.</p>

  <p>If you're not sure, sample the first chapter free. Buy <em>Odyssey Book 1</em> (which is free anyway) before paying for anything. The Mansion is browsable without an account; you can see what you'd be buying before you sign up.</p>

  <h2>If you were charged in error</h2>
  <p>Duplicate payment, accidental subscription, charge to a card you didn't authorize — that's a mistake, not a refund. Email <a href="mailto:billing@newcharterventures.com">billing@newcharterventures.com</a> and we'll fix it. Include the date of the charge and the last four digits of the card. We'll respond within two business days.</p>

  <h2>Payment processing</h2>
  <p>All payments run through <a href="https://stripe.com/" target="_blank" rel="noopener">Stripe</a>. We never see your card number; Stripe handles all of it. You can review your subscription, update your card, or cancel from your <a href="/mansion/account">Account</a> page (which redirects to the Stripe Customer Portal).</p>

  <p>We never auto-renew you into a higher tier. We never add features that cost extra. The price you signed up at is the price you pay until you cancel.</p>

  <h2>Receipts</h2>
  <p>Stripe emails you a receipt for every charge. We don't add anything to that. If you need an annotated invoice for an expense report, email us — we'll write one.</p>
</div>

<style>
.about-prose { max-width: var(--maxw-text); font-family: var(--serif-text); font-size: 17px; line-height: 1.75; color: var(--ink); }
.about-prose h2 { font-family: var(--serif-display); font-weight: 400; font-size: 26px; margin: 36px 0 12px; }
.about-prose h2:first-of-type { margin-top: 24px; }
.about-prose p { margin: 0 0 1.1em; }
.about-prose strong { color: var(--ink); font-weight: 500; }
.about-prose a { color: var(--accent); }
.about-prose a:hover { color: var(--ink); }
</style>
`;
  res.send(layout({ title: 'Billing — About', body, user: req.user || null, surface: 'about' }));
});

// ───── /about/terms ─────
router.get('/about/terms', (req, res) => {
  const body = `
<p class="kicker"><a href="/mansion/about" style="color:var(--ink-3)">← About</a></p>
<h1 class="page-title">Terms</h1>
<p class="page-subtitle">The boring legal page.</p>

<div class="about-prose">
  <h2>Who we are</h2>
  <p>The Reading Mansion is a product of New Charter Ventures LLC. Our address is on file with the Delaware Secretary of State; for correspondence, write <a href="mailto:info@newcharterventures.com">info@newcharterventures.com</a>.</p>

  <h2>What you get</h2>
  <p>An account, a library of books you've bought, a private writer (the Quill), and free access to the East Wing rooms. We grant you a personal, non-transferable, non-exclusive license to read the books you've bought and the works your subscription unlocks. You can read them on any device you sign in from.</p>

  <h2>What you can't do</h2>
  <p>You can't redistribute the introductions or covers — those are commissioned editorial work, not public domain. You can quote them in reviews and academic writing the way you'd quote any published work; you can't reprint them in your own edition.</p>
  <p>You can't share your account credentials. One sign-in is for one person.</p>
  <p>The text of every book is in the public domain. Once it's in your possession, the underlying text is yours to do anything with — that's how public domain works. We don't (and can't) restrict the public-domain text itself.</p>

  <h2>What we can't do</h2>
  <p>We can't read your highlights, your bookmarks, or your drafts. They're stored on our server, encrypted in transit, and visible only to you when you're signed in. If we ever get a legal demand for them, we'd push back hard before complying. We won't sell or share what you read with advertisers.</p>

  <h2>Reading analytics</h2>
  <p>For signed-in readers we record a small summary of your reading: when sessions start and end, which book or room you spent time in, how many pages you turned, your device class (desktop, tablet, mobile), and your user-agent. This is the data that powers your personal <a href="/mansion/analytics">Reading Analytics</a> page — streaks, daily goal, total time, top books, time-of-day patterns — and, in anonymized aggregate, helps us decide which books and rooms to invest in next.</p>
  <p>We do not record keystrokes, cursor movements, page screenshots, or anything you read outside the Mansion. The collection is on by default; you can turn it off any time from the Reading Analytics page (the toggle reads &ldquo;Track my reading on The Reading Mansion&rdquo;), or by sending a <code>DNT: 1</code> request header. Once you've opted out, no new events are accepted from your account. You can also download or delete your reading-analytics data from that page. Raw events are retained for up to 365 days; anonymized daily roll-ups may be kept longer.</p>

  <h2>Termination</h2>
  <p>You can cancel any subscription, delete your account, or just walk away. Your library remains as long as your account exists. If you delete your account, your library, marks, and drafts are deleted too — we don't preserve a copy.</p>
  <p>We can suspend an account that violates these terms (chargebacks, abuse, automated scraping). We'll tell you why before we do.</p>

  <h2>Disputes</h2>
  <p>If you have a complaint, write us first. We'll try to fix it. If we can't, the laws of Delaware govern; venue is the State of Delaware.</p>

  <h2>Changes</h2>
  <p>We can update these terms. If we make a change that materially affects you (price increase, removal of a feature you've paid for), we'll tell you by email at least 30 days before it takes effect. Otherwise the new terms take effect on posting.</p>
</div>

<style>
.about-prose { max-width: var(--maxw-text); font-family: var(--serif-text); font-size: 17px; line-height: 1.75; color: var(--ink); }
.about-prose h2 { font-family: var(--serif-display); font-weight: 400; font-size: 26px; margin: 36px 0 12px; }
.about-prose h2:first-of-type { margin-top: 24px; }
.about-prose p { margin: 0 0 1.1em; }
.about-prose a { color: var(--accent); }
.about-prose a:hover { color: var(--ink); }
</style>
`;
  res.send(layout({ title: 'Terms — About', body, user: req.user || null, surface: 'about' }));
});

export default router;
