// views/layout.js — base HTML layout. Plain template literals. No JSX.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Cache-bust the stylesheet using the CSS file's mtime so users pick up new
// styles immediately after a deploy (don't have to wait out the 24h disk cache).
const CSS_PATH = path.join(__dirname, '..', 'public', 'css', 'app.css');
let CSS_VERSION = 'init';
try {
  CSS_VERSION = String(Math.floor(fs.statSync(CSS_PATH).mtimeMs));
} catch {}

export const SITE_TITLE = 'The Reading Mansion';
export const SITE_TAGLINE = 'A quiet place for readers';

export function escapeHtml(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function layout({ title, body, user, surface = '', extraHead = '', extraBody = '' }) {
  const fullTitle = title ? `${title} — ${SITE_TITLE}` : SITE_TITLE;
  const isHere = (s) => surface === s ? 'active' : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(fullTitle)}</title>
  <meta name="description" content="${escapeHtml(SITE_TAGLINE)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,300;9..144,400;9..144,500;9..144,600&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Lora:ital,wght@0,400;0,500;1,400&family=Spectral:ital,wght@0,300;0,400;0,500;1,400&family=Inter:wght@400;500;600&display=swap">
  <link rel="stylesheet" href="/mansion/css/app.css?v=${CSS_VERSION}">
  <link rel="manifest" href="/mansion/manifest.webmanifest">
  <link rel="alternate" type="application/rss+xml" title="The Poet's Corner" href="/mansion/feed.xml">
  <meta name="theme-color" content="#FAF7F2">
  <meta property="og:title" content="${escapeHtml(fullTitle)}">
  <meta property="og:description" content="${escapeHtml(SITE_TAGLINE)}">
  <meta property="og:type" content="website">
  <meta name="twitter:card" content="summary">
  ${extraHead}
</head>
<body class="surface-${escapeHtml(surface)}">

<header class="mansion-header">
  <div class="header-inner">
    <a class="brand" href="/mansion/" aria-label="${escapeHtml(SITE_TITLE)}">
      <span class="brand-mark">✦</span>
      <span class="brand-name">${escapeHtml(SITE_TITLE)}</span>
    </a>
    <nav class="primary-nav">
      <a href="/mansion/" class="nav-item ${isHere('today')}">Today</a>
      <a href="/mansion/lodestar" class="nav-item ${isHere('lodestar')}">Lodestar</a>
      <a href="/mansion/holdings" class="nav-item ${isHere('holdings')}">Holdings</a>
      <a href="/mansion/personal" class="nav-item ${isHere('personal')}">Personal</a>
      <a href="/mansion/quill" class="nav-item ${isHere('quill')}">Quill</a>
      <span class="nav-sep">·</span>
      <a href="/mansion/wanderings" class="nav-item ${isHere('wanderings')}">Wanderings</a>
      <span class="nav-sep">·</span>
      <a href="/mansion/support" class="nav-item ${isHere('support')}">Support</a>
    </nav>
    <div class="header-right">
      <form action="/mansion/search" method="GET" class="header-search" role="search">
        <input type="search" name="q" placeholder="Find…" aria-label="Search the Mansion">
      </form>
      ${user
        ? `<a class="account-link" href="/mansion/account">${escapeHtml(user.display_name || user.email)}</a>`
        : `<a class="account-link" href="/mansion/login">Enter</a>`
      }
    </div>
  </div>
</header>

<main class="mansion-main">
${body}
</main>

<footer class="mansion-footer">
  <div class="footer-inner">
    <span class="copy">© New Charter Ventures · ${SITE_TAGLINE}</span>
    <nav class="footer-nav">
      <a href="/mansion/about">About</a>
      <a href="/mansion/about/pricing">Pricing</a>
      <a href="/mansion/about/billing">Billing</a>
      <a href="/mansion/about/credits">Credits</a>
      <a href="/mansion/about/terms">Terms</a>
      <a href="/mansion/support">Support</a>
      <a href="https://newcharterventures.com/paideia/">Kalopaideia ↗</a>
    </nav>
  </div>
</footer>

${extraBody}
<script>
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/mansion/sw.js', { scope: '/mansion/' }).catch(() => {});
    });
  }
</script>
<script src="/mansion/analytics.js?v=1778800000" defer></script>
</body>
</html>`;
}
