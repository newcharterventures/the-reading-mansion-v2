# Mansion v2 — Build Plan (prototype → production)

_Filed 2026-05-20 by OpenClaw in response to Jae's "build this redesign as a
prototype and show me." The Claude Design bundle is unpacked at
`/home/jae/.openclaw/workspace/mansion-v2-prototype/` and serving live at
`http://127.0.0.1:3033/mansion-v2/` via the `mansion-v2-prototype.service`
user-systemd unit. This document is the path from that prototype to a real
production codebase._

## What's already done (2026-05-20)

- ✅ Bundle unpacked, all 17 JSX files compile through Babel cleanly.
- ✅ Static server `mansion-v2-prototype.service` on port 3033, enabled at
  boot, auto-restart on failure.
- ✅ Designer's "open letter" / strategy memo hidden by default
  (`showStrategy: false` in `app.jsx`). The tweaks panel can still toggle
  it on for internal review.
- ⏳ nginx exposure pending one elevated command (`sudo /tmp/expose-mansion-v2.sh`)
  to publish at `https://newcharterventures.com/mansion-v2/`.

## What the prototype is

Babel-in-browser React 18 SPA, no build step. Per Claude Design's
HANDOFF.md it is "the source of truth for what should be built, how it
should look, and how the infrastructure should be wired" — but it is
not runnable production code. It is a design specification rendered in
the browser.

## What needs to become real

The HANDOFF.md lists nine things explicitly out of scope:

| Out of scope in prototype | Lives in this build plan as |
|---|---|
| Backend services (auth, payments, Footnote proxy, DB) | Phase 1, 4 |
| Production frontend (real framework, no Babel-in-browser) | Phase 0 |
| Real Lodestar texts | Phase 3, plus EU PD lawyer memo at week 12 |
| Real audio | Phase 5 + ties into edge-tts sunset 2026-08-18 |
| Real images (Met Open Access, etc.) | Phase 6 |
| Production typography (self-host fonts, variable font versions) | Phase 0 |

## Phase plan (~18 weeks, 1–2 devs)

### Phase 0 — Framework + design system port (week 1)

- **Pick framework.** Recommended: **Astro + React islands**. Reasons:
  - Most of the Mansion is static-ish marketing pages (East Wing, Privacy,
    House Accounts, Lampkeeper archive). Astro ships zero JS to those.
  - Reader, Footnote, Tweaks panel need interactivity → React islands.
  - SSG for everything that isn't user-specific; SSR only where needed.
  - One mental model (Astro file = page), simple deploy.
- Alternative if Jae prefers: **Next.js (app router)**. More familiar in
  the ecosystem, heavier client bundle.
- Set up the repo at `/home/jae/.openclaw/workspace/mansion-v2/` (drop
  the `-prototype` suffix). Mirror the prototype's directory shape.
- Port `styles.css` + `today.css` + `lodestar.css` + `features.css`
  as-is. They are the design system. Don't touch them.
- Port `shell.jsx` → `src/components/Shell.tsx` (TypeScript from day one).
- Self-host Google Fonts (Cormorant Garamond, EB Garamond, Playfair
  Display, Crimson Pro, Libre Caslon Text, Inter, JetBrains Mono) via
  `@fontsource` or a vendored subset.
- Set up CI: typecheck, lint, run all 17 design pages on every commit.
- Delete `strategy.jsx` and `tweaks-panel.jsx` from the production build
  per HANDOFF.

### Phase 1 — Auth, billing, accounts (weeks 1–2)

- DB: Postgres (DO Managed). Schema lives in `mansion-v2/db/schema.sql`.
- Auth: Lucia or Auth.js, **sessions not JWT** (per the original infra
  README, which is at `/home/jae/.openclaw/workspace/mansion/docs/INFRASTRUCTURE.md`).
- Stripe Subscriptions with the three plans:
  - The Guest: free
  - The Resident: $12.99/mo
  - The Year: $89.99/yr (per Jae 2026-05-20)
- Bookplate gift flow: one-time Stripe Checkout that mints a giftable
  redemption code.
- **Wire `MANSION_SSO_SECRET` from day one** per
  `mansion/docs/CROSS-SITE-AUTH.md` (HS256, 30-min token, 4 h session).
  Even before Akousma needs it, set up the cookie + verification so the
  hard part isn't a Phase 9 surprise.

### Phase 2 — The Reader (weeks 3–4)

- **Local-first**, per HANDOFF and infra README §6. IndexedDB + OPFS for
  uploaded EPUB / PDF. Server stores ONLY metadata (filename, hash,
  position, annotations). User files never leave the device. Privacy
  copy says this loud.
- EPUB renderer: `epub.js` is the obvious pick. PDF: `pdf.js`.
- Three moods (Paper, Twilight, Ink) — already designed in
  `screens/secondary.jsx`.
- Typography panel — five serifs from the design system, no sans.
- Marginalia + commonplace storage in Postgres (small text payloads).
- Chapter auto-detection for EPUB (table-of-contents already there);
  PDF requires heuristic + LLM fallback (use `Phase 4` Footnote API).

### Phase 3 — Lodestar bookshop (weeks 5–6)

- Replace the 20 fictional titles in `books.jsx` with real public-domain
  works that match Jae's curation. Initial 20 (US-cleared) drawn from
  the existing Reading Mansion library at
  `/home/jae/.openclaw/workspace/mansion/data/lodestar-books/*.json`
  (already vetted on 2026-05-17 per `MEMORY.md`).
- Bundle pricing: $0.99 single → push 5/$3.99, 10/$6.99, 20/$9.99.
  **Free for Residents.**
- Book-detail pages: typography-only covers (already designed); no
  painted covers. Three sample paragraphs visible without sign-in.
- EU rights gate: only US-cleared titles available outside US until the
  week-12 lawyer memo lands.

### Phase 4 — The Footnote (weeks 7–8)

The high-stakes phase. Build the ten-layer defense stack from
`mansion/docs/INFRASTRUCTURE.md` §3.3 BEFORE the route opens to subs:

1. Subscription gate
2. Hard daily cap (20/account/day)
3. Hard monthly cost ceiling ($0.50/user/month)
4. Sliding-window rate limit (5 per 10 min)
5. Per-IP rate limit (50/IP/day)
6. Input cap (500 tokens server-side)
7. **Book-bound queries only** (browser sends `{bookId, charStart, charEnd, askType}`, server fetches the passage)
8. 24-hour cooldown on new accounts
9. Anomaly alerts (5 → 200/day spike → auto-pause + email)
10. Cache layer keyed on `(selection_hash, context_tag)`

**Apply the 2026-05-20 cost-ceiling aphorism**: build the usage tables
FIRST (`api_usage_daily`, `user_quotas`, `ip_buckets`), then the API
gate as an interface to them. Test persistence by restarting the
service.

Cost: Claude Haiku as default, Sonnet as opt-in "deep gloss." See
infra README §3.1.

Pre-compute Footnotes for Lodestar editions at ingest time (§3.4).

### Phase 5 — Akousma cross-site (weeks 9–10)

- Implement `mansion/lib/sso.js` + `paideia/lib/sso.js` per
  `mansion/docs/CROSS-SITE-AUTH.md` (already specified, no design work).
- HS256 shared secret, `ncv_sso` cookie scoped
  `Domain=newcharterventures.com`.
- Paideia mints its own session silently on first request with a valid
  `ncv_sso` cookie.
- After SSO works: signed-URL layer on `/library-audio` (per
  `paideia/docs/AUDIO-REMEDIATION.md`).
- **edge-tts hard sunset 2026-08-18** — migrate to Azure Speech (paid)
  for the 7 commercial-licensed languages. Phased, one language at a
  time. Greek first (most-used).

### Phase 6 — East Wing rooms (weeks 11–12)

- Poet's Corner (daily poem) — Project Gutenberg + a small curator
  pipeline.
- Akousma room — links into Kalopaideia via SSO.
- Oasis — Met Open Access painting gallery, **pre-processed at ingest**
  (WebP/AVIF, three sizes per image — see infra README §5).
- Folio — manuscript page gallery, same ingest pipeline.
- Kinema — Internet Archive embeds (already prototyped in
  `mansion/lib/kinema.js`).
- Airs — soundscapes from Internet Archive PD recordings (already
  prototyped in `mansion/lib/airs.js`).
- Diversions — three games:
  - Vespers cipher (daily 5-min literary puzzle)
  - Commonplace game (match 3 quotes to authors)
  - Klondike (already exists at `mansion/public/games/klondike.html`)
- Vespers cipher daily puzzle — small content pipeline, AI-generated
  or human-curated.

**LAWYER MEMO LANDS HERE.** Don't ship Akousma outside US until the
$800–1,500 one-pager (green/yellow/red per title) is signed.

### Phase 7 — The Hour + Vigils + Commonplace (weeks 13–14)

- The Hour: weekly-curated 60-min composition. Daily cron picks the
  active Hour; pipeline assembles reading + music + painting + poem.
- Vigils: reading-time logs (already in Lodestar schema).
- Commonplace: full page rendering of the user's accumulated
  highlights/notes. Export-to-print pipeline for the $32 Annual
  Commonplace (Lulu or Mixam at fulfillment time).

### Phase 8 — Bookplate gift flow + Lampkeeper (week 15)

- Bookplates: hand-lettered SVG generator + Stripe Checkout one-time.
  Three tiers ($12.99, $89.99, $299).
- Lampkeeper: Saturday weekly newsletter pipeline. Postmark as the
  ESP. Content: this week's poem + this week's East Wing room +
  this week's Oasis painting + Vespers cipher + invitation.

### Phase 9 — Privacy + House Accounts pages (week 16)

- Privacy page: already designed. Plain English. Live counter:
  "We have collected 0 tracking pixels this month."
- House Accounts: transparency report. Monthly revenue (rounded),
  monthly Claude spend (rounded), monthly bandwidth, monthly active
  subs. Pulled from the same DB that runs the site.

### Phase 10 — Polish + audit + pre-launch (weeks 17–18)

- Accessibility audit (WCAG 2.1 AA).
- Security review focused on Footnote, Stripe webhooks, SSO secret
  rotation.
- Load test: 100 concurrent Reader sessions, 50 concurrent Footnote
  requests. Verify circuit breakers fire.
- Soft launch to a waitlist of ~100 readers; gather feedback for 2
  weeks before public.

## What to NOT build (per HANDOFF + Jae standing orders)

- ❌ TTS for Lodestar text
- ❌ Live audio/video (no Circles, no The Post — removed 2026-05-20)
- ❌ Push notifications ("nothing pings")
- ❌ Native mobile apps (PWA suffices for v1)
- ❌ Recommendation algorithms
- ❌ Real-time collaborative reading
- ❌ Painted book covers (typography only)
- ❌ Algorithmic feeds of any kind
- ❌ Third-party analytics / tracking pixels

## Open questions (still need Jae's call)

1. **Framework.** Astro + React islands (my recommendation) vs Next.js
   vs Remix vs SvelteKit.
2. **Hosting target.** DO droplet (matches existing infra), DO App
   Platform, Render, Fly.io.
3. **Lodestar EU rights timing.** Block international launch on the
   week-12 lawyer memo, or ship US-only first?
4. **Self-host vs use existing Mansion infra.** The current Mansion
   (port 3032) is mostly marketing pages. Do we tear that down when
   v2 ships, or run side-by-side during a migration window?
5. **Spaces region** — NYC3 (matches probable US audience) vs SFO3.

## Cross-references

- `mansion/docs/INFRASTRUCTURE.md` — production architecture, cost
  model, defense stacks, recommended stack.
- `mansion/docs/CROSS-SITE-AUTH.md` — SSO spec (HS256, 30-min, 4 h).
- `mansion/docs/AUDIO-REMEDIATION.md` — audio pipeline rules.
- `paideia/docs/AUDIO-REMEDIATION.md` — Kalopaideia audio counterpart.
- `MEMORY.md` (root) — decision log, including 2026-05-20 approvals.

## Suggested next moves

1. **Run the nginx exposure** (`sudo /tmp/expose-mansion-v2.sh`) so the
   prototype is viewable at `https://newcharterventures.com/mansion-v2/`.
2. **Decide framework + hosting** (open question 1 + 2 above).
3. **Spin up the v2 repo** at `mansion-v2/` and port `styles.css` +
   `shell.tsx` as the first commit. Everything else flows from there.
