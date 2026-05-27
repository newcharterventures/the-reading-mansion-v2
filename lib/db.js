// lib/db.js — two SQLite files, attached together.
//
//   data/shared/accounts.db  — users, holdings, subscriptions, stripe_*
//                              shared with Kalopaideia (one wallet, two sites)
//   data/mansion.db          — Mansion-specific: manuscripts, user prefs
//
// Both databases are opened by the Mansion. The shared one is also opened
// by Kalopaideia. ATTACH DATABASE makes cross-DB joins possible if needed.
//
// SQLite at v1; trivial to migrate to one Postgres with two schemas later.

import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname  = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR   = path.join(__dirname, '..', 'data');
const SHARED_DIR = path.join(DATA_DIR, 'shared');
const ACCOUNTS_PATH = path.join(SHARED_DIR, 'accounts.db');
const MANSION_PATH  = path.join(DATA_DIR, 'mansion.db');

if (!fs.existsSync(DATA_DIR))   fs.mkdirSync(DATA_DIR,   { recursive: true });
if (!fs.existsSync(SHARED_DIR)) fs.mkdirSync(SHARED_DIR, { recursive: true });

// ─────────────────────────────────────────────────────────────────
// Shared accounts DB (the wallet)
// ─────────────────────────────────────────────────────────────────
const accounts = new Database(ACCOUNTS_PATH);
accounts.pragma('journal_mode = WAL');
accounts.pragma('foreign_keys = ON');
accounts.pragma('synchronous = NORMAL');

accounts.exec(`
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,           -- supabase auth user id (uuid)
  email           TEXT UNIQUE NOT NULL,
  display_name    TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  -- last touched on either site (for analytics, not auth)
  last_seen_at    TEXT
);

CREATE TABLE IF NOT EXISTS stripe_customers (
  user_id              TEXT PRIMARY KEY,
  stripe_customer_id   TEXT UNIQUE NOT NULL,
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS subscriptions (
  user_id                TEXT PRIMARY KEY,
  stripe_subscription_id TEXT UNIQUE,
  status                 TEXT,           -- 'active' | 'canceled' | 'past_due' | 'incomplete'
  tier                   TEXT,           -- 'classics_monthly' (one tier at v1)
  current_period_end     TEXT,
  cancel_at_period_end   INTEGER NOT NULL DEFAULT 0,
  updated_at             TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS holdings (
  -- everything the user owns. One row per (user, kind, id) tuple.
  user_id        TEXT NOT NULL,
  product_kind   TEXT NOT NULL,        -- 'lodestar_book' | 'stoa_book'
  product_id     TEXT NOT NULL,        -- e.g. 'wuthering-heights' or 'iliad-book-1'
  acquired_at    TEXT NOT NULL DEFAULT (datetime('now')),
  -- optional reading state, updated by whichever site the user is reading on
  last_read_at   TEXT,
  progress_pct   REAL DEFAULT 0,
  last_cfi       TEXT,
  last_chapter_idx INTEGER,            -- Lodestar chapter index (0-based)
  PRIMARY KEY (user_id, product_kind, product_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS stripe_events (
  -- idempotency log: every event id we've successfully processed at either site
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ────────────────────────────────────────────────────────────────
-- Patron / sponsor contributions (Jae 2026-05-20).
-- Distinct from the subscriptions table which gates product access.
-- Patron contributions are extra, voluntary, and NOT tied to
-- entitlements. One Stripe customer can be both subscriber AND patron.
-- The site column tags which storefront the contribution came from
-- (kalopaideia or mansion) so we can render per-site progress bars
-- without parsing product names.
-- ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS patron_events (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  stripe_event_id    TEXT NOT NULL,                       -- dedupe key
  site               TEXT NOT NULL,                       -- 'kalopaideia' | 'mansion'
  tier               TEXT NOT NULL,                       -- 'reader' | 'scholar' | 'patron' | 'onetime'
  amount_cents       INTEGER NOT NULL,
  currency           TEXT NOT NULL DEFAULT 'usd',
  recurring          INTEGER NOT NULL DEFAULT 0,          -- 0 = one-time, 1 = subscription
  stripe_customer_id TEXT,
  email              TEXT,                                -- for receipts, may be null
  occurred_at        TEXT NOT NULL DEFAULT (datetime('now')),
  raw_kind           TEXT NOT NULL                        -- which Stripe event type (checkout.session.completed, invoice.paid, etc.)
);

CREATE INDEX IF NOT EXISTS idx_patron_events_site ON patron_events(site, occurred_at);
CREATE INDEX IF NOT EXISTS idx_patron_events_customer ON patron_events(stripe_customer_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_patron_events_stripe_id ON patron_events(stripe_event_id);

CREATE INDEX IF NOT EXISTS idx_holdings_user ON holdings(user_id);
CREATE INDEX IF NOT EXISTS idx_subs_status ON subscriptions(status);

-- ────────────────────────────────────────────────────────────────
-- Reading & learning analytics (Jae 2026-05-12; opt-out model).
-- Stored in the SHARED accounts.db so both Mansion and Paideia write
-- to one place and the admin dashboard can join across sites.
-- All foreign keys cascade on user deletion (GDPR right-to-erase).
-- ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS analytics_sessions (
  id              TEXT PRIMARY KEY,          -- uuid (client-generated)
  user_id         TEXT NOT NULL,
  site            TEXT NOT NULL,             -- 'paideia' | 'mansion'
  surface         TEXT,                      -- 'reader' | 'language' | 'library' | 'stoa' | 'plates' | ...
  context_id      TEXT,                      -- bookId / languageKey / library text id
  started_at      TEXT NOT NULL,
  ended_at        TEXT,                      -- null while open
  duration_ms     INTEGER,                   -- filled on end
  pages_turned    INTEGER NOT NULL DEFAULT 0,
  words_read      INTEGER NOT NULL DEFAULT 0,
  device          TEXT,                      -- 'mobile' | 'desktop' | 'tablet'
  user_agent      TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_a_sessions_user ON analytics_sessions(user_id, started_at);
CREATE INDEX IF NOT EXISTS idx_a_sessions_site ON analytics_sessions(site, started_at);
CREATE INDEX IF NOT EXISTS idx_a_sessions_open ON analytics_sessions(user_id, ended_at) WHERE ended_at IS NULL;

CREATE TABLE IF NOT EXISTS analytics_events (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id         TEXT NOT NULL,
  session_id      TEXT,                      -- nullable; some events are session-less
  site            TEXT NOT NULL,
  event_type      TEXT NOT NULL,             -- lesson_view, word_seen, word_tooltip, etc.
  payload         TEXT,                      -- JSON blob, schema per event_type
  occurred_at     TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_a_events_user_time ON analytics_events(user_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_a_events_type ON analytics_events(event_type, occurred_at);
CREATE INDEX IF NOT EXISTS idx_a_events_site ON analytics_events(site, occurred_at);

CREATE TABLE IF NOT EXISTS analytics_daily (
  user_id         TEXT NOT NULL,
  date            TEXT NOT NULL,             -- YYYY-MM-DD (UTC)
  site            TEXT NOT NULL,
  total_minutes   INTEGER NOT NULL DEFAULT 0,
  pages_read      INTEGER NOT NULL DEFAULT 0,
  words_read      INTEGER NOT NULL DEFAULT 0,
  sessions_count  INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date, site),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_a_daily_date ON analytics_daily(date, site);

CREATE TABLE IF NOT EXISTS analytics_prefs (
  user_id              TEXT PRIMARY KEY,
  tracking_enabled     INTEGER NOT NULL DEFAULT 1,   -- 1 = opt-in (default), 0 = opted out
  daily_goal_minutes   INTEGER NOT NULL DEFAULT 30,
  banner_dismissed_at  TEXT,
  updated_at           TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
`);

// ─────────────────────────────────────────────────────────────────
// Mansion-specific DB
// ─────────────────────────────────────────────────────────────────
const mansion = new Database(MANSION_PATH);
mansion.pragma('journal_mode = WAL');
mansion.pragma('foreign_keys = ON');
mansion.pragma('synchronous = NORMAL');

mansion.exec(`
CREATE TABLE IF NOT EXISTS user_prefs (
  -- one row per user, Mansion-side preferences
  user_id        TEXT PRIMARY KEY,         -- foreign reference (no FK because shared DB)
  current_book_id TEXT,
  current_mood    TEXT DEFAULT 'silent',
  reader_font_family TEXT DEFAULT 'Lora',
  reader_font_size   INTEGER DEFAULT 18,
  reader_line_height REAL DEFAULT 1.7,
  reader_max_width   INTEGER DEFAULT 64,
  reader_theme       TEXT DEFAULT 'paper',
  audio_enabled      INTEGER NOT NULL DEFAULT 1,
  audio_volume       REAL DEFAULT 0.5,
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS highlights (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL,
  product_kind   TEXT NOT NULL,
  product_id     TEXT NOT NULL,
  cfi            TEXT NOT NULL,
  text           TEXT NOT NULL,
  color          TEXT NOT NULL DEFAULT 'amber',
  note           TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bookmarks (
  id             TEXT PRIMARY KEY,
  user_id        TEXT NOT NULL,
  product_kind   TEXT NOT NULL,
  product_id     TEXT NOT NULL,
  cfi            TEXT NOT NULL,
  note           TEXT,
  created_at     TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS manuscripts (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  title      TEXT NOT NULL DEFAULT 'Untitled',
  body_md    TEXT NOT NULL DEFAULT '',
  word_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS personal_files (
  -- User-uploaded EPUB / PDF files. Free, private, owned by the user.
  -- Files live on disk at data/personal-files/<user_id>/<file_id>.<ext>
  id          TEXT PRIMARY KEY,
  user_id     TEXT NOT NULL,
  title       TEXT NOT NULL,
  author      TEXT,
  format      TEXT NOT NULL,                 -- 'epub' | 'pdf'
  size_bytes  INTEGER NOT NULL,
  storage_path TEXT NOT NULL,                -- absolute path on disk
  added_at    TEXT NOT NULL DEFAULT (datetime('now')),
  last_opened_at TEXT,
  last_position TEXT                          -- CFI (epub) or page number (pdf)
);

CREATE INDEX IF NOT EXISTS idx_highlights_book ON highlights(user_id, product_kind, product_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_book ON bookmarks(user_id, product_kind, product_id);
CREATE INDEX IF NOT EXISTS idx_manuscripts_user ON manuscripts(user_id);
CREATE INDEX IF NOT EXISTS idx_personal_files_user ON personal_files(user_id);
`);

// Default export = mansion (used by routes that touch Mansion-only tables)
export default mansion;
// Named export for the shared DB
export { accounts };

// ─── helpers ─────────────────────────────────────────────────────
// All helpers below operate on the SHARED DB unless noted otherwise.

export function findOrCreateUser({ id, email, display_name }) {
  const existing = accounts.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (existing) {
    if (existing.email !== email || existing.display_name !== display_name) {
      accounts.prepare('UPDATE users SET email = ?, display_name = ?, last_seen_at = datetime(\'now\') WHERE id = ?')
        .run(email, display_name || existing.display_name, id);
    } else {
      accounts.prepare('UPDATE users SET last_seen_at = datetime(\'now\') WHERE id = ?').run(id);
    }
    return existing;
  }
  accounts.prepare(`INSERT INTO users (id, email, display_name, last_seen_at) VALUES (?, ?, ?, datetime('now'))`)
    .run(id, email, display_name || null);
  // grant gateway book on signup
  accounts.prepare(`INSERT OR IGNORE INTO holdings (user_id, product_kind, product_id) VALUES (?, 'stoa_book', 'odyssey-book-1')`)
    .run(id);
  return accounts.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function getUser(userId) {
  if (!userId) return null;
  const u = accounts.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!u) return null;
  // attach subscription cache
  const sub = accounts.prepare('SELECT * FROM subscriptions WHERE user_id = ?').get(userId);
  return {
    ...u,
    sub_status: sub?.status || null,
    sub_tier: sub?.tier || null,
    sub_period_end: sub?.current_period_end || null,
    stripe_subscription_id: sub?.stripe_subscription_id || null,
  };
}

export function userOwns(userId, kind, id) {
  if (!userId) return false;
  return !!accounts.prepare('SELECT 1 FROM holdings WHERE user_id = ? AND product_kind = ? AND product_id = ?')
    .get(userId, kind, id);
}

export function hasStoaAccess(user, book) {
  if (!user) return book?.is_gateway === true;
  if (book?.is_gateway) return true;
  if (userOwns(user.id, 'stoa_book', book.id)) return true;
  if (user.sub_status === 'active') return true;
  return false;
}

export function grantHolding(userId, kind, id) {
  accounts.prepare(`INSERT OR IGNORE INTO holdings (user_id, product_kind, product_id) VALUES (?, ?, ?)`)
    .run(userId, kind, id);
}

export function listHoldings(userId) {
  if (!userId) return [];
  return accounts.prepare('SELECT * FROM holdings WHERE user_id = ? ORDER BY last_read_at DESC, acquired_at DESC').all(userId);
}

export function getHolding(userId, kind, id) {
  if (!userId) return null;
  return accounts.prepare(
    'SELECT * FROM holdings WHERE user_id = ? AND product_kind = ? AND product_id = ?'
  ).get(userId, kind, id) || null;
}

export function saveReadingProgress(userId, kind, id, { chapterIdx = null, cfi = null, progressPct = null } = {}) {
  if (!userId) return false;
  // No-op insert if not owned (we only persist progress for things the user owns).
  const sets = ['last_read_at = datetime(\'now\')'];
  const vals = [];
  if (chapterIdx != null) { sets.push('last_chapter_idx = ?'); vals.push(chapterIdx); }
  if (cfi != null)        { sets.push('last_cfi = ?');         vals.push(cfi); }
  if (progressPct != null){ sets.push('progress_pct = ?');     vals.push(progressPct); }
  vals.push(userId, kind, id);
  const sql = `UPDATE holdings SET ${sets.join(', ')} WHERE user_id = ? AND product_kind = ? AND product_id = ?`;
  const r = accounts.prepare(sql).run(...vals);
  return r.changes > 0;
}

export function setSubscription({ userId, stripe_subscription_id, status, tier, current_period_end, cancel_at_period_end }) {
  accounts.prepare(`
    INSERT INTO subscriptions (user_id, stripe_subscription_id, status, tier, current_period_end, cancel_at_period_end, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(user_id) DO UPDATE SET
      stripe_subscription_id = excluded.stripe_subscription_id,
      status                 = excluded.status,
      tier                   = excluded.tier,
      current_period_end     = excluded.current_period_end,
      cancel_at_period_end   = excluded.cancel_at_period_end,
      updated_at             = datetime('now')
  `).run(userId, stripe_subscription_id, status, tier, current_period_end, cancel_at_period_end ? 1 : 0);
}

export function setStripeCustomer(userId, stripeCustomerId) {
  accounts.prepare(`
    INSERT INTO stripe_customers (user_id, stripe_customer_id) VALUES (?, ?)
    ON CONFLICT(user_id) DO UPDATE SET stripe_customer_id = excluded.stripe_customer_id
  `).run(userId, stripeCustomerId);
}

export function getStripeCustomer(userId) {
  if (!userId) return null;
  return accounts.prepare('SELECT stripe_customer_id FROM stripe_customers WHERE user_id = ?').get(userId)?.stripe_customer_id || null;
}

export function isStripeEventSeen(eventId) {
  return !!accounts.prepare('SELECT 1 FROM stripe_events WHERE id = ?').get(eventId);
}

export function markStripeEventSeen(eventId, type) {
  accounts.prepare('INSERT OR IGNORE INTO stripe_events (id, type) VALUES (?, ?)').run(eventId, type);
}

// ─────────────────────────────────────────────────────────────────
// Analytics — helpers (Jae 2026-05-12).
// All writes are best-effort: never throw to the request handler.
// Reads return safe empties when no data exists.
// ─────────────────────────────────────────────────────────────────

// Per-user preferences. Default-on with explicit row, so an opted-out user
// stays opted-out across sessions.
export function getAnalyticsPrefs(userId) {
  if (!userId) return null;
  const row = accounts.prepare(
    'SELECT tracking_enabled, daily_goal_minutes, banner_dismissed_at FROM analytics_prefs WHERE user_id = ?'
  ).get(userId);
  if (row) {
    return {
      tracking_enabled: !!row.tracking_enabled,
      daily_goal_minutes: row.daily_goal_minutes,
      banner_dismissed_at: row.banner_dismissed_at,
    };
  }
  // No row yet — default: tracking on, 30-min goal, banner not yet dismissed.
  return { tracking_enabled: true, daily_goal_minutes: 30, banner_dismissed_at: null };
}

export function setAnalyticsPrefs(userId, patch = {}) {
  if (!userId) return;
  const existing = accounts.prepare(
    'SELECT user_id FROM analytics_prefs WHERE user_id = ?'
  ).get(userId);
  if (!existing) {
    accounts.prepare(`
      INSERT INTO analytics_prefs (user_id, tracking_enabled, daily_goal_minutes, banner_dismissed_at, updated_at)
      VALUES (?, ?, ?, ?, datetime('now'))
    `).run(
      userId,
      patch.tracking_enabled === false ? 0 : 1,
      Number.isFinite(patch.daily_goal_minutes) ? patch.daily_goal_minutes : 30,
      patch.banner_dismissed_at || null,
    );
    return;
  }
  // PATCH: only update fields that were explicitly supplied.
  const sets = [];
  const args = [];
  if (typeof patch.tracking_enabled === 'boolean') {
    sets.push('tracking_enabled = ?');
    args.push(patch.tracking_enabled ? 1 : 0);
  }
  if (Number.isFinite(patch.daily_goal_minutes)) {
    sets.push('daily_goal_minutes = ?');
    args.push(patch.daily_goal_minutes);
  }
  if (patch.banner_dismissed_at !== undefined) {
    sets.push('banner_dismissed_at = ?');
    args.push(patch.banner_dismissed_at);
  }
  if (sets.length === 0) return;
  sets.push("updated_at = datetime('now')");
  args.push(userId);
  accounts.prepare(`UPDATE analytics_prefs SET ${sets.join(', ')} WHERE user_id = ?`).run(...args);
}

// Returns true if we should accept inbound analytics from this user.
// Checks the prefs row AND the DNT request header (server hardens client-side).
export function isAnalyticsAllowed(userId, dntHeader) {
  if (!userId) return false; // logged-in only per Jae 2026-05-12
  if (dntHeader === '1') return false; // honor Do-Not-Track
  const prefs = getAnalyticsPrefs(userId);
  return prefs ? prefs.tracking_enabled : true;
}

// Insert/upsert a session row. `id` is client-generated UUID; the server
// trusts it within a per-user namespace (a malicious client can only corrupt
// its own data).
export function upsertAnalyticsSession(userId, row) {
  if (!userId || !row || !row.id || !row.site || !row.started_at) return;
  accounts.prepare(`
    INSERT INTO analytics_sessions (
      id, user_id, site, surface, context_id,
      started_at, ended_at, duration_ms,
      pages_turned, words_read, device, user_agent
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      surface       = COALESCE(excluded.surface,       analytics_sessions.surface),
      context_id    = COALESCE(excluded.context_id,    analytics_sessions.context_id),
      ended_at      = COALESCE(excluded.ended_at,      analytics_sessions.ended_at),
      duration_ms   = COALESCE(excluded.duration_ms,   analytics_sessions.duration_ms),
      pages_turned  = MAX(analytics_sessions.pages_turned, excluded.pages_turned),
      words_read    = MAX(analytics_sessions.words_read,   excluded.words_read),
      device        = COALESCE(excluded.device,        analytics_sessions.device),
      user_agent    = COALESCE(excluded.user_agent,    analytics_sessions.user_agent)
    WHERE analytics_sessions.user_id = excluded.user_id
  `).run(
    String(row.id), userId, String(row.site), row.surface || null, row.context_id || null,
    String(row.started_at), row.ended_at || null,
    Number.isFinite(row.duration_ms) ? row.duration_ms : null,
    Math.max(0, Math.floor(row.pages_turned || 0)),
    Math.max(0, Math.floor(row.words_read || 0)),
    row.device || null, row.user_agent || null,
  );
}

// Insert a batch of events atomically. Each event must have at minimum
// {site, event_type}. Server stamps occurred_at if absent.
const _insertEventStmt = () => accounts.prepare(`
  INSERT INTO analytics_events (user_id, session_id, site, event_type, payload, occurred_at)
  VALUES (?, ?, ?, ?, ?, COALESCE(?, datetime('now')))
`);
export function insertAnalyticsEvents(userId, events) {
  if (!userId || !Array.isArray(events) || events.length === 0) return 0;
  const stmt = _insertEventStmt();
  const tx = accounts.transaction((rows) => {
    for (const e of rows) {
      if (!e || typeof e !== 'object') continue;
      if (!e.site || !e.event_type) continue;
      stmt.run(
        userId,
        e.session_id || null,
        String(e.site),
        String(e.event_type).slice(0, 64),
        e.payload != null ? JSON.stringify(e.payload).slice(0, 4000) : null,
        e.occurred_at || null,
      );
    }
  });
  tx(events);
  return events.length;
}

// Right-to-erase. Deletes everything analytics for the user. Used by the
// admin GDPR-style "delete analytics" endpoint AND the user's own
// account-deletion flow once that ships.
export function purgeAnalyticsForUser(userId) {
  if (!userId) return;
  const tx = accounts.transaction(() => {
    accounts.prepare('DELETE FROM analytics_events   WHERE user_id = ?').run(userId);
    accounts.prepare('DELETE FROM analytics_sessions WHERE user_id = ?').run(userId);
    accounts.prepare('DELETE FROM analytics_daily    WHERE user_id = ?').run(userId);
    accounts.prepare('DELETE FROM analytics_prefs    WHERE user_id = ?').run(userId);
  });
  tx();
}

// Right-to-export. Returns all of a user's analytics rows as a JSON-safe object.
export function exportAnalyticsForUser(userId) {
  if (!userId) return null;
  return {
    prefs: getAnalyticsPrefs(userId),
    sessions: accounts.prepare(
      'SELECT * FROM analytics_sessions WHERE user_id = ? ORDER BY started_at'
    ).all(userId),
    events: accounts.prepare(
      'SELECT id, session_id, site, event_type, payload, occurred_at FROM analytics_events WHERE user_id = ? ORDER BY occurred_at'
    ).all(userId),
    daily: accounts.prepare(
      'SELECT * FROM analytics_daily WHERE user_id = ? ORDER BY date'
    ).all(userId),
  };
}

// Dashboard summary — one server round-trip computes everything the user
// dashboard needs. Filter by site (optional) and a sliding window in days
// (default 30). Returns:
//   {
//     range: { from, to, days },
//     site: 'paideia' | 'mansion' | 'all',
//     totals: { sessions, total_minutes, pages_read, words_read, books_or_langs_touched },
//     today: { minutes, pages, words, sessions, goal_minutes, pct },
//     streak: { current, longest },
//     daily: [{ date, minutes, pages, words, sessions }, …]
//     averages: { minutes_per_session, pages_per_session, words_per_minute },
//     top: {
//       surfaces: [{ surface, sessions, minutes }, …],
//       contexts: [{ context_id, surface, sessions, minutes }, …],
//       event_types: [{ event_type, count }, …],
//     },
//     device_split: { desktop, mobile, tablet, unknown },
//     by_hour: [{ hour, sessions }] // 0..23 UTC heatmap helper
//   }
export function getAnalyticsSummary(userId, opts = {}) {
  if (!userId) return null;
  const site = opts.site && ['paideia','mansion'].includes(opts.site) ? opts.site : null;
  const days = Math.max(1, Math.min(365, Math.floor(opts.days || 30)));
  const today = new Date(); // UTC date math throughout
  const todayIso = today.toISOString().slice(0, 10);
  const from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - (days - 1)));
  const fromIso = from.toISOString();

  const siteFilter = site ? 'AND site = ?' : '';
  const siteArgs   = site ? [site] : [];

  // Sessions in range. Closed sessions only (have duration_ms). Open sessions
  // count as zero-minute occurrences so we still capture engagement.
  const sessionRows = accounts.prepare(`
    SELECT id, site, surface, context_id, started_at, ended_at, duration_ms,
           pages_turned, words_read, device, user_agent
    FROM analytics_sessions
    WHERE user_id = ? AND started_at >= ? ${siteFilter}
    ORDER BY started_at
  `).all(userId, fromIso, ...siteArgs);

  // Group into daily buckets.
  const dailyMap = new Map();
  let totalMinutes = 0, totalPages = 0, totalWords = 0;
  const hourCounts = new Array(24).fill(0);
  const deviceCounts = { desktop: 0, mobile: 0, tablet: 0, unknown: 0 };
  const surfaceMap = new Map(); // surface -> { sessions, minutes }
  const contextMap = new Map(); // ctxKey -> { context_id, surface, sessions, minutes }

  for (const s of sessionRows) {
    const date = (s.started_at || '').slice(0, 10);
    const minutes = (s.duration_ms || 0) / 60000;
    const pages = s.pages_turned || 0;
    const words = s.words_read || 0;
    totalMinutes += minutes;
    totalPages   += pages;
    totalWords   += words;

    const d = dailyMap.get(date) || { date, minutes: 0, pages: 0, words: 0, sessions: 0 };
    d.minutes  += minutes;
    d.pages    += pages;
    d.words    += words;
    d.sessions += 1;
    dailyMap.set(date, d);

    try { hourCounts[new Date(s.started_at).getUTCHours()] += 1; } catch {}
    const dev = (s.device && deviceCounts[s.device] !== undefined) ? s.device : 'unknown';
    deviceCounts[dev] += 1;

    if (s.surface) {
      const v = surfaceMap.get(s.surface) || { surface: s.surface, sessions: 0, minutes: 0 };
      v.sessions += 1; v.minutes += minutes;
      surfaceMap.set(s.surface, v);
    }
    if (s.context_id) {
      const k = `${s.surface || ''}|${s.context_id}`;
      const v = contextMap.get(k) || { surface: s.surface, context_id: s.context_id, sessions: 0, minutes: 0 };
      v.sessions += 1; v.minutes += minutes;
      contextMap.set(k, v);
    }
  }

  // Fill in zero-minute days for the full window so the chart isn't gappy.
  const daily = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + i));
    const iso = d.toISOString().slice(0, 10);
    const row = dailyMap.get(iso) || { date: iso, minutes: 0, pages: 0, words: 0, sessions: 0 };
    row.minutes = Math.round(row.minutes);
    daily.push(row);
  }

  // Streak — counted over UTC dates that appear in dailyMap (any activity ≥1 session).
  const activeDates = new Set([...dailyMap.keys()].filter((d) => (dailyMap.get(d)?.sessions || 0) > 0));
  function utcDateMinusDays(n) {
    const t = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - n * 86400000;
    return new Date(t).toISOString().slice(0, 10);
  }
  let currentStreak = 0;
  // Streak starts today OR yesterday (give 24h grace for tz quirks).
  if (activeDates.has(todayIso) || activeDates.has(utcDateMinusDays(1))) {
    let offset = activeDates.has(todayIso) ? 0 : 1;
    while (activeDates.has(utcDateMinusDays(offset))) {
      currentStreak += 1; offset += 1;
    }
  }
  // Longest streak across all-time (not just window) — extra query.
  let longestStreak = 0;
  {
    const allDatesRows = accounts.prepare(`
      SELECT DISTINCT substr(started_at, 1, 10) AS date
      FROM analytics_sessions
      WHERE user_id = ? ${siteFilter}
      ORDER BY date
    `).all(userId, ...siteArgs);
    const allDates = allDatesRows.map((r) => r.date);
    let run = allDates.length ? 1 : 0;
    for (let i = 1; i < allDates.length; i++) {
      const prev = Date.parse(allDates[i - 1] + 'T00:00:00Z');
      const curr = Date.parse(allDates[i]     + 'T00:00:00Z');
      const diff = (curr - prev) / 86400000;
      if (diff === 1) { run += 1; }
      else            { longestStreak = Math.max(longestStreak, run); run = 1; }
    }
    longestStreak = Math.max(longestStreak, run);
  }

  // Today.
  const todayRow = daily[daily.length - 1] || { minutes: 0, pages: 0, words: 0, sessions: 0 };
  const prefs = getAnalyticsPrefs(userId) || { daily_goal_minutes: 30 };
  const goal = Math.max(1, prefs.daily_goal_minutes || 30);
  const todayPct = Math.min(100, Math.round((todayRow.minutes / goal) * 100));

  // Averages.
  const totalSessions = sessionRows.length;
  const closedSessions = sessionRows.filter((s) => s.duration_ms).length;
  const avgMinutes = closedSessions ? totalMinutes / closedSessions : 0;
  const avgPages   = closedSessions ? totalPages   / closedSessions : 0;
  const wpm        = totalMinutes > 0 ? totalWords / totalMinutes : 0;

  // Top event types (window).
  const topEventTypes = accounts.prepare(`
    SELECT event_type, COUNT(*) AS count
    FROM analytics_events
    WHERE user_id = ? AND occurred_at >= ? ${siteFilter}
    GROUP BY event_type
    ORDER BY count DESC
    LIMIT 12
  `).all(userId, fromIso, ...siteArgs);

  // Sort + slice surface / context summaries.
  const surfaces = Array.from(surfaceMap.values())
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 10)
    .map((v) => ({ ...v, minutes: Math.round(v.minutes) }));
  const contexts = Array.from(contextMap.values())
    .sort((a, b) => b.minutes - a.minutes)
    .slice(0, 10)
    .map((v) => ({ ...v, minutes: Math.round(v.minutes) }));

  return {
    range: { from: fromIso, to: today.toISOString(), days },
    site: site || 'all',
    totals: {
      sessions: totalSessions,
      total_minutes: Math.round(totalMinutes),
      pages_read: totalPages,
      words_read: totalWords,
    },
    today: {
      minutes: todayRow.minutes,
      pages: todayRow.pages,
      words: todayRow.words,
      sessions: todayRow.sessions,
      goal_minutes: goal,
      pct: todayPct,
    },
    streak: { current: currentStreak, longest: longestStreak },
    daily,
    averages: {
      minutes_per_session: Math.round(avgMinutes),
      pages_per_session: Math.round(avgPages),
      words_per_minute: Math.round(wpm),
    },
    top: {
      surfaces,
      contexts,
      event_types: topEventTypes,
    },
    device_split: deviceCounts,
    by_hour: hourCounts.map((sessions, hour) => ({ hour, sessions })),
  };
}

// Admin-only sitewide analytics summary. Same shape as the user dashboard
// but aggregated across all users (anonymized — only counts, never user
// ids, in the returned object). Per Jae 2026-05-12.
export function getAdminAnalyticsSummary(opts = {}) {
  const site = opts.site && ['paideia','mansion'].includes(opts.site) ? opts.site : null;
  const days = Math.max(1, Math.min(365, Math.floor(opts.days || 30)));
  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1)));
  const fromIso = from.toISOString();
  const siteFilter = site ? 'AND site = ?' : '';
  const siteArgs   = site ? [site] : [];

  // --- DAU / WAU / MAU (distinct users active in last 1 / 7 / 30 days).
  function activeUsersInLast(n) {
    const since = new Date(Date.now() - n * 86400000).toISOString();
    const r = accounts.prepare(`
      SELECT COUNT(DISTINCT user_id) AS n
      FROM analytics_sessions
      WHERE started_at >= ? ${siteFilter}
    `).get(since, ...siteArgs);
    return r?.n || 0;
  }
  const dau = activeUsersInLast(1);
  const wau = activeUsersInLast(7);
  const mau = activeUsersInLast(30);

  // --- Total users with any analytics row + opted-out + tracking-on counts.
  const totalUsersR = accounts.prepare(`
    SELECT COUNT(DISTINCT user_id) AS n FROM analytics_sessions ${site ? 'WHERE site = ?' : ''}
  `).get(...siteArgs);
  const totalAccountsR = accounts.prepare(`SELECT COUNT(*) AS n FROM users`).get();
  const optedOutR = accounts.prepare(`SELECT COUNT(*) AS n FROM analytics_prefs WHERE tracking_enabled = 0`).get();

  // --- Daily aggregated metrics across all users.
  const dailyRows = accounts.prepare(`
    SELECT
      substr(started_at, 1, 10) AS date,
      COUNT(DISTINCT user_id)        AS users,
      COUNT(*)                       AS sessions,
      ROUND(SUM(COALESCE(duration_ms, 0)) / 60000.0) AS minutes,
      SUM(COALESCE(pages_turned, 0)) AS pages,
      SUM(COALESCE(words_read, 0))   AS words
    FROM analytics_sessions
    WHERE started_at >= ? ${siteFilter}
    GROUP BY date
    ORDER BY date
  `).all(fromIso, ...siteArgs);
  const dailyMap = new Map(dailyRows.map((r) => [r.date, r]));
  const daily = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + i));
    const iso = d.toISOString().slice(0, 10);
    const row = dailyMap.get(iso);
    daily.push(row ? { ...row, minutes: Number(row.minutes) || 0 }
      : { date: iso, users: 0, sessions: 0, minutes: 0, pages: 0, words: 0 });
  }

  // --- Cohort retention (last 8 weekly cohorts, returning-within-7-days rate).
  // Cohort = user's FIRST analytics_session ISO-week. Retention = did they
  // come back in the week after? Last 8 weeks.
  const cohortRows = accounts.prepare(`
    WITH first_sess AS (
      SELECT user_id, MIN(started_at) AS first_at
      FROM analytics_sessions
      ${site ? 'WHERE site = ?' : ''}
      GROUP BY user_id
    ),
    cohort AS (
      SELECT user_id,
             strftime('%Y-%W', first_at) AS cohort_week,
             first_at
      FROM first_sess
    )
    SELECT cohort_week,
           COUNT(*) AS new_users,
           SUM(CASE WHEN EXISTS (
             SELECT 1 FROM analytics_sessions s
             WHERE s.user_id = cohort.user_id
               AND s.started_at >= datetime(cohort.first_at, '+7 days')
               AND s.started_at <  datetime(cohort.first_at, '+14 days')
               ${site ? 'AND s.site = ?' : ''}
           ) THEN 1 ELSE 0 END) AS returned_w2
    FROM cohort
    GROUP BY cohort_week
    ORDER BY cohort_week DESC
    LIMIT 8
  `).all(...(site ? [site, site] : []));
  const cohorts = cohortRows.reverse().map((r) => ({
    cohort_week: r.cohort_week,
    new_users: r.new_users || 0,
    returned_w2: r.returned_w2 || 0,
    retention_pct: r.new_users ? Math.round((r.returned_w2 / r.new_users) * 100) : 0,
  }));

  // --- Top contexts sitewide (which languages / books / texts).
  const topContexts = accounts.prepare(`
    SELECT surface, context_id,
           COUNT(DISTINCT user_id) AS users,
           COUNT(*)                AS sessions,
           ROUND(SUM(COALESCE(duration_ms, 0)) / 60000.0) AS minutes
    FROM analytics_sessions
    WHERE context_id IS NOT NULL AND started_at >= ? ${siteFilter}
    GROUP BY surface, context_id
    ORDER BY users DESC, minutes DESC
    LIMIT 20
  `).all(fromIso, ...siteArgs);

  // --- Top surfaces sitewide.
  const topSurfaces = accounts.prepare(`
    SELECT surface,
           COUNT(DISTINCT user_id) AS users,
           COUNT(*)                AS sessions,
           ROUND(SUM(COALESCE(duration_ms, 0)) / 60000.0) AS minutes,
           ROUND(AVG(COALESCE(duration_ms, 0)) / 60000.0, 1) AS avg_minutes
    FROM analytics_sessions
    WHERE surface IS NOT NULL AND started_at >= ? ${siteFilter}
    GROUP BY surface
    ORDER BY users DESC
  `).all(fromIso, ...siteArgs);

  // --- Drop-off proxy: shortest-average surfaces are likely bounce points.
  //     (Min 5 sessions to avoid one-user noise.)
  const dropoff = topSurfaces
    .filter((s) => s.sessions >= 5)
    .slice()
    .sort((a, b) => (a.avg_minutes || 0) - (b.avg_minutes || 0))
    .slice(0, 5);

  // --- Event-type mix.
  const eventMix = accounts.prepare(`
    SELECT event_type, COUNT(*) AS count, COUNT(DISTINCT user_id) AS users
    FROM analytics_events
    WHERE occurred_at >= ? ${siteFilter}
    GROUP BY event_type
    ORDER BY count DESC
    LIMIT 12
  `).all(fromIso, ...siteArgs);

  // --- Device split sitewide.
  const deviceRows = accounts.prepare(`
    SELECT COALESCE(device, 'unknown') AS device, COUNT(*) AS n
    FROM analytics_sessions
    WHERE started_at >= ? ${siteFilter}
    GROUP BY device
  `).all(fromIso, ...siteArgs);
  const deviceSplit = { desktop: 0, mobile: 0, tablet: 0, unknown: 0 };
  for (const r of deviceRows) deviceSplit[r.device] = r.n;

  // --- Hour-of-day heatmap (UTC).
  const hourRows = accounts.prepare(`
    SELECT CAST(strftime('%H', started_at) AS INTEGER) AS hour, COUNT(*) AS sessions
    FROM analytics_sessions
    WHERE started_at >= ? ${siteFilter}
    GROUP BY hour
  `).all(fromIso, ...siteArgs);
  const byHour = new Array(24).fill(0).map((_, h) => ({ hour: h, sessions: 0 }));
  for (const r of hourRows) if (r.hour != null) byHour[r.hour].sessions = r.sessions;

  // --- Per-site split (when querying all).
  let perSite = null;
  if (!site) {
    perSite = accounts.prepare(`
      SELECT site,
             COUNT(DISTINCT user_id) AS users,
             COUNT(*)                AS sessions,
             ROUND(SUM(COALESCE(duration_ms, 0)) / 60000.0) AS minutes
      FROM analytics_sessions
      WHERE started_at >= ?
      GROUP BY site
      ORDER BY users DESC
    `).all(fromIso);
  }

  return {
    range: { from: fromIso, to: now.toISOString(), days },
    site: site || 'all',
    users: {
      total_accounts: totalAccountsR?.n || 0,
      active_total:   totalUsersR?.n || 0,
      opted_out:      optedOutR?.n || 0,
      dau, wau, mau,
    },
    daily,
    cohorts,
    top_contexts: topContexts,
    top_surfaces: topSurfaces,
    dropoff_surfaces: dropoff,
    event_mix: eventMix,
    device_split: deviceSplit,
    by_hour: byHour,
    per_site: perSite,
  };
}

// ─────────────────────────────────────────────────────────────────
// Patron / sponsor contributions (Jae 2026-05-20).
// ─────────────────────────────────────────────────────────────────

/**
 * Record a patron event. Idempotent on stripe_event_id (UNIQUE index).
 * Returns true if inserted, false if it was a duplicate.
 */
export function recordPatronEvent({
  stripeEventId, site, tier, amountCents, currency = 'usd',
  recurring = false, stripeCustomerId = null, email = null, rawKind,
}) {
  try {
    accounts.prepare(`
      INSERT INTO patron_events
        (stripe_event_id, site, tier, amount_cents, currency, recurring,
         stripe_customer_id, email, raw_kind)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      stripeEventId, site, tier, amountCents, currency,
      recurring ? 1 : 0, stripeCustomerId, email, rawKind,
    );
    return true;
  } catch (e) {
    // UNIQUE constraint failure = duplicate event; ignore silently
    if (String(e.message).includes('UNIQUE')) return false;
    throw e;
  }
}

/**
 * Summary stats for the public progress bar on /support pages.
 * Counts DISTINCT customers (deduplicated across multiple gifts) and
 * sums dollars for the current calendar month UTC.
 */
export function getPatronSummary(site) {
  const now = new Date();
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
  const row = accounts.prepare(`
    SELECT
      COUNT(DISTINCT COALESCE(stripe_customer_id, stripe_event_id)) AS patrons,
      COALESCE(SUM(amount_cents), 0) AS total_cents
    FROM patron_events
    WHERE site = ? AND occurred_at >= ?
  `).get(site, monthStart);
  const lifetime = accounts.prepare(`
    SELECT
      COUNT(DISTINCT COALESCE(stripe_customer_id, stripe_event_id)) AS patrons,
      COALESCE(SUM(amount_cents), 0) AS total_cents
    FROM patron_events
    WHERE site = ?
  `).get(site);
  return {
    site,
    this_month: { patrons: row.patrons, total_cents: row.total_cents },
    lifetime:   { patrons: lifetime.patrons, total_cents: lifetime.total_cents },
  };
}
