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

  <p>The <a href="/mansion/wanderings/akousma">Akousma</a> is the classical-languages room. Greek, Latin, Old English, German, French — line by line, with English in the next column and a word-by-word gloss on click. The Odyssey, Book 1 is free. Every other work opens with an Akousma subscription, $11.99 a month, every work, present and future.</p>

  <p>The same Akousma subscription is sold at our sister site, <a href="https://newcharterventures.com/paideia/akousma">Kalopaideia</a>. One subscription works at both places. A book bought at one is yours at the other.</p>

  <p>The <a href="/mansion/wanderings">East Wing</a> is a corridor of seven rooms, all free, all small, all finishable: a daily Poet's Corner, a Folio of public-domain plates from the Met, an Oasis of mood-curated paintings, a Kinema of public-domain silent films, six Airs (classical recordings paired to authors), Diversions (Klondike for now, more games coming), and the Akousma.</p>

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

  <div class="pricing-row pricing-featured">
    <div class="pricing-name">
      <h2>The Akousma</h2>
      <p>Every classical work in the original language, present and future, with English on facing pages and a word-by-word gloss on click. Sold at this site and at <a href="https://newcharterventures.com/paideia/">Kalopaideia</a> — one subscription unlocks both.</p>
      <p style="color: var(--gold); font-style: italic; margin-top: 6px;">Odyssey, Book 1 is free. Sign in and it's yours.</p>
      <p>Cancel any time. Cancellation takes effect at the end of the billing period.</p>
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

  <h2>The Akousma</h2>
  <p>The Akousma is a subscription — <strong>$11.99 per month</strong>. While it's active, every classical work in <a href="/mansion/wanderings/akousma">The Akousma</a> room is open to you, present and future.</p>

  <p>Cancel any time. Cancellation takes effect at the end of the current billing period. You don't lose access for the rest of the month you've paid for.</p>

  <p>The same subscription works at our sister site <a href="https://newcharterventures.com/paideia/">Kalopaideia</a>. One billing relationship. One sign-in works at both sites. Subscribe at either site; access at both.</p>

  <h2>Refunds</h2>
  <p>Lodestar books, sold individually for $0.99, are non-refundable — we deliver the file instantly, the text is public-domain, and a refund policy at that price point creates more problems than it solves.</p>

  <p>Akousma subscriptions: cancel any time to stop the next renewal. We don't refund past billing periods. Cancellation takes effect at the end of the current period; you keep access until then.</p>

  <p>If you're not sure, sample the first chapter free. Read <em>Odyssey Book 1</em> free before subscribing. The Mansion is browsable without an account; you can see what you'd be paying for before you sign up.</p>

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
  <p>If you have a complaint, write us first. We'll try to fix it. If we can't, the laws of Delaware govern; venue is the State of Delaware. The remaining sections of this page (arbitration, indemnification, limitations on liability, and the rest) are the more formal legal framework that backs the friendly summary above.</p>

  <h2>Changes</h2>
  <p>We can update these terms. If we make a change that materially affects you (price increase, removal of a feature you've paid for), we'll tell you by email at least 30 days before it takes effect. Otherwise the new terms take effect on posting.</p>

  <hr style="border:0;border-top:1px solid var(--ink-4, #ddd);margin:48px 0 32px;">
  <p style="font-size:14px;color:var(--ink-3);font-style:italic;">The remainder of this page is the formal legal terms. We have tried to keep the language plain, but it is denser than the summary above. Where the formal terms below conflict with the friendly summary above, the formal terms govern.</p>

  <h2>Acceptance &amp; modification of terms</h2>
  <p>By using the Site, you accept these Terms. We may revise them from time to time. Material changes (price increases, removal of paid features, mandatory-arbitration changes) take effect no sooner than 30 days after we notify registered users by email. Non-material changes take effect on posting. Continued use of the Site after a change takes effect constitutes acceptance of the revised Terms.</p>

  <h2>Reliance on public sources</h2>
  <p>The Site presents public-domain literary texts (chiefly from Project Gutenberg, Standard Ebooks, and the Internet Archive), public-domain silent films (streamed via iframe from the Internet Archive), open-access museum plates (chiefly from the Metropolitan Museum of Art Open Access program under CC0), and public-domain visual art. Our editorial work consists of selection, framing, newly-commissioned introductions, audio narration, translations, and notes. Source provenance and licensing are summarized on our <a href="/mansion/about/credits">Credits &amp; Licensing</a> page.</p>

  <h2>AI-assisted content disclosure</h2>
  <p>Some content on the Site &mdash; including Lodestar introductions, Akousma scholarly notes, certain translations, and editorial blurbs &mdash; is composed with the assistance of editorial software (large language models) under human supervision. We use AI as a writing tool, the way a previous generation of editors used dictation or a copy desk. Where a translation, summary, or introductory note is original to The Reading Mansion (whether produced by our editors or by editorial software under their supervision), that work is &copy; New Charter Ventures LLC.</p>

  <h2>Intellectual property</h2>
  <p><strong>Our content.</strong> All original editorial content on the Site &mdash; introductions, scholarly notes, translations marked as ours, audio recordings, layout, design, code, and The Reading Mansion name, the Lodestar imprint, the Akousma mark, and related marks &mdash; is owned by New Charter Ventures LLC and is protected by United States and international copyright, trademark, and other intellectual-property laws. You may quote brief passages for purposes of criticism, comment, news reporting, teaching, scholarship, or research, with attribution, under the doctrine of fair use, 17 U.S.C. &sect;&nbsp;107. Wholesale reproduction, scraping, mirroring, republication, or commercial redistribution is prohibited without our prior written consent.</p>
  <p><strong>Public-domain media.</strong> Public-domain literary texts, films, and images displayed on the Site remain in the public domain. Our typography, layout, audio narration, scholarly notes, translations marked as ours, and editorial framing of those public-domain works are &copy; New Charter Ventures LLC.</p>
  <p><strong>Open-access museum content.</strong> Folio plates from the Metropolitan Museum of Art Open Access program are dedicated to the public domain under Creative Commons Zero (CC0). Our presentation, sequencing, captions, and editorial selection of those plates are &copy; New Charter Ventures LLC.</p>
  <p><strong>Internet Archive films.</strong> Kinema films are streamed directly from the Internet Archive via embedded iframe. We do not re-host the video. Each film page links back to its archive.org record.</p>
  <p><strong>Third-party content disclaimer.</strong> Content drawn from third-party openly licensed or public-domain sources is reproduced &ldquo;as is.&rdquo; We do not warrant the accuracy, completeness, currency, public-domain status, or fitness for any particular purpose of any third-party content, including without limitation texts from Project Gutenberg, Standard Ebooks, or the Internet Archive; films streamed from archive.org; or plates from the Metropolitan Museum of Art. Reliance on such content is at your own risk. If you believe any third-party content displayed on the Site has been misclassified as public-domain or openly licensed, or that you hold rights in that content, contact us at <a href="mailto:dmca@newcharterventures.com">dmca@newcharterventures.com</a> and we will investigate and, where appropriate, remove the content promptly.</p>
  <p><strong>Trademarks.</strong> &ldquo;The Reading Mansion,&rdquo; &ldquo;Lodestar Editions,&rdquo; &ldquo;The Akousma,&rdquo; and the related logos are trademarks of New Charter Ventures LLC. &ldquo;Project Gutenberg,&rdquo; &ldquo;Standard Ebooks,&rdquo; &ldquo;Internet Archive,&rdquo; and &ldquo;The Metropolitan Museum of Art&rdquo; are trademarks of their respective owners and are used here solely for nominative attribution. Nothing on this Site is intended to suggest affiliation with, sponsorship by, or endorsement by any of those organizations.</p>

  <h2>DMCA &mdash; copyright takedown</h2>
  <p>We respect intellectual-property rights. If you believe material on this Site infringes your copyright, send a written notice that complies with the Digital Millennium Copyright Act, 17 U.S.C. &sect;&nbsp;512(c)(3), to <a href="mailto:dmca@newcharterventures.com">dmca@newcharterventures.com</a>. A complete notice must include:</p>
  <ol>
    <li>A physical or electronic signature of the copyright owner or person authorized to act on the owner&rsquo;s behalf.</li>
    <li>Identification of the copyrighted work claimed to have been infringed.</li>
    <li>Identification of the material that is claimed to be infringing and that is to be removed, and information sufficient to permit us to locate the material (URL on this Site).</li>
    <li>Your contact information (name, address, telephone, email).</li>
    <li>A statement that you have a good-faith belief that use of the material is not authorized by the copyright owner, its agent, or the law.</li>
    <li>A statement, under penalty of perjury, that the information in the notice is accurate, and that you are the copyright owner or authorized to act on the owner&rsquo;s behalf.</li>
  </ol>
  <p>We will respond to complete and credible notices in accordance with the DMCA. Counter-notices may be submitted under 17 U.S.C. &sect;&nbsp;512(g) to the same address. Our designated DMCA agent is registered with the U.S. Copyright Office; the public directory entry is available at <a href="https://www.copyright.gov/dmca-directory/" target="_blank" rel="noopener">copyright.gov/dmca-directory</a>.</p>

  <h2>Subscriptions, payments, and automatic renewal</h2>
  <p><strong>Payment processing.</strong> Payments are processed through Stripe Checkout, a third-party payment processor. By making a payment, you agree to provide accurate and complete payment information and authorize us and Stripe to charge the provided payment method for the applicable fees. You are responsible for any fees imposed by Stripe or your financial institution.</p>
  <p><strong>Automatic renewal disclosure (ROSCA, 15 U.S.C. &sect;&nbsp;8403; California Auto-Renewal Law, Cal. Bus. &amp; Prof. Code &sect;&nbsp;17602; comparable laws in NY, NJ, OR, VT, and other states).</strong> Akousma subscriptions are billed monthly at the price disclosed at checkout. <strong>YOUR SUBSCRIPTION WILL AUTOMATICALLY RENEW AT THE END OF EACH BILLING CYCLE AT THE THEN-CURRENT PRICE UNTIL YOU CANCEL.</strong> Renewal charges will appear on your payment method on file. We will send a renewal-reminder email to subscribers in jurisdictions that require it. By subscribing, you affirmatively consent to recurring charges until you cancel.</p>
  <p><strong>Cancellation (FTC &ldquo;Click-to-Cancel&rdquo; Rule, 16 C.F.R. Part 425).</strong> You may cancel your subscription at any time from your <a href="/mansion/account">Account</a> page in the same number of steps it took to subscribe (one click from a signed-in account), or by writing to <a href="mailto:info@newcharterventures.com">info@newcharterventures.com</a> with the subject line &ldquo;Cancel my subscription.&rdquo; Cancellation takes effect at the end of the current billing cycle. We do not refund the unused portion of a paid cycle except where required by applicable law.</p>
  <p><strong>Lodestar individual purchases.</strong> Purchases of individual Lodestar Editions ($0.99 each) are non-refundable once access has been granted, except where required by applicable law. Access to purchased books is tied to your account.</p>
  <p><strong>Refunds.</strong> Except as required by applicable law, all payments are non-refundable. We may, in our discretion, issue a refund for duplicate charges, clear technical errors that prevented delivery, or other circumstances we deem to warrant a refund. To request a refund, write to <a href="mailto:info@newcharterventures.com">info@newcharterventures.com</a> within 30 days of the transaction.</p>
  <p><strong>Chargebacks.</strong> If you believe a charge is in error, contact us first. Initiating a chargeback without first contacting us, or initiating a bad-faith chargeback, may result in suspension or termination of your account pending resolution.</p>
  <p><strong>Pricing changes.</strong> We may change subscription prices. Price changes for existing subscriptions take effect at the next renewal cycle and will be communicated by email at least 30 days before they take effect. Continued use after the change constitutes acceptance.</p>
  <p><strong>Taxes.</strong> Fees are exclusive of applicable sales, use, value-added, or other taxes, which may be added at checkout as required by law.</p>

  <h2>AS IS &mdash; no warranty</h2>
  <p>THE SITE AND ALL CONTENT, FEATURES, AND SERVICES ARE PROVIDED &ldquo;AS IS&rdquo; AND &ldquo;AS AVAILABLE,&rdquo; WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING WITHOUT LIMITATION THE IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, AND NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE SITE WILL BE UNINTERRUPTED, ERROR-FREE, SECURE, OR FREE OF VIRUSES OR OTHER HARMFUL COMPONENTS. SOME JURISDICTIONS DO NOT ALLOW THE EXCLUSION OF CERTAIN WARRANTIES; IN SUCH JURISDICTIONS THE EXCLUSIONS ABOVE APPLY TO THE FULLEST EXTENT PERMITTED BY LAW.</p>

  <h2>Limitation of liability</h2>
  <p>TO THE FULLEST EXTENT PERMITTED BY LAW, NEW CHARTER VENTURES LLC, ITS MEMBERS, OFFICERS, EMPLOYEES, CONTRACTORS, AND AGENTS SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, EXEMPLARY, OR PUNITIVE DAMAGES, OR FOR ANY LOSS OF PROFITS, REVENUE, DATA, GOODWILL, OR OTHER INTANGIBLE LOSSES, ARISING OUT OF OR RELATING TO YOUR USE OF, OR INABILITY TO USE, THE SITE OR ANY CONTENT, EVEN IF WE HAVE BEEN ADVISED OF THE POSSIBILITY OF SUCH DAMAGES.</p>
  <p>OUR AGGREGATE LIABILITY TO YOU FOR ALL CLAIMS ARISING OUT OF OR RELATING TO THE SITE OR THESE TERMS, WHETHER IN CONTRACT, TORT, OR OTHERWISE, SHALL NOT EXCEED THE GREATER OF (A) THE AMOUNTS YOU PAID TO US IN THE TWELVE (12) MONTHS PRECEDING THE EVENT GIVING RISE TO THE CLAIM, OR (B) ONE HUNDRED U.S. DOLLARS ($100). SOME JURISDICTIONS DO NOT ALLOW THE LIMITATION OR EXCLUSION OF LIABILITY FOR INCIDENTAL OR CONSEQUENTIAL DAMAGES; IN SUCH JURISDICTIONS THE LIMITATIONS ABOVE APPLY TO THE FULLEST EXTENT PERMITTED BY LAW.</p>

  <h2>Indemnification</h2>
  <p>You agree to defend, indemnify, and hold harmless New Charter Ventures LLC and its members, officers, employees, contractors, and agents from and against any claims, liabilities, damages, judgments, awards, losses, costs, expenses, or fees (including reasonable attorneys&rsquo; fees) arising out of or relating to (a) your violation of these Terms; (b) your misuse of the Site; (c) your violation of any law or the rights of any third party; (d) any content you submit to the Site; or (e) a bad-faith chargeback by you. This indemnification obligation does not apply to claims arising solely from our own gross negligence or willful misconduct.</p>

  <h2>Mandatory arbitration &amp; class-action waiver</h2>
  <p><strong>PLEASE READ THIS SECTION CAREFULLY. IT REQUIRES THAT MOST DISPUTES BETWEEN YOU AND US BE RESOLVED BY BINDING INDIVIDUAL ARBITRATION AND WAIVES YOUR RIGHT TO PARTICIPATE IN A CLASS ACTION OR JURY TRIAL.</strong></p>
  <p>Any dispute, claim, or controversy arising out of or relating to these Terms, the Site, or your relationship with us &mdash; including the validity, enforceability, or applicability of this agreement to arbitrate &mdash; shall be resolved by <strong>binding individual arbitration</strong> administered by the American Arbitration Association (AAA) under its Consumer Arbitration Rules. The arbitration shall be conducted in English, by a single arbitrator, in the State of Delaware, or by video conference at the election of the consumer party. Judgment on the award may be entered in any court of competent jurisdiction.</p>
  <p><strong>Class-action waiver.</strong> YOU AND WE EACH AGREE THAT ANY DISPUTE SHALL BE BROUGHT IN AN INDIVIDUAL CAPACITY ONLY, AND NOT AS A PLAINTIFF OR CLASS MEMBER IN ANY PURPORTED CLASS, COLLECTIVE, OR REPRESENTATIVE PROCEEDING. The arbitrator may not consolidate more than one person&rsquo;s claims and may not preside over any form of representative or class proceeding. If this class-action waiver is held unenforceable as to a particular claim, that claim shall be severed from the arbitration and may proceed in court; the remaining claims shall remain subject to arbitration.</p>
  <p><strong>Opt-out.</strong> You may opt out of this arbitration agreement by sending written notice to <a href="mailto:legal@newcharterventures.com">legal@newcharterventures.com</a> within 30 days of first creating an account. Your notice must include your name, email, and a clear statement that you are opting out of arbitration. Opting out will not affect any other provision of these Terms.</p>
  <p><strong>Carve-outs.</strong> Notwithstanding the above, either party may (a) bring an individual action in small-claims court for claims within that court&rsquo;s jurisdiction, or (b) seek injunctive or equitable relief in a court of competent jurisdiction for claims of intellectual-property infringement.</p>

  <h2>Governing law &amp; venue</h2>
  <p>These Terms are governed by the laws of the State of Delaware, without regard to its conflict-of-law principles. For any court action permitted under these Terms (including the IP-injunctive carve-out above), venue shall lie exclusively in the state or federal courts located in the State of Delaware, and you consent to personal jurisdiction in those courts.</p>

  <h2>Severability, no waiver, entire agreement, assignment</h2>
  <p><strong>Severability.</strong> If any provision of these Terms is held invalid or unenforceable, that provision shall be limited or eliminated to the minimum extent necessary, and the remaining provisions shall continue in full force.</p>
  <p><strong>No waiver.</strong> Our failure to enforce any right or provision shall not constitute a waiver of that right or provision.</p>
  <p><strong>Entire agreement.</strong> These Terms (together with our <a href="/mansion/about/credits">Credits &amp; Licensing</a> page and any policies referenced herein) constitute the entire agreement between you and us regarding the Site and supersede any prior agreements.</p>
  <p><strong>Assignment.</strong> You may not assign these Terms without our prior written consent. We may assign these Terms in connection with a merger, acquisition, or sale of assets.</p>

  <h2>Force majeure</h2>
  <p>We are not liable for any failure or delay in performance caused by circumstances beyond our reasonable control, including acts of God, war, terrorism, civil unrest, government action, labor disputes, internet or hosting outages, or pandemic.</p>

  <h2>Children</h2>
  <p>The Site is intended for adults. We do not knowingly collect personal information from children under 13 (or under 16 in the EEA and UK). If you believe we have collected such information, contact us at <a href="mailto:info@newcharterventures.com">info@newcharterventures.com</a> and we will delete it.</p>

  <h2>Export controls</h2>
  <p>You represent that you are not located in, under the control of, or a national or resident of any country subject to a comprehensive U.S. embargo or sanctions program administered by OFAC, and that you are not on any U.S. government denied-parties list.</p>

  <h2>Contact</h2>
  <p>For general inquiries: <a href="mailto:info@newcharterventures.com">info@newcharterventures.com</a>. For legal notices: <a href="mailto:legal@newcharterventures.com">legal@newcharterventures.com</a>. For DMCA / copyright takedowns: <a href="mailto:dmca@newcharterventures.com">dmca@newcharterventures.com</a>.</p>

  <p style="font-size:13px;color:var(--ink-3);margin-top:36px;font-style:italic;">Last revised: May&nbsp;13, 2026 (multi-model legal review pass &mdash; CC&nbsp;BY-SA acknowledgments, DMCA section, arbitration, class-action waiver, limitation of liability, indemnification, ROSCA / Click-to-Cancel disclosures, third-party content disclaimer).</p>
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

// ───── /about/credits ─────
// Source attribution and licensing for content drawn from external collections
// (Internet Archive for Kinema, the Met OAI for Folio, public-domain texts for
// Lodestar). Mansion does not derive content from Wikipedia or Wiktionary, so
// CC BY-SA 4.0 does not apply here; this page exists for transparency.
router.get('/about/credits', (req, res) => {
  const body = `
<p class="kicker"><a href="/mansion/about" style="color:var(--ink-3)">← About</a></p>
<h1 class="page-title">Credits &amp; Licensing</h1>
<p class="page-subtitle">Where our content comes from, and the terms under which we use it.</p>

<div class="about-prose">
  <p>The Reading Mansion is a small press built on a small number of openly licensed and public-domain collections. This page records what comes from where, and under what terms.</p>

  <h2>Lodestar Editions</h2>
  <p>The texts in <a href="/mansion/lodestar">Lodestar Editions</a> are public-domain works of literature, sourced primarily from Project Gutenberg, Standard Ebooks, and the Internet Archive. The text is in the public domain in the United States and most of the world. The newly-commissioned introductions, the cover designs, the editorial framing, and the typography are © New Charter Ventures, all rights reserved.</p>

  <h2>The Akousma</h2>
  <p>The works in <a href="/mansion/wanderings/akousma">The Akousma</a> are public-domain texts of classical and medieval literature. The line-by-line audio narration, the English translations (where marked as ours), the scholarly notes, and the line-segmentation are © New Charter Ventures. Where a translation is reproduced from an out-of-copyright source, the translator and date are credited on the work's landing page.</p>

  <h2>Kinema</h2>
  <p>The films in <a href="/mansion/wanderings/kinema">Kinema</a> are public-domain silent films streamed directly from the <a href="https://archive.org/" target="_blank" rel="noopener">Internet Archive</a>. We never re-host the video; playback is always from archive.org's servers. Each film's landing page links back to its archive.org record.</p>

  <h2>Folio</h2>
  <p>The plates in <a href="/mansion/wanderings/folio">Folio</a> are open-access works from the <a href="https://www.metmuseum.org/art/collection" target="_blank" rel="noopener">Metropolitan Museum of Art</a>, drawn from its Open Access program (CC0). Title, artist, date, accession number, and medium are credited on each plate.</p>

  <h2>Oasis</h2>
  <p>The paintings in <a href="/mansion/wanderings/oasis">Oasis</a> are public-domain works of fine art. Where the artist and title are known, they are credited in the image caption.</p>

  <h2>Cover art &amp; illustrations</h2>
  <p>All cover art and feature images across the Mansion are public-domain works of fine art (oil paintings, watercolors, and pre-1929 photographs). Where the artist and title are known, they are credited in the image caption or on the relevant page.</p>

  <h2>Software</h2>
  <p>The Reading Mansion is built on open-source software. We are particularly indebted to the maintainers of Node.js, Express, PostgreSQL, FFmpeg, the Internet Archive's APIs, the Met's open-access program, and the many type designers whose webfonts ship under the SIL Open Font License.</p>

  <h2>How to reuse our work</h2>
  <p>Original Mansion editorial content (Lodestar introductions, our translations and notes, audio narration, the site's design and code) is © New Charter Ventures, all rights reserved. For licensing or reprint inquiries, write to <a href="mailto:info@newcharterventures.com">info@newcharterventures.com</a>.</p>

  <h2>Corrections</h2>
  <p>If you believe we have failed to credit a source properly, write to <a href="mailto:info@newcharterventures.com">info@newcharterventures.com</a> and we will correct it.</p>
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
  res.send(layout({ title: 'Credits — About', body, user: req.user || null, surface: 'about' }));
});

export default router;
