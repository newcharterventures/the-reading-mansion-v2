// routes/quill.js — The Quill (the Mansion's writer surface).
//
// A clean Markdown editor. Distraction-free by default. Autosave debounced
// 800ms after the last keystroke and on blur. Manuscripts live in mansion.db.
//
// Routes:
//   GET    /quill                       list of drafts (or empty state)
//   POST   /quill                       create a new draft, redirect to it
//   GET    /quill/:id                   editor for a draft
//   PUT    /quill/:id                   autosave: { title, body_md }
//   DELETE /quill/:id                   trash a draft
//   POST   /quill/:id/export            { format: 'md' | 'txt' | 'docx' (later) }
//                                       v1: returns the .md as a download
//
// All routes require sign-in. Drafts are private to the user.

import { Router } from 'express';
import db from '../lib/db.js';
import { layout, escapeHtml } from '../views/layout.js';
import { randomBytes } from 'node:crypto';

const router = Router();
const newId = () => randomBytes(12).toString('hex');

function requireUser(req, res) {
  if (req.user) return req.user;
  res.redirect(`/mansion/login?next=${encodeURIComponent(req.originalUrl)}`);
  return null;
}
function require401(req, res) {
  if (!req.user) { res.status(401).json({ error: 'sign in required' }); return null; }
  return req.user;
}
function wordCount(s) {
  return String(s || '').trim().split(/\s+/).filter(Boolean).length;
}

// ───── list / new ─────
router.get('/quill', (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  const rows = db.prepare(
    `SELECT id, title, word_count, updated_at FROM manuscripts
     WHERE user_id = ? ORDER BY updated_at DESC`
  ).all(u.id);

  const items = rows.map(r => `
<li class="quill-row">
  <a href="/mansion/quill/${escapeHtml(r.id)}">
    <span class="quill-title">${escapeHtml(r.title || 'Untitled')}</span>
    <span class="quill-meta">${r.word_count.toLocaleString()} words · ${escapeHtml(timeAgo(r.updated_at))}</span>
  </a>
</li>`).join('');

  const empty = !rows.length ? `
<div class="quill-empty">
  <p class="quill-empty-headline">No drafts yet.</p>
  <p class="quill-empty-sub">A clean page, autosaved, exportable to Markdown. The Quill is a small writing room, not a word processor. Distractions hidden by default.</p>
  <form method="POST" action="/mansion/quill" style="margin-top: 24px;"><button class="btn btn-primary" type="submit">Begin a new draft</button></form>
</div>
<style>
  .quill-empty { max-width: 540px; margin: 40px auto; text-align: center; padding: 48px 24px; border: var(--hairline); background: var(--paper-warm); }
  .quill-empty-headline { font-family: var(--serif-display); font-size: 28px; color: var(--ink); margin: 0 0 12px; }
  .quill-empty-sub { font-family: var(--serif-old); font-style: italic; color: var(--ink-2); font-size: 16px; line-height: 1.5; margin: 0; }
</style>` : '';

  const body = `
<p class="kicker">In your hand</p>
<h1 class="page-title">Quill</h1>
<p class="page-subtitle">Drafts of your own. Autosaved. Yours alone.</p>

<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px;">
  <h3 class="section-title" style="margin: 0;">Your drafts</h3>
  <form method="POST" action="/mansion/quill" style="margin: 0;">
    <button class="btn btn-primary" type="submit">New draft</button>
  </form>
</div>

<ul class="quill-list">${items}</ul>
${empty}

<style>
.quill-list { list-style: none; padding: 0; margin: 0; border-top: var(--hairline); max-width: 800px; }
.quill-row { border-bottom: var(--hairline); }
.quill-row a { display: flex; justify-content: space-between; align-items: baseline; padding: 18px 0; gap: 18px; }
.quill-row a:hover .quill-title { color: var(--accent); }
.quill-title { font-family: var(--serif-display); font-size: 22px; font-weight: 400; }
.quill-meta { font-family: var(--sans); font-size: 12px; color: var(--ink-3); letter-spacing: 0.4px; flex-shrink: 0; }
</style>
`;
  res.send(layout({ title: 'Quill', body, user: u, surface: 'quill' }));
});

router.post('/quill', (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  const id = newId();
  db.prepare(
    `INSERT INTO manuscripts (id, user_id, title, body_md, word_count) VALUES (?, ?, 'Untitled', '', 0)`
  ).run(id, u.id);
  res.redirect(`/mansion/quill/${id}`);
});

// ───── editor ─────
router.get('/quill/:id', (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  const m = db.prepare('SELECT * FROM manuscripts WHERE id = ? AND user_id = ?').get(req.params.id, u.id);
  if (!m) return res.status(404).send('Not found');

  const body = `
<div class="quill-editor" data-id="${escapeHtml(m.id)}">
  <header class="quill-header">
    <a class="quill-back" href="/mansion/quill">← Drafts</a>
    <span class="quill-status" id="quill-status">All saved</span>
    <div class="quill-controls">
      <button class="quill-ctl" id="quill-export" title="Download as Markdown">↓ MD</button>
      <button class="quill-ctl" id="quill-trash" title="Trash">⌫</button>
    </div>
  </header>

  <div class="quill-canvas">
    <input class="quill-title-input" id="quill-title" value="${escapeHtml(m.title || 'Untitled')}" placeholder="Untitled" autocomplete="off">
    <textarea class="quill-body" id="quill-body" placeholder="Begin." spellcheck="true">${escapeHtml(m.body_md || '')}</textarea>
  </div>

  <footer class="quill-footer">
    <span id="quill-wc">${m.word_count.toLocaleString()} words</span>
    <span id="quill-rt">${readingTime(m.word_count)} read</span>
  </footer>
</div>

<style>
body.surface-quill { background: var(--paper); }
.mansion-header, .mansion-footer { display: none; }
.mansion-main { max-width: none; padding: 0; }

.quill-editor { min-height: 100vh; display: flex; flex-direction: column; }
.quill-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 14px 28px; border-bottom: var(--hairline);
  background: var(--paper); position: sticky; top: 0; z-index: 10;
  font-family: var(--sans); font-size: 13px; color: var(--ink-2);
}
.quill-back { font-family: var(--serif-old); font-style: italic; font-size: 15px; }
.quill-status { letter-spacing: 0.5px; color: var(--ink-3); transition: color 0.2s; }
.quill-status.saving { color: var(--gold); }
.quill-status.saved  { color: var(--ink-3); }
.quill-status.error  { color: var(--accent); }
.quill-controls { display: flex; gap: 6px; }
.quill-ctl {
  background: transparent; border: var(--hairline); padding: 6px 11px;
  font-family: var(--sans); font-size: 12px; cursor: pointer; color: var(--ink-2);
}
.quill-ctl:hover { color: var(--ink); border-color: var(--ink); }

.quill-canvas {
  flex: 1; max-width: 64ch; width: 100%; margin: 0 auto;
  padding: 56px 32px 24px; display: flex; flex-direction: column;
}
.quill-title-input {
  font-family: var(--serif-display); font-weight: 400; font-size: 40px;
  line-height: 1.1; letter-spacing: -0.3px; color: var(--ink);
  border: 0; padding: 0; margin: 0 0 32px; background: transparent;
  outline: none;
}
.quill-title-input::placeholder { color: var(--ink-3); font-style: italic; }
.quill-body {
  flex: 1; min-height: 60vh; resize: vertical;
  font-family: var(--serif-text); font-size: 19px; line-height: 1.75;
  color: var(--ink); border: 0; padding: 0; margin: 0;
  background: transparent; outline: none;
}
.quill-body::placeholder { color: var(--ink-3); font-style: italic; }

.quill-footer {
  border-top: var(--hairline); padding: 12px 28px;
  display: flex; justify-content: space-between; align-items: center;
  font-family: var(--sans); font-size: 12px; color: var(--ink-3);
  letter-spacing: 0.5px;
}

@media (max-width: 700px) {
  .quill-canvas { padding: 32px 22px 16px; }
  .quill-title-input { font-size: 28px; margin-bottom: 22px; }
  .quill-body { font-size: 17px; }
}
</style>

<script>
(function(){
  const ed = document.querySelector('.quill-editor');
  const id = ed.dataset.id;
  const titleEl = document.getElementById('quill-title');
  const bodyEl  = document.getElementById('quill-body');
  const statusEl = document.getElementById('quill-status');
  const wcEl = document.getElementById('quill-wc');
  const rtEl = document.getElementById('quill-rt');

  let lastSent = { title: titleEl.value, body: bodyEl.value };
  let saveTimer = null;
  let inflight = false;

  function setStatus(text, cls) {
    statusEl.textContent = text;
    statusEl.classList.remove('saving', 'saved', 'error');
    if (cls) statusEl.classList.add(cls);
  }
  function wordCount(s) { return s.trim().split(/\\s+/).filter(Boolean).length; }
  function readingTime(wc) {
    const min = Math.max(1, Math.round(wc / 220));
    return min + ' min';
  }
  function updateWC() {
    const wc = wordCount(bodyEl.value);
    wcEl.textContent = wc.toLocaleString() + ' words';
    rtEl.textContent = readingTime(wc) + ' read';
  }
  updateWC();

  async function save() {
    if (inflight) { saveTimer = setTimeout(save, 600); return; }
    const title = titleEl.value;
    const body  = bodyEl.value;
    if (title === lastSent.title && body === lastSent.body) {
      setStatus('All saved', 'saved');
      return;
    }
    inflight = true;
    setStatus('Saving…', 'saving');
    try {
      const r = await fetch('/mansion/quill/' + encodeURIComponent(id), {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title, body_md: body }),
      });
      if (!r.ok) throw new Error('save ' + r.status);
      lastSent = { title, body };
      setStatus('All saved', 'saved');
    } catch (e) {
      console.error(e);
      setStatus('Save failed — will retry', 'error');
      saveTimer = setTimeout(save, 4000);
    } finally {
      inflight = false;
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 800);
  }

  titleEl.addEventListener('input', () => { scheduleSave(); });
  bodyEl.addEventListener('input',  () => { updateWC(); scheduleSave(); });
  titleEl.addEventListener('blur', save);
  bodyEl.addEventListener('blur',  save);
  window.addEventListener('beforeunload', () => {
    // best-effort sync save; modern browsers may ignore
    if (lastSent.title !== titleEl.value || lastSent.body !== bodyEl.value) {
      navigator.sendBeacon('/mansion/quill/' + encodeURIComponent(id),
        new Blob([JSON.stringify({ title: titleEl.value, body_md: bodyEl.value })], { type: 'application/json' }));
    }
  });

  // Export
  document.getElementById('quill-export').addEventListener('click', () => {
    const title = (titleEl.value || 'Untitled').replace(/[^\\w\\-. ]+/g, '_').trim() || 'Untitled';
    const blob = new Blob(['# ' + titleEl.value + '\\n\\n' + bodyEl.value], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = title + '.md';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  // Trash
  document.getElementById('quill-trash').addEventListener('click', async () => {
    if (!confirm('Trash this draft? It cannot be recovered.')) return;
    await fetch('/mansion/quill/' + encodeURIComponent(id), { method: 'DELETE' });
    location.href = '/mansion/quill';
  });

  // Tab inserts a tab character (not focus shift)
  bodyEl.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' && !e.shiftKey) {
      e.preventDefault();
      const s = bodyEl.selectionStart, end = bodyEl.selectionEnd;
      bodyEl.value = bodyEl.value.slice(0, s) + '  ' + bodyEl.value.slice(end);
      bodyEl.selectionStart = bodyEl.selectionEnd = s + 2;
      updateWC(); scheduleSave();
    }
  });

  // Auto-grow textarea height
  function grow() {
    bodyEl.style.height = 'auto';
    bodyEl.style.height = (bodyEl.scrollHeight) + 'px';
  }
  bodyEl.addEventListener('input', grow);
  setTimeout(grow, 50);

  bodyEl.focus();
})();
</script>
`;
  res.send(layout({ title: m.title || 'Untitled — Quill', body, user: u, surface: 'quill' }));
});

// ───── autosave ─────
router.put('/quill/:id', (req, res) => {
  const u = require401(req, res); if (!u) return;
  const m = db.prepare('SELECT id FROM manuscripts WHERE id = ? AND user_id = ?').get(req.params.id, u.id);
  if (!m) return res.status(404).json({ error: 'not found' });

  const title = String(req.body?.title || '').slice(0, 300);
  const body_md = String(req.body?.body_md || '').slice(0, 1_000_000);  // 1 MB safety cap
  const wc = wordCount(body_md);

  db.prepare(
    `UPDATE manuscripts SET title = ?, body_md = ?, word_count = ?, updated_at = datetime('now')
     WHERE id = ? AND user_id = ?`
  ).run(title || 'Untitled', body_md, wc, req.params.id, u.id);

  res.json({ ok: true, word_count: wc });
});

// ───── delete ─────
router.delete('/quill/:id', (req, res) => {
  const u = require401(req, res); if (!u) return;
  const r = db.prepare('DELETE FROM manuscripts WHERE id = ? AND user_id = ?').run(req.params.id, u.id);
  if (!r.changes) return res.status(404).json({ error: 'not found' });
  res.json({ ok: true });
});

// ─── helpers ───
function timeAgo(iso) {
  if (!iso) return '';
  const t = new Date(iso + 'Z').getTime();
  if (!t) return '';
  const diff = (Date.now() - t) / 1000;
  if (diff < 60)        return 'just now';
  if (diff < 3600)      return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400)     return `${Math.floor(diff / 3600)} hr ago`;
  if (diff < 604800)    return `${Math.floor(diff / 86400)} day${Math.floor(diff/86400)===1?'':'s'} ago`;
  return new Date(iso + 'Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}
function readingTime(wc) {
  const min = Math.max(1, Math.round(wc / 220));
  return `${min} min`;
}

export default router;
