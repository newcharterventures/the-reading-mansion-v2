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

  // Unsigned-in visitors get a marketing landing.
  // Signed-in users get the in-app Foyer.
  if (!user) {
    return res.send(layout({
      title: '',
      body: marketingLanding(poem, featured),
      user: null,
      surface: 'today',
    }));
  }

  const greeting = `<p class="greeting">Welcome back, ${escapeHtml(user.display_name || user.email.split('@')[0])}.</p>`;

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
  <a class="room-card" href="/mansion/wanderings/akousma">
    <div class="room-tag">The classics, line by line</div>
    <h2 class="room-name">The Akousma</h2>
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

// ──────── Marketing landing (unsigned visitors) ────────
function marketingLanding(poem, featured) {
  const featTiles = featured.map(b => {
    if (b.painting) {
      const p = b.painting;
      const bg = p.bg_position || 'center';
      return `
<a class="feat-tile" href="/mansion/lodestar/${escapeHtml(b.id)}">
  <div class="feat-cover feat-cover-painting">
    <div class="feat-img" style="background-image:url('${escapeHtml(p.url)}'); background-position:${escapeHtml(bg)};" aria-hidden="true"></div>
    <div class="feat-band">
      <div class="feat-author">${escapeHtml(b.author)}</div>
      <div class="feat-title">${escapeHtml(b.title)}</div>
    </div>
  </div>
</a>`;
    }
    return `
<a class="feat-tile" href="/mansion/lodestar/${escapeHtml(b.id)}">
  <div class="feat-cover" style="background:${escapeHtml(b.cover.cloth)}; color:${escapeHtml(b.cover.text)};">
    <div class="feat-orn">${escapeHtml(b.cover.ornament || '✦')}</div>
    <div class="feat-title">${escapeHtml(b.title)}</div>
    <div class="feat-author">${escapeHtml(b.author)}</div>
  </div>
</a>`;
  }).join('');

  const todaysPoemFirstStanza = (poem.english_text || '').split('\n\n')[0] || '';

  return `
<section class="hero">
  <p class="hero-mark">✦</p>
  <h1>The Reading Mansion</h1>
  <p class="hero-tagline">A quiet place for readers.</p>
  <p class="hero-blurb">Twenty classics newly bound at $0.99. Greek, Latin, Old English, Italian — line by line. A daily poem. A gallery from the Met. Public-domain silent films. Bring your own EPUBs and PDFs to read in the same calm reader. No algorithms, no ads, no recommendations.</p>
  <div class="hero-actions">
    <a class="btn btn-primary" href="/mansion/lodestar">Walk into the Bookshop</a>
    <a class="btn" href="/mansion/wanderings">Or wander the East Wing</a>
  </div>
</section>

<hr class="section-rule">

<section class="landing-grid">
  <div class="landing-feature">
    <p class="kicker">Today · The Poet's Corner</p>
    <h2 style="font-family: var(--serif-display); font-size: 32px; font-weight: 400; margin: 0 0 4px;">${escapeHtml(poem.title)}</h2>
    <p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-2); margin: 0 0 18px;">${escapeHtml(poem.author)}</p>
    <div style="font-family: var(--serif-text); white-space: pre-line; color: var(--ink); line-height: 1.7; font-size: 16px;">${escapeHtml(todaysPoemFirstStanza)}</div>
    <a href="/mansion/wanderings/poets-corner/today" style="display: inline-block; margin-top: 18px; font-family: var(--sans); font-size: 12px; letter-spacing: 0.6px; text-transform: uppercase; color: var(--accent);">Read the rest →</a>
  </div>

  <div class="landing-feature">
    <p class="kicker">From the Bookshop · $0.99 each</p>
    <div class="feat-shelf">${featTiles}</div>
    <a href="/mansion/lodestar" style="display: inline-block; margin-top: 16px; font-family: var(--sans); font-size: 12px; letter-spacing: 0.6px; text-transform: uppercase; color: var(--accent);">All twenty →</a>
  </div>
</section>

<hr class="section-rule">

<section class="value">
  <div class="value-row">
    <div class="value-block">
      <h3>Plain prices, plainly stated.</h3>
      <p>$0.99 for a Lodestar book — you keep it forever. $11.99 a month for an Akousma subscription that opens every classical work in their original languages, present and future. <a href="/mansion/about/pricing">Full pricing</a>.</p>
    </div>
    <div class="value-block">
      <h3>Free, when free is the right answer.</h3>
      <p><i>Odyssey, Book 1</i> is free. Every first chapter is free. Every East Wing room is free. Sign in is optional — the whole Mansion is browsable without an account.</p>
    </div>
    <div class="value-block">
      <h3>Bring your own books.</h3>
      <p>The <a href="/mansion/personal">Personal Library</a> takes your EPUBs and PDFs and puts them in the same calm reader as everything else. Free for any signed-in user. Your files stay private.</p>
    </div>
  </div>
</section>

<hr class="section-rule">

<section class="rooms-preview">
  <h3 class="section-title">The seven rooms of the East Wing</h3>
  <div class="rooms-grid">
    <a class="room-card" href="/mansion/wanderings/poets-corner/today">
      <div class="room-tag">A poem each day</div>
      <h2 class="room-name">The Poet's Corner</h2>
      <p class="room-desc">A new poem every morning, paired with a public-domain image. Free.</p>
    </a>
    <a class="room-card" href="/mansion/wanderings/akousma">
      <div class="room-tag">The classics in their own languages</div>
      <h2 class="room-name">The Akousma</h2>
      <p class="room-desc">Homer, Virgil, Sappho, Beowulf. Original on the left, English on the right.</p>
    </a>
    <a class="room-card" href="/mansion/wanderings/oasis">
      <div class="room-tag">An hour with beautiful things</div>
      <h2 class="room-name">The Oasis</h2>
      <p class="room-desc">Painting, woodblock, illuminated manuscript, photograph. Mood-curated.</p>
    </a>
    <a class="room-card" href="/mansion/wanderings/folio">
      <div class="room-tag">Plates &amp; engravings</div>
      <h2 class="room-name">The Folio</h2>
      <p class="room-desc">A scholarly gallery from the Met Open Access archive.</p>
    </a>
    <a class="room-card" href="/mansion/wanderings/kinema">
      <div class="room-tag">Public domain films</div>
      <h2 class="room-name">Kinema</h2>
      <p class="room-desc">Five quiet silents — Frankenstein 1910, Nosferatu, Sherlock Holmes 1916.</p>
    </a>
    <a class="room-card" href="/mansion/wanderings/airs">
      <div class="room-tag">Music for reading</div>
      <h2 class="room-name">Airs</h2>
      <p class="room-desc">Six classical recordings paired to authors. Chopin for Austen, Satie for Brontë.</p>
    </a>
    <a class="room-card" href="/mansion/wanderings/diversions">
      <div class="room-tag">A short break</div>
      <h2 class="room-name">Diversions</h2>
      <p class="room-desc">Klondike for now. A chess set is being polished.</p>
    </a>
  </div>
</section>

<hr class="section-rule">

<section class="closer">
  <p style="font-family: var(--serif-old); font-style: italic; font-size: 22px; color: var(--ink-2); max-width: 540px; margin: 0 auto;">“If you want the books, buy the books. If you want all the classical works, subscribe. If you don’t want anything, the East Wing is open.”</p>
  <p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-3); margin-top: 20px;">— The Editors</p>
  <div class="closer-actions">
    <a class="btn btn-primary" href="/mansion/login">Sign in</a>
    <a class="btn" href="/mansion/lodestar">Browse the Bookshop</a>
  </div>
</section>

<style>
.hero { text-align: center; padding: 80px 0 60px; max-width: 720px; margin: 0 auto; }
.hero-mark { color: var(--gold); font-size: 22px; margin: 0 0 14px; }
.hero h1 { font-family: var(--serif-display); font-weight: 300; font-size: 84px; line-height: 1; letter-spacing: -1.5px; margin: 0 0 14px; }
.hero-tagline { font-family: var(--serif-old); font-style: italic; font-size: 24px; color: var(--ink-2); margin: 0 0 28px; }
.hero-blurb { font-family: var(--serif-text); font-size: 17px; line-height: 1.7; color: var(--ink-2); margin: 0 0 32px; }
.hero-actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
@media (max-width: 600px) { .hero h1 { font-size: 56px; } .hero-tagline { font-size: 20px; } }

.landing-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 56px; padding: 32px 0; }
@media (max-width: 760px) { .landing-grid { grid-template-columns: 1fr; gap: 40px; } }
.landing-feature .kicker { margin-bottom: 16px; }

.feat-shelf { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin-top: 8px; }
.feat-cover {
  aspect-ratio: 2 / 3; padding: 10px; display: flex; flex-direction: column;
  align-items: center; justify-content: center; text-align: center; position: relative;
  box-shadow: 0 1px 2px rgba(0,0,0,0.08), 0 8px 18px -10px rgba(0,0,0,0.18);
  transition: transform 0.15s;
}
.feat-tile:hover .feat-cover { transform: translateY(-2px); }
.feat-cover::before, .feat-cover::after { content: ''; position: absolute; left: 10px; right: 10px; height: 1px; background: currentColor; opacity: 0.35; }
.feat-cover::before { top: 10px; } .feat-cover::after { bottom: 10px; }
.feat-orn { font-size: 16px; margin-bottom: 6px; opacity: 0.85; }
.feat-title { font-family: var(--serif-display); font-size: 12px; line-height: 1.15; letter-spacing: 0.3px; }
.feat-author { font-family: var(--serif-old); font-style: italic; font-size: 10px; margin-top: auto; opacity: 0.85; }

.value { padding: 32px 0; }
.value-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 36px; }
@media (max-width: 760px) { .value-row { grid-template-columns: 1fr; gap: 28px; } }
.value-block h3 { font-family: var(--serif-display); font-weight: 400; font-size: 22px; margin: 0 0 8px; }
.value-block p { font-family: var(--serif-text); font-size: 15px; line-height: 1.7; color: var(--ink-2); margin: 0; }
.value-block p a { color: var(--accent); }

.rooms-preview { padding: 24px 0 16px; }
.closer { text-align: center; padding: 56px 0 72px; }
.closer-actions { margin-top: 32px; display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
.closer-actions .btn { margin: 0; }
</style>
`;
}

export default router;
