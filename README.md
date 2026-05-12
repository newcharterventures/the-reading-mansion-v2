# The Reading Mansion

*A quiet place for readers.*

The Reading Mansion is a small Node/Express site for people who still read
books. It is one of two front rooms in the New Charter Ventures editorial
project; its sister site is **[Kalopaideia](https://github.com/newcharterventures/paideia)**
(classical-languages daily word). One identity, one wallet, two storefronts.

Live at: <https://newcharterventures.com/mansion/>

---

## What's in the Mansion

- **Lodestar Editions** — twenty public-domain classics under a unified
  imprint, each $0.99. Newly-commissioned introductions, classical covers,
  yours forever once bought.
- **The Akousma** — the line-by-line audio library of classical works
  (Greek, Latin, Old English, German, French, Italian, etc.) in the
  original languages with parallel English translation and word-by-word
  gloss. Sold as a $11.99/month subscription that unlocks every work
  here AND at Kalopaideia. (Backend identifier remains `stoa` for
  backward-compat; user-visible label is "The Akousma" per the
  2026-05-12 rebrand.)
- **The East Wing** — seven free rooms:
  - **The Poet's Corner** (a daily poem with a quiet image)
  - **The Folio** (public-domain plates from the Met)
  - **The Oasis** (curated mood paintings, one at a time)
  - **The Kinema** (public-domain silent films)
  - **The Airs** (classical recordings paired to authors)
  - **The Diversions** (Klondike for now)
  - **The Akousma room** (the classics in their own languages)
- **The Personal Library** — upload your own EPUBs and PDFs; they open
  in the same calm reader as everything else. Free for any signed-in user.
- **Quill** — a clean drafting page that autosaves and exports to DOCX,
  EPUB, and PDF.

No algorithms. No recommendations. No push notifications. Sign in is
optional; the whole Mansion is browsable without an account.

---

## Architecture, briefly

```
                  ┌─────────────────────────────────┐
                  │    Supabase Auth (one user)     │
                  └────────────────┬────────────────┘
                                   │
                  ┌────────────────┴────────────────┐
                  │  Shared accounts DB (SQLite)    │
                  │  data/shared/accounts.db        │
                  │  - users, holdings,             │
                  │    subscriptions,               │
                  │    stripe_events, mappings      │
                  └─────────┬─────────────┬─────────┘
                            │             │
                            ▼             ▼
   ┌──────────────────────┐    ┌──────────────────────┐
   │  The Reading Mansion │    │     Kalopaideia      │
   │  /mansion/           │    │  /paideia/           │
   │  data/mansion.db     │    │  data/paideia.db     │
   └──────────────────────┘    └──────────────────────┘
              └──── Shared Akousma catalog ──────────┘
                   data/stoa/library/
```

One Stripe customer, one subscription, one signed-in identity across
both storefronts. A book bought at Lodestar belongs to the same account
that subscribes to The Akousma; the subscription unlocks classical
works on both sites simultaneously.

Full architecture: see [`ARCHITECTURE.md`](./ARCHITECTURE.md).

---

## Tech

- **Node 20+** (ESM via `"type": "module"`)
- **Express 4**
- **better-sqlite3** for local SQLite (mansion.db + shared/accounts.db)
- **Supabase JS** client for shared auth + future Postgres migration
- **Stripe** for subscription + per-book purchase webhooks
- **multer + yauzl** for EPUB upload in the Personal Library
- **express-session** with SQLite-backed session store

No build step. No bundler. The server is plain ESM and the front-end is
hand-written HTML + CSS + ES-module JS served straight from `public/`.

---

## Running locally

```bash
git clone https://github.com/newcharterventures/the-reading-mansion.git
cd the-reading-mansion
cp .env.example .env
# fill in SESSION_SECRET, SUPABASE_URL, SUPABASE_ANON_KEY,
# SUPABASE_SERVICE_ROLE_KEY at minimum.
npm install
npm run init-db          # one-time: scaffolds data/mansion.db + accounts.db
npm run seed-stoa        # one-time: loads classical works under data/stoa/library
npm start                # node server.js — defaults to port 3032
```

Open <http://localhost:3032/mansion/>.

For development with auto-reload:

```bash
npm run dev              # node --watch server.js
```

---

## Configuration

All configuration is via environment variables loaded from `.env`. See
[`.env.example`](./.env.example) for the canonical list. The important ones:

| Env var | Purpose |
|---|---|
| `PORT` | Server port (default 3032 in production) |
| `SESSION_SECRET` | Express-session signing key |
| `SUPABASE_URL` | `https://<project>.supabase.co` |
| `SUPABASE_ANON_KEY` | Public/anon Supabase key (auth client) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Supabase key (auth callbacks) |
| `MANSION_ACCOUNTS_DB` | Path to the shared accounts SQLite file |
| `MANSION_STOA_DIR` | Path to the Akousma library JSON tree |
| `STRIPE_SECRET_KEY` | `sk_live_...` or `sk_test_...` — gates Subscribe buttons |
| `STRIPE_WEBHOOK_SECRET` | `whsec_...` for the `/webhooks/stripe` route |

Until `STRIPE_SECRET_KEY` is set, every Subscribe button renders as
**"Subscribe — coming soon"** (disabled). When the env var is added and
the service restarts, the buttons auto-flip to live forms with no code
change.

---

## Production

The Mansion runs on a single droplet behind nginx on
`newcharterventures.com`, reverse-proxied at `/mansion/`. Service is
managed by systemd (user unit):

```bash
systemctl --user status mansion    # check status
systemctl --user restart mansion   # restart
journalctl --user -u mansion -f    # live logs
```

The unit auto-restarts on crash. Nginx config lives at
`/etc/nginx/sites-enabled/default` — see
[`NGINX-SNIPPET.md`](./NGINX-SNIPPET.md) for the proxy block.

---

## Repository layout

```
.
├── server.js              # Express bootstrap: middleware, mounts, error handling
├── package.json
├── data/
│   ├── mansion.db         # SQLite: Lodestar/personal-library/quill (Mansion-only)
│   ├── shared/
│   │   └── accounts.db    # SQLite: users, holdings, subscriptions, stripe events
│   └── stoa/library/      # JSON catalog of classical works (line-by-line)
├── lib/
│   ├── catalog.js         # Loads Lodestar + Stoa catalog from disk
│   ├── db.js              # Mansion DB helpers
│   ├── stripe.js          # Stripe client + isConfigured()
│   ├── stripe-webhook.js  # Webhook event handlers
│   └── ...
├── routes/                # One file per surface
│   ├── today.js           # The homepage
│   ├── lodestar.js        # The Bookshop
│   ├── wanderings.js      # The East Wing index + The Akousma reader
│   ├── stoa-audio.js      # Per-line audio fetch (backend route name kept)
│   ├── poets-corner/...   # The Poet's Corner (inside wanderings.js)
│   ├── folio.js, oasis.js, kinema.js, airs.js
│   ├── personal.js        # Upload + read your own EPUBs/PDFs
│   ├── quill.js           # The drafting page
│   ├── account.js, auth.js
│   ├── checkout.js        # Stripe checkout sessions + portal
│   ├── holdings.js
│   ├── about.js           # /about, /about/pricing, /about/billing, /about/terms
│   ├── seo.js             # robots.txt + sitemap.xml
│   ├── admin.js           # admin-only routes
│   ├── search.js
│   ├── marks.js           # Highlights/bookmarks API
│   ├── analytics.js
│   └── page.js            # Lodestar reader
├── views/
│   └── layout.js          # Shared shell() + escapeHtml() helpers
├── public/                # Static assets — CSS, client JS, images, fonts
├── scripts/
│   ├── init-db.js         # Schema bootstrap
│   └── seed-stoa.js       # Loads classical works into data/stoa/library
└── ARCHITECTURE.md        # Long-form design notes
```

---

## Pricing

- **Lodestar books** — $0.99 each, yours forever.
- **Lodestar bundles** — five for $3.99, ten for $6.99, twenty for $9.99.
- **The Akousma** — $11.99/month. Unlocks every classical work here and
  at Kalopaideia. Cancel any time; cancellation takes effect at the end
  of the current billing period.

Free: the entire East Wing; the first chapter of every Lodestar book;
**Odyssey Book 1** (the gateway work) in The Akousma; the Personal
Library for any signed-in user.

No refunds for past billing periods. If you were charged in error,
write `billing@newcharterventures.com` and we'll fix it.

---

## Sister site

[Kalopaideia](https://newcharterventures.com/paideia/) — a daily word
from each classical tradition. Source at
<https://github.com/newcharterventures/paideia>.

The two sites share one auth identity, one Stripe customer, and one
Akousma subscription. A book bought at one is yours at the other.

---

## License

The site code is private to New Charter Ventures LLC.

All text content under the **Lodestar Editions** imprint and all
translations / public-domain works used by **The Akousma** are
public-domain or licensed for that use. Cover art is public-domain
painting only — see the standing curation rules in
`~/.openclaw/workspace/skills/paideia-covers/SKILL.md` (mirrored across
both sister repos).

---

*The Reading Mansion is published by [New Charter Ventures LLC](https://newcharterventures.com).
Write us: <info@newcharterventures.com>.*
