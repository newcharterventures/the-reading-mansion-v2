// lib/db.js — SQLite connection + schema
// Single file at data/mansion.db. Atomic, backable up with cp.

import Database from 'better-sqlite3';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_PATH  = path.join(DATA_DIR, 'mansion.db');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');     // concurrent reads, single writer
db.pragma('foreign_keys = ON');
db.pragma('synchronous = NORMAL');

// ─────────────────────────────────────────────────────────────────
// Schema. idempotent — safe to run on every boot.
// ─────────────────────────────────────────────────────────────────
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id              TEXT PRIMARY KEY,           -- supabase auth user id (uuid string)
  email           TEXT UNIQUE NOT NULL,
  display_name    TEXT,
  created_at      TEXT NOT NULL DEFAULT (datetime('now')),
  -- subscription cache (Stripe is source of truth; we read this lazily)
  sub_tier        TEXT,                       -- 'stoa_pass' | null
  sub_status      TEXT,                       -- 'active' | 'canceled' | 'past_due' | null
  sub_period_end  TEXT,                       -- ISO date
  stripe_customer_id     TEXT,
  stripe_subscription_id TEXT,
  -- preferences
  current_book_id TEXT,
  current_mood    TEXT DEFAULT 'silent'
);

CREATE TABLE IF NOT EXISTS holdings (
  -- the user's owned books (Lodestar) and Stoa works
  user_id    TEXT NOT NULL,
  product_kind TEXT NOT NULL,                 -- 'lodestar_book' | 'stoa_book'
  product_id TEXT NOT NULL,                   -- book slug
  acquired_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_read_at TEXT,
  progress_pct REAL DEFAULT 0,
  last_cfi   TEXT,
  PRIMARY KEY (user_id, product_kind, product_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS highlights (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  product_kind TEXT NOT NULL,
  product_id TEXT NOT NULL,
  cfi        TEXT NOT NULL,
  text       TEXT NOT NULL,
  color      TEXT NOT NULL DEFAULT 'amber',
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bookmarks (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  product_kind TEXT NOT NULL,
  product_id TEXT NOT NULL,
  cfi        TEXT NOT NULL,
  note       TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS manuscripts (
  -- The Quill (writer surface) — drafts live here
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL,
  title      TEXT NOT NULL DEFAULT 'Untitled',
  body_md    TEXT NOT NULL DEFAULT '',
  word_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS stripe_events (
  -- idempotency log: every event id we've successfully processed
  id          TEXT PRIMARY KEY,
  type        TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_holdings_user ON holdings(user_id);
CREATE INDEX IF NOT EXISTS idx_highlights_book ON highlights(user_id, product_kind, product_id);
CREATE INDEX IF NOT EXISTS idx_bookmarks_book ON bookmarks(user_id, product_kind, product_id);
`);

export default db;

// ─── helpers ─────────────────────────────────────────────────────
export function findOrCreateUser({ id, email, display_name }) {
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (existing) {
    // refresh email/name if changed
    if (existing.email !== email || existing.display_name !== display_name) {
      db.prepare('UPDATE users SET email = ?, display_name = ? WHERE id = ?').run(email, display_name || existing.display_name, id);
    }
    return existing;
  }
  db.prepare(`INSERT INTO users (id, email, display_name) VALUES (?, ?, ?)`).run(id, email, display_name || null);
  // grant gateway book on signup
  db.prepare(`INSERT OR IGNORE INTO holdings (user_id, product_kind, product_id) VALUES (?, 'stoa_book', 'odyssey-book-1')`).run(id);
  return db.prepare('SELECT * FROM users WHERE id = ?').get(id);
}

export function userOwns(userId, kind, id) {
  if (!userId) return false;
  return !!db.prepare('SELECT 1 FROM holdings WHERE user_id = ? AND product_kind = ? AND product_id = ?').get(userId, kind, id);
}

export function hasStoaAccess(user, book) {
  if (!user) return book?.is_gateway === true;
  if (book?.is_gateway) return true;
  if (userOwns(user.id, 'stoa_book', book.id)) return true;
  if (user.sub_status === 'active' && user.sub_tier === 'stoa_pass') return true;
  return false;
}

export function grantHolding(userId, kind, id) {
  db.prepare(`INSERT OR IGNORE INTO holdings (user_id, product_kind, product_id) VALUES (?, ?, ?)`).run(userId, kind, id);
}
