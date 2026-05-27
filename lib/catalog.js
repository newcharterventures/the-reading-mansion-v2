// lib/catalog.js — load Lodestar books + Stoa works from disk
// All content is JSON-on-disk (matches your other apps' pattern).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');

// ───────── Lodestar (the Bookshop) ─────────
const lodestarRaw = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'lodestar.json'), 'utf-8'));

// Painting library + per-book assignments (cover design 8, Jae 2026-05-17).
const coverPaintingsPath = path.join(ROOT, 'data', 'lodestar-cover-paintings.json');
const coverPaintingsRaw = fs.existsSync(coverPaintingsPath)
  ? JSON.parse(fs.readFileSync(coverPaintingsPath, 'utf-8'))
  : { paintings: {}, assignments: {} };

function paintingFor(bookId) {
  const slug = coverPaintingsRaw.assignments?.[bookId];
  if (!slug) return null;
  const p = coverPaintingsRaw.paintings?.[slug];
  if (!p) return null;
  return { slug, ...p };
}

export const LODESTAR_BOOKS = lodestarRaw.books.map(b => ({
  ...b,
  price_cents: 99,                    // v0.2: $0.99 across the catalog
  is_free_sample: true,               // first chapter always free
  collection: b.collection || 'launch-20',
  painting: paintingFor(b.id),        // null if no painting assigned
}));

export function lodestarById(id) {
  return LODESTAR_BOOKS.find(b => b.id === id) || null;
}

// The 'launch-20' subset is the original Manus-spec set that anchors the
// all-for-$9.99 bundle. New Guardian-100 additions live in 'guardian-100'
// and sell individually at the same $0.99 (no bundle discount).
export const LODESTAR_LAUNCH_BOOKS = LODESTAR_BOOKS.filter(b => b.collection === 'launch-20');
export const LODESTAR_GUARDIAN_BOOKS = LODESTAR_BOOKS.filter(b => b.collection === 'guardian-100');

// ───────── Stoa (line-by-line classics) ─────────
const STOA_DIR = path.join(ROOT, 'data', 'stoa', 'library');

export const STOA_BOOKS = (() => {
  if (!fs.existsSync(STOA_DIR)) return [];
  return fs.readdirSync(STOA_DIR)
    .filter(f => f.endsWith('.json'))
    .map(f => {
      const data = JSON.parse(fs.readFileSync(path.join(STOA_DIR, f), 'utf-8'));
      const isGateway = data.id === 'odyssey-book-1';
      return {
        ...data,
        is_gateway: isGateway,
        price_cents: isGateway ? 0 : 999,
        license: 'public_domain',
      };
    })
    .sort((a, b) => {
      // Greek first, then Latin, Old English, German, French, Italian
      const order = { greek: 1, latin: 2, 'old-english': 3, oldenglish: 3, german: 4, french: 5, italian: 6 };
      return (order[a.language] || 9) - (order[b.language] || 9);
    });
})();

export function stoaById(id) {
  return STOA_BOOKS.find(b => b.id === id) || null;
}

// public catalog view (no full lines — for index pages)
export function stoaCatalogView() {
  return STOA_BOOKS.map(b => ({
    id: b.id,
    title: b.title,
    author: b.author,
    language: b.language,
    date_composed: b.date,
    line_count: (b.lines || []).length,
    is_gateway: b.is_gateway,
    price_cents: b.price_cents,
    status: b.status || 'open',
  }));
}

// ───────── Pricing ─────────
export const PRICING = {
  lodestar_book_cents: 99,
  lodestar_bundle_5_cents: 399,
  lodestar_bundle_10_cents: 699,
  lodestar_bundle_all_cents: 999,
  stoa_book_cents: 999,
  stoa_pass_monthly_cents: 1199,        // $11.99/mo — Jae 2026-05-09
};
