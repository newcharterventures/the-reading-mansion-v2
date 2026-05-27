// routes/holdings.js — what the user owns
import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import db, { listHoldings } from '../lib/db.js';
import { lodestarById, stoaById } from '../lib/catalog.js';

const router = Router();

function relTime(iso) {
  if (!iso) return '';
  const t = new Date(iso + 'Z').getTime();
  if (!Number.isFinite(t)) return '';
  const diff = (Date.now() - t) / 1000;
  if (diff < 60)     return 'just now';
  if (diff < 3600)   return Math.floor(diff/60) + ' min ago';
  if (diff < 86400)  return Math.floor(diff/3600) + ' hr ago';
  if (diff < 604800) return Math.floor(diff/86400) + ' day' + (Math.floor(diff/86400)===1?'':'s') + ' ago';
  return new Date(iso + 'Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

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

  const rows = listHoldings(user.id);

  const lodestar = rows.filter(r => r.product_kind === 'lodestar_book')
    .map(r => ({ row: r, book: lodestarById(r.product_id) }))
    .filter(x => x.book);

  const stoa = rows.filter(r => r.product_kind === 'stoa_book')
    .map(r => ({ row: r, book: stoaById(r.product_id) }))
    .filter(x => x.book);

  // 'Currently reading' = anything with progress > 0 and < 99, sorted by recency
  const reading = rows
    .filter(r => (r.progress_pct || 0) > 0 && (r.progress_pct || 0) < 99 && r.last_read_at)
    .map(r => {
      if (r.product_kind === 'lodestar_book') {
        const book = lodestarById(r.product_id);
        return book ? { row: r, book, kind: 'lodestar' } : null;
      }
      if (r.product_kind === 'stoa_book') {
        const book = stoaById(r.product_id);
        return book ? { row: r, book, kind: 'stoa' } : null;
      }
      return null;
    })
    .filter(Boolean)
    .sort((a, b) => (b.row.last_read_at || '').localeCompare(a.row.last_read_at || ''));

  const lodestarHtml = lodestar.length ? `
<section style="margin-bottom: 56px;">
  <h2 class="section-title">Lodestar — books you keep</h2>
  <div class="book-grid">
    ${lodestar.map(({ row, book }) => {
      const pct = Math.max(0, Math.min(100, Math.round(row.progress_pct || 0)));
      const resumeLabel = pct === 0 ? 'Begin' : (pct >= 99 ? 'Re-read' : `${pct}% · Resume`);
      const coverInner = book.painting
        ? `<div class="book-cover book-cover-painting">
    <div class="cover-img" style="background-image:url('${escapeHtml(book.painting.url)}'); background-position:${escapeHtml(book.painting.bg_position || 'center')};" aria-hidden="true"></div>
    <div class="cover-band">
      <div class="cover-author">${escapeHtml(book.author)}</div>
      <div class="cover-title">${escapeHtml(book.title)}</div>
    </div>
  </div>`
        : `<div class="book-cover" style="background:${escapeHtml(book.cover.cloth)}; color:${escapeHtml(book.cover.text)};">
    <div class="ornament">${escapeHtml(book.cover.ornament || '✦')}</div>
    <div class="cover-title">${escapeHtml(book.title)}</div>
    <div class="cover-author">${escapeHtml(book.author)}</div>
  </div>`;
      return `
<a class="book-tile" href="/mansion/page/lodestar/${escapeHtml(book.id)}">
  ${coverInner}
  <div class="book-meta">
    <div class="book-title-line">${escapeHtml(book.title)}</div>
    <div class="book-progress" aria-label="Reading progress: ${pct} percent">
      <div class="book-progress-bar"><div class="book-progress-fill" style="width:${pct}%"></div></div>
      <div class="book-progress-label">${resumeLabel}</div>
    </div>
  </div>
</a>`;
    }).join('')}
  </div>
  <style>
    .book-progress { margin-top: 8px; }
    .book-progress-bar { height: 2px; background: var(--rule-soft); }
    .book-progress-fill { height: 100%; background: var(--gold); transition: width 0.2s; }
    .book-progress-label { font-family: var(--sans); font-size: 11px; letter-spacing: 0.4px; color: var(--ink-3); margin-top: 4px; }
  </style>
</section>` : '';

  const stoaHtml = stoa.length ? `
<section>
  <h2 class="section-title">The Akousma — line by line</h2>
  <ul class="work-list">
    ${stoa.map(({ book }) => `
<li class="work-row">
  <span class="work-title"><a href="/mansion/wanderings/akousma/${escapeHtml(book.id)}">${escapeHtml(book.title)}</a></span>
  <span class="work-meta">${escapeHtml(book.author)} · ${escapeHtml(book.language || '')}</span>
  <span class="work-price">${book.is_gateway ? 'Gateway' : 'Owned'}</span>
</li>`).join('')}
  </ul>
</section>` : '';

  // Personal Library files
  const personal = db.prepare(
    `SELECT id, title, author, format, size_bytes, last_opened_at, added_at
       FROM personal_files WHERE user_id = ? ORDER BY COALESCE(last_opened_at, added_at) DESC`
  ).all(user.id);

  const personalHtml = personal.length ? `
<section style="margin-bottom: 56px;">
  <h2 class="section-title" style="display: flex; justify-content: space-between; align-items: baseline;"><span>Personal Library</span><a class="btn-quiet" href="/mansion/personal" style="font-family: var(--sans); font-size: 11px; letter-spacing: 0.5px; color: var(--ink-2); text-transform: uppercase; border: var(--hairline); padding: 4px 10px;">Manage</a></h2>
  <ul class="work-list">
    ${personal.map(p => `
<li class="work-row">
  <span class="work-title"><a href="/mansion/personal/${escapeHtml(p.id)}/read">${escapeHtml(p.title)}</a></span>
  <span class="work-meta">${escapeHtml(p.author || '')}${p.author ? ' · ' : ''}${escapeHtml(p.format.toUpperCase())}</span>
  <span class="work-price" style="color: var(--ink-3);">${p.last_opened_at ? 'opened ' + relTime(p.last_opened_at) : 'added ' + relTime(p.added_at)}</span>
</li>`).join('')}
  </ul>
</section>` : '';

  const empty = !lodestar.length && !stoa.length && !personal.length
    ? `<p class="empty">No books yet. <a href="/mansion/lodestar" style="color:var(--accent)">Visit Lodestar</a> or <a href="/mansion/personal" style="color:var(--accent)">upload your own</a>.</p>`
    : '';

  // 'Currently reading' rail (only show if there are 1+ in-progress works)
  const readingHtml = reading.length ? `
<section style="margin-bottom: 56px;">
  <h2 class="section-title">Currently reading</h2>
  <div class="current-grid">
    ${reading.slice(0, 6).map(({ row, book, kind }) => {
      const pct = Math.round(row.progress_pct || 0);
      const url = kind === 'lodestar'
        ? `/mansion/page/lodestar/${escapeHtml(book.id)}`
        : `/mansion/wanderings/akousma/${escapeHtml(book.id)}`;
      const cover = kind === 'lodestar'
        ? (book.painting
            ? `<div class="current-cover current-cover-painting">
                 <div class="current-img" style="background-image:url('${escapeHtml(book.painting.url)}'); background-position:${escapeHtml(book.painting.bg_position || 'center')};" aria-hidden="true"></div>
                 <div class="current-band">
                   <div class="current-author">${escapeHtml(book.author)}</div>
                   <div class="current-title">${escapeHtml(book.title)}</div>
                 </div>
               </div>`
            : `<div class="current-cover" style="background:${escapeHtml(book.cover.cloth)}; color:${escapeHtml(book.cover.text)};">
                 <div class="current-orn">${escapeHtml(book.cover.ornament || '✦')}</div>
                 <div class="current-title">${escapeHtml(book.title)}</div>
                 <div class="current-author">${escapeHtml(book.author)}</div>
               </div>`)
        : `<div class="current-cover current-stoa">
             <div class="current-orn">α</div>
             <div class="current-title">${escapeHtml(book.title)}</div>
             <div class="current-author">${escapeHtml(book.author)}</div>
           </div>`;
      return `
<a class="current-tile" href="${url}">
  ${cover}
  <div class="current-meta">
    <div class="current-bar"><div class="current-fill" style="width:${pct}%"></div></div>
    <div class="current-label">${pct}% · Resume →</div>
    <div class="current-when">${escapeHtml(relTime(row.last_read_at))}</div>
  </div>
</a>`;
    }).join('')}
  </div>
  <style>
    .current-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 22px; }
    .current-tile { display: flex; gap: 14px; align-items: flex-start; padding: 14px; border: var(--hairline); background: var(--paper); transition: border-color 0.15s; }
    .current-tile:hover { border-color: var(--ink); }
    .current-cover { width: 70px; flex-shrink: 0; aspect-ratio: 2/3; padding: 8px; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; position: relative; box-shadow: 0 1px 2px rgba(0,0,0,0.08); }
    .current-cover::before, .current-cover::after { content: ''; position: absolute; left: 6px; right: 6px; height: 1px; background: currentColor; opacity: 0.35; }
    .current-cover::before { top: 6px; } .current-cover::after { bottom: 6px; }
    .current-orn { font-size: 12px; margin-bottom: 4px; opacity: 0.85; }
    .current-title { font-family: var(--serif-display); font-size: 9px; line-height: 1.1; letter-spacing: 0.2px; }
    .current-author { font-family: var(--serif-old); font-style: italic; font-size: 8px; margin-top: auto; opacity: 0.85; }
    .current-stoa { background: linear-gradient(135deg, #6b5d4a 0%, #3a2f25 100%); color: #d4c89a; }
    .current-meta { flex: 1; min-width: 0; padding: 4px 0; }
    .current-bar { height: 2px; background: var(--rule-soft); margin-bottom: 6px; }
    .current-fill { height: 100%; background: var(--gold); }
    .current-label { font-family: var(--sans); font-size: 11px; letter-spacing: 0.4px; color: var(--accent); margin-bottom: 4px; }
    .current-when { font-family: var(--serif-old); font-style: italic; font-size: 12px; color: var(--ink-3); }
  </style>
</section>` : '';

  const totalCount = lodestar.length + stoa.length + personal.length;
  const body = `
<p class="kicker">Holdings</p>
<h1 class="page-title">Your shelves</h1>
<p class="page-subtitle">${totalCount} ${totalCount === 1 ? 'volume' : 'volumes'}.</p>

${readingHtml}
${lodestarHtml}
${stoaHtml}
${personalHtml}
${empty}
`;
  res.send(layout({ title: 'Holdings', body, user, surface: 'holdings' }));
});

export default router;
