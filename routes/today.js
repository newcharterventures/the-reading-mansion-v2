// routes/today.js — The Foyer / "Today"
import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { LODESTAR_BOOKS } from '../lib/catalog.js';
import { getTodaysPoem } from '../lib/poems.js';

const router = Router();

router.get('/', (req, res) => {
  const user = req.user || null;
  const poem = getTodaysPoem();
  const featured = LODESTAR_BOOKS.slice(0, 3);

  const greeting = user
    ? `<p class="greeting">Welcome back, ${escapeHtml(user.display_name || user.email.split('@')[0])}.</p>`
    : `<p class="greeting">Welcome.</p>`;

  const body = `
<section class="today-hero">
  ${greeting}
  <h1>The Reading Mansion</h1>
  <p class="tagline">A quiet place for readers.</p>
</section>

<section class="today-grid">
  <div class="resume-card">
    <div class="kicker">The Poet's Corner</div>
    <h2 class="poem-card-title" style="font-family: var(--serif-display); font-size: 28px; font-weight: 400; margin: 0 0 4px;">${escapeHtml(poem.title)}</h2>
    <p class="poem-author">${escapeHtml(poem.author)} · ${escapeHtml(poem.author_dates || '')}</p>
    <div class="poem-body">${escapeHtml(poem.english_text || poem.body || '').split('\n\n').slice(0, 1).join('\n\n')}</div>
    <a class="poem-link" href="/mansion/wanderings/poets-corner/today">Read the rest →</a>
  </div>

  <div class="resume-card">
    <div class="kicker">A book to begin with</div>
    <h2 style="font-family: var(--serif-display); font-size: 28px; font-weight: 400; margin: 0 0 4px;">${escapeHtml(featured[0].title)}</h2>
    <p class="poem-author">${escapeHtml(featured[0].author)}</p>
    <p class="poem-body" style="font-style: italic; color: var(--ink-2);">${escapeHtml(featured[0].blurb)}</p>
    <a class="poem-link" href="/mansion/lodestar/${escapeHtml(featured[0].id)}">$0.99 — Open the book →</a>
  </div>
</section>

<hr class="section-rule">
<h3 class="section-title">The rooms</h3>

<div class="rooms-grid">
  <a class="room-card" href="/mansion/lodestar">
    <div class="room-tag">Books to keep</div>
    <h2 class="room-name">Lodestar</h2>
    <p class="room-desc">The publisher's bookshop. Twenty classics with new introductions, $0.99 each.</p>
  </a>
  <a class="room-card" href="/mansion/holdings">
    <div class="room-tag">What you own</div>
    <h2 class="room-name">Holdings</h2>
    <p class="room-desc">Your books, your bookmarks, your highlights. The page where you left off.</p>
  </a>
  <a class="room-card" href="/mansion/personal">
    <div class="room-tag">Bring your own · free</div>
    <h2 class="room-name">Personal Library</h2>
    <p class="room-desc">Upload your EPUBs and PDFs. Read them in the same calm reader. Your files are private — only you ever see them.</p>
  </a>
  <a class="room-card" href="/mansion/quill">
    <div class="room-tag">In your hand</div>
    <h2 class="room-name">Quill</h2>
    <p class="room-desc">A clean page. Drafts autosave. Export to DOCX, EPUB, PDF.</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/stoa">
    <div class="room-tag">The classics, line by line</div>
    <h2 class="room-name">The Stoa</h2>
    <p class="room-desc">Homer, Virgil, Sappho, Beowulf. Original on the left, English on the right.</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/poets-corner">
    <div class="room-tag">A poem each day</div>
    <h2 class="room-name">The Poet's Corner</h2>
    <p class="room-desc">A new poem every morning, paired with a quiet image.</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/oasis">
    <div class="room-tag">An hour with beautiful things</div>
    <h2 class="room-name">The Oasis</h2>
    <p class="room-desc">Painting, woodblock, manuscript, photograph. By mood, one at a time.</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/folio">
    <div class="room-tag">The plates</div>
    <h2 class="room-name">The Folio</h2>
    <p class="room-desc">A scholarly gallery, drawn from the Met, the Rijksmuseum, the LoC.</p>
  </a>
  <a class="room-card" href="/mansion/wanderings/diversions">
    <div class="room-tag">A short break</div>
    <h2 class="room-name">Diversions</h2>
    <p class="room-desc">Klondike, chess, sudoku. A quiet game between chapters.</p>
  </a>
</div>
`;

  res.send(layout({ title: '', body, user, surface: 'today' }));
});

export default router;
