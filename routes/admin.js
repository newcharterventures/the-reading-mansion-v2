// routes/admin.js — quick inspection page at /admin/health.
// Restricted to a single allow-listed user_id (or any signed-in user
// matching ADMIN_EMAIL env var). Read-only.

import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import db, { accounts } from '../lib/db.js';
import { LODESTAR_BOOKS, STOA_BOOKS } from '../lib/catalog.js';
import { listAirs } from '../lib/airs.js';
import { listFilms } from '../lib/kinema.js';
import { listMoods } from '../lib/oasis.js';
import { loadFolio } from '../lib/folio.js';
import { getAllPoems } from '../lib/poems.js';

const router = Router();

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'jae@newcharterventures.com';

function isAdmin(user) {
  if (!user) return false;
  return user.email === ADMIN_EMAIL;
}

router.get('/admin/health', (req, res) => {
  if (!req.user) return res.redirect('/mansion/login?next=/mansion/admin/health');
  if (!isAdmin(req.user)) {
    return res.status(403).send(layout({
      title: 'Admin',
      body: '<h1 class="page-title">Forbidden</h1><p class="page-subtitle">This page is for the proprietor.</p>',
      user: req.user, surface: 'admin'
    }));
  }

  const userCount      = accounts.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  const recentUsers    = accounts.prepare("SELECT id, email, display_name, created_at, last_seen_at FROM users ORDER BY created_at DESC LIMIT 10").all();
  const holdingsCount  = accounts.prepare('SELECT COUNT(*) AS n FROM holdings').get().n;
  const lodestarHeld   = accounts.prepare("SELECT COUNT(*) AS n FROM holdings WHERE product_kind = 'lodestar_book'").get().n;
  const stoaHeld       = accounts.prepare("SELECT COUNT(*) AS n FROM holdings WHERE product_kind = 'stoa_book'").get().n;
  const subsActive     = accounts.prepare("SELECT COUNT(*) AS n FROM subscriptions WHERE status = 'active'").get().n;
  const subsTotal      = accounts.prepare('SELECT COUNT(*) AS n FROM subscriptions').get().n;
  const stripeEvents   = accounts.prepare('SELECT COUNT(*) AS n FROM stripe_events').get().n;
  const recentEvents   = accounts.prepare('SELECT id, type, received_at FROM stripe_events ORDER BY received_at DESC LIMIT 8').all();

  const personalCount  = db.prepare('SELECT COUNT(*) AS n FROM personal_files').get().n;
  const personalSize   = db.prepare('SELECT COALESCE(SUM(size_bytes), 0) AS s FROM personal_files').get().s;
  const recentUploads  = db.prepare('SELECT id, user_id, title, format, size_bytes, added_at FROM personal_files ORDER BY added_at DESC LIMIT 8').all();
  const manuscripts    = db.prepare('SELECT COUNT(*) AS n FROM manuscripts').get().n;
  const highlights     = db.prepare('SELECT COUNT(*) AS n FROM highlights').get().n;

  const folio = loadFolio();
  const moods = listMoods();
  const oasisTotal = moods.reduce((s, m) => s + m.count, 0);

  function fmt(n) { return Number(n).toLocaleString(); }
  function bytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }
  function rel(iso) {
    if (!iso) return '—';
    const d = new Date(iso + 'Z');
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return Math.floor(diff/60) + ' min ago';
    if (diff < 86400) return Math.floor(diff/3600) + ' hr ago';
    return Math.floor(diff/86400) + ' day' + (Math.floor(diff/86400) === 1 ? '' : 's') + ' ago';
  }

  const body = `
<p class="kicker">Admin</p>
<h1 class="page-title">Health</h1>
<p class="page-subtitle">A quiet glance at the house.</p>

<div class="adm-grid">
  <div class="adm-card">
    <div class="adm-stat">${fmt(userCount)}</div>
    <div class="adm-label">Users</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(holdingsCount)}</div>
    <div class="adm-label">Holdings · ${fmt(lodestarHeld)} Lodestar / ${fmt(stoaHeld)} Stoa</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(subsActive)} / ${fmt(subsTotal)}</div>
    <div class="adm-label">Subscriptions · active / total</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(stripeEvents)}</div>
    <div class="adm-label">Stripe events processed</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(personalCount)}</div>
    <div class="adm-label">Personal files · ${bytes(personalSize)}</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(manuscripts)}</div>
    <div class="adm-label">Quill drafts</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(highlights)}</div>
    <div class="adm-label">Highlights</div>
  </div>
</div>

<h2 class="section-title" style="margin-top: 48px;">Catalog</h2>
<div class="adm-grid">
  <div class="adm-card">
    <div class="adm-stat">${fmt(LODESTAR_BOOKS.length)}</div>
    <div class="adm-label">Lodestar books · ${fmt(LODESTAR_BOOKS.filter(b => b.introduction_md).length)} with intros</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(STOA_BOOKS.filter(b => b.status !== 'in_translation').length)}</div>
    <div class="adm-label">Stoa works open · ${fmt(STOA_BOOKS.filter(b => b.status === 'in_translation').length)} in translation</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(getAllPoems().length)}</div>
    <div class="adm-label">Poet's Corner poems</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(folio.artworks.length)}</div>
    <div class="adm-label">Folio plates</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(oasisTotal)}</div>
    <div class="adm-label">Oasis works · ${moods.map(m => `${m.id}:${m.count}`).join(' · ')}</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(listFilms().length)}</div>
    <div class="adm-label">Kinema films</div>
  </div>
  <div class="adm-card">
    <div class="adm-stat">${fmt(listAirs().length)}</div>
    <div class="adm-label">Airs scapes</div>
  </div>
</div>

<h2 class="section-title" style="margin-top: 48px;">Recent users</h2>
<table class="adm-table">
  <thead><tr><th>Email</th><th>Joined</th><th>Last seen</th></tr></thead>
  <tbody>
    ${recentUsers.length === 0 ? '<tr><td colspan="3" class="adm-empty">No users yet.</td></tr>' : recentUsers.map(u => `<tr>
      <td>${escapeHtml(u.email)}</td>
      <td>${escapeHtml(rel(u.created_at))}</td>
      <td>${escapeHtml(rel(u.last_seen_at))}</td>
    </tr>`).join('')}
  </tbody>
</table>

<h2 class="section-title" style="margin-top: 32px;">Recent personal uploads</h2>
<table class="adm-table">
  <thead><tr><th>Title</th><th>Format</th><th>Size</th><th>Added</th></tr></thead>
  <tbody>
    ${recentUploads.length === 0 ? '<tr><td colspan="4" class="adm-empty">No personal files yet.</td></tr>' : recentUploads.map(u => `<tr>
      <td>${escapeHtml(u.title)}</td>
      <td>${escapeHtml(u.format.toUpperCase())}</td>
      <td>${bytes(u.size_bytes)}</td>
      <td>${escapeHtml(rel(u.added_at))}</td>
    </tr>`).join('')}
  </tbody>
</table>

<h2 class="section-title" style="margin-top: 32px;">Recent Stripe events</h2>
<table class="adm-table">
  <thead><tr><th>Event ID</th><th>Type</th><th>When</th></tr></thead>
  <tbody>
    ${recentEvents.length === 0 ? '<tr><td colspan="3" class="adm-empty">No Stripe events yet (Stripe not configured, or no purchases).</td></tr>' : recentEvents.map(e => `<tr>
      <td><code style="font-size: 11px;">${escapeHtml(e.id)}</code></td>
      <td>${escapeHtml(e.type)}</td>
      <td>${escapeHtml(rel(e.received_at))}</td>
    </tr>`).join('')}
  </tbody>
</table>

<style>
.adm-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-top: 24px; }
.adm-card { border: var(--hairline); padding: 22px 24px; background: var(--paper); }
.adm-stat { font-family: var(--serif-display); font-weight: 400; font-size: 36px; line-height: 1; color: var(--ink); }
.adm-label { font-family: var(--sans); font-size: 12px; letter-spacing: 0.5px; color: var(--ink-3); margin-top: 8px; }
.adm-table { width: 100%; border-collapse: collapse; font-family: var(--serif-text); margin-top: 16px; }
.adm-table th, .adm-table td { padding: 10px 14px; border-bottom: 1px solid var(--rule-soft); text-align: left; font-size: 14px; }
.adm-table th { font-family: var(--sans); font-size: 11px; letter-spacing: 0.6px; text-transform: uppercase; color: var(--ink-3); border-bottom: var(--hairline); }
.adm-table td code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.adm-empty { text-align: center; font-style: italic; color: var(--ink-3); }
</style>
`;
  res.send(layout({ title: 'Admin Health', body, user: req.user, surface: 'admin' }));
});

export default router;
