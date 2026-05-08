// routes/stoa-audio.js — serve Stoa per-line audio from Paideia's data dir.
//
// We don't duplicate the 126 MB of MP3s; we read them straight off disk
// at PAIDEIA_LIBRARY_AUDIO_DIR. Paideia's pipeline keeps them fresh.
//
// Endpoints:
//   GET /wanderings/stoa-audio/:textId/:line.mp3
//        -> public for the first 5 lines (preview), gated for the rest
//
//   GET /api/stoa-word-audio/:lang/:word.mp3
//        -> word-level audio (proxies to Paideia's /paideia/api/word-audio)

import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { stoaById } from '../lib/catalog.js';
import { hasStoaAccess } from '../lib/db.js';

const PAIDEIA_AUDIO_DIR = process.env.PAIDEIA_LIBRARY_AUDIO_DIR
  || '/home/jae/.openclaw/workspace/paideia/data/library-audio';

const router = Router();

router.get('/wanderings/stoa-audio/:textId/:line.mp3', (req, res) => {
  const textId = String(req.params.textId).replace(/[^a-z0-9-]/g, '');
  const lineRaw = String(req.params.line).replace(/[^a-zA-Z0-9]/g, '');
  if (!textId || !lineRaw) return res.status(404).send('not found');

  // Preview rule: first 5 lines are always playable (matches the text preview).
  const lineN = parseInt(lineRaw, 10);
  const isPreviewLine = Number.isFinite(lineN) && lineN >= 1 && lineN <= 5;

  if (!isPreviewLine) {
    // gate behind ownership
    const w = stoaById(textId);
    if (!w) return res.status(404).send('unknown work');
    if (!hasStoaAccess(req.user, w)) return res.status(403).send('not entitled');
  }

  const fp = path.join(PAIDEIA_AUDIO_DIR, textId, `${lineRaw.toLowerCase()}.mp3`);
  if (!fs.existsSync(fp)) return res.status(404).send('audio not yet generated');

  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.setHeader('Accept-Ranges', 'bytes');

  const stat = fs.statSync(fp);
  const range = req.headers.range;
  if (range) {
    const m = range.match(/bytes=(\d+)-(\d*)/);
    if (m) {
      const start = parseInt(m[1], 10);
      const end = m[2] ? parseInt(m[2], 10) : stat.size - 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      res.setHeader('Content-Length', end - start + 1);
      return fs.createReadStream(fp, { start, end }).pipe(res);
    }
  }
  res.setHeader('Content-Length', stat.size);
  fs.createReadStream(fp).pipe(res);
});

// Word-audio proxy: forwards to Paideia's API. Paideia generates audio
// on demand (cached after first request) so this works for any word.
router.get('/api/stoa-word-audio/:lang/:word.mp3', async (req, res) => {
  const lang = String(req.params.lang).replace(/[^a-z]/g, '');
  const word = req.params.word;
  if (!lang || !word) return res.status(404).send('not found');
  try {
    const upstream = `http://127.0.0.1:3026/paideia/api/word-audio/${encodeURIComponent(lang)}/${encodeURIComponent(word)}.mp3`;
    const r = await fetch(upstream);
    if (!r.ok) return res.status(r.status).send('audio unavailable');
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    const buf = Buffer.from(await r.arrayBuffer());
    res.send(buf);
  } catch (e) {
    res.status(502).send('audio service unavailable');
  }
});

export default router;
