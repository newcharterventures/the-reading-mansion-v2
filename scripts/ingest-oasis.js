// scripts/ingest-oasis.js — pull mood-curated PD works from Met Open Access.
//
// Run: node scripts/ingest-oasis.js
//
// Discipline (Jae 2026-05-07):
// - Fine art only. NO illustration, NO botanical plates, NO posters/decorative.
// - Test: first published in book/magazine = illustration; first exhibited
//   on a wall = fine art.
// - 6 moods: Twilight, Marble, Cloister, Silver, Lacquer, Ornament.
//   (Faerie cut as illustration territory; Verdant cut as botanical.)
// - All works PD, Met certifies via isPublicDomain=true.
// - No Cartier-Bresson / Vivian Maier / Ansel Adams (in copyright; the Met
//   wouldn't have them flagged PD anyway, but we filter just in case).

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'data', 'oasis.json');
const API = 'https://collectionapi.metmuseum.org/public/collection/v1';

// Mood → editorial query plan. Each query targets museum-collected fine art
// (paintings, exhibited photographs, museum-grade ukiyo-e single sheets,
// medieval manuscript miniatures). Illustration is filtered out at the
// classification check below.
const MOOD_QUERIES = {
  twilight: [
    { q: 'Friedrich',   take: 4, tags: ['romantic', 'german', 'twilight'] },
    { q: 'Bocklin',     take: 3, tags: ['symbolist', 'twilight'] },
    { q: 'Turner',      take: 3, tags: ['romantic', 'english', 'atmospheric'] },
    { q: 'Whistler',    take: 3, tags: ['nocturne', 'tonalism'] },
  ],
  marble: [
    { q: 'Leighton',    take: 3, tags: ['neoclassical', 'marble'] },
    { q: 'Godward',     take: 3, tags: ['neoclassical', 'marble'] },
    { q: 'Draper',      take: 3, tags: ['neoclassical', 'marble'] },
    { q: 'Botticelli',  take: 3, tags: ['italian-renaissance', 'marble'] },
    { q: 'Titian',      take: 3, tags: ['italian-renaissance', 'marble'] },
    { q: 'Bellini',     take: 3, tags: ['italian-renaissance', 'marble'] },
  ],
  cloister: [
    { q: 'Tres Riches Heures', take: 4, tags: ['illuminated-mss', 'medieval'] },
    { q: 'Book of Hours miniature', take: 6, tags: ['illuminated-mss', 'medieval'] },
    { q: 'Persian miniature painting', take: 4, tags: ['persian', 'miniature'] },
  ],
  silver: [
    { q: 'Stieglitz',   take: 4, tags: ['photo-secession', 'silver-gelatin'] },
    { q: 'Strand',      take: 3, tags: ['modernist-photo', 'silver-gelatin'] },
    { q: 'Atget',       take: 4, tags: ['paris', 'silver-gelatin'] },
    { q: 'Steichen',    take: 3, tags: ['photo-secession', 'silver-gelatin'] },
  ],
  lacquer: [
    { q: 'Hokusai Mount Fuji', take: 4, tags: ['ukiyo-e', 'japan'] },
    { q: 'Hiroshige',           take: 4, tags: ['ukiyo-e', 'japan'] },
    { q: 'Kuniyoshi',           take: 3, tags: ['ukiyo-e', 'japan'] },
    { q: 'Sesshu',              take: 2, tags: ['ink-painting', 'japan'] },
  ],
  ornament: [
    { q: 'Klimt',       take: 3, tags: ['vienna-secession', 'ornament'] },
    { q: 'Schiele',     take: 3, tags: ['vienna-secession'] },
    { q: 'Stuck',       take: 3, tags: ['symbolist', 'ornament'] },
    { q: 'Moreau',      take: 3, tags: ['symbolist', 'ornament'] },
    { q: 'Khnopff',     take: 3, tags: ['symbolist', 'ornament'] },
  ],
};

// Excluded artists (in copyright, do not include even if Met flags them PD)
const EXCLUDED_ARTISTS = [
  /cartier.bresson/i, /vivian.maier/i, /ansel.adams/i,
  /maxfield.parrish/i,                    // commercial illustrator per Jae's rule
  /rackham/i, /dulac/i, /nielsen/i,       // golden-age illustrators
  /pyle/i, /\bn\.?\s*c\.?\s*wyeth\b/i,    // illustrators
];

// Excluded classifications: book/magazine illustration, botanical plates, decorative arts
const EXCLUDED_CLASSIFICATIONS = [
  /illustrated book/i, /illustration/i, /book/i,
  /botanical/i, /natural history/i, /botany/i,
  /poster/i, /commercial/i, /textile/i, /furniture/i,
  /coin/i, /medal/i, /jewelry/i, /armor/i, /ceramic/i,
];

// Acceptable classifications for fine art
const ALLOWED_CLASSIFICATIONS = [
  /painting/i, /print/i, /drawing/i, /photograph/i,
  /codex/i, /manuscript/i, /miniature/i,
];

async function fetchJson(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
      console.warn(`  retry (${r.status}) ${url}`);
    } catch (e) {
      console.warn(`  retry (${e.message}) ${url}`);
    }
    await sleep(800 * (i + 1));
  }
  return null;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function classify(o) {
  const cls = (o.classification || '').toLowerCase();
  if (cls.includes('photograph')) return 'photograph';
  if (cls.includes('painting')) return 'painting';
  if (cls.includes('drawing')) return 'drawing';
  if (cls.includes('woodblock') || cls.includes('woodcut')) return 'woodblock';
  if (cls.includes('codex') || cls.includes('manuscript') || cls.includes('miniature')) return 'manuscript';
  if (cls.includes('print')) return 'print';
  return 'painting';
}

function passesArtFilter(o) {
  const cls = o.classification || '';
  if (!cls) return false;
  for (const re of EXCLUDED_CLASSIFICATIONS) if (re.test(cls)) return false;
  let allowed = false;
  for (const re of ALLOWED_CLASSIFICATIONS) if (re.test(cls)) { allowed = true; break; }
  if (!allowed) return false;

  const artist = o.artistDisplayName || '';
  for (const re of EXCLUDED_ARTISTS) if (re.test(artist)) return false;

  return true;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

const seen = new Set();
const allByMood = {};

async function processQuery(mood, q) {
  console.log(`  [${mood}] ${q.q}`);
  const search = await fetchJson(`${API}/search?q=${encodeURIComponent(q.q)}&hasImages=true&isPublicDomain=true`);
  if (!search?.objectIDs?.length) {
    console.log(`    no results`);
    return;
  }
  const ids = search.objectIDs.slice(0, q.take * 5);
  let kept = 0;
  for (const id of ids) {
    if (kept >= q.take) break;
    if (seen.has(id)) continue;
    seen.add(id);
    const o = await fetchJson(`${API}/objects/${id}`);
    if (!o) continue;
    if (!o.isPublicDomain) continue;
    if (!o.primaryImage) continue;
    if (!o.title?.trim()) continue;
    if (!passesArtFilter(o)) continue;

    (allByMood[mood] ||= []).push({
      id: `met-${o.objectID}`,
      met_object_id: o.objectID,
      title: o.title.trim(),
      artist: (o.artistDisplayName || 'Unknown').trim(),
      artist_dates: (o.artistDisplayBio || '').trim(),
      year: o.objectBeginDate || null,
      year_display: (o.objectDate || '').trim(),
      medium: classify(o),
      medium_full: (o.medium || '').trim(),
      culture: (o.culture || '').trim(),
      department: (o.department || '').trim(),
      dimensions: (o.dimensions || '').trim(),
      pd_status_note: `The Metropolitan Museum of Art certifies this work as public domain (Open Access). ${o.creditLine || ''}`.trim(),
      source: 'met_open_access',
      source_id: String(o.objectID),
      source_url: o.objectURL || null,
      image_url: o.primaryImage,
      thumbnail_url: o.primaryImageSmall || o.primaryImage,
      attribution_html: o.creditLine ? `<em>${escapeHtml(o.creditLine)}</em>, The Metropolitan Museum of Art.` : 'The Metropolitan Museum of Art, Open Access.',
      mood,
      tags: q.tags,
    });
    kept++;
    process.stdout.write('.');
    await sleep(450);  // Met API is rate-limited; slow + steady
  }
  console.log(` ${kept} kept`);
}

async function main() {
  console.log('Met Open Access — Oasis ingestion (fine-art only)');
  console.log(`  output: ${OUT}\n`);
  for (const [mood, queries] of Object.entries(MOOD_QUERIES)) {
    console.log(`MOOD: ${mood.toUpperCase()}`);
    for (const q of queries) {
      await processQuery(mood, q);
      await sleep(1500); // breathe between query groups
    }
    console.log();
  }

  // Flatten + summary
  const all = [];
  const byMoodSummary = {};
  for (const [mood, items] of Object.entries(allByMood)) {
    byMoodSummary[mood] = items.length;
    all.push(...items);
  }

  await fs.writeFile(OUT, JSON.stringify({
    moods: Object.keys(MOOD_QUERIES),
    artworks: all,
    by_mood: byMoodSummary,
    ingested_at: new Date().toISOString(),
  }, null, 2));

  console.log('Per-mood totals:');
  for (const [m, n] of Object.entries(byMoodSummary)) console.log(`  ${m}: ${n}`);
  console.log(`\nTotal: ${all.length} artworks → ${OUT}`);
}

main().catch(e => { console.error(e); process.exit(1); });
