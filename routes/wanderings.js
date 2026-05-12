// routes/wanderings.js — The East Wing
import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { STOA_BOOKS, stoaById, stoaCatalogView, PRICING } from '../lib/catalog.js';
import { getTodaysPoem, getAllPoems, getPoemById } from '../lib/poems.js';
import { hasStoaAccess, userOwns, saveReadingProgress, getHolding } from '../lib/db.js';
import { isConfigured as stripeConfigured } from '../lib/stripe.js';
import folioRouter from './folio.js';
import oasisRouter from './oasis.js';
import kinemaRouter from './kinema.js';
import airsRouter from './airs.js';

const router = Router();

const LANG_NAMES = {
  greek: 'Greek',
  latin: 'Latin',
  'old-english': 'Old English',
  oldenglish: 'Old English',
  german: 'German',
  french: 'French',
  italian: 'Italian',
};

// ───── East Wing index ─────
router.get('/', (req, res) => {
  const user = req.user || null;
  const poem = getTodaysPoem();
  const body = `
<p class="kicker">The East Wing</p>
<h1 class="page-title">Wanderings</h1>
<p class="page-subtitle">A corridor of doors, none of them urgent.</p>

<div class="rooms-grid">
  <a class="room-card" href="/mansion/wanderings/poets-corner">
    <div class="room-tag">Today's poem</div>
    <h2 class="room-name">The Poet's Corner</h2>
    <p class="room-desc">${escapeHtml(poem.title)} · ${escapeHtml(poem.author)}</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/akousma">
    <div class="room-tag">The classics, line by line</div>
    <h2 class="room-name">The Akousma</h2>
    <p class="room-desc">Homer, Virgil, Sappho, Beowulf — original and English on facing columns.</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/oasis">
    <div class="room-tag">An hour of beauty</div>
    <h2 class="room-name">The Oasis</h2>
    <p class="room-desc">Curated by mood. One image at a time.</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/folio">
    <div class="room-tag">Plates &amp; engravings</div>
    <h2 class="room-name">The Folio</h2>
    <p class="room-desc">A scholarly gallery from major archives.</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/kinema">
    <div class="room-tag">Public domain films</div>
    <h2 class="room-name">Kinema</h2>
    <p class="room-desc">Five quiet silents, paired to the books.</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/airs">
    <div class="room-tag">Music for reading</div>
    <h2 class="room-name">Airs</h2>
    <p class="room-desc">Six soundscapes, each tuned to an author.</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/diversions">
    <div class="room-tag">A short break</div>
    <h2 class="room-name">Diversions</h2>
    <p class="room-desc">Klondike, chess, sudoku.</p>
  </a>
</div>
`;
  res.send(layout({ title: 'Wanderings', body, user, surface: 'wanderings' }));
});

// ────────── Poet's Corner ──────────
router.get('/poets-corner', (req, res) => {
  const user = req.user || null;
  const poem = getTodaysPoem();
  res.redirect(`/mansion/wanderings/poets-corner/today`);
});

router.get('/poets-corner/today', (req, res) => {
  const user = req.user || null;
  const poem = getTodaysPoem();
  const body = poemPage(poem);
  res.send(layout({ title: `${poem.title} — The Poet's Corner`, body, user, surface: 'wanderings' }));
});

router.get('/poets-corner/archive', (req, res) => {
  const user = req.user || null;
  const all = getAllPoems();
  const rows = all.map(p => `
<li class="work-row">
  <span class="work-title"><a href="/mansion/wanderings/poets-corner/${escapeHtml(p.id)}">${escapeHtml(p.title)}</a></span>
  <span class="work-meta">${escapeHtml(p.author)}</span>
  <span class="work-price">${escapeHtml(p.author_dates || '')}</span>
</li>`).join('');
  const body = `
<p class="kicker"><a href="/mansion/wanderings/poets-corner/today" style="color:var(--ink-3)">← Today</a></p>
<h1 class="page-title">The Poet's Corner</h1>
<p class="page-subtitle">An archive of the room's mornings.</p>
<ul class="work-list">${rows}</ul>
`;
  res.send(layout({ title: 'The Poet\'s Corner — Archive', body, user, surface: 'wanderings' }));
});

router.get('/poets-corner/:id', (req, res) => {
  const poem = getPoemById(req.params.id);
  if (!poem) return res.status(404).send('Not found');
  const user = req.user || null;
  res.send(layout({ title: `${poem.title} — The Poet's Corner`, body: poemPage(poem), user, surface: 'wanderings' }));
});

function poemPage(poem) {
  return `
<p class="kicker"><a href="/mansion/wanderings/poets-corner/archive" style="color:var(--ink-3)">The Poet's Corner</a></p>
<article class="stoa-reader" style="max-width: 720px;">
  <h1>${escapeHtml(poem.title)}</h1>
  <p class="by">${escapeHtml(poem.author)} · ${escapeHtml(poem.author_dates || '')}</p>
  <div style="font-family: var(--serif-text); font-size: 18px; line-height: 1.85; white-space: pre-line; color: var(--ink); margin-bottom: 36px;">
${escapeHtml(poem.english_text || '')}
  </div>
  <p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-3); font-size: 14px;">
    ${escapeHtml(poem.pd_status_note || 'Public domain.')}
  </p>
</article>
`;
}

// ────────── The Akousma (formerly The Stoa) ──────────
// Per Jae 2026-05-12: rebranded from "The Stoa" to "The Akousma". The URL
// moved from /wanderings/stoa to /wanderings/akousma; the old paths 301-
// redirect (see bottom of this file). Backend identifiers (DB tables,
// catalog functions, lib filenames) stay as 'stoa' — user-visible only.
// Pricing went from per-work $9.99 + Pass to subscription-only at $11.99/mo.
router.get(['/akousma', '/stoa'], (req, res) => {
  // /stoa hits this same handler so links from older pages still work;
  // the dedicated 301 redirect at the bottom of the file catches the URL
  // path itself for canonical SEO. For internal links we use /akousma.
  if (req.path === '/stoa') return res.redirect(301, '/mansion/wanderings/akousma');
  const user = req.user || null;
  const works = stoaCatalogView();

  // group by language
  const byLang = {};
  for (const w of works) {
    const k = (w.language || 'unknown').toLowerCase();
    (byLang[k] ||= []).push(w);
  }

  const langOrder = ['greek', 'latin', 'old-english', 'oldenglish', 'german', 'french', 'italian'];
  const sections = langOrder
    .filter(k => byLang[k])
    .map(k => {
      const rows = byLang[k].map(w => {
        const inTranslation = w.status === 'in_translation';
        const cls = `work-row${w.is_gateway ? ' gateway' : ''}${inTranslation ? ' in-translation' : ''}`;
        const titleHtml = inTranslation
          ? `<span class="work-title in-translation-title">${escapeHtml(w.title)}</span>`
          : `<span class="work-title"><a href="/mansion/wanderings/akousma/${escapeHtml(w.id)}">${escapeHtml(w.title)}</a></span>`;
        const metaHtml = inTranslation
          ? `<span class="work-meta">${escapeHtml(w.author)} · ${escapeHtml(w.date_composed || '')}</span>`
          : `<span class="work-meta">${escapeHtml(w.author)} · ${escapeHtml(w.date_composed || '')} · ${w.line_count} lines</span>`;
        const priceHtml = inTranslation
          ? `<span class="work-price coming-soon">Coming soon</span>`
          : (w.is_gateway ? `<span class="work-price">Free — the gateway</span>` : `<span class="work-price">Subscriber</span>`);
        return `<li class="${cls}">${titleHtml}${metaHtml}${priceHtml}</li>`;
      }).join('');
      return `
<section class="lang-section">
  <h2>${escapeHtml(LANG_NAMES[k] || k)}</h2>
  <p class="lang-note">Original on the left. English, line by line, on the right.</p>
  <ul class="work-list">${rows}</ul>
</section>`;
    }).join('');

  const stripeReady = stripeConfigured();
  const subscribeBtn = stripeReady
    ? `<form method="POST" action="/mansion/checkout/stoa-pass" style="display:inline"><button class="btn btn-primary" type="submit">Subscribe to The Akousma — $11.99/month</button></form>`
    : `<button class="btn btn-primary" type="button" disabled style="opacity:0.55; cursor:not-allowed;">Subscribe — coming soon</button>`;
  const subBlock = (user && hasStoaAccess(user, { id: '__any__' }))
    ? `<p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-3); margin-top: 10px;">Your subscription is active. Every work below is open to you.</p>`
    : `<div style="margin: 18px 0;">${subscribeBtn}</div>`;

  const body = `
<p class="kicker">The East Wing</p>
<h1 class="page-title">The Akousma</h1>
<p class="page-subtitle">Where the classics live in their own languages.</p>

<style>
  .work-row.in-translation .in-translation-title { color: var(--ink-3); font-style: italic; }
  .work-row.in-translation .work-meta { color: var(--ink-3); opacity: 0.85; }
  .work-price.coming-soon { color: var(--gold); font-style: italic; font-size: 12px; letter-spacing: 0.4px; }
</style>

<div class="stoa-intro">
  <p>The Akousma — from <em>ἀκούσματα</em>, the things heard, the Pythagorean lessons passed by ear — is the room for slow, line-by-line reading: Greek, Latin, Old English, German, French, Italian, with English in the next column and a word-by-word gloss beneath.</p>
  <p><em>The Odyssey, Book 1</em> is open to everyone. Every other work opens with an Akousma subscription, <b>$11.99 a month</b>. One subscription unlocks every work, present and future, here and at <a href="https://newcharterventures.com/paideia/akousma">Kalopaideia</a>.</p>
  ${subBlock}
</div>

${sections}
`;
  res.send(layout({ title: 'The Akousma', body, user, surface: 'wanderings' }));
});

router.get(['/akousma/:id', '/stoa/:id'], (req, res) => {
  // Old /stoa/:id URL paths 301-redirect to /akousma/:id (per Jae 2026-05-12).
  if (req.path.startsWith('/stoa/')) {
    return res.redirect(301, '/mansion/wanderings/akousma/' + encodeURIComponent(req.params.id));
  }
  const w = stoaById(req.params.id);
  if (!w) return res.status(404).send('Not found');
  const user = req.user || null;

  // 'Coming soon' work — no lines yet, not purchasable.
  if (w.status === 'in_translation') {
    const langName = LANG_NAMES[(w.language||'').toLowerCase()] || w.language;
    return res.send(layout({
      title: w.title,
      body: `
<p class="kicker"><a href="/mansion/wanderings/akousma" style="color:var(--ink-3)">← The Akousma</a></p>
<article class="stoa-reader" style="text-align: center; padding-top: 32px;">
  <p class="kicker" style="color: var(--gold)">Coming soon</p>
  <h1>${escapeHtml(w.title)}</h1>
  <p class="by">${escapeHtml(w.author)} · ${escapeHtml(w.date || '')} · ${escapeHtml(langName)}</p>
  <p style="font-family: var(--serif-text); font-size: 17px; line-height: 1.7; color: var(--ink-2); max-width: var(--maxw-text); margin: 32px auto;">
    ${escapeHtml(w.reading_notes || 'Translation in progress.')}
  </p>
  <p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-3); margin-top: 28px;">
    Translator: ${escapeHtml(w.translator || 'public domain')}, ${escapeHtml(w.translator_date || '')}
  </p>
  <a class="btn btn-quiet" href="/mansion/wanderings/akousma" style="margin-top: 24px;">Back to The Akousma</a>
</article>`,
      user, surface: 'wanderings'
    }));
  }

  const access = hasStoaAccess(user, w);

  const lines = w.lines || [];

  // Paideia-style session pagination: 10 lines per page (verbatim from
  // paideia/public/reader.js's SESSION_SIZE constant).
  // Free preview: a single session of the first 5 lines (no pagination).
  // Owner / paid: ?session=N (1-indexed) navigates through 10-line pages.
  const SESSION_SIZE = 10;
  const PREVIEW_SIZE = 5;
  let sessionN, sessionStart, sessionEnd, totalSessions, visibleLines;
  if (access) {
    totalSessions = Math.max(1, Math.ceil(lines.length / SESSION_SIZE));
    sessionN = parseInt(req.query.session, 10) || 1;
    if (sessionN < 1) sessionN = 1;
    if (sessionN > totalSessions) sessionN = totalSessions;
    sessionStart = (sessionN - 1) * SESSION_SIZE;
    sessionEnd = Math.min(sessionStart + SESSION_SIZE, lines.length);
    visibleLines = lines.slice(sessionStart, sessionEnd);
  } else {
    sessionN = 1; totalSessions = 1;
    sessionStart = 0; sessionEnd = Math.min(PREVIEW_SIZE, lines.length);
    visibleLines = lines.slice(0, PREVIEW_SIZE);
  }

  // Resume: if owner has read this work before, link to the right session.
  let resumeLineN = null;
  let resumeSessionN = null;
  if (user && access) {
    const h = getHolding(user.id, 'stoa_book', w.id);
    if (h && h.last_cfi && /^stoa:\d+/.test(h.last_cfi)) {
      const m = h.last_cfi.match(/^stoa:(\d+)/);
      if (m) {
        resumeLineN = parseInt(m[1], 10);
        const idx = lines.findIndex(L => L.n === resumeLineN);
        if (idx >= 0) resumeSessionN = Math.floor(idx / SESSION_SIZE) + 1;
      }
    }
  }

  // Match Kalopaideia's session-view layout EXACTLY (per Jae 2026-05-08).
  // 3-column grid: line-num | original-and-english | round audio button.
  // Notes are a <details> below; same class names Paideia uses.
  const lineHtml = visibleLines.map(ln => `
<div class="session-line" data-n="${ln.n}" id="line-${ln.n}" data-line="${ln.n}">
  <div class="session-line-num">${ln.n}</div>
  <div class="session-original" data-original="${escapeHtml(ln.original)}" data-english="${escapeHtml(ln.english)}">${wordifyOriginal(ln.original, (w.language||'').toLowerCase())}</div>
  ${ln.english ? `<div class="session-english">${escapeHtml(ln.english)}</div>` : ''}
  <button class="session-audio-btn" data-line="${ln.n}" aria-label="Play line ${ln.n}">▶</button>
  ${ln.gloss ? `<details class="session-gloss"><summary>Notes</summary><div class="gloss-body">${formatGloss(ln.gloss)}</div></details>` : ''}
</div>`).join('');

  const stripeReady = stripeConfigured();
  const paywallSubscribeBtn = stripeReady
    ? `<form method="POST" action="/mansion/checkout/stoa-pass" style="display:inline">
         <button class="btn btn-primary" type="submit">Subscribe to The Akousma — $11.99/month</button>
       </form>`
    : `<button class="btn btn-primary" type="button" disabled style="opacity:0.55; cursor:not-allowed;">Subscribe — coming soon</button>`;
  const paywallHtml = !access && lines.length > PREVIEW_SIZE ? `
<div class="paywall-fade"></div>
<div class="paywall-card">
  <h3>Continue reading</h3>
  <p>${lines.length - PREVIEW_SIZE} more lines open with an Akousma subscription. $11.99 a month, every classical work present and future, here and at <a href="https://newcharterventures.com/paideia/akousma">Kalopaideia</a>.</p>
  <div class="actions" style="justify-content:center;">
    ${paywallSubscribeBtn}
  </div>
</div>` : '';

  // Session header + nav (Paideia's pattern). Owners only — non-owners get
  // the 5-line preview as a single block with no nav.
  const sessionHeader = access && lines.length > 0 ? `
<div class="session-header">Lines ${visibleLines[0]?.n || sessionStart + 1}–${visibleLines[visibleLines.length-1]?.n || sessionEnd} of ${lines[0]?.n || 1}–${lines[lines.length-1]?.n || lines.length}</div>` : '';
  const sessionNavTop = access && totalSessions > 1 ? sessionNavHtml(w.id, sessionN, totalSessions, 'top') : '';
  const sessionNavBot = access && totalSessions > 1 ? sessionNavHtml(w.id, sessionN, totalSessions, 'bottom') : '';

  // Resume banner: only when the saved line lives on a DIFFERENT session.
  const resumeHtml = (resumeSessionN && resumeSessionN !== sessionN) ? `
<div class="stoa-resume">
  <span>You left off at line ${resumeLineN}.</span>
  <a href="/mansion/wanderings/akousma/${escapeHtml(w.id)}?session=${resumeSessionN}#line-${resumeLineN}" class="stoa-resume-link">Resume →</a>
</div>` : '';

  const progressJs = (user && access) ? `
<script>
(function(){
  // Track which line the reader has scrolled past most recently.
  // Save on idle (debounced) so we don't hammer the API.
  const lines = document.querySelectorAll('.stoa-line[data-line]');
  if (!lines.length) return;
  let lastLine = ${resumeLineN ? resumeLineN : 1};
  let timer = null;

  function visibleLineNow() {
    const mid = window.scrollY + window.innerHeight * 0.4;
    let best = lastLine;
    for (const el of lines) {
      const top = el.offsetTop;
      if (top <= mid) best = parseInt(el.dataset.line, 10);
      else break;
    }
    return best;
  }

  function save() {
    const n = visibleLineNow();
    if (n === lastLine) return;
    lastLine = n;
    fetch('/mansion/api/stoa/progress/${escapeHtml(w.id)}', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ line: n, total: ${lines.length} }),
    }).catch(() => {});
  }

  window.addEventListener('scroll', () => {
    clearTimeout(timer);
    timer = setTimeout(save, 600);
  }, { passive: true });
  window.addEventListener('beforeunload', save);

  // Anchor IDs for the resume link
  lines.forEach(el => { el.id = 'line-' + el.dataset.line; });
})();
</script>` : '';



  // Scholarly notes panel — metadata + intro + source + how-to.
  const notesPanel = `
<aside class="stoa-notes">
  <div class="stoa-notes-row">
    ${w.meter ? `<div class="stoa-notes-cell"><span class="stoa-notes-label">Meter</span><span class="stoa-notes-val">${escapeHtml(w.meter)}</span></div>` : ''}
    ${w.translator ? `<div class="stoa-notes-cell"><span class="stoa-notes-label">Translation</span><span class="stoa-notes-val">${escapeHtml(w.translator)}, ${escapeHtml(w.translator_date || '')}</span></div>` : ''}
    <div class="stoa-notes-cell"><span class="stoa-notes-label">License</span><span class="stoa-notes-val">Public domain</span></div>
  </div>
  ${w.reading_notes ? `<div class="stoa-notes-body"><span class="stoa-notes-label">Editor's note</span><p>${escapeHtml(w.reading_notes)}</p></div>` : ''}
  ${w.source_notes ? `<div class="stoa-notes-body"><span class="stoa-notes-label">Source</span><p>${escapeHtml(w.source_notes)}</p></div>` : ''}
  <div class="stoa-notes-howto">
    <span class="stoa-notes-label">How to use this reader</span>
    <p>Click the round <b>▶</b> button on any line to hear it read in ${escapeHtml(LANG_NAMES[(w.language||'').toLowerCase()] || w.language)}. Tap any word in the original to hear the word alone. Click <b>Notes</b> for the line-by-line scholarly gloss — morphology, syntax, lexical choices.</p>
  </div>
</aside>`;

  const body = `
<p class="kicker"><a href="/mansion/wanderings/akousma" style="color:var(--ink-3)">← The Akousma</a></p>
<article class="stoa-reader stoa-paideia-skin">
  <h1>${escapeHtml(w.title)}</h1>
  <div class="reader-meta">${escapeHtml(w.author)} · ${escapeHtml(w.date || w.date_composed || '')} · ${escapeHtml(LANG_NAMES[(w.language||'').toLowerCase()] || w.language)}</div>
  <div class="reader-trans">Translation: ${escapeHtml(w.translator || 'public domain')}, ${escapeHtml(w.translator_date || '')}</div>
  <p class="sister-line">Also at <a href="https://newcharterventures.com/paideia/akousma/${escapeHtml(w.id)}">Kalopaideia</a> — same work, same subscription.</p>

  ${notesPanel}
  ${resumeHtml}
  ${sessionHeader}
  ${sessionNavTop}
  ${lineHtml}
  ${sessionNavBot}
  ${paywallHtml}
</article>
${audioJs(w)}
${progressJs}
`;

  // Per-page: load the Paideia-styled reader CSS so the moat looks right.
  const extraHead = '<link rel="stylesheet" href="/mansion/css/stoa-reader.css">';
  res.send(layout({ title: w.title, body, user, surface: 'wanderings', extraHead }));
});

// Session navigation buttons: same labels as Paideia ('← Previous session' / 'Continue →').
function sessionNavHtml(workId, sessionN, totalSessions, position) {
  const hasPrev = sessionN > 1;
  const hasNext = sessionN < totalSessions;
  const prevHref = hasPrev ? `/mansion/wanderings/akousma/${encodeURIComponent(workId)}?session=${sessionN - 1}` : null;
  const nextHref = hasNext ? `/mansion/wanderings/akousma/${encodeURIComponent(workId)}?session=${sessionN + 1}` : null;
  const prevBtn = hasPrev
    ? `<a class="reader-nav-btn" href="${prevHref}">← Previous session</a>`
    : `<button class="reader-nav-btn" disabled>← Previous session</button>`;
  const nextBtn = hasNext
    ? `<a class="reader-nav-btn primary" href="${nextHref}">Continue →</a>`
    : `<button class="reader-nav-btn" disabled>End</button>`;
  return `<div class="reader-controls reader-controls-${position}">
  <span class="session-of">Session ${sessionN} of ${totalSessions}</span>
  ${prevBtn}
  ${nextBtn}
</div>`;
}

function formatGloss(s) {
  // Bold **markdown** and italicize *markdown*
  return escapeHtml(s)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|\W)\*([^*]+)\*(\W|$)/g, '$1<i>$2</i>$3');
}

// Wrap each whitespace-separated word in the original line in a <span data-word>
// so we can attach click-to-pronounce. Strips outer punctuation per click.
function wordifyOriginal(line, lang) {
  // Same wordifying pattern Paideia uses: every token becomes <span class="word">.
  return escapeHtml(String(line || '')).split(/(\s+)/).map(tok => {
    if (/^\s+$/.test(tok)) return tok;
    return `<span class="word" data-word="${tok.replace(/["&<>]/g, '')}" data-lang="${escapeHtml(lang)}">${tok}</span>`;
  }).join('');
}

// Client-side audio script: line-listen + word-click pronunciation.
function audioJs(w) {
  const id = (w.id || '').replace(/[^a-z0-9-]/g, '');
  const lang = (w.language || '').toLowerCase().replace(/[^a-z]/g, '');
  return `
<script>
(function(){
  const TEXT_ID = ${JSON.stringify(id)};
  const LANG = ${JSON.stringify(lang)};
  let current = null;
  let currentBtn = null;

  function stopCurrent(){
    if (current) { try { current.pause(); } catch {} current = null; }
    if (currentBtn) { currentBtn.classList.remove('playing'); currentBtn.textContent = '▶'; currentBtn = null; }
  }

  // Line audio (matches Paideia's session-audio-btn behavior)
  document.querySelectorAll('.session-audio-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const line = btn.dataset.line;
      if (currentBtn === btn) { stopCurrent(); return; }
      stopCurrent();
      const a = new Audio('/mansion/wanderings/stoa-audio/' + encodeURIComponent(TEXT_ID) + '/' + encodeURIComponent(line) + '.mp3');
      a.addEventListener('ended', stopCurrent);
      a.addEventListener('error', () => {
        btn.classList.remove('playing');
        btn.textContent = '—';
        setTimeout(() => { btn.textContent = '▶'; }, 1500);
        current = null; currentBtn = null;
      });
      a.play().catch(() => {});
      btn.classList.add('playing');
      btn.textContent = '■';
      current = a; currentBtn = btn;
    });
  });

  // Word audio (Paideia uses class 'word')
  document.querySelectorAll('.session-original .word').forEach(span => {
    span.addEventListener('click', (e) => {
      e.stopPropagation();
      const raw = span.dataset.word || '';
      const word = raw.replace(/^[\\p{P}\\s]+|[\\p{P}\\s]+$/gu, '');
      if (!word) return;
      stopCurrent();
      const a = new Audio('/mansion/api/stoa-word-audio/' + encodeURIComponent(LANG) + '/' + encodeURIComponent(word) + '.mp3');
      a.addEventListener('ended', () => { span.classList.remove('word-playing'); current = null; });
      a.addEventListener('error', () => { span.classList.remove('word-playing'); current = null; });
      a.play().catch(() => {});
      span.classList.add('word-playing');
      current = a;
    });
  });
})();
</script>`;
}

// ────────── The Folio ──────────
router.use('/folio', folioRouter);

// ────────── The Oasis ──────────
router.use('/oasis', oasisRouter);

// ────────── Kinema ──────────
router.use('/kinema', kinemaRouter);

// ────────── Airs ──────────
router.use('/airs', airsRouter);

// ────────── Diversions ──────────
const GAMES = [
  { id: 'klondike', name: 'Klondike Solitaire', desc: 'A patient, well-trodden path. The classic 52-card patience.', glyph: '♠', cloth: '#1d3a4f', ink: '#e8d4a8', url: '/mansion/games/klondike.html' },
  // Add chess / sudoku / go later
];

router.get('/diversions', (req, res) => {
  const user = req.user || null;
  const tiles = GAMES.map(g => `
<a class="div-card" href="${escapeHtml(g.url)}">
  <div class="div-cover" style="background:${escapeHtml(g.cloth)}; color:${escapeHtml(g.ink)};">
    <div class="div-glyph">${escapeHtml(g.glyph)}</div>
    <div class="div-name">${escapeHtml(g.name)}</div>
  </div>
  <div class="div-desc">${escapeHtml(g.desc)}</div>
</a>`).join('');
  const body = `
<p class="kicker"><a href="/mansion/wanderings" style="color:var(--ink-3)">← Wanderings</a></p>
<h1 class="page-title">Diversions</h1>
<p class="page-subtitle">A short game between chapters. Five minutes, then back to the book.</p>

<div class="div-grid">${tiles}</div>

<style>
.div-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 28px; margin-top: 24px; }
.div-card { display: block; }
.div-cover {
  aspect-ratio: 5 / 3; padding: 28px 24px;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  text-align: center;
  box-shadow: 0 1px 2px rgba(0,0,0,0.08), 0 8px 18px -10px rgba(0,0,0,0.18);
  transition: transform 0.2s, box-shadow 0.2s;
  position: relative;
}
.div-card:hover .div-cover { transform: translateY(-2px); box-shadow: 0 1px 2px rgba(0,0,0,0.08), 0 14px 28px -10px rgba(0,0,0,0.28); }
.div-cover::before, .div-cover::after { content: ''; position: absolute; left: 14px; right: 14px; height: 1px; background: currentColor; opacity: 0.35; }
.div-cover::before { top: 14px; } .div-cover::after { bottom: 14px; }
.div-glyph { font-family: var(--serif-display); font-size: 60px; line-height: 1; margin-bottom: 14px; }
.div-name { font-family: var(--serif-display); font-weight: 400; font-size: 18px; letter-spacing: 0.5px; }
.div-desc { margin-top: 14px; font-family: var(--serif-old); font-style: italic; color: var(--ink-2); font-size: 15px; line-height: 1.5; }
</style>
`;
  res.send(layout({ title: 'Diversions', body, user, surface: 'wanderings' }));
});

// ────────── stubs for the other rooms (full builds in Day 2-4) ──────────
// All East-Wing rooms are now built. No stubs.

export default router;
