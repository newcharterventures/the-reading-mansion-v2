// routes/kinema.js — Kinema (films), public-domain silent films from the Internet Archive.
//
// Routes:
//   GET /wanderings/kinema           → grid of films
//   GET /wanderings/kinema/:id       → reader-style player (HTML5 <video> with full controls)
//
// HARD: never re-host the video. We always play directly from archive.org.
// We try the metadata API to find the best MP4 derivative for native <video>;
// if that fails, fall back to archive.org's iframe embed.

import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { listFilms, filmById } from '../lib/kinema.js';

const router = Router();

// ───── grid ─────
router.get('/', (req, res) => {
  const films = listFilms();
  const cards = films.map(f => `
<a class="kinema-card" href="/mansion/wanderings/kinema/${escapeHtml(f.id)}">
  <div class="kinema-still" style="background:#0A0805;">
    <span class="kinema-play">▶</span>
    <span class="kinema-yr">${f.year}</span>
  </div>
  <div class="kinema-meta">
    <h2 class="kinema-title">${escapeHtml(f.title)}</h2>
    <p class="kinema-credit">${escapeHtml(f.director)}${f.starring ? ` · ${escapeHtml(f.starring)}` : ''} · ${f.duration_min < 1 ? '30 sec' : f.duration_min + ' min'}</p>
    <p class="kinema-blurb">${escapeHtml(f.blurb)}</p>
    <p class="kinema-pair">${escapeHtml(f.pairing)}</p>
  </div>
</a>`).join('');

  const body = `
<p class="kicker"><a href="/mansion/wanderings" style="color:var(--ink-3)">← Wanderings</a></p>
<h1 class="page-title">Kinema</h1>
<p class="page-subtitle">Five quiet silents, paired to the books.</p>

<div class="kinema-grid">${cards}</div>

<style>
.kinema-grid {
  display: grid; grid-template-columns: 1fr; gap: 28px;
  margin-top: 32px;
  max-width: 980px;
}
@media (min-width: 800px) { .kinema-grid { grid-template-columns: 1fr; } }

.kinema-card {
  display: grid; grid-template-columns: 320px 1fr; gap: 28px;
  border: var(--hairline); background: var(--paper);
  transition: border-color 0.15s, transform 0.15s;
  align-items: stretch;
}
.kinema-card:hover { border-color: var(--ink); transform: translateY(-1px); }
@media (max-width: 700px) { .kinema-card { grid-template-columns: 1fr; } }

.kinema-still {
  position: relative;
  width: 320px; height: 240px;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
}
@media (max-width: 700px) {
  .kinema-still { width: 100%; height: auto; aspect-ratio: 4 / 3; }
}
.kinema-play {
  font-size: 36px; color: rgba(232,220,196,.85);
  width: 76px; height: 76px; border-radius: 50%;
  border: 1px solid rgba(232,220,196,.3);
  display: flex; align-items: center; justify-content: center;
  padding-left: 6px;
}
.kinema-yr {
  position: absolute; top: 12px; right: 14px;
  font-family: var(--serif-old); font-style: italic;
  font-size: 12px; letter-spacing: 0.5px;
  color: rgba(232,220,196,.6);
}
.kinema-meta { padding: 28px 32px 28px 0; }
.kinema-title { font-family: var(--serif-display); font-weight: 400; font-size: 30px; margin: 0 0 6px; line-height: 1.1; }
.kinema-credit {
  font-family: var(--serif-old); font-style: italic; font-size: 14px;
  color: var(--ink-3); margin: 0 0 14px; letter-spacing: 0.3px;
}
.kinema-blurb {
  font-family: var(--serif-text); font-size: 15px; line-height: 1.6;
  color: var(--ink-2); margin: 0 0 14px;
}
.kinema-pair {
  font-family: var(--sans); font-size: 11px; letter-spacing: 1.5px;
  text-transform: uppercase; color: var(--accent); margin: 0;
}
@media (max-width: 700px) {
  .kinema-meta { padding: 20px; }
  .kinema-title { font-size: 24px; }
}
</style>
`;
  res.send(layout({ title: 'Kinema', body, user: req.user || null, surface: 'wanderings' }));
});

// ───── single film player ─────
router.get('/:id', (req, res) => {
  const f = filmById(req.params.id);
  if (!f) return res.status(404).send('Not found');
  const detailsUrl = `https://archive.org/details/${encodeURIComponent(f.archive_id)}`;

  // We render reader-style chrome and let client-side JS resolve the MP4
  // and inject a native <video> tag. The fallback is the archive.org iframe.
  const body = `
<div class="kinema-reader" id="kinema-reader" data-archive-id="${escapeHtml(f.archive_id)}">
  <header class="kinema-header">
    <a class="kinema-back" href="/mansion/wanderings/kinema">← Kinema</a>
    <span class="kinema-mini">${escapeHtml(f.title)} · ${f.year} · ${escapeHtml(f.director)}</span>
    <a class="kinema-archive" href="${escapeHtml(detailsUrl)}" target="_blank" rel="noopener">View on Archive.org ↗</a>
  </header>

  <div class="kinema-stage">
    <div class="kinema-frame" id="kinema-frame">
      <div class="kinema-loading">Threading the projector…</div>
    </div>
    <div class="kinema-cap">
      <span class="kinema-cap-tag">Public Domain · ${f.year} · ${escapeHtml(f.director)}${f.starring ? ' · ' + escapeHtml(f.starring) : ''}</span>
      <span class="kinema-cap-blurb">${escapeHtml(f.blurb)}</span>
    </div>
  </div>
</div>

<style>
body.surface-kinema { background: #0A0805; color: #E8DCC4; }
.mansion-header, .mansion-footer { display: none; }
.mansion-main { max-width: none; padding: 0; }

.kinema-reader { min-height: 100vh; display: flex; flex-direction: column; background: #0A0805; }
.kinema-header {
  display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
  padding: 14px 28px; border-bottom: 1px solid rgba(232,220,196,.1);
  background: #0A0805; color: rgba(232,220,196,.65);
  font-family: var(--sans); font-size: 13px;
}
.kinema-back { font-family: var(--serif-old); font-style: italic; font-size: 15px; color: rgba(232,220,196,.85); justify-self: start; }
.kinema-mini { color: rgba(232,220,196,.55); letter-spacing: 0.4px; justify-self: center; }
.kinema-archive {
  font-family: var(--sans); font-size: 11px; letter-spacing: 1.5px;
  text-transform: uppercase; padding: 8px 14px; color: rgba(232,220,196,.65);
  justify-self: end;
}
.kinema-archive:hover { color: rgba(232,220,196,1); }

.kinema-stage {
  flex: 1; display: flex; flex-direction: column; align-items: center;
  justify-content: center; background: #000; padding: 24px;
}
.kinema-frame {
  width: 100%; max-width: 1100px; aspect-ratio: 4 / 3;
  display: flex; flex-direction: column; background: #000;
  border: 1px solid rgba(232,220,196,.08);
  box-shadow: 0 30px 80px -20px rgba(0,0,0,.7);
  position: relative; overflow: hidden;
}
.kinema-frame video {
  flex: 1; width: 100%; height: 100%; background: #000; outline: none;
}
.kinema-frame iframe {
  flex: 1; width: 100%; height: 100%; border: 0; background: #000;
}
.kinema-loading {
  flex: 1; display: flex; align-items: center; justify-content: center;
  color: rgba(232,220,196,.5);
  font-family: var(--serif-old); font-style: italic; font-size: 15px;
  letter-spacing: 0.5px; background: #000;
}
.kinema-cap {
  width: 100%; max-width: 1100px;
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 22px; gap: 14px; background: #0F0C09;
  border-top: 1px solid rgba(232,220,196,.08);
  font-family: var(--serif-text); font-size: 13px; color: rgba(232,220,196,.7);
  font-style: italic; line-height: 1.6; margin-top: -1px;
}
.kinema-cap-tag {
  font-family: var(--sans); font-style: normal; font-size: 11px;
  letter-spacing: 1.5px; text-transform: uppercase;
  color: rgba(232,220,196,.5); flex-shrink: 0;
}
.kinema-cap-blurb { flex: 1; }
@media (max-width: 700px) {
  .kinema-header { grid-template-columns: 1fr; gap: 6px; }
  .kinema-mini { display: none; }
  .kinema-cap { flex-direction: column; align-items: flex-start; gap: 6px; }
}
</style>

<script>
(async function(){
  const archiveId = document.getElementById('kinema-reader').dataset.archiveId;
  const frame = document.getElementById('kinema-frame');

  async function resolveMp4() {
    try {
      const r = await fetch('https://archive.org/metadata/' + encodeURIComponent(archiveId));
      if (!r.ok) throw new Error('metadata ' + r.status);
      const meta = await r.json();
      const files = meta.files || [];
      const candidates = files.filter(f => {
        const fmt = String(f.format || '');
        const name = String(f.name || '');
        if (!name.endsWith('.mp4')) return false;
        return fmt === 'h.264' || fmt === 'h.264 IA' || fmt === 'MPEG4' || fmt === '512Kb MPEG4';
      });
      if (!candidates.length) return null;
      const rank = f => ((f.format||'').startsWith('h.264') ? 0 : 1);
      candidates.sort((a, b) => rank(a) - rank(b) || (Number(b.size||0) - Number(a.size||0)));
      const pick = candidates[0];
      return 'https://archive.org/download/' + encodeURIComponent(archiveId) + '/' + encodeURI(pick.name);
    } catch (e) { console.warn('mp4 resolve failed', e); return null; }
  }

  const mp4 = await resolveMp4();
  if (mp4) {
    frame.innerHTML = '<video controls controlsList="nodownload" preload="metadata" autoplay playsinline src="' + mp4.replace(/"/g, '&quot;') + '"></video>';
  } else {
    const embed = 'https://archive.org/embed/' + encodeURIComponent(archiveId) + '?autoplay=1&playsinline=1';
    frame.innerHTML = '<iframe src="' + embed + '" frameborder="0" webkitallowfullscreen="true" mozallowfullscreen="true" allowfullscreen allow="autoplay; fullscreen"></iframe>';
  }
})();
</script>
`;

  res.send(layout({ title: `${f.title} (${f.year}) — Kinema`, body, user: req.user || null, surface: 'kinema' }));
});

export default router;
