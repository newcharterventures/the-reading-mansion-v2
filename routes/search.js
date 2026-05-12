// routes/search.js — one search box across the Mansion.
//
// Indexes: Lodestar books, Stoa works, Folio plates, Oasis artworks,
//          Poet's Corner poems, Kinema films, Airs scapes, and (for
//          the signed-in user only) their Personal Library files.
//
// Plain substring matching, case-insensitive, ranked by where the match
// lands (title > author > blurb). No external dep, no Lucene, no Algolia.
// Good enough for a few hundred items; we'll switch to FTS5 when the
// catalog grows past a few thousand.

import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import db from '../lib/db.js';
import { LODESTAR_BOOKS, STOA_BOOKS } from '../lib/catalog.js';
import { loadFolio } from '../lib/folio.js';
import { loadOasis } from '../lib/oasis.js';
import { listFilms } from '../lib/kinema.js';
import { listAirs } from '../lib/airs.js';
import { getAllPoems } from '../lib/poems.js';

const router = Router();

const LANG_NAMES = { greek: 'Greek', latin: 'Latin', 'old-english': 'Old English', oldenglish: 'Old English', german: 'German', french: 'French', italian: 'Italian' };

function fold(s) {
  // Normalize unicode and strip diacritics so 'Bronte' matches 'Brontë'.
  return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function matches(haystack, needle) {
  if (!haystack || !needle) return 0;
  const h = fold(haystack);
  const n = fold(needle);
  if (!h || !n) return 0;
  if (h === n) return 100;
  if (h.startsWith(n)) return 80;
  if (h.includes(' ' + n)) return 60;
  if (h.includes(n)) return 40;
  return 0;
}

function searchLodestar(q) {
  const out = [];
  for (const b of LODESTAR_BOOKS) {
    let s = 0;
    s = Math.max(s, matches(b.title, q) * 1.0);
    s = Math.max(s, matches(b.author, q) * 0.9);
    s = Math.max(s, matches(b.blurb, q) * 0.4);
    s = Math.max(s, matches((b.tags || []).join(' '), q) * 0.5);
    if (s > 0) out.push({
      kind: 'lodestar', score: s,
      title: b.title, author: b.author, year: b.year,
      url: `/mansion/lodestar/${encodeURIComponent(b.id)}`,
      cover: b.cover,
      blurb: b.blurb,
    });
  }
  return out;
}

function searchStoa(q) {
  const out = [];
  for (const w of STOA_BOOKS) {
    let s = 0;
    s = Math.max(s, matches(w.title, q) * 1.0);
    s = Math.max(s, matches(w.author, q) * 0.9);
    s = Math.max(s, matches(w.language, q) * 0.5);
    s = Math.max(s, matches(LANG_NAMES[w.language] || '', q) * 0.5);
    if (s > 0) out.push({
      kind: 'stoa', score: s,
      title: w.title, author: w.author,
      year: w.date,
      lang: LANG_NAMES[w.language] || w.language,
      status: w.status,
      url: w.status === 'in_translation' ? `/mansion/wanderings/akousma/${encodeURIComponent(w.id)}` : `/mansion/wanderings/akousma/${encodeURIComponent(w.id)}`,
      blurb: w.is_gateway ? 'Free gateway · Odyssey Book 1' : (w.status === 'in_translation' ? 'Coming soon · translation in progress' : `Line by line · ${(w.lines || []).length} lines`),
    });
  }
  return out;
}

function searchFolio(q) {
  const data = loadFolio();
  const out = [];
  for (let i = 0; i < data.artworks.length; i++) {
    const a = data.artworks[i];
    let s = 0;
    s = Math.max(s, matches(a.title, q) * 1.0);
    s = Math.max(s, matches(a.artist, q) * 0.9);
    s = Math.max(s, matches((a.tags || []).join(' '), q) * 0.4);
    if (s > 0) out.push({
      kind: 'folio', score: s,
      title: a.title, author: a.artist,
      year: a.year_display || a.year,
      url: `/mansion/wanderings/folio/at/${i}`,
      blurb: `${a.medium} · ${a.department || a.culture || ''}`.trim().replace(/^\s*·\s*|\s*·\s*$/g, ''),
    });
  }
  return out;
}

function searchOasis(q) {
  const data = loadOasis();
  const out = [];
  // Build per-mood index so the URL we link to is deterministic.
  const indexInMood = new Map();
  for (const a of data.artworks) {
    const list = indexInMood.get(a.mood) || [];
    indexInMood.set(a.mood, list);
    list.push(a);
  }
  for (const [mood, items] of indexInMood) {
    items.forEach((a, i) => {
      let s = 0;
      s = Math.max(s, matches(a.title, q) * 1.0);
      s = Math.max(s, matches(a.artist, q) * 0.9);
      s = Math.max(s, matches(mood, q) * 0.6);
      if (s > 0) out.push({
        kind: 'oasis', score: s,
        title: a.title, author: a.artist,
        year: a.year_display || a.year,
        url: `/mansion/wanderings/oasis/${encodeURIComponent(mood)}/${i}`,
        blurb: `${mood} · ${a.medium}`,
      });
    });
  }
  return out;
}

function searchPoems(q) {
  const out = [];
  for (const p of getAllPoems()) {
    let s = 0;
    s = Math.max(s, matches(p.title, q) * 1.0);
    s = Math.max(s, matches(p.author, q) * 0.9);
    s = Math.max(s, matches(p.english_text || '', q) * 0.3);
    if (s > 0) out.push({
      kind: 'poem', score: s,
      title: p.title, author: p.author,
      year: p.author_dates,
      url: `/mansion/wanderings/poets-corner/${encodeURIComponent(p.id)}`,
      blurb: 'Poem · Public domain',
    });
  }
  return out;
}

function searchFilms(q) {
  const out = [];
  for (const f of listFilms()) {
    let s = 0;
    s = Math.max(s, matches(f.title, q) * 1.0);
    s = Math.max(s, matches(f.director, q) * 0.9);
    s = Math.max(s, matches(f.starring || '', q) * 0.7);
    if (s > 0) out.push({
      kind: 'kinema', score: s,
      title: f.title, author: f.director,
      year: f.year,
      url: `/mansion/wanderings/kinema/${encodeURIComponent(f.id)}`,
      blurb: `Film · ${f.duration_min < 1 ? '30 sec' : f.duration_min + ' min'}`,
    });
  }
  return out;
}

function searchAirs(q) {
  const out = [];
  for (const a of listAirs()) {
    let s = 0;
    s = Math.max(s, matches(a.name, q) * 1.0);
    s = Math.max(s, matches(a.composer, q) * 0.9);
    s = Math.max(s, matches(a.work, q) * 0.8);
    s = Math.max(s, matches(a.pairing, q) * 0.5);
    if (s > 0) out.push({
      kind: 'airs', score: s,
      title: a.name, author: a.composer,
      year: a.work,
      url: `/mansion/wanderings/airs/${encodeURIComponent(a.id)}`,
      blurb: `Air · ${a.pairing}`,
    });
  }
  return out;
}

function searchPersonal(q, userId) {
  if (!userId) return [];
  const rows = db.prepare(
    `SELECT id, title, author, format FROM personal_files WHERE user_id = ?`
  ).all(userId);
  const out = [];
  for (const r of rows) {
    let s = 0;
    s = Math.max(s, matches(r.title, q) * 1.0);
    s = Math.max(s, matches(r.author || '', q) * 0.9);
    if (s > 0) out.push({
      kind: 'personal', score: s,
      title: r.title, author: r.author,
      year: null,
      url: `/mansion/personal/${encodeURIComponent(r.id)}/read`,
      blurb: `Personal · ${r.format.toUpperCase()}`,
    });
  }
  return out;
}

router.get('/search', (req, res) => {
  const q = String(req.query.q || '').trim();
  const user = req.user || null;

  if (!q) {
    const body = `
<p class="kicker">Search</p>
<h1 class="page-title">Find</h1>
<p class="page-subtitle">Across the Mansion: books, plates, paintings, poems, films, music.</p>
<form method="GET" action="/mansion/search" class="search-form" style="max-width: 540px;">
  <input type="search" name="q" autofocus placeholder="A title, an author, a mood…"
    style="width:100%; padding:14px 18px; font-family:var(--serif-old); font-style: italic; font-size:18px; border: var(--hairline); background: var(--paper-warm);">
</form>
<p style="margin-top: 32px; font-family: var(--serif-old); font-style: italic; color: var(--ink-3); max-width: var(--maxw-text);">
  Try <a href="/mansion/search?q=Bronte" style="color: var(--accent)">Brontë</a>,
  <a href="/mansion/search?q=Hokusai" style="color: var(--accent)">Hokusai</a>,
  <a href="/mansion/search?q=twilight" style="color: var(--accent)">twilight</a>,
  or <a href="/mansion/search?q=Iliad" style="color: var(--accent)">Iliad</a>.
</p>
`;
    return res.send(layout({ title: 'Search', body, user, surface: 'search' }));
  }

  const all = [
    ...searchLodestar(q),
    ...searchStoa(q),
    ...searchFolio(q),
    ...searchOasis(q),
    ...searchPoems(q),
    ...searchFilms(q),
    ...searchAirs(q),
    ...searchPersonal(q, user?.id),
  ];
  all.sort((a, b) => b.score - a.score);

  const KIND_LABELS = {
    lodestar: 'Lodestar', stoa: 'The Akousma', folio: 'The Folio',
    oasis: 'The Oasis', poem: "The Poet's Corner", kinema: 'Kinema',
    airs: 'Airs', personal: 'Personal Library',
  };

  // Group by kind, but keep the global ranking inside each section.
  const byKind = {};
  for (const r of all) (byKind[r.kind] ||= []).push(r);

  const order = ['lodestar', 'stoa', 'poem', 'oasis', 'folio', 'kinema', 'airs', 'personal'];
  const sections = order.filter(k => byKind[k]).map(k => {
    const rows = byKind[k].slice(0, 12).map(r => `
<li class="search-result">
  <a href="${escapeHtml(r.url)}">
    <div class="sr-title">${escapeHtml(r.title)}</div>
    <div class="sr-meta">${[r.author, r.year].filter(Boolean).map(escapeHtml).join(' · ')}</div>
    ${r.blurb ? `<div class="sr-blurb">${escapeHtml(r.blurb)}</div>` : ''}
  </a>
</li>`).join('');
    return `
<section class="search-section">
  <h3 class="section-title">${escapeHtml(KIND_LABELS[k])} <span class="search-count">${byKind[k].length}</span></h3>
  <ul class="search-results">${rows}</ul>
</section>`;
  }).join('');

  const body = `
<p class="kicker">Search</p>
<h1 class="page-title" style="font-size: 40px;">${escapeHtml(q)}</h1>
<p class="page-subtitle">${all.length === 0 ? 'No matches.' : `${all.length} result${all.length === 1 ? '' : 's'}.`}</p>

<form method="GET" action="/mansion/search" class="search-form" style="max-width: 540px; margin-bottom: 36px;">
  <input type="search" name="q" value="${escapeHtml(q)}" placeholder="A title, an author, a mood…"
    style="width:100%; padding:11px 14px; font-family:var(--serif-old); font-style: italic; font-size:16px; border: var(--hairline); background: var(--paper-warm);">
</form>

${sections}
${all.length === 0 ? '<p class="empty">Nothing matched. Try a different word.</p>' : ''}

<style>
.search-section { margin-bottom: 40px; }
.search-section .section-title { display: flex; justify-content: space-between; align-items: baseline; }
.search-count { font-family: var(--sans); font-size: 11px; color: var(--ink-3); }
.search-results { list-style: none; padding: 0; margin: 0; border-top: var(--hairline); }
.search-result { border-bottom: var(--hairline); }
.search-result a { display: block; padding: 14px 0; }
.search-result a:hover .sr-title { color: var(--accent); }
.sr-title { font-family: var(--serif-display); font-size: 19px; line-height: 1.25; color: var(--ink); }
.sr-meta { font-family: var(--serif-old); font-style: italic; color: var(--ink-2); font-size: 14px; margin-top: 2px; }
.sr-blurb { font-family: var(--sans); font-size: 11px; letter-spacing: 0.4px; color: var(--ink-3); margin-top: 4px; text-transform: uppercase; }
</style>
`;
  res.send(layout({ title: `${q} — Search`, body, user, surface: 'search' }));
});

export default router;
