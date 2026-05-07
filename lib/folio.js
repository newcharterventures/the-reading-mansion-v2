// lib/folio.js — load The Folio's curated plate list from disk.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FOLIO_PATH = path.join(__dirname, '..', 'data', 'folio.json');

let _cache = null;
let _cacheMtime = 0;

export function loadFolio() {
  if (!fs.existsSync(FOLIO_PATH)) return { artworks: [] };
  const stat = fs.statSync(FOLIO_PATH);
  if (_cache && stat.mtimeMs === _cacheMtime) return _cache;
  _cache = JSON.parse(fs.readFileSync(FOLIO_PATH, 'utf-8'));
  _cacheMtime = stat.mtimeMs;
  return _cache;
}

export function folioById(id) {
  const data = loadFolio();
  return data.artworks.find(a => a.id === id) || null;
}

export function folioByIndex(idx) {
  const data = loadFolio();
  if (!data.artworks.length) return null;
  const i = ((idx % data.artworks.length) + data.artworks.length) % data.artworks.length;
  return { artwork: data.artworks[i], index: i, total: data.artworks.length };
}

export function folioCount() { return loadFolio().artworks.length; }
