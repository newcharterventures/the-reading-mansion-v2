// scripts/ingest-folio.js — pull ~80 PD plates from Met Open Access into data/folio.json
//
// Run: node scripts/ingest-folio.js
//
// Discipline: every artwork must have isPublicDomain=true. We trust the Met's
// own legal certification absolutely. The Folio is a scholarly gallery — the
// queries below favor works that pair with the Lodestar catalog (Brontë-era
// engravings, Doré, Beardsley, Dürer, Hokusai, Audubon, Blake, Piranesi, etc.)
// plus a handful of Pre-Raphaelite / Symbolist paintings for atmosphere.
//
// This script is idempotent — safe to re-run. It writes data/folio.json.

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'data', 'folio.json');
const API = 'https://collectionapi.metmuseum.org/public/collection/v1';

// Editorial query plan: each entry asks the Met for ~6-12 PD works in a category.
// Order in this list = order they appear in the Folio (a curated walk through
// the gallery, not a search-results list).
const QUERIES = [
  { id: 'dore-inferno',     q: 'Dore Inferno',          take: 6,  era: '19th-c',  tags: ['engraving','illustration','dante','dore'] },
  { id: 'piranesi',         q: 'Piranesi',              take: 6,  era: '18th-c',  tags: ['engraving','architecture','piranesi','rome'] },
  { id: 'hokusai',          q: 'Hokusai',               take: 8,  era: 'edo',     tags: ['woodblock','japan','hokusai','ukiyo-e'] },
  { id: 'hiroshige',        q: 'Hiroshige',             take: 6,  era: 'edo',     tags: ['woodblock','japan','hiroshige','ukiyo-e'] },
  { id: 'durer',            q: 'Durer',                 take: 6,  era: '16th-c',  tags: ['engraving','germany','durer','renaissance'] },
  { id: 'rembrandt',        q: 'Rembrandt etching',     take: 5,  era: '17th-c',  tags: ['etching','dutch','rembrandt'] },
  { id: 'goya',             q: 'Goya',                  take: 6,  era: '18th-c',  tags: ['etching','spain','goya','disasters'] },
  { id: 'blake',            q: 'William Blake',         take: 5,  era: '19th-c',  tags: ['engraving','blake','visionary','english'] },
  { id: 'turner',           q: 'Turner',                take: 5,  era: '19th-c',  tags: ['painting','england','turner','romanticism'] },
  { id: 'audubon',          q: 'Audubon',               take: 6,  era: '19th-c',  tags: ['plate','natural-history','audubon','birds'] },
  // Pre-Raphaelite & Symbolist (these are also the source pool for The Oasis)
  { id: 'rossetti',         q: 'Rossetti',              take: 5,  era: '19th-c',  tags: ['painting','pre-raphaelite','rossetti'] },
  { id: 'burne-jones',      q: 'Burne-Jones',           take: 5,  era: '19th-c',  tags: ['painting','pre-raphaelite','burne-jones'] },
  // Late-19th-century / turn-of-century painting
  { id: 'manet',            q: 'Manet',                 take: 4,  era: '19th-c',  tags: ['painting','france','manet','impressionism'] },
  { id: 'monet',            q: 'Monet',                 take: 4,  era: '19th-c',  tags: ['painting','france','monet','impressionism'] },
  { id: 'daumier',           q: 'Daumier',              take: 4,  era: '19th-c',  tags: ['lithograph','france','daumier','satire'] },
  { id: 'bonheur',          q: 'Bonheur',               take: 3,  era: '19th-c',  tags: ['painting','france','bonheur','animals'] },
  { id: 'klimt',            q: 'Klimt',                 take: 3,  era: '19th-c',  tags: ['drawing','austria','klimt','secession'] },
];

const seen = new Set();   // dedupe by objectID
const all = [];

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
  // medium-fingerprint -> our `medium` field
  const cls = (o.classification || '').toLowerCase();
  if (cls.includes('print')) return 'engraving';
  if (cls.includes('drawing')) return 'drawing';
  if (cls.includes('painting')) return 'painting';
  if (cls.includes('photograph')) return 'photograph';
  if (cls.includes('manuscript')) return 'manuscript';
  if (cls.includes('woodblock') || cls.includes('woodcut')) return 'woodblock';
  return 'engraving';
}

async function processQuery(q) {
  console.log(`\n[${q.id}] ${q.q}`);
  const search = await fetchJson(`${API}/search?q=${encodeURIComponent(q.q)}&hasImages=true&isPublicDomain=true`);
  if (!search?.objectIDs?.length) {
    console.log(`  no results`);
    return;
  }
  const ids = search.objectIDs.slice(0, q.take * 4); // overfetch — we filter aggressively
  let kept = 0;
  for (const id of ids) {
    if (kept >= q.take) break;
    if (seen.has(id)) continue;
    seen.add(id);
    const o = await fetchJson(`${API}/objects/${id}`);
    if (!o) continue;
    if (!o.isPublicDomain) continue;
    if (!o.primaryImage) continue;
    if (!o.title || !o.title.trim()) continue;
    // skip plain catalog photographs of objects (heuristic: no artist + 'Photograph' classification)
    if ((o.classification || '').toLowerCase().includes('photograph') && !o.artistDisplayName) continue;

    all.push({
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
      tags: [...q.tags, q.era, classify(o)].filter(Boolean),
      // moods will be assigned manually for The Oasis subset later;
      // for The Folio, era/medium/department drive the order.
      caption_md: '',  // placeholder for editorial gloss; can be authored later
      query_id: q.id,
    });
    kept++;
    process.stdout.write('.');
    await sleep(80); // be polite to the API
  }
  console.log(` ${kept} kept`);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

async function main() {
  console.log('Met Open Access — Folio ingestion');
  console.log(`  output: ${OUT}`);
  for (const q of QUERIES) {
    await processQuery(q);
  }
  await fs.writeFile(OUT, JSON.stringify({ artworks: all, ingested_at: new Date().toISOString() }, null, 2));
  console.log(`\n\nWrote ${all.length} artworks to ${OUT}`);
}

main().catch(e => { console.error(e); process.exit(1); });
