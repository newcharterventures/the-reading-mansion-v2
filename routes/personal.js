// routes/personal.js — Personal Library: user-uploaded EPUB + PDF files.
//
// Free for any signed-in user. Files are private to that user — never
// shown to anyone else, never indexed, never used for recommendations.
//
// Storage: on-disk at data/personal-files/<user_id>/<file_id>.<ext>
// Limits: 30 MB per file (configurable below).
// Formats: EPUB (.epub) and PDF (.pdf) only.
//
// Routes:
//   GET  /personal                       library: tiles for each upload
//   POST /personal/upload                multipart/form-data, field 'file'
//   GET  /personal/:id/file              raw bytes (for the reader to stream)
//   GET  /personal/:id/read              the reader page
//   POST /personal/:id/position          save reading position { position }
//   POST /personal/:id/delete            trash (also deletes file on disk)
//   POST /personal/:id/rename            { title, author }

import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import db from '../lib/db.js';
import { layout, escapeHtml } from '../views/layout.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STORAGE_ROOT = path.join(__dirname, '..', 'data', 'personal-files');
const MAX_BYTES = 30 * 1024 * 1024;        // 30 MB per file
const ALLOWED_FORMATS = new Set(['epub', 'pdf']);
const ALLOWED_MIMES = new Set([
  'application/epub+zip',
  'application/x-zip-compressed',          // some browsers send this for .epub
  'application/zip',
  'application/pdf',
]);

if (!fs.existsSync(STORAGE_ROOT)) fs.mkdirSync(STORAGE_ROOT, { recursive: true });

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

// Multer storage: write straight to data/personal-files/<user_id>/<id>.<ext>
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!req.user) return cb(new Error('not signed in'));
    const dir = path.join(STORAGE_ROOT, req.user.id);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    if (!ALLOWED_FORMATS.has(ext)) return cb(new Error(`Unsupported format: .${ext}`));
    const id = newId();
    req.__newFileId = id;
    req.__newFileExt = ext;
    cb(null, `${id}.${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    if (!ALLOWED_FORMATS.has(ext)) return cb(new Error(`Only EPUB and PDF files are accepted (got .${ext})`));
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      // browsers are inconsistent with mimes for .epub; trust the extension
      // when the file ends in .epub or .pdf
      const trustedByExt = ALLOWED_FORMATS.has(ext);
      if (!trustedByExt) return cb(new Error(`Unsupported MIME type: ${file.mimetype}`));
    }
    cb(null, true);
  },
});

// Best-effort EPUB title/author extraction. Streams the .opf metadata file
// out of the EPUB zip without unpacking the whole thing.
async function readEpubMetadata(filePath) {
  try {
    const { default: yauzl } = await import('yauzl');
    const buf = fs.readFileSync(filePath);
    return await new Promise((resolve) => {
      yauzl.fromBuffer(buf, { lazyEntries: true }, (err, zip) => {
        if (err || !zip) return resolve({});
        let title = null, author = null;
        zip.readEntry();
        zip.on('entry', (entry) => {
          const name = entry.fileName.toLowerCase();
          if (name.endsWith('.opf')) {
            zip.openReadStream(entry, (e, stream) => {
              if (e || !stream) { zip.readEntry(); return; }
              const chunks = [];
              stream.on('data', c => chunks.push(c));
              stream.on('end', () => {
                const xml = Buffer.concat(chunks).toString('utf-8');
                const tm = xml.match(/<dc:title[^>]*>([^<]+)<\/dc:title>/i);
                const am = xml.match(/<dc:creator[^>]*>([^<]+)<\/dc:creator>/i);
                if (tm) title = tm[1].trim();
                if (am) author = am[1].trim();
                zip.close();
                resolve({ title, author });
              });
            });
          } else {
            zip.readEntry();
          }
        });
        zip.on('end', () => resolve({ title, author }));
        zip.on('error', () => resolve({}));
      });
    });
  } catch {
    return {};
  }
}

// Best-effort PDF title from /Title metadata in the trailer
function readPdfMetadata(filePath) {
  try {
    const buf = fs.readFileSync(filePath);
    const text = buf.toString('latin1', 0, Math.min(buf.length, 1024 * 64));
    const m = text.match(/\/Title\s*\(([^)]{1,200})\)/);
    if (m) return { title: m[1].replace(/\\\\/g, '\\').replace(/\\\)/g, ')').trim() };
  } catch {}
  return {};
}

// ───── /personal — library view ─────
router.get('/personal', (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  const rows = db.prepare(
    `SELECT id, title, author, format, size_bytes, added_at, last_opened_at
       FROM personal_files WHERE user_id = ? ORDER BY added_at DESC`
  ).all(u.id);

  const tiles = rows.map(r => `
<div class="pl-tile">
  <a class="pl-thumb pl-thumb-${escapeHtml(r.format)}" href="/mansion/personal/${escapeHtml(r.id)}/read">
    <span class="pl-format">${escapeHtml(r.format.toUpperCase())}</span>
    <span class="pl-size">${formatSize(r.size_bytes)}</span>
  </a>
  <div class="pl-meta">
    <a href="/mansion/personal/${escapeHtml(r.id)}/read" class="pl-title">${escapeHtml(r.title || 'Untitled')}</a>
    ${r.author ? `<div class="pl-author">${escapeHtml(r.author)}</div>` : ''}
    <div class="pl-actions">
      <button class="pl-act" data-act="rename" data-id="${escapeHtml(r.id)}">Rename</button>
      <button class="pl-act danger" data-act="delete" data-id="${escapeHtml(r.id)}" data-title="${escapeHtml(r.title || 'Untitled')}">Remove</button>
    </div>
  </div>
</div>`).join('');

  const empty = rows.length === 0
    ? `<div class="pl-empty">
         <p class="pl-empty-headline">Your shelf is empty.</p>
         <p class="pl-empty-sub">Drop an EPUB or PDF above to begin. Free, private, yours alone. Up to 30 MB per file.</p>
         <p class="pl-empty-hint">No DRM. No tracking. No cloud sync to any service that isn't ours. The file lives on our server, encrypted in transit, visible only to you when you're signed in.</p>
       </div>
       <style>
         .pl-empty { max-width: 540px; margin: 32px auto; text-align: center; padding: 48px 24px; border: var(--hairline); background: var(--paper-warm); }
         .pl-empty-headline { font-family: var(--serif-display); font-size: 22px; color: var(--ink); margin: 0 0 10px; }
         .pl-empty-sub { font-family: var(--serif-old); font-style: italic; color: var(--ink-2); font-size: 16px; line-height: 1.5; margin: 0 0 14px; }
         .pl-empty-hint { font-family: var(--sans); font-size: 12px; color: var(--ink-3); line-height: 1.5; margin: 0; }
       </style>`
    : '';

  const body = `
<p class="kicker">Your books</p>
<h1 class="page-title">Personal Library</h1>
<p class="page-subtitle">Bring your own EPUBs and PDFs. Free, private, yours.</p>

<form id="pl-upload" class="pl-upload" method="POST" action="/mansion/personal/upload" enctype="multipart/form-data">
  <label class="pl-drop" for="pl-file">
    <span class="pl-drop-headline">Drop a file here, or <u>browse</u></span>
    <span class="pl-drop-sub">EPUB or PDF · up to 30 MB · free</span>
    <input type="file" id="pl-file" name="file" accept=".epub,.pdf,application/epub+zip,application/pdf" hidden>
  </label>
  <div class="pl-progress" hidden>
    <div class="pl-progress-bar"><div class="pl-progress-fill"></div></div>
    <div class="pl-progress-label">Uploading…</div>
  </div>
  <div class="pl-error" hidden></div>
</form>

<div class="pl-shelf">${tiles}</div>
${empty}

<style>
.pl-upload { margin: 24px 0 36px; max-width: 720px; }
.pl-drop {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 38px 28px; border: 2px dashed var(--rule); background: var(--paper-warm);
  cursor: pointer; transition: border-color 0.15s, background 0.15s;
  text-align: center;
}
.pl-drop:hover { border-color: var(--ink); }
.pl-drop.drag { border-color: var(--accent); background: var(--paper); }
.pl-drop-headline { font-family: var(--serif-display); font-size: 22px; color: var(--ink); margin-bottom: 6px; }
.pl-drop-headline u { color: var(--accent); text-decoration: underline; }
.pl-drop-sub { font-family: var(--sans); font-size: 12px; letter-spacing: 0.5px; color: var(--ink-3); }
.pl-progress { margin-top: 14px; }
.pl-progress-bar { height: 4px; background: var(--rule-soft); border-radius: 2px; overflow: hidden; }
.pl-progress-fill { height: 100%; background: var(--accent); width: 0%; transition: width 0.2s; }
.pl-progress-label { font-family: var(--sans); font-size: 12px; color: var(--ink-3); margin-top: 8px; text-align: center; letter-spacing: 0.4px; }
.pl-error { margin-top: 12px; padding: 10px 14px; background: #FCEDE9; border-left: 3px solid var(--accent); font-family: var(--sans); font-size: 13px; color: var(--accent); }

.pl-shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 28px; }
.pl-tile { display: flex; flex-direction: column; }
.pl-thumb {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  aspect-ratio: 2 / 3; background: linear-gradient(135deg, #2a3a4a 0%, #1a2530 100%);
  color: #d4c89a; padding: 22px;
  box-shadow: 0 1px 2px rgba(0,0,0,0.08), 0 8px 18px -10px rgba(0,0,0,0.18);
  transition: transform 0.15s, box-shadow 0.15s;
}
.pl-thumb-pdf { background: linear-gradient(135deg, #4a2520 0%, #2a1410 100%); color: #e0c0a0; }
.pl-tile:hover .pl-thumb { transform: translateY(-2px); box-shadow: 0 1px 2px rgba(0,0,0,0.08), 0 14px 28px -10px rgba(0,0,0,0.28); }
.pl-format { font-family: var(--serif-display); font-size: 32px; letter-spacing: 2px; margin-bottom: 8px; }
.pl-size { font-family: var(--sans); font-size: 11px; letter-spacing: 1px; opacity: 0.7; }
.pl-meta { padding: 12px 0; }
.pl-title { font-family: var(--serif-display); font-size: 17px; line-height: 1.25; color: var(--ink); display: block; margin-bottom: 3px; }
.pl-tile:hover .pl-title { color: var(--accent); }
.pl-author { font-family: var(--serif-old); font-style: italic; font-size: 13px; color: var(--ink-3); margin-bottom: 8px; }
.pl-actions { display: flex; gap: 6px; }
.pl-act { background: transparent; border: 1px solid var(--rule); padding: 4px 10px; font-family: var(--sans); font-size: 11px; color: var(--ink-2); cursor: pointer; letter-spacing: 0.3px; }
.pl-act:hover { color: var(--ink); border-color: var(--ink); }
.pl-act.danger:hover { color: var(--accent); border-color: var(--accent); }
</style>

<script>
(function(){
  const form    = document.getElementById('pl-upload');
  const drop    = form.querySelector('.pl-drop');
  const input   = document.getElementById('pl-file');
  const progBox = form.querySelector('.pl-progress');
  const progBar = form.querySelector('.pl-progress-fill');
  const progLbl = form.querySelector('.pl-progress-label');
  const errBox  = form.querySelector('.pl-error');

  function showError(msg) {
    errBox.textContent = msg;
    errBox.hidden = false;
    progBox.hidden = true;
  }

  function uploadFile(file) {
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    if (ext !== 'epub' && ext !== 'pdf') {
      showError('Only EPUB and PDF files are accepted.');
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      showError('That file is larger than 30 MB. Try a smaller one or split it.');
      return;
    }
    errBox.hidden = true;
    progBox.hidden = false;
    progBar.style.width = '0%';
    progLbl.textContent = 'Uploading ' + file.name + '…';

    const fd = new FormData();
    fd.append('file', file);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/mansion/personal/upload');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        const pct = Math.round((e.loaded / e.total) * 100);
        progBar.style.width = pct + '%';
        progLbl.textContent = 'Uploading ' + file.name + '… ' + pct + '%';
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        progLbl.textContent = 'Uploaded. Reloading…';
        setTimeout(() => location.reload(), 350);
      } else {
        let msg = 'Upload failed.';
        try { const r = JSON.parse(xhr.responseText); if (r.error) msg = r.error; } catch {}
        showError(msg);
      }
    };
    xhr.onerror = () => showError('Network error during upload.');
    xhr.send(fd);
  }

  drop.addEventListener('click', () => input.click());
  input.addEventListener('change', () => uploadFile(input.files[0]));

  ['dragenter', 'dragover'].forEach(evt =>
    drop.addEventListener(evt, e => { e.preventDefault(); e.stopPropagation(); drop.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(evt =>
    drop.addEventListener(evt, e => { e.preventDefault(); e.stopPropagation(); drop.classList.remove('drag'); }));
  drop.addEventListener('drop', e => {
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) uploadFile(f);
  });

  // Tile actions
  document.querySelectorAll('.pl-act').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const act = btn.dataset.act;
      if (act === 'delete') {
        if (!confirm('Remove "' + (btn.dataset.title) + '" from your library? The file will be deleted.')) return;
        await fetch('/mansion/personal/' + encodeURIComponent(id) + '/delete', { method: 'POST' });
        location.reload();
      } else if (act === 'rename') {
        const t = prompt('New title?');
        if (t == null) return;
        const a = prompt('Author? (optional)');
        await fetch('/mansion/personal/' + encodeURIComponent(id) + '/rename', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ title: t, author: a }),
        });
        location.reload();
      }
    });
  });
})();
</script>
`;
  res.send(layout({ title: 'Personal Library', body, user: u, surface: 'personal' }));
});

// ───── POST /personal/upload ─────
router.post('/personal/upload',
  // wrap multer to convert multer errors into clean JSON
  (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'sign in to upload' });
    upload.single('file')(req, res, (err) => {
      if (err) {
        const msg = err.message || 'Upload failed';
        return res.status(400).json({ error: msg });
      }
      next();
    });
  },
  async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'No file received' });
    const u = req.user;
    const id = req.__newFileId;
    const ext = req.__newFileExt;
    const fp = req.file.path;

    let title = path.basename(req.file.originalname, '.' + ext).replace(/[_-]+/g, ' ').trim() || 'Untitled';
    let author = null;
    try {
      if (ext === 'epub') {
        const meta = await readEpubMetadata(fp);
        if (meta.title) title = meta.title;
        if (meta.author) author = meta.author;
      } else if (ext === 'pdf') {
        const meta = readPdfMetadata(fp);
        if (meta.title) title = meta.title;
      }
    } catch {}

    db.prepare(
      `INSERT INTO personal_files (id, user_id, title, author, format, size_bytes, storage_path)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(id, u.id, title, author, ext, req.file.size, fp);

    res.json({ ok: true, id, title, author, format: ext, size: req.file.size });
  }
);

// ───── helpers ─────
function findFileForUser(userId, fileId) {
  return db.prepare(
    `SELECT * FROM personal_files WHERE id = ? AND user_id = ?`
  ).get(fileId, userId);
}

// ───── GET /personal/:id/file — raw bytes (private to user) ─────
router.get('/personal/:id/file', (req, res) => {
  if (!req.user) return res.status(401).send('sign in required');
  const f = findFileForUser(req.user.id, req.params.id);
  if (!f) return res.status(404).send('not found');
  if (!fs.existsSync(f.storage_path)) return res.status(404).send('file missing on disk');
  const mime = f.format === 'pdf' ? 'application/pdf' : 'application/epub+zip';
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('Accept-Ranges', 'bytes');
  // Stream with byte-range support so the EPUB/PDF readers can seek
  const stat = fs.statSync(f.storage_path);
  const range = req.headers.range;
  if (range) {
    const m = range.match(/bytes=(\d+)-(\d*)/);
    if (m) {
      const start = parseInt(m[1], 10);
      const end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', end - start + 1);
      return fs.createReadStream(f.storage_path, { start, end }).pipe(res);
    }
  }
  res.setHeader('Content-Length', stat.size);
  fs.createReadStream(f.storage_path).pipe(res);
  // touch last_opened_at lazily
  db.prepare(`UPDATE personal_files SET last_opened_at = datetime('now') WHERE id = ?`).run(f.id);
});

// ───── GET /personal/:id/read — the reader page ─────
router.get('/personal/:id/read', (req, res) => {
  const u = requireUser(req, res); if (!u) return;
  const f = findFileForUser(u.id, req.params.id);
  if (!f) return res.status(404).send(layout({ title: 'Not found', body: '<h1 class="page-title">Not found</h1>', user: u }));

  const fileUrl = `/mansion/personal/${encodeURIComponent(f.id)}/file`;

  const body = f.format === 'epub'
    ? renderEpubReader(f, fileUrl)
    : renderPdfReader(f, fileUrl);

  res.send(layout({ title: f.title, body, user: u, surface: 'personal' }));
});

// ───── POST /personal/:id/position — save reading position ─────
router.post('/personal/:id/position', (req, res) => {
  const u = require401(req, res); if (!u) return;
  const f = findFileForUser(u.id, req.params.id);
  if (!f) return res.status(404).json({ error: 'not found' });
  const pos = String(req.body?.position || '').slice(0, 500);
  db.prepare(`UPDATE personal_files SET last_position = ?, last_opened_at = datetime('now') WHERE id = ?`).run(pos, f.id);
  res.json({ ok: true });
});

// ───── POST /personal/:id/delete ─────
router.post('/personal/:id/delete', (req, res) => {
  const u = require401(req, res); if (!u) return;
  const f = findFileForUser(u.id, req.params.id);
  if (!f) return res.status(404).json({ error: 'not found' });
  try { if (fs.existsSync(f.storage_path)) fs.unlinkSync(f.storage_path); } catch {}
  db.prepare(`DELETE FROM personal_files WHERE id = ? AND user_id = ?`).run(f.id, u.id);
  res.json({ ok: true });
});

// ───── POST /personal/:id/rename ─────
router.post('/personal/:id/rename', (req, res) => {
  const u = require401(req, res); if (!u) return;
  const f = findFileForUser(u.id, req.params.id);
  if (!f) return res.status(404).json({ error: 'not found' });
  const title = String(req.body?.title || '').trim().slice(0, 300) || 'Untitled';
  const author = req.body?.author ? String(req.body.author).trim().slice(0, 200) : null;
  db.prepare(`UPDATE personal_files SET title = ?, author = ? WHERE id = ? AND user_id = ?`).run(title, author, f.id, u.id);
  res.json({ ok: true });
});

// ───── helpers ─────
function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

// ───── EPUB reader (epub.js via CDN) ─────
function renderEpubReader(f, fileUrl) {
  const startCfi = f.last_position || '';
  return `
<div class="reader-shell" data-file-id="${escapeHtml(f.id)}">
  <header class="reader-bar">
    <a class="reader-back" href="/mansion/personal">← Personal Library</a>
    <span class="reader-title">${escapeHtml(f.title)}</span>
    <div class="reader-controls">
      <button class="reader-ctl" id="r-bigger" title="Larger type">A+</button>
      <button class="reader-ctl" id="r-smaller" title="Smaller type">A−</button>
      <button class="reader-ctl" id="r-prev" title="Previous">‹</button>
      <button class="reader-ctl" id="r-next" title="Next">›</button>
    </div>
  </header>
  <div id="r-viewer"></div>
  <footer class="reader-foot"><span id="r-loc"></span></footer>
</div>

<style>
body.surface-personal { background: var(--paper); }
.mansion-header, .mansion-footer { display: none; }
.mansion-main { max-width: none; padding: 0; }
.reader-shell { min-height: 100vh; display: flex; flex-direction: column; }
.reader-bar {
  display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
  padding: 14px 22px; border-bottom: var(--hairline); background: var(--paper);
  position: sticky; top: 0; z-index: 10;
  font-family: var(--sans); font-size: 13px; color: var(--ink-2);
}
.reader-back { font-family: var(--serif-old); font-style: italic; font-size: 14px; color: var(--ink-2); justify-self: start; }
.reader-back:hover { color: var(--accent); }
.reader-title { color: var(--ink); font-family: var(--serif-display); font-size: 17px; justify-self: center; }
.reader-controls { display: flex; gap: 4px; justify-self: end; }
.reader-ctl { background: transparent; border: var(--hairline); padding: 6px 12px; font-family: var(--sans); font-size: 13px; cursor: pointer; color: var(--ink-2); min-width: 36px; }
.reader-ctl:hover { color: var(--ink); border-color: var(--ink); }
#r-viewer { flex: 1; max-width: 880px; width: 100%; margin: 0 auto; padding: 0 22px; }
.reader-foot { padding: 8px 22px; border-top: var(--hairline); font-family: var(--sans); font-size: 11px; color: var(--ink-3); text-align: center; letter-spacing: 0.4px; }
@media (max-width: 700px) { .reader-bar { grid-template-columns: 1fr; gap: 6px; } .reader-title { display: none; } }
</style>

<script src="https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/epubjs@0.3.93/dist/epub.min.js"></script>
<script>
(function(){
  const fileUrl = ${JSON.stringify(fileUrl)};
  const fileId  = ${JSON.stringify(f.id)};
  const startCfi = ${JSON.stringify(startCfi)};
  const book = ePub(fileUrl, { openAs: 'epub' });
  const rendition = book.renderTo('r-viewer', {
    width: '100%',
    height: 'calc(100vh - 90px)',
    flow: 'paginated',
    spread: 'none',
    minSpreadWidth: 99999,
  });

  let fontSize = parseInt(localStorage.getItem('mansion.personal.size') || '110', 10);
  function applySize() {
    rendition.themes.fontSize(fontSize + '%');
    localStorage.setItem('mansion.personal.size', fontSize);
  }
  rendition.themes.register('mansion', { 'body': { 'background': '#FAF7F2', 'color': '#1F1B16', 'font-family': 'Lora, Georgia, serif !important', 'line-height': '1.7 !important' }, '.mansion-hl': { 'background': 'rgba(176, 147, 90, 0.22)', 'border-bottom': '1px solid rgba(176, 147, 90, 0.6)' } });
  rendition.themes.select('mansion');
  rendition.display(startCfi || undefined).then(applySize).then(() => loadAndPaintHighlights());

  const locEl = document.getElementById('r-loc');
  rendition.on('relocated', (loc) => {
    if (loc?.start?.cfi) {
      fetch('/mansion/personal/' + encodeURIComponent(fileId) + '/position', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ position: loc.start.cfi }),
      });
      if (loc.start.percentage != null) {
        locEl.textContent = Math.round(loc.start.percentage * 100) + '%';
      }
    }
  });

  document.getElementById('r-prev').onclick = () => rendition.prev();
  document.getElementById('r-next').onclick = () => rendition.next();
  document.getElementById('r-bigger').onclick = () => { fontSize = Math.min(180, fontSize + 10); applySize(); };
  document.getElementById('r-smaller').onclick = () => { fontSize = Math.max(70, fontSize - 10); applySize(); };
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft') rendition.prev();
    if (e.key === 'ArrowRight') rendition.next();
  });

  // ──────── Highlights (epub.js annotations API) ────────
  // epub.js gives us .annotations.highlight(cfi, ...) and the iframe's
  // 'selected' event for new selections. We persist via /api/marks.
  const highlightsForBook = [];

  async function loadAndPaintHighlights() {
    try {
      const r = await fetch('/mansion/api/marks/highlights/personal_file/' + encodeURIComponent(fileId));
      if (!r.ok) return;
      const data = await r.json();
      (data.highlights || []).forEach(h => {
        try {
          rendition.annotations.highlight(h.cfi, { id: h.id }, undefined, 'mansion-hl', { fill: 'rgba(176,147,90,0.22)' });
          highlightsForBook.push(h);
        } catch (e) { /* invalid CFI — skip silently */ }
      });
    } catch (e) { console.warn('highlights load failed', e); }
  }

  rendition.on('selected', async (cfiRange, contents) => {
    const sel = contents.window.getSelection();
    const text = sel ? sel.toString().trim() : '';
    if (!text || text.length < 2 || text.length > 4000) return;
    if (!confirm('Highlight this passage?')) {
      try { sel.removeAllRanges(); } catch {}
      return;
    }
    try {
      const r = await fetch('/mansion/api/marks/highlights/personal_file/' + encodeURIComponent(fileId), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ cfi: cfiRange, text }),
      });
      if (!r.ok) {
        if (r.status === 401) alert('Sign in to highlight.');
        else if (r.status === 404) alert('We could not find this file in your library.');
        else alert('Could not save the highlight.');
        return;
      }
      const { id } = await r.json();
      rendition.annotations.highlight(cfiRange, { id }, undefined, 'mansion-hl', { fill: 'rgba(176,147,90,0.22)' });
      highlightsForBook.push({ id, cfi: cfiRange, text });
      try { sel.removeAllRanges(); } catch {}
    } catch (e) { console.error(e); }
  });
})();
</script>
`;
}

// ───── PDF reader (pdf.js viewer via CDN) ─────
function renderPdfReader(f, fileUrl) {
  const startPage = parseInt(f.last_position || '1', 10) || 1;
  return `
<div class="reader-shell">
  <header class="reader-bar">
    <a class="reader-back" href="/mansion/personal">← Personal Library</a>
    <span class="reader-title">${escapeHtml(f.title)}</span>
    <div class="reader-controls">
      <button class="reader-ctl" id="r-prev">‹</button>
      <span class="reader-ctl reader-page" id="r-page">1 / 1</span>
      <button class="reader-ctl" id="r-next">›</button>
      <button class="reader-ctl" id="r-zoom-out">−</button>
      <button class="reader-ctl" id="r-zoom-in">+</button>
    </div>
  </header>
  <div id="r-pdf-viewer"></div>
  <footer class="reader-foot"><span id="r-loc"></span></footer>
</div>

<style>
body.surface-personal { background: #2a2520; }
.mansion-header, .mansion-footer { display: none; }
.mansion-main { max-width: none; padding: 0; }
.reader-shell { min-height: 100vh; display: flex; flex-direction: column; background: #2a2520; }
.reader-bar {
  display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
  padding: 12px 22px; background: #1a1510; color: #d4c89a;
  position: sticky; top: 0; z-index: 10; border-bottom: 1px solid rgba(212,200,154,0.15);
  font-family: var(--sans); font-size: 13px;
}
.reader-back { color: #d4c89a; font-family: var(--serif-old); font-style: italic; font-size: 14px; justify-self: start; }
.reader-back:hover { color: #fff; }
.reader-title { font-family: var(--serif-display); font-size: 17px; color: #fff; justify-self: center; }
.reader-controls { display: flex; gap: 4px; justify-self: end; }
.reader-ctl { background: transparent; border: 1px solid rgba(212,200,154,0.25); padding: 6px 12px; font-family: var(--sans); font-size: 13px; cursor: pointer; color: #d4c89a; }
.reader-ctl:hover { color: #fff; border-color: #d4c89a; }
.reader-page { background: rgba(0,0,0,0.3); cursor: default; min-width: 80px; text-align: center; }
#r-pdf-viewer { flex: 1; padding: 24px; display: flex; align-items: flex-start; justify-content: center; overflow: auto; }
#r-pdf-viewer canvas { box-shadow: 0 4px 30px rgba(0,0,0,0.45); display: block; }
.reader-foot { padding: 8px 22px; background: #1a1510; color: rgba(212,200,154,0.6); font-family: var(--sans); font-size: 11px; text-align: center; }
@media (max-width: 700px) { .reader-bar { grid-template-columns: 1fr; gap: 6px; } .reader-title { display: none; } }
</style>

<script src="https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.min.mjs" type="module"></script>
<style>
  /* PDF text layer for selection + highlights */
  .pdf-page-wrap { position: relative; display: inline-block; }
  .pdf-text-layer {
    position: absolute; left: 0; top: 0; right: 0; bottom: 0;
    line-height: 1; opacity: 0.2;  /* invisible-ish — we just want selection */
    overflow: hidden; pointer-events: auto;
  }
  .pdf-text-layer span, .pdf-text-layer br {
    color: transparent; position: absolute; white-space: pre;
    cursor: text; transform-origin: 0% 0%;
  }
  .pdf-text-layer ::selection { background: rgba(176, 147, 90, 0.35); }
  .pdf-hl-layer {
    position: absolute; left: 0; top: 0; right: 0; bottom: 0;
    pointer-events: none;
  }
  .pdf-hl-rect {
    position: absolute;
    background: rgba(176, 147, 90, 0.30);
    border-bottom: 1.5px solid rgba(176, 147, 90, 0.7);
    pointer-events: auto; cursor: pointer;
  }
  .pdf-hl-btn {
    position: absolute; z-index: 50;
    background: #1a1510; color: #d4c89a;
    font-family: 'Inter', sans-serif; font-size: 12px; letter-spacing: 0.5px;
    text-transform: uppercase; padding: 7px 14px;
    border: 1px solid rgba(212,200,154,0.4); cursor: pointer; user-select: none;
    box-shadow: 0 4px 14px -4px rgba(0,0,0,0.5);
  }
  .pdf-hl-btn:hover { background: #d4c89a; color: #1a1510; }
</style>
<script type="module">
  import * as pdfjsLib from 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.min.mjs';
  pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.0.379/build/pdf.worker.min.mjs';

  const fileUrl = ${JSON.stringify(fileUrl)};
  const fileId  = ${JSON.stringify(f.id)};
  const viewer  = document.getElementById('r-pdf-viewer');
  const pageLbl = document.getElementById('r-page');
  const locEl   = document.getElementById('r-loc');

  let pdf = null;
  let currentPage = ${startPage};
  let scale = parseFloat(localStorage.getItem('mansion.personal.pdfscale') || '1.3');

  // Highlights cache: { [pageNum]: [{id, page, rects: [{x,y,w,h}], text}, ...] }
  let allHighlights = [];

  async function loadHighlights() {
    try {
      const r = await fetch('/mansion/api/marks/highlights/personal_file/' + encodeURIComponent(fileId));
      if (!r.ok) return;
      const data = await r.json();
      allHighlights = (data.highlights || []).map(h => {
        // CFI format: 'pdf:page:[{x,y,w,h},...]'
        const m = String(h.cfi).match(/^pdf:(\\d+):(.+)$/);
        if (!m) return null;
        try {
          return { id: h.id, page: parseInt(m[1], 10), rects: JSON.parse(m[2]), text: h.text };
        } catch { return null; }
      }).filter(Boolean);
    } catch (e) { console.warn('hl load', e); }
  }

  async function load() {
    pdf = await pdfjsLib.getDocument({ url: fileUrl }).promise;
    if (currentPage > pdf.numPages) currentPage = 1;
    await loadHighlights();
    await render();
  }

  async function render() {
    const page = await pdf.getPage(currentPage);
    const viewport = page.getViewport({ scale });

    const wrap = document.createElement('div');
    wrap.className = 'pdf-page-wrap';

    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    canvas.style.display = 'block';
    wrap.appendChild(canvas);

    // text layer for selection
    const textLayerDiv = document.createElement('div');
    textLayerDiv.className = 'pdf-text-layer';
    textLayerDiv.style.width = canvas.width + 'px';
    textLayerDiv.style.height = canvas.height + 'px';
    wrap.appendChild(textLayerDiv);

    // highlight overlay layer
    const hlLayer = document.createElement('div');
    hlLayer.className = 'pdf-hl-layer';
    hlLayer.style.width = canvas.width + 'px';
    hlLayer.style.height = canvas.height + 'px';
    wrap.appendChild(hlLayer);

    viewer.innerHTML = '';
    viewer.appendChild(wrap);

    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;

    // Render the text layer (pdf.js >= 4 ships TextLayer class)
    const textContent = await page.getTextContent();
    const TextLayerCls = pdfjsLib.TextLayer;
    if (TextLayerCls) {
      const tl = new TextLayerCls({ textContentSource: textContent, container: textLayerDiv, viewport });
      await tl.render();
    } else {
      // fallback: simple span placement
      textContent.items.forEach(it => {
        const span = document.createElement('span');
        span.textContent = it.str;
        const tx = pdfjsLib.Util.transform(viewport.transform, it.transform);
        span.style.left = tx[4] + 'px';
        span.style.top = (tx[5] - it.height * scale) + 'px';
        span.style.fontSize = (it.height * scale) + 'px';
        textLayerDiv.appendChild(span);
      });
    }

    paintHighlightsOnPage(hlLayer);

    pageLbl.textContent = currentPage + ' / ' + pdf.numPages;
    locEl.textContent = 'Page ' + currentPage + ' of ' + pdf.numPages;
    fetch('/mansion/personal/' + encodeURIComponent(fileId) + '/position', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ position: String(currentPage) }),
    });

    setupSelectionToHighlight(textLayerDiv, hlLayer);
  }

  function paintHighlightsOnPage(hlLayer) {
    const onThisPage = allHighlights.filter(h => h.page === currentPage);
    for (const h of onThisPage) {
      for (const r of h.rects) {
        const div = document.createElement('div');
        div.className = 'pdf-hl-rect';
        div.style.left = r.x + 'px';
        div.style.top = r.y + 'px';
        div.style.width = r.w + 'px';
        div.style.height = r.h + 'px';
        div.title = h.text.slice(0, 80) + (h.text.length > 80 ? '…' : '');
        div.dataset.hid = h.id;
        div.addEventListener('click', async () => {
          if (!confirm('Remove this highlight?')) return;
          await fetch('/mansion/api/marks/highlights/' + encodeURIComponent(h.id), { method: 'DELETE' });
          allHighlights = allHighlights.filter(x => x.id !== h.id);
          render();
        });
        hlLayer.appendChild(div);
      }
    }
  }

  function setupSelectionToHighlight(textLayerDiv, hlLayer) {
    let pending = null;

    function clearBtn() {
      const b = document.getElementById('pdf-hl-btn');
      if (b) b.remove();
      pending = null;
    }

    document.addEventListener('mousedown', (e) => {
      if (e.target.id !== 'pdf-hl-btn') clearBtn();
    });

    textLayerDiv.addEventListener('mouseup', () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) { clearBtn(); return; }
      const text = sel.toString().trim();
      if (text.length < 2 || text.length > 4000) { clearBtn(); return; }
      const range = sel.getRangeAt(0);
      // Make sure the range is INSIDE the text layer
      if (!textLayerDiv.contains(range.startContainer) || !textLayerDiv.contains(range.endContainer)) { clearBtn(); return; }

      // Compute rects relative to the page wrapper
      const wrapRect = textLayerDiv.getBoundingClientRect();
      const rects = Array.from(range.getClientRects())
        .filter(r => r.width > 0 && r.height > 0)
        .map(r => ({
          x: Math.round(r.left - wrapRect.left),
          y: Math.round(r.top - wrapRect.top),
          w: Math.round(r.width),
          h: Math.round(r.height),
        }));
      if (!rects.length) { clearBtn(); return; }

      pending = { text, rects };

      // Show 'Highlight' button just above the selection
      const last = rects[0];
      const btn = document.createElement('button');
      btn.id = 'pdf-hl-btn';
      btn.className = 'pdf-hl-btn';
      btn.textContent = '✎ Highlight';
      btn.style.left = (last.x) + 'px';
      btn.style.top = (last.y - 36) + 'px';
      btn.addEventListener('click', async () => {
        if (!pending) return;
        const cfi = 'pdf:' + currentPage + ':' + JSON.stringify(pending.rects);
        try {
          const r = await fetch('/mansion/api/marks/highlights/personal_file/' + encodeURIComponent(fileId), {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ cfi, text: pending.text }),
          });
          if (!r.ok) {
            if (r.status === 401) alert('Sign in to highlight.');
            else alert('Could not save the highlight.');
            return;
          }
          const { id } = await r.json();
          allHighlights.push({ id, page: currentPage, rects: pending.rects, text: pending.text });
          window.getSelection().removeAllRanges();
          clearBtn();
          // re-render the highlight overlay
          hlLayer.innerHTML = '';
          paintHighlightsOnPage(hlLayer);
        } catch (e) { console.error(e); alert('Network error'); }
      });
      // Append to wrapper so coords are relative to it
      textLayerDiv.parentElement.appendChild(btn);
    });
  }

  document.getElementById('r-prev').onclick = () => { if (currentPage > 1) { currentPage--; render(); } };
  document.getElementById('r-next').onclick = () => { if (pdf && currentPage < pdf.numPages) { currentPage++; render(); } };
  document.getElementById('r-zoom-in').onclick = () => { scale = Math.min(3, scale + 0.2); localStorage.setItem('mansion.personal.pdfscale', scale); render(); };
  document.getElementById('r-zoom-out').onclick = () => { scale = Math.max(0.5, scale - 0.2); localStorage.setItem('mansion.personal.pdfscale', scale); render(); };

  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowLeft') { if (currentPage > 1) { currentPage--; render(); } }
    if (e.key === 'ArrowRight') { if (pdf && currentPage < pdf.numPages) { currentPage++; render(); } }
  });

  load().catch(e => { viewer.innerHTML = '<p style="color:#d4c89a; font-family: var(--serif-old); font-style: italic; padding: 32px;">Failed to open this PDF: ' + e.message + '</p>'; });
</script>
`;
}

export default router;
