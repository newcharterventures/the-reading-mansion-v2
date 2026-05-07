// routes/lodestar.js — The Bookshop
import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { LODESTAR_BOOKS, lodestarById, PRICING } from '../lib/catalog.js';
import { userOwns } from '../lib/db.js';
import { loadBookContent } from '../lib/books.js';

const router = Router();

function coverHtml(b, { large = false } = {}) {
  return `
<div class="book-cover" style="background:${escapeHtml(b.cover.cloth)}; color:${escapeHtml(b.cover.text)};">
  <div class="ornament">${escapeHtml(b.cover.ornament || '✦')}</div>
  <div class="cover-title">${escapeHtml(b.title)}</div>
  <div class="cover-author">${escapeHtml(b.author)}</div>
</div>`;
}

function priceLabel(cents) {
  return '$' + (cents / 100).toFixed(2);
}

// ───── catalog index ─────
router.get('/', (req, res) => {
  const user = req.user || null;

  const tiles = LODESTAR_BOOKS.map(b => `
<a class="book-tile" href="/mansion/lodestar/${escapeHtml(b.id)}">
  ${coverHtml(b)}
  <div class="book-meta">
    <div class="book-title-line">${escapeHtml(b.title)}</div>
    <div>${escapeHtml(b.author)} · ${b.year}</div>
    <div class="book-price">${priceLabel(b.price_cents)}</div>
  </div>
</a>`).join('');

  const body = `
<p class="kicker">The Bookshop</p>
<h1 class="page-title">Lodestar</h1>
<p class="page-subtitle">Twenty classics, newly bound, with introductions worth keeping.</p>

<div class="lodestar-banner">
  <span>The text is in the public domain. You're paying for the introduction and the cover.</span>
  <span><b>$0.99 each</b> · 5 for $3.99 · 10 for $6.99 · the whole catalog for $9.99</span>
</div>

<div class="book-grid">
  ${tiles}
</div>
`;

  res.send(layout({ title: 'Lodestar', body, user, surface: 'lodestar' }));
});

// ───── book detail ─────
router.get('/:id', (req, res) => {
  const b = lodestarById(req.params.id);
  if (!b) return res.status(404).send('Not found');
  const user = req.user || null;
  const owns = user ? userOwns(user.id, 'lodestar_book', b.id) : false;

  const actions = owns
    ? `<a class="btn btn-primary" href="/mansion/page/lodestar/${escapeHtml(b.id)}">Open in The Page</a>
       <a class="btn btn-quiet" href="/mansion/page/lodestar/${escapeHtml(b.id)}?sample=1">Sample first chapter</a>`
    : `<form method="POST" action="/mansion/checkout/lodestar/${escapeHtml(b.id)}" style="display:inline">
         <button class="btn btn-primary" type="submit">Buy for ${priceLabel(b.price_cents)}</button>
       </form>
       <a class="btn btn-quiet" href="/mansion/page/lodestar/${escapeHtml(b.id)}?sample=1">Sample first chapter</a>`;

  const body = `
<p class="kicker"><a href="/mansion/lodestar" style="color:var(--ink-3)">← The Bookshop</a></p>

<section class="book-detail">
  <div class="cover-side">
    ${coverHtml(b, { large: true })}
  </div>
  <div class="info-side">
    <h1>${escapeHtml(b.title)}</h1>
    <p class="author">${escapeHtml(b.author)}</p>
    <div class="meta-row">
      <span>${b.year}</span>
      <span>${escapeHtml(b.tags?.[0] || '')}</span>
      <span>Public domain text</span>
    </div>
    <p class="blurb">${escapeHtml(b.blurb)}</p>
    <div class="actions">
      ${actions}
    </div>
  </div>
</section>

${(() => {
    const content = loadBookContent(b.id);
    const intro = content?.introduction_md;
    if (!intro) {
      return `<hr class="section-rule">
<p class="kicker">From the editors' introduction</p>
<div style="max-width: var(--maxw-text); font-family: var(--serif-text); font-size: 17px; line-height: 1.7; color: var(--ink-2);">
  <p style="font-family: var(--serif-old); font-style: italic; font-size: 19px; color: var(--ink);">
    Each Lodestar volume opens with a freshly-commissioned introduction — not a recycled academic preface, but a quiet, considered essay written for the reader who is opening this particular book today.
  </p>
  <p>An introduction for this volume is being prepared.</p>
</div>`;
    }

    // Render the intro: full for owners, ~400-word teaser for non-owners.
    const fullText = intro.replace(/^# Introduction.*?\n+/m, '').replace(/\n*\u2014 The Editors, Lodestar Editions\s*$/, '').trim();
    const paragraphs = fullText.split(/\n{2,}/);
    const visible = owns
      ? paragraphs
      : paragraphs.slice(0, Math.min(2, paragraphs.length));
    const html = visible.map(p => {
      // *italic* in the source
      const escaped = escapeHtml(p).replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
      return `<p>${escaped}</p>`;
    }).join('\n');
    const moreNote = !owns && paragraphs.length > visible.length
      ? `<p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-3); font-size: 15px; margin-top: 18px; padding-top: 14px; border-top: var(--hairline);">${paragraphs.length - visible.length} more paragraph${paragraphs.length - visible.length === 1 ? '' : 's'} of the introduction unlock with the book.</p>`
      : '';
    const sig = owns ? '<p class="intro-sig">— The Editors, Lodestar Editions</p>' : '';
    return `<hr class="section-rule">
<p class="kicker">Introduction · on the occasion of a new edition</p>
<div class="lodestar-intro">${html}${moreNote}${sig}</div>
<style>
.lodestar-intro { max-width: var(--maxw-text); font-family: var(--serif-text); font-size: 17px; line-height: 1.75; color: var(--ink); }
.lodestar-intro p { margin: 0 0 1.1em; text-align: justify; hyphens: auto; }
.lodestar-intro p + p { text-indent: 1.6em; }
.lodestar-intro em { font-style: italic; }
.intro-sig { font-family: var(--serif-old); font-style: italic; color: var(--ink-2); margin-top: 28px !important; text-indent: 0 !important; text-align: right; font-size: 15px; }
</style>`;
  })()}
`;
  res.send(layout({ title: b.title, body, user, surface: 'lodestar' }));
});

export default router;
