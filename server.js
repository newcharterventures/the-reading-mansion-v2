// server.js — The Reading Mansion
// Node + Express + SQLite. Static assets at /css, /js, /img.
// Mounted at /mansion via nginx in production, served at /mansion locally too.

import express from 'express';
import session from 'express-session';
import SQLiteStoreFactory from 'better-sqlite3-session-store';
import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import db, { getUser } from './lib/db.js';

const SQLiteStore = SQLiteStoreFactory(session);
const sessionDb = new Database(path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'sessions.db'));
import todayRouter      from './routes/today.js';
import lodestarRouter   from './routes/lodestar.js';
import wanderingsRouter from './routes/wanderings.js';
import holdingsRouter   from './routes/holdings.js';
import authRouter       from './routes/auth.js';
import checkoutRouter   from './routes/checkout.js';
import accountRouter    from './routes/account.js';
import pageRouter       from './routes/page.js';
import marksRouter      from './routes/marks.js';
import quillRouter      from './routes/quill.js';
import aboutRouter      from './routes/about.js';
import supportRouter    from './routes/support.js';
import { getPatronSummary } from './lib/db.js';
import personalRouter   from './routes/personal.js';
import seoRouter        from './routes/seo.js';
import adminRouter      from './routes/admin.js';
import searchRouter     from './routes/search.js';
import stoaAudioRouter  from './routes/stoa-audio.js';
import analyticsRouter  from './routes/analytics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT ? Number(process.env.PORT) : 3032;
const PREFIX = '/mansion';

const app = express();

// trust the nginx proxy for correct req.protocol / req.ip
app.set('trust proxy', 1);

// IMPORTANT: the Stripe webhook needs the raw request body to verify the
// signature, so we mount it BEFORE the JSON / urlencoded parsers below.
// The route inside checkoutRouter declares its own express.raw() handler.
app.use('/webhooks/stripe', checkoutRouter);

app.use(express.urlencoded({ extended: false }));
app.use(express.json({ limit: '2mb' }));

app.use(session({
  name: 'mansion.sid',
  store: new SQLiteStore({
    client: sessionDb,
    expired: { clear: true, intervalMs: 15 * 60 * 1000 }, // sweep every 15min
  }),
  secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
  },
}));

// hydrate req.user from the session (auth middleware populates session.userId).
// User identity + subscription state come from the SHARED accounts DB.
app.use((req, res, next) => {
  req.user = req.session?.userId ? getUser(req.session.userId) : null;
  next();
});

// strip nginx prefix when present so route paths stay clean
app.use((req, res, next) => {
  if (req.url.startsWith(PREFIX)) req.url = req.url.slice(PREFIX.length) || '/';
  next();
});

// static
app.use(express.static(path.join(__dirname, 'public'), {
  maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) res.setHeader('cache-control', 'no-cache');
  },
}));

// health
app.get('/health', (req, res) => res.json({ ok: true, ts: Date.now() }));

// routes
app.use('/',           todayRouter);
app.use('/lodestar',   lodestarRouter);
app.use('/wanderings', wanderingsRouter);
app.use('/',           pageRouter);
app.use('/',           marksRouter);
app.use('/',           quillRouter);
app.use('/',           aboutRouter);
app.use('/support',    supportRouter);

// Patron summary endpoint (public, no PII) for the progress bar.
app.get('/api/patrons/summary', (req, res) => {
  const site = String(req.query.site || 'mansion').toLowerCase();
  if (site !== 'kalopaideia' && site !== 'mansion') {
    return res.status(400).json({ error: 'unknown site' });
  }
  try {
    res.json(getPatronSummary(site));
  } catch (e) {
    console.error('[patrons/summary]', e);
    res.status(500).json({ error: 'internal' });
  }
});
app.use('/',           personalRouter);
app.use('/',           seoRouter);
app.use('/',           adminRouter);
app.use('/',           searchRouter);
app.use('/',           stoaAudioRouter);
app.use('/',           analyticsRouter);
app.use('/',           holdingsRouter);
app.use('/',           accountRouter);
app.use('/',           authRouter);
app.use('/',           checkoutRouter);

// 404
app.use((req, res) => {
  res.status(404).send(`<!doctype html><html><head><meta charset="utf-8"><title>Not found</title>
<link rel="stylesheet" href="/mansion/css/app.css"></head><body>
<main class="mansion-main"><h1 class="page-title">Not found</h1>
<p class="page-subtitle">That door doesn't open.</p>
<a class="btn" href="/mansion/">← Today</a></main></body></html>`);
});

// error
app.use((err, req, res, next) => {
  console.error('[mansion error]', err);
  res.status(500).send('Something went wrong.');
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`The Reading Mansion is open on http://127.0.0.1:${PORT}${PREFIX}/`);
});
