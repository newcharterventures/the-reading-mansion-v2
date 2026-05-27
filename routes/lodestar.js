// routes/lodestar.js — The Bookshop
import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { LODESTAR_BOOKS, lodestarById, PRICING } from '../lib/catalog.js';
import { userOwns } from '../lib/db.js';
import { loadBookContent } from '../lib/books.js';

const router = Router();

// Cover renderer for Lodestar Editions.
// Design 8 (Jae 2026-05-17, locked): PD painting fills the top of the cover,
// title + author sit on a warm cream caption band beneath. Falls back to the
// cloth+ornament look when no painting is assigned.
function coverHtml(b, { large = false } = {}) {
  if (b.painting) {
    const p = b.painting;
    const bg = p.bg_position || 'center';
    return `
<div class="book-cover book-cover-painting">
  <div class="cover-img" style="background-image:url('${escapeHtml(p.url)}'); background-position:${escapeHtml(bg)};" aria-hidden="true"></div>
  <div class="cover-band">
    <div class="cover-author">${escapeHtml(b.author)}</div>
    <div class="cover-title">${escapeHtml(b.title)}</div>
  </div>
</div>`;
  }
  // Fallback: legacy cloth + ornament.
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

  const tileHtml = b => `
<a class="book-tile" href="/mansion/lodestar/${escapeHtml(b.id)}">
  ${coverHtml(b)}
  <div class="book-meta">
    <div class="book-title-line">${escapeHtml(b.title)}</div>
    <div>${escapeHtml(b.author)} · ${b.year}</div>
    <div class="book-price">${priceLabel(b.price_cents)}</div>
  </div>
</a>`;

  const launch = LODESTAR_BOOKS.filter(b => b.collection === 'launch-20');
  const guardian = LODESTAR_BOOKS.filter(b => b.collection === 'guardian-100');
  const launchTiles = launch.map(tileHtml).join('');
  const guardianTiles = guardian.map(tileHtml).join('');

  const guardianSection = guardian.length > 0 ? `
<hr class="section-rule" style="margin: 48px 0 28px;">
<p class="kicker">New · from the Guardian 100</p>
<h2 style="font-family: var(--serif-old); font-style: italic; font-weight: 400; font-size: 28px; margin: 4px 0 8px;">A second shelf</h2>
<p style="font-family: var(--serif-text); color: var(--ink-2); max-width: 680px; margin: 0 0 24px;">Twenty-seven more titles, drawn from the Guardian's 100 Best Novels of All Time (2026). Sold individually at $0.99 — they are not part of the launch bundle.</p>
<div class="book-grid">${guardianTiles}</div>
` : '';

  const body = `
<p class="kicker">The Bookshop</p>
<h1 class="page-title">Lodestar</h1>
<p class="page-subtitle">${launch.length} classics, newly bound, with introductions worth keeping — plus ${guardian.length} more from the Guardian 100.</p>

<div class="lodestar-banner">
  <span>The text is in the public domain. You're paying for the introduction and the cover.</span>
  <span><b>$0.99 each</b> · <a href="/mansion/lodestar/bundles" style="color:var(--accent)">5 for $3.99 · 10 for $6.99 · all ${launch.length} launch books for $9.99</a></span>
</div>

<p class="kicker" style="margin-top: 6px;">The launch ${launch.length}</p>
<div class="book-grid">
  ${launchTiles}
</div>

${guardianSection}
`;

  res.send(layout({ title: 'Lodestar', body, user, surface: 'lodestar' }));
});

// ───── bundle picker ─────
// IMPORTANT: must be registered before /:id so 'bundles' is not captured as a book slug.
router.get('/bundles', (req, res) => {
  const user = req.user || null;
  // Bundles operate on the launch-20 collection only.
  const bundleBooks = LODESTAR_BOOKS.filter(b => b.collection === 'launch-20');
  const tiles = bundleBooks.map(b => `
<label class="bundle-tile" data-id="${escapeHtml(b.id)}">
  <input type="checkbox" name="book_ids" value="${escapeHtml(b.id)}">
  ${coverHtml(b)}
  <div class="book-meta">
    <div class="book-title-line">${escapeHtml(b.title)}</div>
    <div>${escapeHtml(b.author)}</div>
  </div>
</label>`).join('');

  const body = `
<p class="kicker"><a href="/mansion/lodestar" style="color:var(--ink-3)">← Lodestar</a></p>
<h1 class="page-title">Bundles</h1>
<p class="page-subtitle">Pick from the launch ${bundleBooks.length}; we'll send them all in one charge.</p>

<div class="bundle-bar" id="bundle-bar">
  <div class="bundle-bar-inner">
    <span class="bundle-count">Pick <b id="bundle-need">5</b> books</span>
    <span class="bundle-status" id="bundle-status">0 selected</span>
    <div class="bundle-options">
      <button type="button" class="bundle-opt active" data-size="5">5 for $3.99</button>
      <button type="button" class="bundle-opt" data-size="10">10 for $6.99</button>
      <button type="button" class="bundle-opt" data-size="all">All ${bundleBooks.length} for $9.99</button>
    </div>
    <form id="bundle-form" method="POST" action="/mansion/checkout/lodestar-bundle/5">
      <button class="btn btn-primary" type="submit" id="bundle-buy" disabled>Pick books to buy</button>
    </form>
  </div>
</div>

<div class="book-grid" id="bundle-grid">${tiles}</div>

<style>
  .bundle-bar { position: sticky; top: 70px; z-index: 20; background: var(--paper); border: var(--hairline); padding: 18px 22px; margin-bottom: 28px; }
  .bundle-bar-inner { display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; }
  .bundle-count { font-family: var(--serif-old); font-style: italic; font-size: 17px; color: var(--ink-2); }
  .bundle-count b { color: var(--ink); font-style: normal; }
  .bundle-status { font-family: var(--sans); font-size: 12px; letter-spacing: 0.5px; color: var(--ink-3); }
  .bundle-options { display: flex; gap: 6px; }
  .bundle-opt { background: transparent; border: var(--hairline); padding: 8px 14px; font-family: var(--sans); font-size: 12px; letter-spacing: 0.4px; cursor: pointer; color: var(--ink-2); }
  .bundle-opt:hover { color: var(--ink); border-color: var(--ink); }
  .bundle-opt.active { background: var(--ink); color: var(--paper); border-color: var(--ink); }
  .bundle-tile { display: block; cursor: pointer; position: relative; }
  .bundle-tile input { position: absolute; top: 8px; right: 8px; z-index: 2; width: 22px; height: 22px; cursor: pointer; }
  .bundle-tile.selected .book-cover { box-shadow: 0 0 0 3px var(--gold), 0 8px 18px -10px rgba(0,0,0,0.18); }
</style>

<script>
(function(){
  const tiles = document.querySelectorAll('.bundle-tile');
  const opts = document.querySelectorAll('.bundle-opt');
  const need = document.getElementById('bundle-need');
  const status = document.getElementById('bundle-status');
  const buy = document.getElementById('bundle-buy');
  const form = document.getElementById('bundle-form');
  let size = 5;

  function update() {
    const checked = Array.from(tiles).filter(t => t.querySelector('input').checked);
    tiles.forEach(t => t.classList.toggle('selected', t.querySelector('input').checked));
    if (size === 'all') {
      // 'all' bundle: ignore checkboxes, no picking required
      status.textContent = 'All launch books selected';
      buy.disabled = false;
      buy.textContent = 'Buy the launch — $9.99';
      form.action = '/mansion/checkout/lodestar-bundle/all';
      need.textContent = 'all';
      return;
    }
    const want = parseInt(size, 10);
    status.textContent = checked.length + ' selected';
    if (checked.length === want) {
      buy.disabled = false;
      buy.textContent = 'Buy ' + want + ' books — ' + (want === 5 ? '$3.99' : '$6.99');
    } else if (checked.length > want) {
      buy.disabled = true;
      buy.textContent = 'Too many — deselect ' + (checked.length - want);
    } else {
      buy.disabled = true;
      buy.textContent = 'Pick ' + (want - checked.length) + ' more';
    }
    form.action = '/mansion/checkout/lodestar-bundle/' + size;
    need.textContent = want;
  }

  tiles.forEach(t => {
    t.addEventListener('click', (e) => {
      // toggle the input even when clicking the cover (not just the checkbox)
      if (e.target.tagName !== 'INPUT') { e.preventDefault(); t.querySelector('input').checked = !t.querySelector('input').checked; }
      update();
    });
  });
  opts.forEach(b => {
    b.addEventListener('click', () => {
      opts.forEach(x => x.classList.toggle('active', x === b));
      size = b.dataset.size;
      update();
    });
  });

  form.addEventListener('submit', (e) => {
    if (size === 'all') return; // nothing to validate
    const checked = Array.from(tiles).filter(t => t.querySelector('input').checked);
    const want = parseInt(size, 10);
    if (checked.length !== want) { e.preventDefault(); alert('Pick exactly ' + want + ' books.'); }
    // For 5/10 bundles, the multiple book_ids inputs come along automatically.
  });

  update();
})();
</script>
`;
  res.send(layout({ title: 'Bundles', body, user, surface: 'lodestar' }));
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
