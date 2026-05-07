// routes/holdings.js — what the user owns
import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import db from '../lib/db.js';
import { lodestarById, stoaById } from '../lib/catalog.js';

const router = Router();

router.get('/holdings', (req, res) => {
  const user = req.user || null;

  if (!user) {
    const body = `
<p class="kicker">Holdings</p>
<h1 class="page-title">Your shelves</h1>
<p class="page-subtitle">Sign in to see what you own.</p>
<a class="btn btn-primary" href="/mansion/login">Enter</a>
`;
    return res.send(layout({ title: 'Holdings', body, user, surface: 'holdings' }));
  }

  const rows = db.prepare(`SELECT * FROM holdings WHERE user_id = ? ORDER BY acquired_at DESC`).all(user.id);

  const lodestar = rows.filter(r => r.product_kind === 'lodestar_book')
    .map(r => ({ row: r, book: lodestarById(r.product_id) }))
    .filter(x => x.book);

  const stoa = rows.filter(r => r.product_kind === 'stoa_book')
    .map(r => ({ row: r, book: stoaById(r.product_id) }))
    .filter(x => x.book);

  const lodestarHtml = lodestar.length ? `
<section style="margin-bottom: 56px;">
  <h2 class="section-title">Lodestar — books you keep</h2>
  <div class="book-grid">
    ${lodestar.map(({ book }) => `
<a class="book-tile" href="/mansion/page/lodestar/${escapeHtml(book.id)}">
  <div class="book-cover" style="background:${escapeHtml(book.cover.cloth)}; color:${escapeHtml(book.cover.text)};">
    <div class="ornament">${escapeHtml(book.cover.ornament || '✦')}</div>
    <div class="cover-title">${escapeHtml(book.title)}</div>
    <div class="cover-author">${escapeHtml(book.author)}</div>
  </div>
  <div class="book-meta">
    <div class="book-title-line">${escapeHtml(book.title)}</div>
  </div>
</a>`).join('')}
  </div>
</section>` : '';

  const stoaHtml = stoa.length ? `
<section>
  <h2 class="section-title">The Stoa — line by line</h2>
  <ul class="work-list">
    ${stoa.map(({ book }) => `
<li class="work-row">
  <span class="work-title"><a href="/mansion/wanderings/stoa/${escapeHtml(book.id)}">${escapeHtml(book.title)}</a></span>
  <span class="work-meta">${escapeHtml(book.author)} · ${escapeHtml(book.language || '')}</span>
  <span class="work-price">${book.is_gateway ? 'Gateway' : 'Owned'}</span>
</li>`).join('')}
  </ul>
</section>` : '';

  const empty = !lodestar.length && !stoa.length
    ? `<p class="empty">No books yet. <a href="/mansion/lodestar" style="color:var(--accent)">Visit Lodestar.</a></p>`
    : '';

  const body = `
<p class="kicker">Holdings</p>
<h1 class="page-title">Your shelves</h1>
<p class="page-subtitle">${lodestar.length + stoa.length} ${lodestar.length + stoa.length === 1 ? 'volume' : 'volumes'}.</p>

${lodestarHtml}
${stoaHtml}
${empty}
`;
  res.send(layout({ title: 'Holdings', body, user, surface: 'holdings' }));
});

export default router;
