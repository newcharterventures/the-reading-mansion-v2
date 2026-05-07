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
import { userOwns } from '../lib/db.js';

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
  // Default: chapter 1 (skip Front Matter at index 0 if present and chapter has a real title)
  let chapterIdx;
  if (chapterParam == null || chapterParam === '') {
    // pick first non-Front-Matter chapter when present
    chapterIdx = 0;
    for (let i = 0; i < content.chapters.length; i++) {
      const t = (content.chapters[i].title || '').toLowerCase();
      if (!/front matter|preface|foreword|frontispiece/.test(t)) {
        chapterIdx = i;
        break;
      }
    }
  } else {
    chapterIdx = parseInt(chapterParam, 10) - 1;  // user URLs are 1-indexed
    if (Number.isNaN(chapterIdx) || chapterIdx < 0) chapterIdx = 0;
    if (chapterIdx >= content.chapters.length) chapterIdx = content.chapters.length - 1;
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

  // build chapter body
  const paragraphs = ch.paragraphs.map(p => `<p>${formatInline(p)}</p>`).join('\n');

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
      <button class="page-ctl" data-act="bigger" title="Larger type">A+</button>
      <button class="page-ctl" data-act="smaller" title="Smaller type">A−</button>
      <button class="page-ctl" data-act="theme" title="Theme">◐</button>
    </div>
  </header>

  <article class="page-content">
    <p class="page-kicker">${escapeHtml(b.title)} · ${escapeHtml(b.author)}</p>
    <h1 class="page-chapter-title">${escapeHtml(ch.title)}</h1>
    ${paragraphs}
    ${samplePaywall}
  </article>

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
