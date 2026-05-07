// routes/oasis.js — The Oasis: mood-curated public-domain fine art.
//
// Routes:
//   GET /wanderings/oasis              → mood selector grid
//   GET /wanderings/oasis/:mood        → first artwork in that mood
//   GET /wanderings/oasis/:mood/:idx   → that mood's artwork at index
//
// Hard rule (Jae 2026-05-07): every image is PD-verified by the Met,
// fine art only, no illustration, no botanical, no AI. The data source
// is data/oasis.json, hand-curated mood by mood.

import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { listMoods, artworksForMood, oasisByIndex } from '../lib/oasis.js';

const router = Router();

// ───── mood selector ─────
router.get('/', (req, res) => {
  const user = req.user || null;
  const moods = listMoods();
  const total = moods.reduce((s, m) => s + m.count, 0);

  const tiles = moods.map(m => {
    const empty = m.count === 0;
    const link = empty ? '#' : `/mansion/wanderings/oasis/${m.id}`;
    return `
<a class="oasis-mood ${empty ? 'empty' : ''}" href="${escapeHtml(link)}" ${empty ? 'aria-disabled="true"' : ''}>
  <h2 class="oasis-mood-name">${escapeHtml(m.name)}</h2>
  <p class="oasis-mood-desc">${escapeHtml(m.desc)}</p>
  <p class="oasis-mood-count">${empty ? 'in curation' : `${m.count} ${m.count === 1 ? 'work' : 'works'}`}</p>
</a>`;
  }).join('');

  const body = `
<p class="kicker"><a href="/mansion/wanderings" style="color:var(--ink-3)">← Wanderings</a></p>
<h1 class="page-title">The Oasis</h1>
<p class="page-subtitle">A clearing. Hand-curated, slow, public-domain.</p>

<div class="oasis-intro">
  <p>The Oasis is a small fine-art gallery, organized by mood rather than period. Every image here is in the public domain, drawn from museum and archive sources. No illustration, no botanical plates, no machine-made pictures.</p>
  <p style="font-style: italic; color: var(--ink-3); font-size: 14px;">${total} works open today; more arrive as the curation continues.</p>
</div>

<div class="oasis-grid">${tiles}</div>

<style>
.oasis-intro { max-width: var(--maxw-text); margin: 24px 0 36px; line-height: 1.7; color: var(--ink-2); }
.oasis-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 22px; }
.oasis-mood {
  display: block; padding: 32px 26px; border: var(--hairline); background: var(--paper);
  transition: border-color 0.15s, transform 0.15s;
  text-align: center; min-height: 200px;
  display: flex; flex-direction: column; justify-content: center;
}
.oasis-mood:hover:not(.empty) { border-color: var(--ink); transform: translateY(-1px); }
.oasis-mood.empty { opacity: 0.5; cursor: default; }
.oasis-mood-name { font-family: var(--serif-display); font-weight: 400; font-size: 30px; margin: 0 0 10px; letter-spacing: -0.2px; }
.oasis-mood-desc { font-family: var(--serif-old); font-style: italic; color: var(--ink-2); margin: 0 0 12px; line-height: 1.5; font-size: 14px; }
.oasis-mood-count { font-family: var(--sans); font-size: 11px; letter-spacing: 1.2px; text-transform: uppercase; color: var(--ink-3); margin: 0; }
</style>
`;
  res.send(layout({ title: 'The Oasis', body, user, surface: 'wanderings' }));
});

// ───── single mood, advance through one image at a time ─────
router.get('/:mood/:idx?', (req, res) => {
  const mood = req.params.mood;
  const moods = listMoods();
  const m = moods.find(x => x.id === mood);
  if (!m) return res.status(404).send('Unknown mood');
  if (m.count === 0) {
    return res.send(layout({
      title: `${m.name} — The Oasis`,
      body: `<p class="kicker"><a href="/mansion/wanderings/oasis" style="color:var(--ink-3)">← The Oasis</a></p>
<h1 class="page-title">${escapeHtml(m.name)}</h1>
<p class="page-subtitle">${escapeHtml(m.desc)}</p>
<p class="empty">This mood is still in curation. Visit again soon.</p>`,
      user: req.user || null,
      surface: 'wanderings',
    }));
  }

  const idx = parseInt(req.params.idx || '0', 10) || 0;
  const got = oasisByIndex(mood, idx);
  if (!got) return res.redirect(`/mansion/wanderings/oasis/${mood}`);

  const a = got.artwork;
  const prev = (got.index - 1 + got.total) % got.total;
  const next = (got.index + 1) % got.total;
  const yearLabel = a.year_display || (a.year ? String(a.year) : '');
  const displayImg = a.thumbnail_url || a.image_url;

  const body = `
<p class="kicker"><a href="/mansion/wanderings/oasis" style="color:var(--ink-3)">← The Oasis · ${escapeHtml(m.name)}</a></p>

<article class="oasis-piece">
  <div class="oasis-image-wrap">
    <img src="${escapeHtml(displayImg)}" alt="${escapeHtml(a.title)}" loading="eager">
  </div>
  <div class="oasis-text">
    <h2 class="oasis-title">${escapeHtml(a.title)}</h2>
    <p class="oasis-by">${escapeHtml(a.artist)}${a.artist_dates ? ` · <span class="dates">${escapeHtml(a.artist_dates)}</span>` : ''}</p>
    <p class="oasis-meta">
      ${yearLabel ? escapeHtml(yearLabel) : ''}${yearLabel && a.medium_full ? ' · ' : ''}${a.medium_full ? escapeHtml(a.medium_full) : ''}
    </p>
    ${a.department ? `<p class="oasis-dept">${escapeHtml(a.department)}</p>` : ''}
    <p class="oasis-attribution">${a.attribution_html /* trusted: from Met API */}</p>
    ${a.source_url ? `<p class="oasis-link"><a href="${escapeHtml(a.source_url)}" target="_blank" rel="noopener">View on metmuseum.org ↗</a></p>` : ''}
  </div>
</article>

<nav class="oasis-nav">
  <a class="oasis-nav-btn" href="/mansion/wanderings/oasis/${escapeHtml(mood)}/${prev}">← Previous</a>
  <span class="oasis-nav-pos">${escapeHtml(m.name)} · ${got.index + 1} / ${got.total}</span>
  <a class="oasis-nav-btn" href="/mansion/wanderings/oasis/${escapeHtml(mood)}/${next}">Next →</a>
</nav>

<style>
.oasis-piece {
  display: grid; grid-template-columns: 1.5fr 1fr;
  gap: 56px; align-items: center; margin: 32px 0 48px;
}
@media (max-width: 880px) { .oasis-piece { grid-template-columns: 1fr; gap: 28px; } }

.oasis-image-wrap { background: var(--paper-warm); padding: 0; }
.oasis-image-wrap img { display: block; width: 100%; height: auto; }

.oasis-text { font-family: var(--serif-text); }
.oasis-title { font-family: var(--serif-display); font-weight: 400; font-size: 30px; line-height: 1.18; margin: 0 0 10px; }
.oasis-by { font-family: var(--serif-old); font-style: italic; font-size: 17px; color: var(--ink-2); margin: 0 0 18px; }
.oasis-by .dates { color: var(--ink-3); font-size: 14px; }
.oasis-meta { font-size: 14px; color: var(--ink-2); margin: 0 0 6px; line-height: 1.55; }
.oasis-dept { font-family: var(--sans); font-size: 11px; letter-spacing: 0.6px; text-transform: uppercase; color: var(--ink-3); margin: 0 0 14px; }
.oasis-attribution { font-family: var(--serif-old); font-style: italic; font-size: 13px; color: var(--ink-3); margin: 18px 0 8px; padding-top: 14px; border-top: var(--hairline); }
.oasis-attribution em { font-style: normal; }
.oasis-link { font-family: var(--sans); font-size: 12px; letter-spacing: 0.5px; color: var(--accent); margin: 8px 0 0; }
.oasis-link a:hover { color: var(--ink); }

.oasis-nav { border-top: var(--hairline); border-bottom: var(--hairline); padding: 18px 0; display: flex; justify-content: space-between; align-items: center; font-family: var(--sans); font-size: 13px; letter-spacing: 0.5px; }
.oasis-nav-btn { color: var(--ink-2); }
.oasis-nav-btn:hover { color: var(--accent); }
.oasis-nav-pos { color: var(--ink-3); font-size: 12px; }
</style>

<script>
document.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
  if (e.key === 'ArrowLeft')  document.querySelector('.oasis-nav-btn[href*="/${prev}"]')?.click();
  if (e.key === 'ArrowRight') document.querySelector('.oasis-nav-btn[href*="/${next}"]')?.click();
});
</script>
`;
  res.send(layout({ title: `${a.title} — The Oasis`, body, user: req.user || null, surface: 'wanderings' }));
});

export default router;
