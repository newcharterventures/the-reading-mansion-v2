// lib/books.js — Lodestar book content (chapters) loader.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BOOKS_DIR = path.join(__dirname, '..', 'data', 'lodestar-books');

const cache = Object.create(null);
const cacheMtime = Object.create(null);

export function loadBookContent(bookId) {
  const fp = path.join(BOOKS_DIR, `${bookId}.json`);
  if (!fs.existsSync(fp)) return null;
  const stat = fs.statSync(fp);
  if (cache[bookId] && cacheMtime[bookId] === stat.mtimeMs) return cache[bookId];
  const data = JSON.parse(fs.readFileSync(fp, 'utf-8'));
  const chapters = (data.chapters || []).map((c, i) => ({
    n: c.n ?? i,
    title: c.title || `Chapter ${i + 1}`,
    paragraphs: c.paragraphs || (c.body ? splitParagraphs(c.body) : []),
    word_count: c.word_count || 0,
  }));
  const obj = { ...data, chapters };
  cache[bookId] = obj;
  cacheMtime[bookId] = stat.mtimeMs;
  return obj;
}

function splitParagraphs(body) {
  return String(body).split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
}

// Get a single chapter by index (0-based for URL simplicity)
export function getChapter(bookId, chapterIdx) {
  const book = loadBookContent(bookId);
  if (!book) return null;
  const ch = book.chapters[chapterIdx];
  if (!ch) return null;
  return { book, chapter: ch, idx: chapterIdx, total: book.chapters.length };
}
