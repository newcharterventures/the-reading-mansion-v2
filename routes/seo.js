// routes/seo.js — sitemap.xml, robots.txt, manifest.webmanifest, sw.js

import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LODESTAR_BOOKS, STOA_BOOKS } from '../lib/catalog.js';
import { getAllPoems } from '../lib/poems.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = Router();

const BASE = 'https://newcharterventures.com/mansion';

function escapeXml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
}

// ─── /feed.xml — RSS for The Poet's Corner ───
router.get('/feed.xml', (req, res) => {
  const poems = getAllPoems();
  // Pick the most recent N poems (by deterministic day-of-year rotation,
  // walking backwards from today). v1: send the full archive in pub-date
  // order; deterministic dates are computed from poem.id rotation.
  const today = new Date();
  const items = [];
  for (let i = 0; i < Math.min(30, poems.length); i++) {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - i);
    const start = new Date(Date.UTC(date.getUTCFullYear(), 0, 0));
    const dayOfYear = Math.floor((date - start) / 86400000);
    const poem = poems[((dayOfYear - 1) % poems.length + poems.length) % poems.length];
    items.push({ poem, date });
  }

  function escXml(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
  <title>The Poet's Corner · The Reading Mansion</title>
  <link>${BASE}/wanderings/poets-corner/today</link>
  <atom:link href="${BASE}/feed.xml" rel="self" type="application/rss+xml"/>
  <description>A new public-domain poem each morning, with a quiet image and a few words on why.</description>
  <language>en-US</language>
  <copyright>Public domain texts. New Charter Ventures editorial.</copyright>
  <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
  <ttl>720</ttl>
${items.map(({ poem, date }) => {
  const guid = `${BASE}/wanderings/poets-corner/${poem.id}#${date.toISOString().slice(0,10)}`;
  return `  <item>
    <title>${escXml(poem.title)} · ${escXml(poem.author)}</title>
    <link>${BASE}/wanderings/poets-corner/${escXml(poem.id)}</link>
    <guid isPermaLink="false">${escXml(guid)}</guid>
    <pubDate>${date.toUTCString()}</pubDate>
    <author>noreply@newcharterventures.com (${escXml(poem.author)})</author>
    <description><![CDATA[<p><em>${escXml(poem.author_dates || '')}</em></p><pre style="font-family: Georgia, serif; white-space: pre-wrap;">${escXml(poem.english_text || '')}</pre><p style="font-family: Georgia, serif; font-style: italic; color: #666;">${escXml(poem.pd_status_note || 'Public domain.')}</p>]]></description>
  </item>`;
}).join('\n')}
</channel>
</rss>`;
  res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(body);
});

router.get('/sitemap.xml', (req, res) => {
  const urls = [];
  const today = new Date().toISOString().slice(0, 10);

  // Top-level
  for (const u of [
    '/', '/lodestar', '/lodestar/bundles',
    '/wanderings',
    '/wanderings/akousma',
    '/wanderings/poets-corner/today',
    '/wanderings/poets-corner/archive',
    '/wanderings/folio',
    '/wanderings/oasis',
    '/wanderings/kinema',
    '/wanderings/airs',
    '/wanderings/diversions',
    '/about', '/about/pricing', '/about/billing', '/about/credits', '/about/terms',
    '/login',
  ]) {
    urls.push({ loc: BASE + u, lastmod: today, changefreq: 'weekly', priority: u === '/' ? '1.0' : '0.8' });
  }

  // Lodestar books
  for (const b of LODESTAR_BOOKS) {
    urls.push({ loc: `${BASE}/lodestar/${b.id}`, lastmod: today, changefreq: 'monthly', priority: '0.7' });
  }

  // Stoa works (skip in_translation)
  for (const w of STOA_BOOKS) {
    if (w.status === 'in_translation') continue;
    urls.push({ loc: `${BASE}/wanderings/akousma/${w.id}`, lastmod: today, changefreq: 'monthly', priority: '0.7' });
  }

  // Poet's Corner archive
  for (const p of getAllPoems()) {
    urls.push({ loc: `${BASE}/wanderings/poets-corner/${p.id}`, lastmod: today, changefreq: 'monthly', priority: '0.6' });
  }

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${escapeXml(u.loc)}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`).join('\n')}
</urlset>`;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(body);
});

router.get('/robots.txt', (req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(`User-agent: *
Allow: /
Disallow: /api/
Disallow: /auth/
Disallow: /checkout/
Disallow: /webhooks/
Disallow: /personal
Disallow: /quill
Disallow: /holdings
Disallow: /account
Disallow: /admin

Sitemap: ${BASE}/sitemap.xml

# Public RSS feed (poets-corner): ${BASE}/feed.xml
`);
});

router.get('/manifest.webmanifest', (req, res) => {
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.json({
    name: 'The Reading Mansion',
    short_name: 'Mansion',
    description: 'A quiet place for readers.',
    start_url: '/mansion/',
    scope: '/mansion/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#FAF7F2',
    theme_color: '#FAF7F2',
    icons: [
      { src: '/mansion/img/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/mansion/img/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    categories: ['books', 'reading', 'education'],
    lang: 'en-US',
  });
});

router.get('/sw.js', (req, res) => {
  // Tiny service worker: caches CSS and offline.html on install,
  // serves cached assets when network is unavailable. The Mansion is
  // mostly server-rendered HTML, so we don't try to cache pages —
  // just static assets and a thin offline fallback.
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');  // sw.js itself should always be fresh
  res.send(`// The Reading Mansion — service worker
const CACHE = 'mansion-v1';
const ASSETS = [
  '/mansion/css/app.css',
  '/mansion/manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Stale-while-revalidate for static CSS / fonts
  if (url.pathname.startsWith('/mansion/css/') || url.pathname.endsWith('.webmanifest')) {
    event.respondWith(
      caches.open(CACHE).then(async cache => {
        const cached = await cache.match(req);
        const fetched = fetch(req).then(r => { cache.put(req, r.clone()).catch(() => {}); return r; }).catch(() => null);
        return cached || (await fetched) || new Response('', { status: 504 });
      })
    );
  }
});
`);
});

export default router;
