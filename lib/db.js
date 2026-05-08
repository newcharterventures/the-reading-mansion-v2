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

CREATE INDEX IF NOT EXISTS idx_holdings_user ON holdings(user_id);
CREATE INDEX IF NOT EXISTS idx_subs_status ON subscriptions(status);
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
