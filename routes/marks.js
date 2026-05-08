// routes/marks.js — JSON API for highlights + bookmarks (The Page).
//
// All endpoints require the user to be signed in AND to own the book.
// Marks live in mansion.db (Mansion-only, not shared with Kalopaideia —
// Kalopaideia would store its own marks for its own books).

import { Router } from 'express';
import db, { userOwns, hasStoaAccess, saveReadingProgress } from '../lib/db.js';
import { lodestarById, stoaById } from '../lib/catalog.js';
import { randomBytes } from 'node:crypto';

const router = Router();
// Apply JSON content-type ONLY to /api/marks/* routes (not every request).
router.use('/api/marks', (req, res, next) => { res.setHeader('content-type', 'application/json'); next(); });

function newId() { return randomBytes(12).toString('hex'); }
function require401(req, res) {
  if (!req.user) { res.status(401).json({ error: 'sign in required' }); return null; }
  return req.user;
}
function requireOwnership(user, kind, id, res) {
  if (kind === 'lodestar_book') {
    if (!userOwns(user.id, kind, id)) { res.status(403).json({ error: 'not owned' }); return false; }
    if (!lodestarById(id)) { res.status(404).json({ error: 'unknown book' }); return false; }
    return true;
  }
  if (kind === 'personal_file') {
    // Personal files are private to the user; ownership is checked against
    // the personal_files table (Mansion-only DB, not the shared accounts.db).
    const row = db.prepare('SELECT 1 FROM personal_files WHERE id = ? AND user_id = ?').get(id, user.id);
    if (!row) { res.status(404).json({ error: 'unknown file or not yours' }); return false; }
    return true;
  }
  // Marks on Stoa works are out of scope for v1.
  res.status(400).json({ error: 'unsupported product_kind' });
  return false;
}

// ─── highlights ───
router.get('/api/marks/highlights/:kind/:id', (req, res) => {
  const u = require401(req, res); if (!u) return;
  if (!requireOwnership(u, req.params.kind, req.params.id, res)) return;
  const rows = db.prepare(
    `SELECT id, cfi, text, color, note, created_at FROM highlights
     WHERE user_id = ? AND product_kind = ? AND product_id = ?
     ORDER BY created_at DESC`
  ).all(u.id, req.params.kind, req.params.id);
  res.json({ highlights: rows });
});

router.post('/api/marks/highlights/:kind/:id', (req, res) => {
  const u = require401(req, res); if (!u) return;
  if (!requireOwnership(u, req.params.kind, req.params.id, res)) return;
  const { cfi, text, color, note } = req.body || {};
  if (!cfi || !text) return res.status(400).json({ error: 'cfi and text required' });
  if (String(text).length > 4000) return res.status(400).json({ error: 'text too long' });
  const id = newId();
  db.prepare(
    `INSERT INTO highlights (id, user_id, product_kind, product_id, cfi, text, color, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, u.id, req.params.kind, req.params.id, cfi, text, color || 'amber', note || null);
  res.status(201).json({ id });
});

router.delete('/api/marks/highlights/:hid', (req, res) => {
  const u = require401(req, res); if (!u) return;
  const r = db.prepare('DELETE FROM highlights WHERE id = ? AND user_id = ?')
    .run(req.params.hid, u.id);
  if (!r.changes) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true });
});

// ─── Stoa progress (line number) ───
router.post('/api/stoa/progress/:id', (req, res) => {
  const u = require401(req, res); if (!u) return;
  const w = stoaById(req.params.id);
  if (!w) return res.status(404).json({ error: 'unknown work' });
  if (!hasStoaAccess(u, w)) return res.status(403).json({ error: 'no access' });
  const line = parseInt(req.body?.line, 10);
  const total = parseInt(req.body?.total, 10);
  if (!Number.isFinite(line) || line < 1) return res.status(400).json({ error: 'bad line' });
  const cfi = `stoa:${line}`;
  const pct = (Number.isFinite(total) && total > 0) ? Math.round((line / total) * 100) : null;
  saveReadingProgress(u.id, 'stoa_book', w.id, { cfi, progressPct: pct });
  res.json({ ok: true });
});

// ─── bookmarks ───
router.get('/api/marks/bookmarks/:kind/:id', (req, res) => {
  const u = require401(req, res); if (!u) return;
  if (!requireOwnership(u, req.params.kind, req.params.id, res)) return;
  const rows = db.prepare(
    `SELECT id, cfi, note, created_at FROM bookmarks
     WHERE user_id = ? AND product_kind = ? AND product_id = ?
     ORDER BY created_at DESC`
  ).all(u.id, req.params.kind, req.params.id);
  res.json({ bookmarks: rows });
});

router.post('/api/marks/bookmarks/:kind/:id', (req, res) => {
  const u = require401(req, res); if (!u) return;
  if (!requireOwnership(u, req.params.kind, req.params.id, res)) return;
  const { cfi, note } = req.body || {};
  if (!cfi) return res.status(400).json({ error: 'cfi required' });
  const id = newId();
  db.prepare(
    `INSERT INTO bookmarks (id, user_id, product_kind, product_id, cfi, note)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, u.id, req.params.kind, req.params.id, cfi, note || null);
  res.status(201).json({ id });
});

router.delete('/api/marks/bookmarks/:bid', (req, res) => {
  const u = require401(req, res); if (!u) return;
  const r = db.prepare('DELETE FROM bookmarks WHERE id = ? AND user_id = ?')
    .run(req.params.bid, u.id);
  if (!r.changes) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true });
});

export default router;
