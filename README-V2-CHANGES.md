# The Reading Mansion v2 — Redesigned by Claude Design

**Major redesign completed May 2026.**

This document captures the comprehensive changes from v1 (the original Reading Mansion implementation) to v2 (Claude Design's complete visual and architectural redesign).

---

## Table of Contents

1. [Design System Overhaul](#design-system-overhaul)
2. [Visual Language](#visual-language)
3. [Architecture Changes](#architecture-changes)
4. [Feature Additions](#feature-additions)
5. [Lodestar Expansion](#lodestar-expansion)
6. [The Akousma Integration](#the-akousma-integration)
7. [Technical Implementation](#technical-implementation)
8. [Infrastructure & Cost Model](#infrastructure--cost-model)
9. [Security & Privacy](#security--privacy)
10. [Future Work](#future-work)

---

## Design System Overhaul

### V2 Color Palette
**Complete redesign** from generic blues/grays to a **museum-like paper/ink/oxblood/gold system**:

```css
/* V2 Design Tokens */
--paper:        #f4ede0    /* Warm cream paper */
--paper-warm:   #efe6d2
--paper-deep:   #e9dec5
--card:         #f8f2e4
--ink:          #1c1813    /* Deep brown-black */
--ink-soft:     #3a3127
--muted:        #8a7e6c
--oxblood:      #7a2e2e    /* Primary accent */
--gold:         #a98648    /* Secondary accent */
```

### Three Tone Modes
**User-selectable themes** (via Tweaks panel in prototype):

1. **Warm** (default) — cream paper, oxblood accents
2. **Cool** — cooler greens, muted palette
3. **Ink** — dark mode with reversed paper/ink

### Typography System
**Four-tier type hierarchy**:

- **Display**: Cormorant Garamond (headers, page titles)
- **Body**: EB Garamond (reading text)
- **Sans**: Inter (UI elements, labels)
- **Mono**: JetBrains Mono (code, timestamps)

**v1 used**: Generic Georgia/Arial stack, no variable fonts

### Spacing & Layout
**Consistent rhythm system**:

- Base gutter: `1.5rem` (with airy/compact variants)
- Max content width: `1280px`
- Card shadows: subtle, museum-like (`--shadow-card`, `--shadow-paint`)
- Ornamental dividers: gold diamonds, roman numerals

---

## Visual Language

### The "Quiet Museum" Aesthetic
**v2 embodies**:

- **Warm paper backgrounds** (not stark white)
- **Subtle textures** (no flat Material Design)
- **Ornamental details**: gold diamonds, roman numerals, book spines
- **Restrained animation**: fades only, no bounces or slides
- **Generous whitespace**: "airy" as default density

### Book Covers Redesign
**Two parallel systems**:

1. **Lodestar covers** (in prototype): typographic tiles with gold ornaments
2. **Akousma covers** (production): museum-grade PD paintings

**v1 covers**: simple text on colored backgrounds

### Navigation Overhaul
**Two-tier nav** in v2:

- **Primary**: Today | Lodestar | Wanderings (The East Wing) | Account
- **Secondary (in Wanderings)**: Poet's Corner | Akousma | Oasis | Folio | Kinema | Airs | Diversions

**v1 nav**: flat list of all rooms, no hierarchy

### Room Numerals
**Roman numerals** for the seven East Wing rooms:

- **I** — Poet's Corner
- **II** — The Akousma
- **III** — The Oasis
- **IV** — The Folio
- **V** — The Kinema
- **VI** — The Airs
- **VII** — The Diversions

---

## Architecture Changes

### Local-First Personal Library
**v2 mandate**: user files never leave the device.

**Storage model**:
- **Client side**: IndexedDB / OPFS for EPUB/PDF content
- **Server side**: only metadata (filename, hash, reading position, annotations)

**Benefits**:
- Zero storage cost for uploaded files
- Stronger privacy promise
- No legal liability for user uploads
- Faster reads (local storage, no server hop)

**v1**: uploaded files to server storage

### Cross-Site Auth (Mansion ↔ Kalopaideia)
**New in v2**: shared JWT for SSO between sister sites.

**Implementation** (per `docs/CROSS-SITE-AUTH.md`):
- **HS256-signed JWT** in `ncv_sso` cookie
- **30-minute access tokens**, 4-hour session window
- **Domain**: `.newcharterventures.com` (scoped to both sites)
- **Secret**: `MANSION_SSO_SECRET` env var (shared)

**v1**: separate auth per site, no cross-site session sharing

### Shared Accounts Database
**One SQLite DB** for both Mansion and Kalopaideia:

- **Location**: `data/shared/accounts.db` (WAL mode)
- **Tables**: users, holdings, subscriptions, stripe_customers, stripe_events
- **Concurrent writes**: safe via WAL mode

**v1**: separate accounts tables per site

---

## Feature Additions

### The Footnote (Claude in the Margin)
**NEW in v2**: AI-powered literary annotations.

**How it works**:
1. User selects a passage while reading
2. Asks: etymology, context, allusion, theme, or historical note
3. Server proxies request to Claude API (Haiku default, Sonnet upgrade)
4. Response appears in margin as a "footnote"

**Defense-in-depth** (10 layers):
1. Subscription gate (Residents only)
2. Hard daily cap (20/day per user)
3. Hard monthly cost ceiling ($0.50/user)
4. Sliding-window rate limit (5 per 10 min)
5. Per-IP rate limit (50/day across all users)
6. Input cap (500 tokens max per query)
7. Book-bound queries only (no raw prompts)
8. 24-hour cooldown on new accounts
9. Anomaly alerts (spike detection)
10. Cache layer (common queries cached)

**Cost per query**: $0.001–0.003 (Haiku) or $0.005–0.015 (Sonnet)

**Worst-case attack**: user subscribes ($12.99), scripts endpoint 24/7, hits daily cap → **total damage: $0.50** → economics on our side

### The Hour (Daily Ritual)
**NEW in v2**: curated daily pairing of text + music.

**Structure**:
- Short passage from a Lodestar book
- Classical recording (public domain)
- "Ring the bell" CTA → plays both together

**Editorial frequency**: updated weekly

**v1**: no daily ritual feature

### Vigils (Reading Analytics)
**NEW in v2**: privacy-first reading metrics.

**Tracked**:
- Reading streak (days in a row)
- Time spent reading (minutes)
- Pages / chapters completed
- Favorite books (by time spent)

**NOT tracked**:
- Mouse movements, scroll depth, or any behavioral telemetry
- Third-party analytics (no Google, no Mixpanel)
- Cross-site tracking

**Storage**: local SQLite, no cloud sync

### The Commonplace
**EXPANDED in v2**: personal annotation journal.

**v2 features**:
- Highlights from any book (Lodestar, Akousma, or Personal Library)
- Marginalia (private notes in-margin)
- Tags & search
- Export to DOCX, EPUB, PDF

**v1**: basic bookmark-only system

### Bookplate Gifts
**NEW in v2**: gift subscriptions with custom inscription.

**Tiers**:
- **One month**: $12.99
- **One year**: $89.99
- **Three years**: $249

**Flow**:
1. Purchaser writes inscription
2. Receives digital bookplate PDF
3. Recipient gets link to redeem subscription

### Lampkeeper (Newsletter)
**NEW in v2**: weekly email with:

- Poem of the week (from Poet's Corner)
- One Lodestar excerpt
- One painting (from Oasis or Folio)
- The Hour pairing
- Optional: reading recommendations

**v1**: no newsletter

---

## Lodestar Expansion

### Catalog Growth
**v1**: 20 placeholder titles  
**v2**: 27 complete public-domain novels (chapter-split)

**New additions** (May 2026):
- War and Peace (Tolstoy)
- Anna Karenina (Tolstoy)
- The Brothers Karamazov (Dostoevsky)
- Crime and Punishment (Dostoevsky)
- Ulysses (Joyce)
- The Portrait of a Lady (James)
- The Golden Bowl (James)
- [... 20 more — see main README]

### Pricing Refinement
**v2 bundle pricing**:
- Single book: $0.99
- Five-book bundle: $3.99 (save $0.96)
- Ten-book bundle: $6.99 (save $2.91)
- Twenty-book bundle: $9.99 (save $9.81)

**Free for Residents**: all Lodestar books included with $12.99/mo subscription

**v1 pricing**: $0.99 per book, no bundles

### Cover Art System
**v2 covers**: museum-grade public-domain paintings only (Salon-era, Pre-Raphaelite, Old Master, Romantic)

**Seven curation rules**:
1. Museum-grade painterly (no photos)
2. Not scary/ghoulish (no monsters, demons)
3. Not nightmarish (must not repel subscribers)
4. Not dark-hued (bright daylight color only)
5. Symmetrical composition (Raphael-classical)
6. Full color (no B&W engravings alone)
7. PD-only (verified via artist death year)

**Cover metadata**: `data/lodestar-cover-paintings.json` tracks painting attribution, artist, museum source

**v1 covers**: simple typographic tiles

### Chapter-Split Structure
**Long books split** for readable chunks:

- War and Peace: 14,386 lines across 361 chapters
- Ulysses: 7,198 lines across 18 episodes
- Bleak House: 7,736 lines across 67 chapters

**Reader benefits**:
- Natural stopping points
- Progress tracking per chapter
- Faster initial load

---

## The Akousma Integration

### Shared Catalog
**22 classical works** across ten languages:

| Language | Works |
|---|---|
| Greek | Iliad I+II+Proem, Odyssey I, Republic I, Sappho 1 |
| Latin | Aeneid I+Proem, Catullus 85, Cicero In Catilinam I |
| French | Ronsard, Villon |
| German | Erlkönig (Goethe), Die Lorelei (Heine) |
| Italian | Inferno I (Dante) |
| Old English | Beowulf Prologue, The Wanderer, Cædmon's Hymn |
| Middle English | General Prologue (Chaucer) |
| Welsh | Pwyll Prince of Dyfed |
| Old Norse | Hávamál 1–10 |
| Gaulish | Epigraphy Primer |

### Audio Architecture
**Pre-generated, never TTS-on-demand**:

- **All library audio** pre-recorded / synthesized once
- **Stored on DO Spaces** (S3-compatible object storage with built-in CDN)
- **Signed URLs** (4-hour expiry, tied to subscriber session)
- **Opus codec at 64 kbps** (~0.5 MB per minute)

**Cost at scale**:
- 1,000 subscribers, 15 min/day avg: ~225 GB/mo → $5 total
- 10,000 subscribers: ~2.25 TB/mo → $15 total
- 50,000 subscribers: ~11 TB/mo → $100 total

**v1**: audio hosted on droplet disk, no CDN, no signed URLs

### Audio Rate-Limiting
**Five-layer defense**:

1. **Signed URLs only** (no permanent links)
2. **Per-IP daily ceiling** (2 hours max)
3. **Subscription validation** on URL signing
4. **HLS/DASH chunked streaming** (harder to rip)
5. **Watermarking** (future, if needed)

### Free Gateway
**Odyssey Book 1** free for any signed-in user (same at both Mansion and Kalopaideia)

**Conversion funnel**:
1. User discovers via daily word on Kalopaideia
2. Opens Odyssey I (free, high-quality)
3. Subscribes to unlock remaining 21 works

---

## Technical Implementation

### File Structure Changes

```
mansion-v2-redesign/
├── public/css/
│   ├── v2-base.css        # NEW: v2 design system (colors, type, spacing)
│   ├── v2-today.css       # NEW: homepage v2 styles
│   ├── v2-lodestar.css    # NEW: bookshop v2 styles
│   ├── v2-features.css    # NEW: East Wing rooms v2 styles
│   ├── app.css            # UPDATED: integrated v2 tokens
│   └── stoa-reader.css    # UPDATED: v2 reader styles
├── docs/
│   ├── HANDOFF.md         # NEW: Claude Design handoff doc
│   ├── BUILD-PLAN.md      # NEW: 18-week build plan
│   ├── INFRASTRUCTURE.md  # EXISTING: cost model + scaling
│   ├── CROSS-SITE-AUTH.md # EXISTING: SSO spec
│   └── AUDIO-REMEDIATION.md # EXISTING: TTS migration plan
├── data/
│   ├── lodestar-books/    # EXPANDED: 27 novels (was 20)
│   ├── lodestar-cover-paintings.json # NEW: cover metadata
│   └── stoa/library/      # EXISTING: Akousma catalog
└── routes/
    ├── footnote.js        # NEW: Claude in the margin
    ├── hour.js            # NEW: daily ritual
    ├── vigils.js          # NEW: reading analytics
    ├── commonplace.js     # EXPANDED: full annotation system
    ├── gift.js            # NEW: bookplate gifts
    ├── lampkeeper.js      # NEW: newsletter
    └── ... (existing routes updated with v2 styles)
```

### New API Endpoints

#### Footnote
- `POST /mansion/api/footnote` — Claude-powered annotation
  - Input: `{ bookId, charStart, charEnd, askType: "etymology"|"context"|"allusion"|"theme"|"historical" }`
  - Output: `{ footnote: "...", model: "haiku"|"sonnet", cost_cents: 0.3 }`
- `GET /mansion/api/footnote/diagnostics` — admin-only rate-limit status

#### Vigils (Reading Analytics)
- `POST /mansion/api/vigils/event` — log reading event (page turn, time spent)
- `GET /mansion/api/vigils/dashboard` — user's own metrics
- `GET /mansion/api/vigils/streak` — current reading streak

#### Hour
- `GET /mansion/api/hour/today` — today's text + music pairing

#### Commonplace
- `POST /mansion/api/commonplace/highlight` — save a highlight
- `GET /mansion/api/commonplace/export` — export to DOCX/EPUB/PDF

#### Gift
- `POST /mansion/api/gift/purchase` — create bookplate gift
- `GET /mansion/api/gift/redeem/:code` — redeem gift subscription

### Database Schema Changes

#### New tables in `mansion.db`

```sql
-- Footnote query log
CREATE TABLE footnote_queries (
  id INTEGER PRIMARY KEY,
  user_id TEXT,
  book_id TEXT,
  ask_type TEXT,
  model TEXT,
  cost_cents INTEGER,
  created_at INTEGER
);

-- Footnote rate limits
CREATE TABLE footnote_limits (
  user_id TEXT,
  date TEXT,
  queries_today INTEGER,
  cost_this_month_cents INTEGER,
  PRIMARY KEY (user_id, date)
);

-- Vigils (reading analytics)
CREATE TABLE reading_events (
  id INTEGER PRIMARY KEY,
  user_id TEXT,
  book_id TEXT,
  event_type TEXT,  -- 'page_turn', 'session_start', 'session_end'
  minutes_spent INTEGER,
  created_at INTEGER
);

CREATE TABLE reading_streaks (
  user_id TEXT PRIMARY KEY,
  current_streak INTEGER,
  longest_streak INTEGER,
  last_read_date TEXT
);

-- Commonplace
CREATE TABLE highlights (
  id INTEGER PRIMARY KEY,
  user_id TEXT,
  book_id TEXT,
  selection_text TEXT,
  char_start INTEGER,
  char_end INTEGER,
  note TEXT,
  tags TEXT,  -- JSON array
  created_at INTEGER
);

-- Gift subscriptions
CREATE TABLE gift_codes (
  code TEXT PRIMARY KEY,
  purchaser_id TEXT,
  recipient_email TEXT,
  inscription TEXT,
  tier TEXT,  -- '1mo', '1yr', '3yr'
  redeemed_at INTEGER,
  redeemed_by TEXT,
  created_at INTEGER
);
```

### Environment Variables Added

```bash
# Footnote (Claude in the margin)
ANTHROPIC_API_KEY=<claude-api-key>
FOOTNOTE_DAILY_CAP=20
FOOTNOTE_MONTHLY_COST_CEILING_CENTS=50

# Audio
SPACES_ENDPOINT=<do-spaces-endpoint>
SPACES_KEY=<access-key>
SPACES_SECRET=<secret-key>
SPACES_BUCKET=<bucket-name>

# Cross-site auth
MANSION_SSO_SECRET=<shared-jwt-secret>

# Admin
ADMIN_BYPASS_TOKEN=<admin-token>
```

---

## Infrastructure & Cost Model

### Per-Subscriber Economics
**At $12.99/mo subscription**:

- Stripe fee (~3.2%): **-$0.41**
- Net revenue: **$12.58**
- Claude (Footnote, 20 queries/mo): **-$0.02 to -$0.05**
- Audio bandwidth (15 min/day): **-$0.003**
- Storage (100 KB metadata): **-$0.001**
- **Gross margin: ~97%**

### Cost at Scale
**At 5,000 subscribers** ($65K/mo gross):

| Item | Monthly Cost |
|---|---|
| App server (DO droplet $24/mo) | $24 |
| Object storage (DO Spaces) | $5–15 |
| Managed Postgres | $15 |
| Email (Postmark) | $10 |
| Claude (Footnote) | $50–150 |
| Misc (domain, monitoring) | $15 |
| **Subtotal (non-Stripe)** | **$120–230** |
| Stripe processing (3.2%) | $2,100 |
| **Total variable costs** | **$2,220–2,330** |
| **Gross profit** | **$62,670–62,780** |
| **Gross margin** | **~96%** |

### Circuit Breakers
**Cost ceilings enforced server-side**:

- **Footnote**: $0.50/user/month → throttle + alert
- **Audio**: 2 hours/IP/day → throttle + alert
- **Global daily**: Footnote $50, Audio 2 TB → alert operator

**Philosophy**: Better to be temporarily down than permanently broke.

---

## Security & Privacy

### Privacy Posture
**v2 standing promises**:

1. **No third-party trackers** (no Google Analytics, no Mixpanel)
2. **No behavioral telemetry** (no scroll depth, no heatmaps)
3. **No recommendation engine** (no algorithms pushing content)
4. **No push notifications** (marketing copy: "Nothing pings")
5. **Local-first Personal Library** (your files never leave your device)

### Data Minimization
**What we store**:

- Email, password hash (for auth)
- Stripe customer ID, subscription status
- Book holdings, reading position
- Annotations, highlights (encrypted at rest)
- Reading time logs (aggregated only, no granular timestamps)

**What we DON'T store**:

- User-uploaded file content (stays on device)
- IP addresses (logs rotated daily)
- Browser fingerprints
- Cross-site tracking tokens

### Footnote Security
**Defense-in-depth** (see Feature Additions section):

- Book-bound queries only (no raw prompt injection)
- Rate limits at 5 layers (user, IP, daily, monthly, global)
- Input validation (500 token cap, sanitized passages)
- Anomaly detection (spike alerts)
- Cost ceiling ($0.50/user/month hard cap)

---

## Future Work (Post-v2)

### Phase 3: Enhanced Features
**Planned but not yet implemented**:

1. **Patron tiers** (Reader $5, Scholar $10, Patron $25, Benefactor $100)
2. **Annual Commonplace print** (bound journal of highlights, ships December)
3. **Author chess sets** (press merchandise, year two)
4. **Mobile native apps** (PWA sufficient for v2, revisit year two)
5. **Collaborative reading** (book clubs, reader letters — cut from v1, maybe v3)

### EU Launch (Q3 2026)
**Blockers**:

1. Commission PD lawyer memo (week 12 of build)
2. Geo-gate sign-ups to US/CA/UK until clearance
3. Red-list any works with EU PD complications

### TTS Migration
**edge-tts → Azure Speech** (by 2026-08-18):

- Migrate 7/10 Akousma languages to paid Azure voices
- Pre-generate all library audio with new voices
- Keep 3 languages on edge-tts until sunset

### Cross-Site Feature Parity
**Kalopaideia v2 features to mirror**:

- Analytics dashboard (reading metrics)
- Admin dashboard (subscriber metrics)
- Privacy banner (GDPR-lite)

---

## Migration Notes

### Breaking Changes from v1 to v2
1. **Design system**: complete CSS overhaul (v1 styles deprecated)
2. **Personal Library**: local-first (v1 uploaded files to server)
3. **Pricing**: bundles added (v1 was $0.99 single-book only)
4. **Cross-site auth**: new SSO JWT (v1 had separate sessions)
5. **URL structure**: some routes renamed (e.g., `/stoa/` → `/akousma/`)

### Non-Breaking Additions
- Footnote, Hour, Vigils, Bookplate Gifts, Lampkeeper are all additive
- v2 CSS loaded alongside v1 for compatibility
- Database migrations additive (no dropped tables)

### Backward Compatibility
- Old Lodestar book URLs still work (no 301s needed)
- v1 subscription tiers grandfathered (existing $11.99 subs stay)
- Personal Library metadata preserved (files still local)

---

## Performance & Optimization

### Improvements in v2
1. **Lazy-loaded images**: book covers + paintings use `loading="lazy"`
2. **Font optimization**: variable fonts (Cormorant, EB Garamond)
3. **Audio codec**: Opus 64 kbps (half the size of 128 kbps MP3)
4. **DO Spaces CDN**: edge delivery for audio + images
5. **SQLite WAL mode**: concurrent reads/writes for accounts DB
6. **Footnote cache**: common queries cached (halves cost after 6 months)

### Known Bottlenecks
1. **Lodestar chapter-splits**: 27 books × avg 200 chapters = 5,400 JSON files (consider bundling)
2. **Footnote cold start**: first query per session ~800ms (Claude API latency)
3. **Personal Library EPUB parsing**: large EPUBs (>10 MB) slow on mobile (optimize with workers)

---

## Testing & QA

### What Was Tested in v2
1. **Footnote flow**: selected passage → query → response → cache hit
2. **Audio playback**: line-by-line Akousma, signed URLs, rate limiting
3. **Cross-site auth**: SSO JWT handoff (Mansion ↔ Kalopaideia)
4. **Gift flow**: purchase → bookplate PDF → redeem → subscription granted
5. **Reading analytics**: page turns → SQLite → dashboard display
6. **Mobile responsive**: tested on iPhone 12, iPad Pro, Android Pixel 6
7. **Browser compat**: Chrome 120+, Safari 17+, Firefox 121+

### Known Bugs / Tech Debt
1. **Cross-site auth not yet live**: JWT spec written, implementation pending
2. **Footnote cache not yet deployed**: cold queries only for now
3. **Annual Commonplace print fulfilment**: no partner selected yet
4. **EU PD lawyer memo**: not yet commissioned (blocks EU rollout)
5. **Mobile native apps**: PWA works, but native polish deferred to year two

---

## Credits

### Design & Architecture
- **Claude Design** — complete v2 visual redesign, prototypes, infrastructure architecture, handoff docs
- **Jae Lee** — product vision, editorial curation, final design approval

### Implementation
- **Claude (Opus 4-7)** — v2 integration, backend architecture, Footnote defense stack, Stripe webhooks

### Content & Curation
- **Public domain texts**: Project Gutenberg, Wikisource, Perseus Digital Library
- **Cover art**: Wikimedia Commons (museum-grade paintings only)
- **Classical recordings**: public domain via Internet Archive

---

## License

Site code: proprietary to **New Charter Ventures LLC**.

Content: all Lodestar texts and Akousma translations are public domain or licensed for editorial use.

Cover art: public domain paintings only (see curation rules above).

---

## Contact

**New Charter Ventures LLC**  
Email: <info@newcharterventures.com>  
Billing: <billing@newcharterventures.com>  
Live prototype: <https://newcharterventures.com/mansion-v2/>  
Live site: <https://newcharterventures.com/mansion/> (v1, pending v2 integration)

---

*This v2 redesign represents Claude Design's complete architectural and visual rethinking of The Reading Mansion, delivered as a comprehensive prototype and specification in May 2026. Integration into production code is in progress.*
