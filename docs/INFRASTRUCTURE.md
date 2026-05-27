# The Reading Mansion — Infrastructure & Cost Notes

_Source: handoff doc from Jae, 2026-05-20. Filed here as the canonical
Mansion infra reference. Kalopaideia keeps a focused excerpt at
`paideia/docs/INFRASTRUCTURE-akousma.md`._

_2026-05-20 update: Per Jae, **Circles** and **The Post** are removed
from the Mansion product. The doc below originally mentioned both;
those mentions have been struck out or rewritten. The Mansion is now
strictly automated and single-reader: Reader, Lodestar, the East Wing
rooms, Vespers cipher, The Footnote, The Commonplace, Vigils, and
Akousma. No human-in-the-loop content. (Circles may return after wide
adoption; the design notes are preserved in chat history.)_

_2026-05-20 update: Per Jae, the **$499 Lifelong** tier is removed and
replaced with **$89.99/year** as the annual option._

A handoff document for the engineering team. This captures the cost
modelling and architectural rules behind the Claude-powered features and
the Kalopaideia / Akousma audio integration, plus general infra guidance
for The Reading Mansion at scale.

Written for whoever is building this, including OpenClaw or any other
agent / contractor picking up the work.

---

## 1. The big-picture cost model

The Mansion is structurally a **high-margin subscription** business.
At $12.99/month, after Stripe takes ~3.2%, the net per subscriber is
about **$12.50/month**. Every other variable cost — Claude, bandwidth,
storage — is in the cents range per user.

At 5,000 subscribers ($65K/mo gross revenue), expected monthly costs:

| Item | Estimate |
|--------------------------------------|------------------|
| App server (1× DO droplet, $24/mo) | $24 |
| Object storage (DO Spaces) | $5–15 |
| Managed Postgres (basic tier) | $15 |
| Email (Postmark, Resend) | $10 |
| Claude (Footnote, with caps) | $50–150 |
| Domain, monitoring, misc. | ~$15 |
| **Subtotal (non-Stripe)** | **$120–230** |
| Stripe processing (~3.2%) | ~$2,100 |
| **Gross margin** | **~95%** |

Stripe is by a wide margin the biggest variable cost. Claude is second.
Audio bandwidth is in the noise. Plan accordingly.

---

## 2. The architectural rule that ends 95% of the cost risk

**Never let a browser talk to Claude directly with the production API
key.** Every Claude call goes through the Mansion's own server:

```
browser → Mansion server (authenticated) → Claude API
              ↑
              rate limits, validation, cost caps live here
```

Same rule for any other paid third-party API (TTS, image gen, etc.).
The server is where you enforce everything.

---

## 3. The Footnote (Claude in the margin)

### 3.1 Per-query cost

A Footnote call is small by AI standards.

- **Input**: selected passage (~200 tokens) + short system prompt
  (~400 tokens) + one nearby paragraph for context (~200 tokens) → **~800 tokens in**
- **Output**: 80–200 words → **~250 tokens out**

Approximate cost per call:

| Model           | Cost / call     | Notes                                     |
|-----------------|-----------------|-------------------------------------------|
| Claude Haiku    | $0.001 – $0.003 | Default. Fast, more than smart enough.    |
| Claude Sonnet   | $0.005 – $0.015 | For "deep gloss" upgrade button only.     |

### 3.2 Per-subscriber monthly cost

- Typical reader: 10–20 queries/month → **$0.01–0.05**
- Power user: 60 queries/month → **$0.06–0.18 on Haiku**

At $12.99 subscription, Footnote spend is comfortably **1–3% of revenue**.

### 3.3 Abuse defense — what to build server-side

All of these are mandatory, not nice-to-haves:

1. **Subscription gate.** No active Resident sub, no Footnote. Period.
2. **Hard daily cap per account.** 20 Footnotes / day, resets at
   midnight. Bounds worst-case to ~600 calls/month ≈ $1.80.
3. **Hard monthly cost ceiling per account.** Track cumulative spend;
   throttle at $0.50/user/month with a polite message
   *("the lamp is dim — back tomorrow")*.
4. **Sliding-window rate limit.** Max 5 Footnotes per 10 minutes per
   user. Invisible to humans, deadly to bots.
5. **Per-IP rate limit.** 50 Footnotes/IP/day total across all users.
   Catches shared / leaked credentials.
6. **Input cap per query.** Selected passage hard-clipped server-side
   to ~500 tokens. Reject anything over 1,000.
7. **Book-bound queries only.** The browser sends `{ bookId, charStart,
   charEnd, askType }` — never raw prompt text. Server pulls the passage
   from the book it knows the user has uploaded or owns. *You cannot
   ask "for the hell of it" — every query must reference a real
   position in a real file the user has access to.*
8. **24-hour cooldown on Footnote for new accounts.** Stops trivial
   sign-up-and-abuse loops.
9. **Anomaly alerts.** A user who spikes from 5/day to 200/day gets
   auto-paused and you get an email.
10. **Cache layer.** Common etymologies, historical terms, definitions —
    cached at the application level keyed on `(selection_hash,
    context_tag)`. After six months your effective cost-per-query
    halves at least.

### 3.4 Pre-computed Footnotes for Lodestar

For the 20 Lodestar editions (fictional or otherwise), generate
Footnotes for likely-queried passages *once*, at ingest time, and
store them. Most Footnote opens against these books cost **$0** because
they hit the static layer first.

### 3.5 Worst case under attack

A motivated attacker subscribes ($12.99), scripts the Footnote endpoint
24/7. They hit the daily cap in 30s, the rate limit in 5 min, the
monthly cost ceiling in two days. **Total Claude damage: ~$0.50.** Then
they're locked out for 28 days. They've paid you $12.99 to extract
$0.50. The economics are on your side.

---

## 4. Akousma audio — the right architecture

OpenClaw's instinct ("cache audio, don't call an API per listen") is
correct. The mistake to avoid is *where* you cache it.

### 4.1 The two cost models

| Approach           | Cost driver                     | Use for       |
|--------------------|---------------------------------|---------------|
| **TTS-on-demand**  | per character × every listen    | NOTHING in Akousma |
| **Pre-recorded**   | bandwidth × listens             | EVERYTHING in Akousma |

Akousma is static narration of public-domain texts (Homer, Virgil,
Sappho, Beowulf). Generate or record once. Serve as files. Forever.

### 4.2 Don't store audio on the droplet's local disk

A $24/mo droplet has ~80 GB SSD. You'll outgrow it the first time you
add a new author, and you have no CDN edge to serve from. Wrong tool.

**Use DigitalOcean Spaces** (their S3-compatible object storage). Same
vendor, same dashboard, built-in CDN edge nodes, costs $5/mo for 250 GB
storage + 1 TB outbound transfer.

```
client → DO Spaces CDN edge → origin bucket
            ↑
            signed URL (4 h expiry), tied to subscriber session
```

### 4.3 Sizing

At 64 kbps Opus (perfectly fine for narration; modern browsers all
support it), audio is **~0.5 MB per minute**.

- Library of 500 hours of recorded Akousma material = **15 GB total**
- Library of 1,000 hours = **30 GB total**
- Both fit ~10–15× over inside the base $5/mo Spaces tier.

If you go MP3 at 128 kbps instead (~1 MB/min), double these — still
trivial.

### 4.4 Bandwidth math at scale

Heavy listener: 60 min/day = 30 MB/day (at 64 kbps) = **0.9 GB/month**.

- **1,000 subscribers**, mixed usage (avg 15 min/day): ~225 GB/month
  → **fits free inside base tier**, $5 total.
- **10,000 subscribers**, same mix: ~2.25 TB/month → 1.25 TB overage
  × $0.01/GB = **~$15/mo**.
- **50,000 subscribers**, same mix: ~11 TB/month → 10 TB overage
  × $0.01/GB = **~$100/mo**.

Against $650K/mo gross revenue at 50K subs, audio bandwidth is
invisible.

### 4.5 Abuse defense for audio

1. **Signed URLs only.** Never expose a permanent `<audio src=...>`.
   Tokens expire in 4 hours, tied to user session.
2. **Per-IP daily ceiling.** Max 2 hours of audio per IP per day total.
   Bots scraping the library are bounded.
3. **Subscription validation on URL signing.** Resident subs only;
   non-subs get the free preview track only.
4. **HLS or DASH** (chunked streaming) rather than monolithic MP3
   downloads — makes wholesale ripping harder.
5. **Watermarking** is overkill for now; revisit if you find pirated
   copies on YouTube.

---

## 5. Image galleries (The Oasis, The Folio)

Often the *sneaky* bandwidth eater. Met Open Access images at full
resolution are 4–8 MB each. If The Oasis browses casually, this can
move more bytes than audio.

### 5.1 Rules

1. **WebP and AVIF**, not JPEG. 30–50% smaller at equal quality.
2. **Three sizes per image** at ingest: thumb (400 px), gallery
   (1200 px), zoom (2400 px). Serve the right one based on viewport.
3. **Lazy load below the fold.** Don't ship 40 paintings on first paint.
4. **DO Spaces CDN** for delivery — same bucket as audio is fine.
5. **Pre-process at ingest**, not at request time. ImageMagick or
   `sharp` on a worker. Cache forever.

### 5.2 Storage

100 paintings × 3 sizes × ~600 KB average = **~180 MB**. Library of
1,000 paintings = 1.8 GB. Trivial.

---

## 6. Personal Library (user-uploaded EPUB / PDF)

**Local-first by design.** The user's books live in the browser via
IndexedDB / OPFS. The Mansion holds only metadata: filename, last
position, annotations, marginalia.

### 6.1 Why this matters

- **Zero storage cost** for uploaded files.
- **Stronger privacy promise** — say it out loud on every page:
  *"Your files never leave your device."*
- **No legal liability** for what users upload.
- **Faster** — reading from local storage is instant; no server hop.

### 6.2 What the server stores

- Filename + file hash (for dedup detection)
- Current page / character offset
- Annotations + marginalia (small text payloads, ~kilobytes total
  per book even at heavy use)
- Reading time logs (for Vigils + Commonplace)

Estimated storage per active user across all their books: **< 100 KB**.
A million users = ~100 GB metadata. Easily managed Postgres territory.

---

## 7. Lodestar (the fictional editions)

### 7.1 Cost

Text content is fictional / public-domain — zero licensing cost.

- Each book stored as plain text + EPUB build: ~500 KB / title
- 40 books = 20 MB total. Negligible.
- Pre-computed Footnotes for each book: ~200 KB / book. Also negligible.
- Cover assets (typographic, generated): essentially zero.

### 7.2 Stripe

$0.99 single-book purchases are uneconomic at standard Stripe rates
(2.9% + $0.30 = $0.33 fee on a $0.99 sale → 33% take). **Two fixes:**

1. **Push bundle pricing.** 5 for $3.99, 10 for $6.99, 20 for $9.99 —
   the UI already does this. One Stripe call per bundle, not per book.
2. **Stripe Micropayments** if Stripe still offers it in your region,
   or batch a user's $0.99 purchases into a single weekly charge.

Long-term: Lodestar is a **subscriber acquisition / activation product**,
not a profit center. Bundle it into the subscription value prop ("free
to read for Residents") and use it to drive sub conversions.

---

## 8. Recommended technology stack

You can swap anything here; the principles matter more than the tools.

| Layer            | Choice                           | Why                                    |
|------------------|----------------------------------|----------------------------------------|
| App server       | DO droplet, Node.js              | Cheap, fast enough.                    |
| Database         | DO Managed Postgres              | Don't run your own DB.                 |
| Object storage   | DO Spaces                        | S3 API, built-in CDN, $5 base.         |
| Image processing | `sharp` on a queue worker        | Process at ingest.                     |
| Auth             | Lucia or Auth.js                 | Sessions, not JWT.                     |
| Payments         | Stripe (Subscriptions + Bundles) | Standard.                              |
| Email            | Postmark                         | Transactional, deliverable.            |
| Claude calls     | Anthropic API direct             | No proxy.                              |
| Frontend         | Whatever you like                | The Mansion design is plain HTML/CSS.  |
| Monitoring       | Better Stack or Sentry           | Cheap, actionable.                     |
| Anomaly alerts   | A cron + Postgres queries        | Don't overengineer.                    |

---

## 9. Things to NOT build (yet)

Cost savings come from saying no.

- **TTS for Lodestar.** Don't pay per-character to narrate books people
  came here to *read*. Maybe later as a premium add-on.
- **Circles (book clubs) and The Post (letter exchange).** Removed
  2026-05-20. The Mansion is now strictly automated and single-reader.
  No human-in-the-loop content of any kind. May return after wide
  adoption — not before. No Twilio, no Daily, no Agora, no real-time
  anything.
- **Push notifications.** *Nothing pings* is in the marketing copy.
- **Mobile native apps.** PWA is plenty for v1. Save the iOS / Android
  expense for year two.
- **Recommendation engine.** No algorithms — also in marketing copy.
- **Real-time collaborative reading.** Sounds cool, breaks the brand,
  costs websockets-per-user.

---

## 10. Summary of cost ceilings to enforce

The numbers below are *backstops*, not targets. If you ever hit any of
these, something is wrong and the system should email the operator.

| Subsystem    | Per-user ceiling     | Global daily ceiling                   |
|--------------|----------------------|----------------------------------------|
| Footnote     | $0.50 / month        | $50 / day across all users             |
| Audio        | 2 h / day            | 2 TB / day across all users            |
| Storage      | 100 KB metadata only | n/a                                    |
| Image bandwidth | n/a               | 500 GB / day across all users          |

Wire these as **circuit breakers**: cross the threshold, throttle to
zero, alert a human. Better to be temporarily down than permanently
broke.

---

## 11. Pricing rationale (for record)

| Plan         | Price          | Notes                                          |
|--------------|----------------|------------------------------------------------|
| The Guest    | Free           | East Wing, Personal Library, daily poem.       |
| The Resident | $12.99 / mo    | Everything automated. Akousma. Footnote.       |
| The Resident (annual) | $89.99 / yr | Per Jae 2026-05-20 (replaces $129/yr).    |
| Gift (Bookplate) | $12.99 / $89.99 | One month, one year.                       |
| Lodestar bundles | $0.99 – $9.99 | Activation, not profit. Free for Residents. |
| Annual Commonplace (print) | $32 / yr | Optional, ships in December.           |
| Author chess sets | $60       | Press merchandise. Year-two.                   |

_Removed 2026-05-20: **The Lifelong** ($499 one-time) tier and all
**Circles / The Post** references. The Mansion is automated-only;
no human-in-the-loop content. The $499 tier was anchor-priced for
brand-value purposes but Jae's new direction prefers the annual
rhythm._

---

## 12. Open questions for the team

These came up during design and deserve a decision before launch:

1. **Are Lodestar books free for Residents?** Current design assumes
   yes ("Free to read for Residents"). Lock this in.
2. **Footnote model default — Haiku, or auto-switch to Sonnet on
   complex queries?** Recommend: Haiku always, with explicit Sonnet
   upgrade button (counts double against daily cap).
3. **Akousma audio: TTS-generated or human-recorded?** Hybrid is best:
   recorded for the marquee texts (Homer, Virgil), TTS for the long
   tail. Decide which texts get which budget.
4. **EU readers and audio licensing.** Public domain status differs
   between US and EU for some texts (esp. translations). Get a one-page
   memo from an IP lawyer.
5. **Annual Commonplace print fulfilment partner.** Lulu? Blurb?
   Decide before the Q4 ship window.

---

*The Reading Mansion · A quiet place for readers ·* `infra-v1` · May 2026
