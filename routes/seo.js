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

router.get('/sitemap.xml', (req, res) => {
  const urls = [];
  const today = new Date().toISOString().slice(0, 10);

  // Top-level
  for (const u of [
    '/', '/lodestar', '/lodestar/bundles',
    '/wanderings',
    '/wanderings/stoa',
    '/wanderings/poets-corner/today',
    '/wanderings/poets-corner/archive',
    '/wanderings/folio',
    '/wanderings/oasis',
    '/wanderings/kinema',
    '/wanderings/airs',
    '/wanderings/diversions',
    '/about', '/about/pricing', '/about/billing', '/about/terms',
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
    urls.push({ loc: `${BASE}/wanderings/stoa/${w.id}`, lastmod: today, changefreq: 'monthly', priority: '0.7' });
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
