// routes/page.js — The Page: the Lodestar reader.
//
// /mansion/page/lodestar/:id            → table of contents + chapter 1
// /mansion/page/lodestar/:id/:chapter   → a single chapter (1-indexed for users)
// ?sample=1 ............................→ first chapter only, even for non-owners
//
// Owners see the whole book. Non-owners see only the first chapter (sample).

import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { lodestarById } from '../lib/catalog.js';
import { loadBookContent, getChapter } from '../lib/books.js';
import { userOwns, saveReadingProgress, getHolding } from '../lib/db.js';

const router = Router();

// TOC must be defined BEFORE the chapter wildcard so 'toc' isn't captured as :chapter
router.get('/page/lodestar/:id/toc', (req, res) => {
  const b = lodestarById(req.params.id);
  if (!b) return res.status(404).send('Not found');
  const content = loadBookContent(b.id);
  if (!content) return res.status(404).send('Book content not yet available');

  const user = req.user || null;
  const owns = user ? userOwns(user.id, 'lodestar_book', b.id) : false;
  const isSample = !owns || req.query.sample === '1';

  const realIdx = content.chapters.findIndex(c => !/front matter|preface|foreword|frontispiece/i.test(c.title || ''));

  const items = content.chapters.map((c, i) => {
    const url = `/mansion/page/lodestar/${encodeURIComponent(b.id)}/${i + 1}${isSample ? '?sample=1' : ''}`;
    const locked = isSample && !owns && i !== 0 && i !== realIdx;
    return locked
      ? `<li class="toc-item locked"><span class="toc-num">${i + 1}.</span><span class="toc-title">${escapeHtml(c.title)}</span><span class="toc-lock">paid</span></li>`
      : `<li class="toc-item"><a href="${url}"><span class="toc-num">${i + 1}.</span><span class="toc-title">${escapeHtml(c.title)}</span></a></li>`;
  }).join('');

  const body = `
<p class="kicker"><a href="/mansion/lodestar/${escapeHtml(b.id)}" style="color:var(--ink-3)">← ${escapeHtml(b.title)}</a></p>
<h1 class="page-title" style="font-size: 44px;">Contents</h1>
<p class="page-subtitle">${escapeHtml(b.title)} · ${escapeHtml(b.author)}</p>

<ul class="toc-list">${items}</ul>

<style>
.toc-list { list-style: none; padding: 0; margin: 32px 0; max-width: var(--maxw-text); border-top: var(--hairline); }
.toc-item { border-bottom: var(--hairline); }
.toc-item a, .toc-item.locked { display: flex; padding: 14px 0; gap: 18px; align-items: baseline; }
.toc-item.locked { opacity: 0.55; }
.toc-num { font-family: var(--sans); font-size: 12px; color: var(--ink-3); width: 32px; text-align: right; flex-shrink: 0; }
.toc-title { font-family: var(--serif-display); font-size: 19px; flex: 1; }
.toc-item:hover .toc-title { color: var(--accent); }
.toc-lock { font-family: var(--sans); font-size: 11px; letter-spacing: 1px; text-transform: uppercase; color: var(--gold); margin-left: auto; }
</style>
`;
  res.send(layout({ title: `Contents — ${b.title}`, body, user, surface: 'page' }));
});

router.get('/page/lodestar/:id/:chapter?', (req, res) => {
  const b = lodestarById(req.params.id);
  if (!b) return res.status(404).send('Not found');

  const content = loadBookContent(b.id);
  if (!content) return res.status(404).send('Book content not yet available');

  const user = req.user || null;
  const owns = user ? userOwns(user.id, 'lodestar_book', b.id) : false;
  const isSample = !owns || req.query.sample === '1';

  const chapterParam = req.params.chapter;
  // Default: resume from where the owner last read; otherwise chapter 1
  // (skipping Front Matter / Preface / Foreword if present).
  let chapterIdx;
  if (chapterParam == null || chapterParam === '') {
    chapterIdx = 0;
    if (owns) {
      const h = getHolding(user.id, 'lodestar_book', b.id);
      if (h && Number.isInteger(h.last_chapter_idx) && h.last_chapter_idx >= 0 && h.last_chapter_idx < content.chapters.length) {
        chapterIdx = h.last_chapter_idx;
      }
    }
    // If still 0 and the first chapter is Front Matter, advance to first real chapter.
    if (chapterIdx === 0) {
      for (let i = 0; i < content.chapters.length; i++) {
        const t = (content.chapters[i].title || '').toLowerCase();
        if (!/front matter|preface|foreword|frontispiece/.test(t)) {
          chapterIdx = i;
          break;
        }
      }
    }
  } else {
    chapterIdx = parseInt(chapterParam, 10) - 1;  // user URLs are 1-indexed
    if (Number.isNaN(chapterIdx) || chapterIdx < 0) chapterIdx = 0;
    if (chapterIdx >= content.chapters.length) chapterIdx = content.chapters.length - 1;
  }

  // Save progress for owners (idempotent if unchanged)
  if (owns && !isSample) {
    const progressPct = Math.round(((chapterIdx + 1) / content.chapters.length) * 100);
    saveReadingProgress(user.id, 'lodestar_book', b.id, { chapterIdx, progressPct });
  }

  const ch = content.chapters[chapterIdx];
  if (!ch) return res.status(404).send('Chapter not found');

  // sample mode: only allow chapter 0 + the first "real" chapter
  if (isSample) {
    const allowedSample = (() => {
      // sample = front matter (if exists) + first real chapter
      const realChapterIdx = content.chapters.findIndex(c => !/front matter|preface|foreword|frontispiece/i.test(c.title || ''));
      const realIdx = realChapterIdx === -1 ? 0 : realChapterIdx;
      return [0, realIdx].includes(chapterIdx);
    })();
    if (!allowedSample) {
      return res.redirect(`/mansion/lodestar/${encodeURIComponent(b.id)}`);
    }
  }

  const userIdx1 = chapterIdx + 1;
  const total = content.chapters.length;

  // build chapter body. Each paragraph gets a stable index so we can
  // record selections as `chapterIdx:paraIdx:start:end` (a poor-man's CFI).
  const paragraphs = ch.paragraphs.map((p, i) => `<p data-p="${i}">${formatInline(p)}</p>`).join('\n');

  // word count + estimated reading time for this chapter
  const chapterWords = ch.word_count || ch.paragraphs.reduce((sum, p) => sum + p.split(/\s+/).filter(Boolean).length, 0);
  const readMinutes = Math.max(1, Math.round(chapterWords / 230));

  // navigation
  const prevBtn = chapterIdx > 0
    ? `<a class="page-nav-btn" href="/mansion/page/lodestar/${encodeURIComponent(b.id)}/${userIdx1 - 1}${isSample ? '?sample=1' : ''}">← Previous</a>`
    : `<span class="page-nav-btn disabled">Beginning</span>`;
  const nextBtn = chapterIdx < total - 1
    ? `<a class="page-nav-btn" href="/mansion/page/lodestar/${encodeURIComponent(b.id)}/${userIdx1 + 1}${isSample ? '?sample=1' : ''}">Next →</a>`
    : `<span class="page-nav-btn disabled">End</span>`;

  // sample paywall card after the chapter for non-owners
  const samplePaywall = isSample && !owns ? `
<aside class="sample-paywall">
  <p class="kicker">End of sample</p>
  <h3>Continue reading?</h3>
  <p>This is the full <i>${escapeHtml(b.title)}</i> in a clean, paper-cream reader. Highlights, bookmarks, your place remembered. Yours forever.</p>
  <div class="actions" style="justify-content:center; margin-top:18px;">
    <form method="POST" action="/mansion/checkout/lodestar/${encodeURIComponent(b.id)}" style="display:inline">
      <button class="btn btn-primary" type="submit">Buy for $0.99</button>
    </form>
    <a class="btn btn-quiet" href="/mansion/lodestar/${encodeURIComponent(b.id)}">Back to the shelf</a>
  </div>
</aside>` : '';

  const body = `
<div class="page-reader">
  <header class="page-reader-header">
    <a class="page-back" href="/mansion/lodestar/${escapeHtml(b.id)}">← ${escapeHtml(b.title)}</a>
    <span class="page-progress">Chapter ${userIdx1} of ${total}${isSample ? ' · sample' : ''}</span>
    <div class="page-controls">
      <button class="page-ctl" data-act="marks" title="Highlights and bookmarks">⁂</button>
      <button class="page-ctl" data-act="bigger" title="Larger type">A+</button>
      <button class="page-ctl" data-act="smaller" title="Smaller type">A−</button>
      <button class="page-ctl" data-act="theme" title="Theme">◐</button>
    </div>
  </header>

  <article class="page-content" data-book="${escapeHtml(b.id)}" data-chapter="${chapterIdx}" data-owns="${owns ? '1' : '0'}">
    <p class="page-kicker">${escapeHtml(b.title)} · ${escapeHtml(b.author)}</p>
    <h1 class="page-chapter-title">${escapeHtml(ch.title)}</h1>
    ${paragraphs}
    <div class="page-chapter-end">
      <span class="page-chapter-end-mark">✦</span>
      <span>${chapterWords.toLocaleString()} words · ${readMinutes} min</span>
    </div>
    ${samplePaywall}
  </article>

  <!-- Floating highlight button — appears on text selection (owners only) -->
  <div id="page-hilite-btn" hidden role="button" tabindex="0" aria-label="Highlight selection">
    <span class="hl-glyph">✎</span> Highlight
  </div>

  <!-- Marks panel — slides in from the right -->
  <aside id="page-marks-panel" hidden aria-label="Highlights and bookmarks">
    <header class="marks-header">
      <span class="marks-title">Marks</span>
      <button class="marks-close" type="button" aria-label="Close">×</button>
    </header>
    <div class="marks-tabs">
      <button class="marks-tab active" data-tab="highlights">Highlights</button>
      <button class="marks-tab" data-tab="bookmarks">Bookmarks</button>
    </div>
    <div class="marks-list" id="marks-list">
      <p class="marks-empty">No marks yet.</p>
    </div>
  </aside>

  <div class="page-progress-rail" aria-label="${userIdx1} of ${total} chapters">
    <div class="page-progress-fill" style="width: ${Math.round((userIdx1 / total) * 100)}%"></div>
  </div>

  <nav class="page-nav">
    ${prevBtn}
    <a class="page-nav-toc" href="/mansion/page/lodestar/${encodeURIComponent(b.id)}/toc${isSample ? '?sample=1' : ''}">Contents</a>
    ${nextBtn}
  </nav>
</div>

<style>
/* The Page — the Lodestar reader */
body.surface-page { background: var(--paper); }
.mansion-header, .mansion-footer { display: none; } /* full-screen reader */
.mansion-main { max-width: none; padding: 0; }

.page-reader { min-height: 100vh; display: flex; flex-direction: column; }
.page-reader-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 16px 28px; border-bottom: var(--hairline);
  background: var(--paper); position: sticky; top: 0; z-index: 10;
  font-family: var(--sans); font-size: 13px; color: var(--ink-2);
}
.page-back { font-family: var(--serif-old); font-style: italic; font-size: 15px; }
.page-progress { letter-spacing: 0.5px; }
.page-controls { display: flex; gap: 4px; }
.page-ctl {
  background: transparent; border: var(--hairline); padding: 6px 10px;
  font-family: var(--sans); font-size: 12px; cursor: pointer;
  color: var(--ink-2);
}
.page-ctl:hover { color: var(--ink); border-color: var(--ink); }

.page-content {
  max-width: 64ch; margin: 0 auto; padding: 64px 32px 96px;
  font-family: var(--serif-text); font-size: var(--reader-size, 19px);
  line-height: 1.75; color: var(--ink);
}
.page-content p { margin: 0 0 1.1em; text-align: justify; hyphens: auto; }
.page-content p:first-of-type { text-indent: 0; }
.page-content p + p { text-indent: 1.6em; }
.page-kicker {
  font-family: var(--sans); font-size: 11px; letter-spacing: 2px;
  text-transform: uppercase; color: var(--ink-3); margin-bottom: 12px; text-align: center;
  text-indent: 0 !important;
}
.page-chapter-title {
  font-family: var(--serif-display); font-weight: 400; font-size: 38px;
  line-height: 1.15; margin: 0 0 48px; text-align: center;
  letter-spacing: -0.3px;
}

.page-progress-rail {
  height: 2px; background: var(--rule-soft);
  position: sticky; bottom: 0; z-index: 5;
}
.page-progress-fill {
  height: 100%; background: var(--gold);
  transition: width 0.3s ease;
}
body.reader-sepia .page-progress-rail { background: rgba(58, 46, 32, 0.15); }
body.reader-lamp  .page-progress-rail { background: rgba(216, 201, 168, 0.2); }

.page-nav {
  border-top: var(--hairline);
  padding: 18px 28px;
  display: flex; justify-content: space-between; align-items: center;
  font-family: var(--sans); font-size: 13px;
  background: var(--paper);
}
.page-nav-btn { color: var(--ink-2); letter-spacing: 0.5px; }
.page-nav-btn.disabled { color: var(--ink-3); cursor: default; }
.page-nav-btn:hover:not(.disabled) { color: var(--accent); }
.page-nav-toc {
  font-family: var(--serif-old); font-style: italic; color: var(--ink-3);
}
.page-nav-toc:hover { color: var(--accent); }

.page-chapter-end {
  display: flex; align-items: center; justify-content: center;
  gap: 14px; margin-top: 64px; padding-top: 32px;
  border-top: 1px solid var(--rule-soft);
  font-family: var(--serif-old); font-style: italic;
  color: var(--ink-3); font-size: 13px;
  letter-spacing: 0.4px;
}
.page-chapter-end-mark { color: var(--gold); font-style: normal; font-size: 16px; }
body.reader-lamp .page-chapter-end { color: rgba(216, 201, 168, 0.5); border-top-color: rgba(216, 201, 168, 0.15); }
body.reader-sepia .page-chapter-end { color: rgba(58, 46, 32, 0.55); border-top-color: rgba(58, 46, 32, 0.15); }

/* Highlight rendering */
.page-content .hl {
  background: rgba(176, 147, 90, 0.22);
  padding: 0 1px;
  border-bottom: 1px solid rgba(176, 147, 90, 0.6);
  cursor: pointer;
}
body.reader-lamp .page-content .hl {
  background: rgba(216, 184, 116, 0.22);
  border-bottom-color: rgba(216, 184, 116, 0.55);
}

/* Floating Highlight button */
#page-hilite-btn {
  position: absolute; z-index: 30;
  background: var(--ink); color: var(--paper);
  font-family: var(--sans); font-size: 12px; letter-spacing: 0.6px;
  text-transform: uppercase; padding: 8px 14px;
  border-radius: 2px; cursor: pointer; user-select: none;
  box-shadow: 0 4px 14px -4px rgba(0,0,0,0.35);
  display: flex; align-items: center; gap: 6px;
}
#page-hilite-btn .hl-glyph { font-size: 13px; opacity: 0.85; }
#page-hilite-btn:hover { background: var(--accent); }

/* Marks panel */
#page-marks-panel {
  position: fixed; top: 0; right: 0; bottom: 0; width: min(380px, 100vw);
  background: var(--paper); border-left: var(--hairline);
  z-index: 40; display: flex; flex-direction: column;
  box-shadow: -10px 0 30px -15px rgba(0,0,0,0.18);
}
body.reader-lamp #page-marks-panel { background: #1A1610; border-left-color: rgba(216,201,168,.15); }
body.reader-sepia #page-marks-panel { background: #F5EFE0; }
.marks-header {
  display: flex; justify-content: space-between; align-items: center;
  padding: 16px 22px; border-bottom: var(--hairline);
  font-family: var(--sans); font-size: 13px; letter-spacing: 0.6px; text-transform: uppercase;
  color: var(--ink-2);
}
.marks-close {
  background: transparent; border: 0; font-size: 22px; line-height: 1;
  color: var(--ink-3); cursor: pointer; padding: 0 4px;
}
.marks-close:hover { color: var(--ink); }
.marks-tabs { display: flex; border-bottom: var(--hairline); }
.marks-tab {
  flex: 1; background: transparent; border: 0; padding: 12px 0;
  font-family: var(--sans); font-size: 12px; letter-spacing: 0.5px;
  color: var(--ink-3); cursor: pointer; border-bottom: 2px solid transparent;
}
.marks-tab.active { color: var(--ink); border-bottom-color: var(--gold); }
.marks-list { flex: 1; overflow-y: auto; padding: 18px 22px; }
.marks-empty { font-family: var(--serif-old); font-style: italic; color: var(--ink-3); text-align: center; margin-top: 32px; }
.mark-row {
  border-bottom: var(--hairline); padding: 14px 0; cursor: pointer;
}
.mark-row:last-child { border-bottom: 0; }
.mark-text {
  font-family: var(--serif-old); font-style: italic; font-size: 14px;
  color: var(--ink); line-height: 1.5; margin: 0 0 6px;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
}
.mark-loc {
  font-family: var(--sans); font-size: 11px; color: var(--ink-3);
  letter-spacing: 0.4px; display: flex; justify-content: space-between;
}
.mark-del {
  background: transparent; border: 0; color: var(--ink-3);
  font-family: var(--sans); font-size: 11px; cursor: pointer; padding: 0;
}
.mark-del:hover { color: var(--accent); }

.sample-paywall {
  margin: 56px auto 0; max-width: 540px;
  border: var(--hairline); border-top: 2px solid var(--gold);
  background: var(--paper-warm);
  padding: 28px 32px; text-align: center;
}
.sample-paywall h3 {
  font-family: var(--serif-display); font-weight: 400; font-size: 26px;
  margin: 0 0 8px;
}
.sample-paywall p {
  font-family: var(--serif-old); font-style: italic;
  color: var(--ink-2); margin: 0; text-indent: 0;
}

/* sepia and lamp theme variants */
body.reader-sepia { background: #F5EFE0; }
body.reader-sepia .page-content { color: #3A2E20; }
body.reader-sepia .page-reader-header,
body.reader-sepia .page-nav { background: #F5EFE0; }

body.reader-lamp { background: #1A1610; }
body.reader-lamp .page-content { color: #D8C9A8; }
body.reader-lamp .page-chapter-title { color: #E8D9B8; }
body.reader-lamp .page-kicker { color: #8E8067; }
body.reader-lamp .page-back,
body.reader-lamp .page-progress,
body.reader-lamp .page-nav-btn { color: #D8C9A8; }
body.reader-lamp .page-reader-header,
body.reader-lamp .page-nav,
body.reader-lamp .sample-paywall {
  background: #1A1610; border-color: rgba(216,201,168,.15);
}
body.reader-lamp .page-ctl { color: #D8C9A8; border-color: rgba(216,201,168,.15); }

@media (max-width: 700px) {
  .page-content { padding: 36px 24px 64px; font-size: 17px; }
  .page-chapter-title { font-size: 30px; margin-bottom: 32px; }
  .page-progress { display: none; }
}
</style>

<script>
(function(){
  const root = document.documentElement;
  const KEY_SIZE = 'mansion.reader.size';
  const KEY_THEME = 'mansion.reader.theme';
  const sizes = [16, 17, 19, 21, 23, 25];
  let sizeIdx = parseInt(localStorage.getItem(KEY_SIZE) || '2', 10);
  let theme = localStorage.getItem(KEY_THEME) || 'paper';
  const themes = ['paper', 'sepia', 'lamp'];

  function applySize() {
    root.style.setProperty('--reader-size', sizes[sizeIdx] + 'px');
    localStorage.setItem(KEY_SIZE, sizeIdx);
  }
  function applyTheme() {
    document.body.classList.remove('reader-paper', 'reader-sepia', 'reader-lamp');
    document.body.classList.add('reader-' + theme);
    localStorage.setItem(KEY_THEME, theme);
  }
  applySize(); applyTheme();

  document.querySelectorAll('.page-ctl').forEach(b => {
    b.addEventListener('click', () => {
      const act = b.dataset.act;
      if (act === 'bigger')  sizeIdx = Math.min(sizes.length - 1, sizeIdx + 1);
      if (act === 'smaller') sizeIdx = Math.max(0, sizeIdx - 1);
      if (act === 'theme')   theme = themes[(themes.indexOf(theme) + 1) % themes.length];
      applySize(); applyTheme();
    });
  });

  // Keyboard: ← → for prev/next
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'ArrowLeft') {
      const a = document.querySelector('.page-nav .page-nav-btn[href]');
      if (a && a.textContent.includes('Previous')) a.click();
    }
    if (e.key === 'ArrowRight') {
      const a = [...document.querySelectorAll('.page-nav .page-nav-btn[href]')].pop();
      if (a && a.textContent.includes('Next')) a.click();
    }
  });

  // ─────────── HIGHLIGHTS ───────────
  // CFI shape: "chapterIdx:paraIdx:startOffset:endOffset"
  // We store the plain start/end character offsets within a single paragraph.
  // Cross-paragraph selections are clipped to the first paragraph's tail.

  const article = document.querySelector('.page-content');
  if (!article) return;
  const bookId = article.dataset.book;
  const chapterIdx = parseInt(article.dataset.chapter, 10);
  const owns = article.dataset.owns === '1';
  const hlBtn = document.getElementById('page-hilite-btn');
  const panel = document.getElementById('page-marks-panel');
  const marksList = document.getElementById('marks-list');
  let activeTab = 'highlights';
  let lastSelectionRange = null;

  function paraOf(node) {
    while (node && node.nodeType !== 1) node = node.parentNode;
    while (node && !(node.tagName === 'P' && node.dataset.p != null)) node = node.parentNode;
    return node;
  }

  // Get character offset of a selection point within the paragraph's plain text.
  function offsetInParagraph(p, container, offset) {
    if (!p || !p.contains(container)) return -1;
    let pos = 0;
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, null);
    let node;
    while ((node = walker.nextNode())) {
      if (node === container) return pos + offset;
      pos += node.nodeValue.length;
    }
    return -1;
  }

  // Hide the floating Highlight button.
  function hideHlBtn() { hlBtn.hidden = true; lastSelectionRange = null; }

  document.addEventListener('selectionchange', () => {
    if (!owns) { hideHlBtn(); return; }
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) { hideHlBtn(); return; }
    const range = sel.getRangeAt(0);
    const pStart = paraOf(range.startContainer);
    const pEnd   = paraOf(range.endContainer);
    if (!pStart || pStart !== pEnd) { hideHlBtn(); return; }   // single-paragraph only, v1
    const text = range.toString().trim();
    if (text.length < 2 || text.length > 1500) { hideHlBtn(); return; }
    lastSelectionRange = range.cloneRange();
    const rect = range.getBoundingClientRect();
    if (!rect.width || !rect.height) { hideHlBtn(); return; }
    // Position above selection, offset by scroll.
    hlBtn.hidden = false;
    const top = window.scrollY + rect.top - hlBtn.offsetHeight - 10;
    const left = window.scrollX + rect.left + rect.width / 2 - hlBtn.offsetWidth / 2;
    hlBtn.style.top  = Math.max(8, top)  + 'px';
    hlBtn.style.left = Math.max(8, left) + 'px';
  });

  document.addEventListener('mousedown', (e) => {
    if (e.target !== hlBtn && !hlBtn.contains(e.target)) hideHlBtn();
  });

  hlBtn.addEventListener('click', async () => {
    const range = lastSelectionRange;
    if (!range) return;
    const p = paraOf(range.startContainer);
    const paraIdx = parseInt(p.dataset.p, 10);
    const start = offsetInParagraph(p, range.startContainer, range.startOffset);
    const end   = offsetInParagraph(p, range.endContainer,   range.endOffset);
    if (start < 0 || end < 0 || end <= start) { hideHlBtn(); return; }
    const text = range.toString();
    const cfi = chapterIdx + ':' + paraIdx + ':' + start + ':' + end;
    hideHlBtn();
    window.getSelection().removeAllRanges();
    try {
      const r = await fetch('/mansion/api/marks/highlights/lodestar_book/' + encodeURIComponent(bookId), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ cfi, text }),
      });
      if (r.status === 401) { alert('Sign in to highlight.'); return; }
      if (r.status === 403) { alert('Buy this book to highlight.'); return; }
      if (!r.ok) throw new Error('save failed');
      const { id } = await r.json();
      paintHighlight({ id, cfi, text });
    } catch (e) { console.error(e); alert('Could not save highlight.'); }
  });

  // Paint a highlight onto the page text.
  function paintHighlight(h) {
    const [chStr, pStr, sStr, eStr] = String(h.cfi).split(':');
    if (parseInt(chStr, 10) !== chapterIdx) return;       // not this chapter
    const p = article.querySelector('p[data-p="' + pStr + '"]');
    if (!p) return;
    const start = parseInt(sStr, 10), end = parseInt(eStr, 10);
    // Walk text nodes, find the start and end, wrap that region in a span.hl.
    let pos = 0; let startNode, startOff, endNode, endOff;
    const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = walker.nextNode())) {
      const len = n.nodeValue.length;
      if (!startNode && pos + len >= start) { startNode = n; startOff = start - pos; }
      if (!endNode   && pos + len >= end)   { endNode   = n; endOff   = end - pos; break; }
      pos += len;
    }
    if (!startNode || !endNode) return;
    try {
      const range = document.createRange();
      range.setStart(startNode, startOff);
      range.setEnd(endNode, endOff);
      const span = document.createElement('span');
      span.className = 'hl';
      span.dataset.hid = h.id;
      range.surroundContents(span);
    } catch (_) { /* surroundContents fails across element boundaries; skip */ }
  }

  // ─────────── MARKS PANEL ───────────
  const marksBtn = document.querySelector('.page-ctl[data-act="marks"]');
  marksBtn.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    if (!panel.hidden) loadMarks();
  });
  panel.querySelector('.marks-close').addEventListener('click', () => { panel.hidden = true; });
  panel.querySelectorAll('.marks-tab').forEach(t => {
    t.addEventListener('click', () => {
      panel.querySelectorAll('.marks-tab').forEach(x => x.classList.toggle('active', x === t));
      activeTab = t.dataset.tab;
      loadMarks();
    });
  });

  async function loadMarks() {
    const url = '/mansion/api/marks/' + activeTab + '/lodestar_book/' + encodeURIComponent(bookId);
    try {
      const r = await fetch(url);
      if (r.status === 401 || r.status === 403) {
        marksList.innerHTML = '<p class="marks-empty">' + (r.status === 401 ? 'Sign in to keep marks.' : 'Buy this book to keep marks.') + '</p>';
        return;
      }
      const data = await r.json();
      const items = data.highlights || data.bookmarks || [];
      if (!items.length) {
        marksList.innerHTML = '<p class="marks-empty">No ' + activeTab + ' yet.</p>';
        return;
      }
      marksList.innerHTML = items.map(it => {
        const [chN, pN] = String(it.cfi).split(':');
        const text = it.text || it.note || '—';
        return '<div class="mark-row" data-cfi="' + escapeAttr(it.cfi) + '">' +
               '<p class="mark-text">' + escapeText(text) + '</p>' +
               '<div class="mark-loc"><span>Chapter ' + (parseInt(chN,10) + 1) + '</span>' +
               '<button class="mark-del" data-id="' + escapeAttr(it.id) + '" data-kind="' + activeTab + '">Remove</button></div>' +
               '</div>';
      }).join('');
      marksList.querySelectorAll('.mark-row').forEach(row => {
        row.addEventListener('click', (e) => {
          if (e.target.classList.contains('mark-del')) return;
          const cfi = row.dataset.cfi;
          const [chN] = cfi.split(':');
          const targetCh = parseInt(chN, 10) + 1;
          if (targetCh - 1 === chapterIdx) {
            // same chapter — scroll to it
            const span = article.querySelector('.hl[data-hid="' + items.find(i => i.cfi === cfi)?.id + '"]');
            if (span) { span.scrollIntoView({ behavior: 'smooth', block: 'center' }); panel.hidden = true; }
          } else {
            location.href = '/mansion/page/lodestar/' + encodeURIComponent(bookId) + '/' + targetCh + '#cfi=' + encodeURIComponent(cfi);
          }
        });
      });
      marksList.querySelectorAll('.mark-del').forEach(b => {
        b.addEventListener('click', async (e) => {
          e.stopPropagation();
          const id = b.dataset.id;
          const kind = b.dataset.kind === 'highlights' ? 'highlights' : 'bookmarks';
          await fetch('/mansion/api/marks/' + kind + '/' + encodeURIComponent(id), { method: 'DELETE' });
          // remove inline highlight if present
          if (kind === 'highlights') {
            const span = article.querySelector('.hl[data-hid="' + id + '"]');
            if (span) {
              const parent = span.parentNode;
              while (span.firstChild) parent.insertBefore(span.firstChild, span);
              parent.removeChild(span);
              parent.normalize();
            }
          }
          loadMarks();
        });
      });
    } catch (e) { console.error(e); }
  }
  function escapeAttr(s) { return String(s).replace(/["&<>]/g, c => ({'"':'&quot;','&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }
  function escapeText(s) { return String(s).replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c])); }

  // On load: paint existing highlights for THIS chapter.
  if (owns) {
    fetch('/mansion/api/marks/highlights/lodestar_book/' + encodeURIComponent(bookId))
      .then(r => r.ok ? r.json() : { highlights: [] })
      .then(data => (data.highlights || []).forEach(paintHighlight))
      .catch(() => {});
  }
})();
</script>
`;

  res.send(layout({ title: `${ch.title} — ${b.title}`, body, user, surface: 'page' }));
});

function formatInline(text) {
  // Gutenberg uses _underscore_ for italics. Convert and escape.
  return escapeHtml(text)
    .replace(/(^|\s|[\(\[\{\"\'])_([^_\n]+)_($|\s|[\.\,\!\?\;\:\)\]\}\"\'])/g, '$1<em>$2</em>$3');
}

export default router;
