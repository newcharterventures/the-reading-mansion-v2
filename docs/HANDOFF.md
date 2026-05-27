# HANDOFF — for OpenClaw

This bundle is the complete design + engineering specification for The
Reading Mansion. It is **not** runnable production code — it is the
*source of truth* for what should be built, how it should look, and how
the infrastructure should be wired.

## What is in this bundle

```
Reading Mansion Redesign.html      ← Visual prototype. Open in a browser.
README.md                          ← Infrastructure handoff (production architecture).
CROSS-SITE-AUTH.md                 ← Mansion ⇄ Kalopaideia auth spec.
HANDOFF.md                         ← This file.

styles.css                         ← Base design system (colors, type, layout primitives).
today.css                          ← Today (homepage) styles.
lodestar.css                       ← Lodestar bookshop styles.
features.css                       ← The nine feature pages' styles.

shell.jsx                          ← Shared components: Nav, Footer, ornaments.
books.jsx                          ← Twenty fictional Lodestar editions (sample data).
app.jsx                            ← Screen router + Tweaks panel.
tweaks-panel.jsx                   ← Dev-mode design knobs (do not ship to production).

screens/today.jsx                  ← Homepage.
screens/lodestar.jsx               ← Lodestar bookshop + single-book detail.
screens/strategy.jsx               ← In-design strategy memo (do not ship to production).
screens/secondary.jsx              ← Reader, Pricing screens.
screens/upload.jsx                 ← Your Library / Bring-Your-Own-Books.
screens/hour.jsx                   ← The Hour.
screens/commonplace.jsx            ← The Commonplace.
screens/footnote.jsx               ← The Footnote (AI scholar) deep dive.
screens/gift.jsx                   ← Bookplates / gift flow.
screens/games.jsx                  ← Diversions with three playable games.
screens/lampkeeper.jsx             ← Weekly newsletter.
screens/privacy.jsx                ← Privacy promise page.
screens/house.jsx                  ← House Accounts (transparency).
```

## How to use it

1. **Open `Reading Mansion Redesign.html` in a browser.** This is the
   complete visual specification — every page, every interaction, every
   piece of copy is in there. Walk the top nav left to right, and the
   footer, to see all thirteen screens.

2. **Read `README.md` next.** It is the production architecture: cost
   model, Footnote rate-limit and abuse-defense rules, Akousma audio
   pipeline, image gallery rules, local-first Personal Library, Stripe
   handling, recommended stack, and a list of "things to NOT build."

3. **Read `CROSS-SITE-AUTH.md` after that.** It specifies how the
   Mansion and Kalopaideia share subscription state — HS256-signed JWTs,
   handoff redirect flow, secret rotation, failure modes.

## What is *not* in this bundle

You are looking at a designer's deliverable, not an engineer's. The
following are explicitly **out of scope** for what's been handed over —
OpenClaw should plan and build all of these from the specifications:

- **Backend services.** The design includes no real auth, no real
  payment integration, no real Footnote API proxy, no real database.
- **Production frontend.** The visual prototype is a single HTML file
  loading Babel in the browser. Production should be a real React /
  Next / Astro / framework-of-choice codebase that recreates these
  designs pixel-for-pixel.
- **Real Lodestar texts.** The twenty titles in `books.jsx` are fictional
  placeholders. Real Lodestar should be public-domain texts you have
  legally cleared (US and EU separately — see README §12.4).
- **Real audio.** Akousma audio files do not exist in this bundle. The
  audio architecture is fully specified (see README §4) but the
  recording / TTS-generation work is its own project.
- **Real images.** The Oasis and The Folio reference Met Open Access
  imagery, but no images are bundled. They should be ingested at run
  time per the rules in README §5.
- **Production-quality typography.** The prototype loads Google Fonts;
  production should self-host fonts and consider variable-font versions
  for performance.

## What OpenClaw should treat as final

The following are *decisions*, not suggestions. They should be implemented
as-is unless OpenClaw can articulate a specific reason to change one and
get sign-off:

- **The visual language** — palette, type system, ornaments, room
  numerals, the "tile" book covers (typography only, no painted covers),
  the warm-paper / oxblood / gold accent system.
- **The seven rooms structure** — Poet's Corner, Akousma, Oasis, Folio,
  Kinema, Airs, Diversions, plus The Commonplace.
- **The pricing** — Guest (free) / Resident ($12.99/mo) / The Year
  ($89.99/yr). No lifetime tier, no algorithmic upsells.
- **The Footnote architecture** — server-proxied, book-bound queries
  only, the ten-layer defense stack in README §3.3.
- **The local-first Personal Library architecture** — never upload files
  to the server.
- **The privacy posture** — no third-party trackers, no analytics
  pixels, no recommendation engine, ever.
- **The voice and copywriting** — every string of body copy in the
  prototype is intentional. Match its register.

## What OpenClaw should treat as starting point, not gospel

- **The fictional book titles in `books.jsx`** — replace with real
  public-domain works.
- **The Hour's specific pairings** — the Hour is curated weekly; whoever
  edits it picks the actual contents.
- **The newsletter archive titles in `screens/lampkeeper.jsx`** — these
  are placeholders.
- **The screens marked as "for design review only"** — the strategy
  section on Today (`screens/strategy.jsx`) and the Tweaks panel
  (`tweaks-panel.jsx`) are *internal review surfaces*. They should be
  cut from production before launch.

## Build order suggestion

Suggested phasing, for whoever ends up project-managing this:

1. **Week 1–2** — auth, billing, subscriptions, basic account model.
   (Mansion DB schema, Stripe integration, login, signup.)
2. **Week 3–4** — the Reader. Local-first EPUB / PDF rendering, three
   moods, typography panel, marginalia + commonplace storage.
3. **Week 5–6** — Lodestar bookshop, book-detail pages, $0.99 / bundle
   pricing, "free for Residents" gate.
4. **Week 7–8** — The Footnote with full ten-layer abuse defense,
   cost-ceiling tables, anomaly alerting.
5. **Week 9–10** — Cross-site auth to Kalopaideia (per CROSS-SITE-AUTH.md),
   Akousma room.
6. **Week 11–12** — The East Wing rooms (Poet's Corner, Oasis, Folio,
   Kinema, Airs), Vespers cipher daily puzzle.
7. **Week 13–14** — The Hour daily ritual, Vigils, Commonplace full page.
8. **Week 15** — Bookplate gift flow, Lampkeeper newsletter pipeline.
9. **Week 16** — Privacy + House Accounts pages, transparency report
   infrastructure.
10. **Week 17–18** — Polish, accessibility audit, security review,
    pre-launch.

That's roughly five months of engineering for one to two people. Cut
scope if needed; do not cut the Footnote abuse defense, the privacy
posture, or the local-first Reader.

## Open questions before kickoff

Listed throughout the docs but summarized here:

1. Will the Mansion live on its own top-level domain or a sub-path of
   newcharterventures.com? (CROSS-SITE-AUTH §10.1)
2. Final framework choice (Next.js / Astro / SvelteKit / Remix)?
3. Hosting target — DO droplet, DO App Platform, Render, Fly.io?
4. Lodestar texts: which 40 specific works, cleared for US + EU?
5. Akousma audio plan: paid TTS provider migration (Azure paid? Google
   Cloud TTS?), or recorded voice actors? (README §12.3)
6. EU rights review timing — pre-launch blocker. (README §12.4)
7. Email provider — Postmark, Resend, or Mailgun?
8. Annual Commonplace print fulfilment partner — Lulu, Blurb, Mixam?

---

*The Reading Mansion · design + engineering handoff · v1 · May 2026*
