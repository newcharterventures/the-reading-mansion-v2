// routes/folio.js — The Folio: a slow scholarly gallery of public-domain plates.
//
// One image at a time. Previous / Next navigation. Persistent index per
// browser (localStorage; we don't write to a session-scoped table for
// non-signed-in browsing).
//
// Routes:
//   GET /wanderings/folio                    → first plate
//   GET /wanderings/folio/:id                → that plate by id
//   GET /wanderings/folio/at/:idx            → that plate by index (0..N-1)
//
// All artwork is sourced from data/folio.json (Met Open Access PD set).
// Every artwork carries pd_status_note provenance per the mansion-wide rule.

import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { loadFolio, folioById, folioByIndex } from '../lib/folio.js';

const router = Router();

router.get('/', (req, res) => {
  const data = loadFolio();
  if (!data.artworks.length) {
    return res.send(layout({
      title: 'The Folio',
      body: `<p class="kicker"><a href="/mansion/wanderings" style="color:var(--ink-3)">← Wanderings</a></p>
<h1 class="page-title">The Folio</h1>
<p class="page-subtitle">Plates, engravings, and prints.</p>
<p class="empty">The Folio is being rehung. Visit again soon.</p>`,
      user: req.user || null,
      surface: 'wanderings',
    }));
  }
  return res.redirect(`/mansion/wanderings/folio/at/0`);
});

router.get('/at/:idx', (req, res) => {
  const idx = parseInt(req.params.idx, 10);
  if (Number.isNaN(idx)) return res.redirect('/mansion/wanderings/folio/at/0');
  const got = folioByIndex(idx);
  if (!got) return res.redirect('/mansion/wanderings/folio');
  res.send(renderPlatePage(got, req));
});

router.get('/:id', (req, res) => {
  const data = loadFolio();
  const idx = data.artworks.findIndex(a => a.id === req.params.id);
  if (idx < 0) return res.status(404).send('Not found');
  res.send(renderPlatePage({ artwork: data.artworks[idx], index: idx, total: data.artworks.length }, req));
});

function renderPlatePage({ artwork: a, index, total }, req) {
  const prevIdx = (index - 1 + total) % total;
  const nextIdx = (index + 1) % total;
  const user = req.user || null;

  // Prefer the smaller "primaryImageSmall" thumbnail (~web-large) for fast
  // first-paint; the user can click "View original" for the full-resolution
  // file if they want it. The Met serves these from images.metmuseum.org.
  const displayImg = a.thumbnail_url || a.image_url;

  const yearLabel = a.year_display || (a.year ? String(a.year) : '');
  const departmentLine = [a.department, a.culture].filter(Boolean).join(' · ');

  const body = `
<p class="kicker"><a href="/mansion/wanderings" style="color:var(--ink-3)">← Wanderings</a></p>
<h1 class="page-title" style="font-size: 40px;">The Folio</h1>
<p class="page-subtitle">Plate ${index + 1} of ${total}.</p>

<article class="folio-plate">
  <div class="folio-frame">
    <img src="${escapeHtml(displayImg)}" alt="${escapeHtml(a.title)}" loading="eager">
  </div>
  <div class="folio-caption">
    <h2 class="folio-title">${formatTitle(a.title)}</h2>
    <p class="folio-by">${escapeHtml(a.artist)}${a.artist_dates ? ` · <span class="folio-dates">${escapeHtml(a.artist_dates)}</span>` : ''}</p>
    <p class="folio-meta">
      ${yearLabel ? escapeHtml(yearLabel) : ''}${yearLabel && a.medium_full ? ' · ' : ''}${a.medium_full ? escapeHtml(a.medium_full) : ''}
    </p>
    ${a.dimensions ? `<p class="folio-dims">${escapeHtml(a.dimensions)}</p>` : ''}
    ${departmentLine ? `<p class="folio-dept">${escapeHtml(departmentLine)}</p>` : ''}
    <p class="folio-attribution">${a.attribution_html /* trusted: from Met API */}</p>
    ${a.source_url ? `<p class="folio-link"><a href="${escapeHtml(a.source_url)}" target="_blank" rel="noopener">View on metmuseum.org ↗</a> · <a href="${escapeHtml(a.image_url)}" target="_blank" rel="noopener">Open original ↗</a></p>` : ''}
  </div>
</article>

<nav class="folio-nav">
  <a class="folio-nav-btn" href="/mansion/wanderings/folio/at/${prevIdx}">← Previous</a>
  <span class="folio-nav-pos">${index + 1} / ${total}</span>
  <a class="folio-nav-btn" href="/mansion/wanderings/folio/at/${nextIdx}">Next →</a>
</nav>

<style>
.folio-plate {
  display: grid; grid-template-columns: 1.4fr 1fr;
  gap: 56px; align-items: start; margin: 32px 0 48px;
}
@media (max-width: 880px) { .folio-plate { grid-template-columns: 1fr; gap: 32px; } }

.folio-frame {
  position: relative; padding: 14px;
  background: var(--paper);
  box-shadow: 0 0 0 1px var(--rule), inset 0 0 0 1px var(--rule);
  /* the double-rule frame: outer hairline, 14px gap, inner hairline */
}
.folio-frame::before {
  content: ''; position: absolute; inset: 14px;
  pointer-events: none;
  box-shadow: inset 0 0 0 1px var(--rule);
}
.folio-frame img {
  display: block; width: 100%; height: auto;
  background: var(--paper-warm);
}

.folio-caption { font-family: var(--serif-text); color: var(--ink); }
.folio-title {
  font-family: var(--serif-display); font-weight: 400; font-size: 32px;
  line-height: 1.15; margin: 0 0 8px; letter-spacing: -0.2px;
}
.folio-by {
  font-family: var(--serif-old); font-style: italic; font-size: 18px;
  color: var(--ink-2); margin: 0 0 18px;
}
.folio-dates { color: var(--ink-3); font-size: 15px; }
.folio-meta {
  font-family: var(--serif-text); font-size: 15px; color: var(--ink-2);
  margin: 0 0 6px; line-height: 1.55;
}
.folio-dims, .folio-dept {
  font-family: var(--sans); font-size: 12px; color: var(--ink-3);
  letter-spacing: 0.4px; margin: 0 0 4px;
}
.folio-attribution {
  font-family: var(--serif-old); font-style: italic; font-size: 13px;
  color: var(--ink-3); margin: 18px 0 0; padding-top: 14px;
  border-top: var(--hairline);
}
.folio-attribution em { font-style: normal; }
.folio-link {
  font-family: var(--sans); font-size: 12px; letter-spacing: 0.5px;
  color: var(--accent); margin: 12px 0 0;
}
.folio-link a:hover { color: var(--ink); }

.folio-nav {
  border-top: var(--hairline); border-bottom: var(--hairline);
  padding: 18px 0; display: flex; justify-content: space-between;
  align-items: center; font-family: var(--sans); font-size: 13px;
  letter-spacing: 0.5px;
}
.folio-nav-btn { color: var(--ink-2); }
.folio-nav-btn:hover { color: var(--accent); }
.folio-nav-pos { color: var(--ink-3); font-size: 12px; }

/* Small ornaments — top + bottom of the page */
@media (max-width: 600px) {
  .folio-title { font-size: 24px; }
  .folio-by { font-size: 16px; }
}
</style>

<script>
// Keyboard: ← / →
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'ArrowLeft')  document.querySelector('.folio-nav-btn[href*="' + ${prevIdx} + '"]')?.click();
  if (e.key === 'ArrowRight') document.querySelector('.folio-nav-btn[href*="' + ${nextIdx} + '"]')?.click();
});
</script>
`;

  return layout({ title: `${a.title} — The Folio`, body, user, surface: 'wanderings' });
}

function formatTitle(t) {
  // Italicize anything that looks like a recognizable Met catalog phrasing
  // ("From X" / quoted titles). Light touch; otherwise just escape.
  return escapeHtml(t);
}

export default router;
