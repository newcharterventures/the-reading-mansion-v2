# The Reading Mansion

*A quiet place for readers.*

The Reading Mansion is a small Node/Express site for people who still read
books. It is one of two front rooms in the New Charter Ventures editorial
project; its sister site is **[Kalopaideia](https://github.com/newcharterventures/kalopaideia-v2)**
(classical-languages daily word). One identity, one wallet, two storefronts.

Live at: <https://newcharterventures.com/mansion/>

---

## What's in the Mansion

### Lodestar Editions
**27 public-domain classics** under a unified imprint, each $0.99. Newly-commissioned
introductions, museum-grade cover art (public-domain paintings only), yours forever
once bought.

**The catalog** (as of May 2026):
- **War and Peace** (Tolstoy, 14,386 lines)
- **Anna Karenina** (Tolstoy)
- **The Brothers Karamazov** (Dostoevsky)
- **Crime and Punishment** (Dostoevsky)
- **Ulysses** (Joyce)
- **The Portrait of a Lady** (James)
- **The Golden Bowl** (James)
- **Bleak House** (Dickens)
- **David Copperfield** (Dickens)
- **Our Mutual Friend** (Dickens)
- **Don Quixote** (Cervantes)
- **Vanity Fair** (Thackeray)
- **Madame Bovary** (Flaubert)
- **Tristram Shandy** (Sterne)
- **Jude the Obscure** (Hardy)
- **The Return of the Native** (Hardy)
- **The Rainbow** (Lawrence)
- **Howards End** (Forster)
- **The Age of Innocence** (Wharton)
- **The Great Gatsby** (Fitzgerald)
- **Mrs Dalloway** (Woolf)
- **Jacob's Room** (Woolf)
- **Emma** (Austen)
- **Persuasion** (Austen)
- **Mansfield Park** (Austen)
- **The Good Soldier** (Ford)
- **My Ántonia** (Cather)

**Pricing:**
- **Single book**: $0.99
- **Five-book bundle**: $3.99
- **Ten-book bundle**: $6.99
- **Twenty-book bundle**: $9.99
- **All-access**: included free for Akousma subscribers

### The Akousma
The **line-by-line audio library** of classical works (Greek, Latin, Old English,
Middle English, Welsh, Old Norse, Gaulish, French, German, Italian) in the
original languages with parallel English translation and word-by-word gloss.

**22 works across ten languages:**
- Homer: *Iliad* I + II + Proem, *Odyssey* I
- Plato: *Republic* I
- Sappho: Fragment 1
- Virgil: *Aeneid* I + Proem
- Catullus: Poem 85
- Cicero: *In Catilinam* I
- Dante: *Inferno* I
- Chaucer: *General Prologue*
- Beowulf: Prologue, *The Wanderer*, Cædmon's Hymn
- Goethe: *Erlkönig*
- Heine: *Die Lorelei*
- Ronsard, Villon (French poetry)
- Pwyll Prince of Dyfed (Welsh)
- Hávamál 1–10 (Old Norse)
- Gaulish Epigraphy Primer

**Subscription:** $12.99/month or $99.99/year. Unlocks every work here **and**
at Kalopaideia. Cancel any time.

**Free gateway:** *Odyssey Book 1* is free for any signed-in user.

(Backend identifier remains `stoa` for backward-compat; user-visible label is
"The Akousma" per the 2026-05-12 rebrand.)

### The East Wing
**Seven free rooms** — no account required:

1. **The Poet's Corner** — a daily poem with a quiet image
2. **The Folio** — public-domain plates from the Met Open Access collection
3. **The Oasis** — curated mood paintings, one at a time
4. **The Kinema** — public-domain silent films from the Internet Archive
5. **The Airs** — classical recordings paired to authors
6. **The Diversions** — Klondike solitaire (for now)
7. **The Akousma room** — the classics in their own languages (see above)

### The Personal Library
Upload your own **EPUBs and PDFs**; they open in the same calm reader as
everything else. Files stay on your device — the server only holds metadata
(filename, hash, reading position, highlights). Free for any signed-in user.

### Quill
A **clean drafting page** that autosaves locally and exports to DOCX, EPUB,
and PDF. Free for any signed-in user.

---

## Recent Updates (May 2026)

### Lodestar Expansion
- **27 complete novels** added (was 20 in April)
- **Chapter-split structure**: long books (War and Peace, Ulysses, Bleak House)
  are split into manageable chapter files
- **Museum-grade cover art**: every book has a public-domain painting cover
  (Salon-era, Pre-Raphaelite, Old Master, Romantic — no photos, no AI)
- **Cover metadata**: `data/lodestar-cover-paintings.json` tracks painting
  attribution, artist life dates, museum source

### Infrastructure Documentation
Three new comprehensive docs in `docs/`:

1. **`INFRASTRUCTURE.md`** — cost model, scaling plan, defense-in-depth for
   Footnote (Claude in the margin), circuit breakers, revenue projections,
   EU launch plan
2. **`CROSS-SITE-AUTH.md`** — shared JWT spec for Mansion ↔ Kalopaideia SSO
   (30-minute access tokens, 4-hour session window, HS256 shared secret)
3. **`AUDIO-REMEDIATION.md`** — TTS licensing audit, edge-tts → Azure Speech
   migration plan, signed-URL design for paywalled audio

### Support Page
- New `/mansion/support` route with **Epic-style subscription tiers**:
  - Monthly ($12.99/mo), Annual ($99.99/yr)
  - Reader ($5/mo), Scholar ($10/mo), Patron ($25/mo), Benefactor ($100/mo)
- Placeholder Payment Links (ready for Stripe Product setup)
- `public/components/support-epic.css` + `support-epic.js`

### Backend Enhancements
- **Per-book purchase handling**: Stripe webhooks now grant individual Lodestar
  book access on `checkout.session.completed`
- **Holdings queries**: `getUserBookAccess()`, `grantBookAccess()`,
  `getOwnedBooks()` in `lib/db.js`
- **Cover art helpers**: `getCoverPainting()` in `lib/catalog.js` fetches
  painting metadata for any Lodestar book
- **Improved daily quote**: `routes/today.js` now cycles through a curated
  list of literary quotes

---

## Architecture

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
                  │    stripe_customers,            │
                  │    stripe_events                │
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

### Key Design Decisions

1. **One Stripe customer** per user → one subscription billing relationship
2. **Shared accounts DB** (SQLite WAL mode) → both sites write concurrently
3. **Supabase for identity** → email/password + magic links + OAuth (Google, GitHub)
4. **DO Spaces for media** (future) → audio + images on CDN, not droplet disk
5. **Local-first Personal Library** → user files never leave device, zero
   liability for user uploads
6. **Server-side API gates** → all Claude / TTS / image-gen calls go through
   our backend, never expose paid-API keys to browser

Full architecture notes: [`docs/INFRASTRUCTURE.md`](./docs/INFRASTRUCTURE.md)

---

## Tech Stack

- **Node 20+** (ESM via `"type": "module"`)
- **Express 4**
- **better-sqlite3** for local SQLite (mansion.db + shared/accounts.db)
- **Supabase JS** client for shared auth + future Postgres migration
- **Stripe** for subscription + per-book purchase webhooks
- **multer + yauzl** for EPUB upload in the Personal Library
- **express-session** with SQLite-backed session store

**No build step. No bundler.** The server is plain ESM and the front-end is
hand-written HTML + CSS + ES-module JS served straight from `public/`.

---

## Running Locally

```bash
git clone https://github.com/newcharterventures/the-reading-mansion.git
cd the-reading-mansion
cp .env.example .env
# fill in SESSION_SECRET, SUPABASE_URL, SUPABASE_ANON_KEY,
# SUPABASE_SERVICE_ROLE_KEY at minimum.
npm install
npm run init-db          # one-time: scaffolds data/mansion.db + accounts.db
npm run seed-stoa        # one-time: loads classical works under data/stoa/library
npm run seed-lodestar    # one-time: loads 27 Lodestar books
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
| `ADMIN_BYPASS_TOKEN` | Admin-only token for diagnostics |

Until `STRIPE_SECRET_KEY` is set, every Subscribe button renders as
**"Subscribe — coming soon"** (disabled). When the env var is added and
the service restarts, the buttons auto-flip to live forms with no code
change.

---

## Production

The Mansion runs on a single DigitalOcean droplet behind nginx on
`newcharterventures.com`, reverse-proxied at `/mansion/`. Service is
managed by systemd (user unit):

```bash
systemctl --user status mansion    # check status
systemctl --user restart mansion   # restart
journalctl --user -u mansion -f    # live logs
```

The unit auto-restarts on crash. Nginx config lives at
`/etc/nginx/sites-enabled/default`.

**Deployment checklist** (when pushing to production):

1. `git pull origin main`
2. `npm install` (if package.json changed)
3. `systemctl --user restart mansion`
4. Verify: `curl -s http://localhost:3032/mansion/ | grep "The Reading Mansion"`
5. Check logs: `journalctl --user -u mansion -n 50`

---

## Repository Layout

```
.
├── server.js              # Express bootstrap: middleware, mounts, error handling
├── package.json
├── data/
│   ├── mansion.db         # SQLite: Lodestar/personal-library/quill (Mansion-only)
│   ├── shared/
│   │   └── accounts.db    # SQLite: users, holdings, subscriptions, stripe events
│   ├── stoa/library/      # JSON catalog of classical works (line-by-line)
│   ├── lodestar.json      # Lodestar catalog manifest (27 books)
│   ├── lodestar-books/    # Chapter-split JSON files for each book
│   └── lodestar-cover-paintings.json  # Cover art metadata
├── lib/
│   ├── catalog.js         # Loads Lodestar + Stoa catalog from disk
│   ├── db.js              # Mansion DB helpers (holdings, bookmarks, analytics)
│   ├── stripe.js          # Stripe client + isConfigured()
│   ├── stripe-webhook.js  # Webhook event handlers (sub + per-book purchases)
│   └── session.js         # Session store config
├── routes/                # One file per surface
│   ├── today.js           # The homepage
│   ├── lodestar.js        # The Bookshop
│   ├── wanderings.js      # The East Wing index + The Akousma reader
│   ├── stoa-audio.js      # Per-line audio fetch (backend route name kept)
│   ├── poets-corner/...   # The Poet's Corner routes
│   ├── folio.js, oasis.js, kinema.js, airs.js, diversions.js
│   ├── personal.js        # Upload + read your own EPUBs/PDFs
│   ├── quill.js           # The drafting page
│   ├── account.js, auth.js
│   ├── checkout.js        # Stripe checkout sessions + customer portal
│   ├── holdings.js        # User's owned books + subscription status
│   ├── support.js         # Support / pricing page
│   ├── about.js           # /about, /about/pricing, /about/billing, /about/terms
│   ├── seo.js             # robots.txt + sitemap.xml
│   ├── admin.js           # admin-only diagnostics
│   ├── search.js
│   ├── marks.js           # Highlights/bookmarks API
│   ├── analytics.js       # Reading analytics
│   └── page.js            # Lodestar reader
├── views/
│   └── layout.js          # Shared shell() + escapeHtml() helpers
├── public/                # Static assets — CSS, client JS, images, fonts
│   ├── css/
│   │   └── app.css        # Main stylesheet
│   ├── components/
│   │   ├── support-epic.css
│   │   └── support-epic.js
│   ├── cover-mockups/     # Design exploration (archived)
│   └── robots.txt
├── scripts/
│   ├── init-db.js         # Schema bootstrap
│   ├── seed-stoa.js       # Loads classical works into data/stoa/library
│   ├── seed-lodestar.js   # Loads 27 Lodestar books
│   └── ingest_guardian_pd.py  # Scraper for PD novels (utility)
├── docs/
│   ├── INFRASTRUCTURE.md         # Cost model + scaling plan
│   ├── CROSS-SITE-AUTH.md        # SSO spec (Mansion ↔ Kalopaideia)
│   └── AUDIO-REMEDIATION.md      # TTS licensing + migration
└── README.md              # This file
```

---

## Pricing

### Lodestar Editions
- **Single book**: $0.99
- **Five-book bundle**: $3.99 (save $0.96)
- **Ten-book bundle**: $6.99 (save $2.91)
- **Twenty-book bundle**: $9.99 (save $9.81)
- **Free for subscribers**: all 27 books included with Akousma subscription

### The Akousma
- **Monthly**: $12.99/month
- **Annual**: $99.99/year (save $55/year)
- Unlocks every classical work at **both** The Reading Mansion and Kalopaideia
- Cancel any time; cancellation takes effect at end of current billing period

### Patron Tiers (coming soon)
- **Reader**: $5/mo (early access to new Lodestar books)
- **Scholar**: $10/mo (downloadable audio, ad-free experience)
- **Patron**: $25/mo (custom requests, acknowledgment in About)
- **Benefactor**: $100/mo (1:1 tutoring, lifetime access)

### Free Access
- The entire **East Wing** (7 rooms)
- The first chapter of **every Lodestar book**
- ***Odyssey Book 1*** (the gateway work in The Akousma)
- The **Personal Library** for any signed-in user
- **Quill** drafting page for any signed-in user

No refunds for past billing periods. If you were charged in error,
write `billing@newcharterventures.com` and we'll fix it.

---

## Hard-Won Rules

Two standing editorial rules govern both sister sites, kept in
`~/.openclaw/workspace/MEMORY.md` and enforced across all content:

1. **Public domain only.** Every translation, image, audio source, and
   quotation is in the public domain or a license that permits unrestricted
   editorial use. Translations are pre-1929 by default. Images are verified
   PD via Wikimedia Commons API + author death year. No AI-generated images.

2. **Cover art must be museum-grade.** Salon-era oil, Pre-Raphaelite,
   Romantic landscape, Old Master, Symbolist — yes. Archaeological photos,
   manuscript folios, bronze fragments, coins, tourist site snapshots — no.
   Every cover is vision-audited against seven rules:
   - Museum-grade painterly (no photos)
   - Not scary/ghoulish (no monsters, demons, corpses)
   - Not nightmarish (must not repel a paying subscriber)
   - Not dark-hued (bright daylight color only)
   - Symmetrical composition (Raphael-classical, not chaotic)
   - Full color (no B&W engravings on their own)
   - PD-only (verified via artist death year + source)

Detailed curation rules + safelist + no-list:
`~/.openclaw/workspace/skills/paideia-covers/SKILL.md`

---

## Sister Site

[Kalopaideia](https://newcharterventures.com/paideia/) — a daily word
from each classical tradition (Greek, Latin, French, German, Italian,
Old English, Middle English, Welsh, Old Norse, Gaulish). Source at
<https://github.com/newcharterventures/kalopaideia-v2>.

The two sites share:
- One **auth identity** (Supabase)
- One **Stripe customer** (shared accounts DB)
- One **Akousma subscription** (unlocks classical works at both sites)
- One **holdings table** (a book bought at one is yours at the other)

Cross-site SSO spec: [`docs/CROSS-SITE-AUTH.md`](./docs/CROSS-SITE-AUTH.md)

---

## Contributing

The Reading Mansion is a private editorial project. The code is not open
to external contributions, but if you spot a bug or have a question, write
`info@newcharterventures.com`.

---

## License

The site code is proprietary to **New Charter Ventures LLC**.

All text content under the **Lodestar Editions** imprint and all translations /
public-domain works used by **The Akousma** are public-domain or licensed for
that use.

Cover art is public-domain painting only (see editorial rules above).

---

## Contact

**New Charter Ventures LLC**  
Email: <info@newcharterventures.com>  
Billing: <billing@newcharterventures.com>  
Live site: <https://newcharterventures.com/mansion/>

---

*The Reading Mansion is a quiet place. No algorithms. No notifications. Just books.*
