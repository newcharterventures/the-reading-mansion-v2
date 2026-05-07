// routes/airs.js — Airs (soundscapes), pre-1929 classical recordings from the Internet Archive.

import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { listAirs, airById } from '../lib/airs.js';

const router = Router();

router.get('/', (req, res) => {
  const airs = listAirs();
  const cards = airs.map(a => `
<a class="airs-card" href="/mansion/wanderings/airs/${escapeHtml(a.id)}">
  <div class="airs-mark">♪</div>
  <div class="airs-meta">
    <p class="airs-pairing">${escapeHtml(a.pairing)}</p>
    <h2 class="airs-name">${escapeHtml(a.name)}</h2>
    <p class="airs-credit">${escapeHtml(a.composer)} · ${escapeHtml(a.work)}</p>
    <p class="airs-blurb">${escapeHtml(a.blurb)}</p>
  </div>
</a>`).join('');

  const body = `
<p class="kicker"><a href="/mansion/wanderings" style="color:var(--ink-3)">← Wanderings</a></p>
<h1 class="page-title">Airs</h1>
<p class="page-subtitle">Six pre-1929 classical recordings, paired to authors. The music for reading.</p>

<div class="airs-grid">${cards}</div>

<style>
.airs-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 24px; margin-top: 32px; }
.airs-card {
  display: grid; grid-template-columns: 80px 1fr; gap: 22px;
  border: var(--hairline); background: var(--paper);
  padding: 26px 28px;
  transition: border-color 0.15s, transform 0.15s;
  align-items: start;
}
.airs-card:hover { border-color: var(--ink); transform: translateY(-1px); }
.airs-mark {
  width: 60px; height: 60px;
  display: flex; align-items: center; justify-content: center;
  background: var(--paper-warm); border: 1px solid var(--rule);
  font-family: var(--serif-display); font-size: 28px;
  color: var(--gold);
}
.airs-pairing { font-family: var(--sans); font-size: 11px; letter-spacing: 1.5px; text-transform: uppercase; color: var(--ink-3); margin: 0 0 6px; }
.airs-name { font-family: var(--serif-display); font-weight: 400; font-size: 26px; margin: 0 0 4px; line-height: 1.1; }
.airs-credit { font-family: var(--serif-old); font-style: italic; font-size: 14px; color: var(--ink-2); margin: 0 0 12px; }
.airs-blurb { font-family: var(--serif-text); font-size: 14px; color: var(--ink-2); line-height: 1.6; margin: 0; }
</style>
`;
  res.send(layout({ title: 'Airs', body, user: req.user || null, surface: 'wanderings' }));
});

router.get('/:id', (req, res) => {
  const a = airById(req.params.id);
  if (!a) return res.status(404).send('Not found');
  const detailsUrl = `https://archive.org/details/${encodeURIComponent(a.archive_id)}`;
  const embedUrl = `https://archive.org/embed/${encodeURIComponent(a.archive_id)}`;

  const body = `
<p class="kicker"><a href="/mansion/wanderings/airs" style="color:var(--ink-3)">← Airs</a></p>

<article class="airs-piece">
  <p class="kicker" style="margin-bottom: 10px;">${escapeHtml(a.pairing)}</p>
  <h1 class="page-title" style="font-size: 48px;">${escapeHtml(a.name)}</h1>
  <p class="page-subtitle">${escapeHtml(a.composer)} · ${escapeHtml(a.work)}</p>

  <div class="airs-player-wrap">
    <iframe class="airs-player" src="${escapeHtml(embedUrl)}" frameborder="0" webkitallowfullscreen="true" mozallowfullscreen="true" allow="autoplay" title="${escapeHtml(a.name)}"></iframe>
  </div>

  <p class="airs-detail" style="font-family: var(--serif-text); font-size: 16px; line-height: 1.7; color: var(--ink-2); max-width: var(--maxw-text); margin: 24px auto 0;">${escapeHtml(a.blurb)}</p>

  <p style="text-align: center; font-family: var(--serif-old); font-style: italic; color: var(--ink-3); font-size: 13px; margin: 24px 0 0;">${escapeHtml(a.pd_status_note)} · <a href="${escapeHtml(detailsUrl)}" target="_blank" rel="noopener" style="color: var(--accent);">View on Archive.org ↗</a></p>
</article>

<style>
.airs-piece { max-width: 880px; margin: 0 auto; text-align: center; }
.airs-player-wrap {
  margin: 32px auto;
  border: var(--hairline); padding: 14px;
  background: var(--paper-warm);
  max-width: 720px;
}
.airs-player {
  width: 100%;
  height: 130px;
  display: block;
  border: 0;
  background: var(--paper-warm);
}
</style>
`;
  res.send(layout({ title: `${a.name} — Airs`, body, user: req.user || null, surface: 'wanderings' }));
});

export default router;
