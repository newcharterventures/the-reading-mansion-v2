// lib/oasis.js — load The Oasis's mood-curated artwork list.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OASIS_PATH = path.join(__dirname, '..', 'data', 'oasis.json');

const MOODS = [
  { id: 'twilight', name: 'Twilight', desc: 'Dusk, dawn, threshold light. Atmospheric reverie.' },
  { id: 'marble',   name: 'Marble',   desc: 'Classical and neoclassical interiors and figures.' },
  { id: 'cloister', name: 'Cloister', desc: 'Medieval, devotional, illuminated.' },
  { id: 'silver',   name: 'Silver',   desc: 'Black-and-white photography. Silver gelatin.' },
  { id: 'lacquer',  name: 'Lacquer',  desc: 'Japanese woodblock and ink.' },
  { id: 'ornament', name: 'Ornament', desc: 'Vienna Secession, Symbolist allegory.' },
];

let _cache = null;
let _cacheMtime = 0;

export function loadOasis() {
  if (!fs.existsSync(OASIS_PATH)) return { artworks: [] };
  const stat = fs.statSync(OASIS_PATH);
  if (_cache && stat.mtimeMs === _cacheMtime) return _cache;
  _cache = JSON.parse(fs.readFileSync(OASIS_PATH, 'utf-8'));
  _cacheMtime = stat.mtimeMs;
  return _cache;
}

export function listMoods() {
  const data = loadOasis();
  const counts = {};
  for (const a of data.artworks) {
    counts[a.mood] = (counts[a.mood] || 0) + 1;
  }
  return MOODS.map(m => ({ ...m, count: counts[m.id] || 0 }));
}

export function artworksForMood(mood) {
  const data = loadOasis();
  return data.artworks.filter(a => a.mood === mood);
}

export function oasisByIndex(mood, idx) {
  const items = artworksForMood(mood);
  if (!items.length) return null;
  const i = ((idx % items.length) + items.length) % items.length;
  return { artwork: items[i], index: i, total: items.length };
}
