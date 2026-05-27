# The Reading Mansion — Audio Files & Streaming Remediation

_Filed 2026-05-20 applying the rules from
`mansion/docs/INFRASTRUCTURE.md` §4 (Akousma audio) to the current
Mansion codebase._

## Where audio lives today

**Nowhere.** As of 2026-05-20 the Mansion has zero audio files on
disk and no audio routes in `mansion/lib/`. Akousma narration is
served on Kalopaideia (the older sister site at
`https://newcharterventures.com/paideia/`), not on the Mansion.

That means: **the Mansion's audio infrastructure is greenfield.** We
get to build it correctly from day one instead of remediating
violations after the fact.

## Plan: never violate the rules in the first place

When Akousma narration ships on the Mansion (planned alongside the
Resident subscription), the implementation MUST satisfy ALL of these
on day one. No "we'll harden later."

### Rule 1 — Pre-generated only, never TTS-on-demand

- Audio is generated at ingest time by the Akousma pipeline.
- No live TTS spawn on cache miss. If a file is missing → 404 +
  an alert email to the operator, not a silent synth.
- This is the rule Kalopaideia partially violated (two on-demand
  TTS fallbacks). Don't repeat it.

### Rule 2 — Object storage (DO Spaces) + CDN, not droplet disk

- Provision `mansion-audio` Spaces bucket BEFORE the first audio
  file is generated. The pipeline writes directly to Spaces.
- Audio is NEVER stored on the droplet's local disk, even as a
  cache. Don't even tempt it.
- CDN edge nodes are mandatory. The Mansion droplet must never
  appear in an audio download path.

### Rule 3 — Signed URLs only, 4-hour expiry

- The browser never sees a stable audio URL.
- Flow: `<audio>` element requests a token from
  `POST /api/akousma/sign` with `{ workId, trackId }`.
- Server checks subscription → returns a signed Spaces CDN URL
  with `?exp=<unix>&sig=<hmac>` valid for 4 hours.
- Spaces CDN verifies the signature; no signature → 403.

### Rule 4 — Subscription gate on every audio request

- The sign endpoint checks Resident sub status.
- Non-subs get the free preview track only (one short track per
  work, configured by `is_preview: true` in the work manifest).
- Re-check on every sign request, not just once per session.

### Rule 5 — Per-IP daily ceiling

- Hard cap: **2 hours of audio per IP per day** across all works.
- Implementation: increment a counter on every sign request, keyed
  on `x-forwarded-for`. Reject signing once the cap is hit.
- A user can shift IPs and get more — that's fine, the cap is for
  bots, not humans.

### Rule 6 — HLS or DASH chunked streaming

- Convert MP3 to HLS at ingest. Output `.m3u8` + `.ts` segments.
- Each segment gets its own signed URL.
- Makes wholesale ripping require segment-by-segment assembly.
- Use `ffmpeg -hls_time 10 -hls_segment_type mpegts ...`.

### Rule 7 — Opus 64 kbps, not MP3 128

- Pipeline outputs Opus directly. No MP3 anywhere in the chain.
- ~50% smaller than MP3 at equivalent perceived quality for narration.
- All modern browsers support it.

### Rule 8 — Licensed TTS only (no edge-tts)

- The Mansion uses **Azure Speech (paid)** for any synthesized
  narration (the rest is human-recorded for marquee texts per the
  infra doc §12.3 recommendation).
- _Azure chosen over Google Cloud TTS per Claude Design 2026-05-20
  review: edge-tts is an unofficial wrapper around Azure voices, so
  paying Azure means same voices, same prosody. No jarring voice
  change for any text the pipeline regenerates._
- edge-tts must NEVER touch the Mansion. Per the 2026-05-12 audit
  it is gray-zone for commercial use, and the Mansion is the most
  visibly commercial of Jae's sites.

## Storage projection

Per the infra doc §4.3:

| Library size | Storage at Opus 64 kbps |
|---|---|
| 100 hours (launch) | 3 GB |
| 500 hours (year-one target) | 15 GB |
| 1,000 hours (year-two target) | 30 GB |

All comfortably under the $5/mo Spaces base tier (250 GB).

## Bandwidth projection

| Subs | Avg listen | Monthly bandwidth | Spaces cost |
|---|---|---|---|
| 1,000 | 15 min/day | 225 GB | $5 (free in base) |
| 10,000 | 15 min/day | 2.25 TB | ~$15 |
| 50,000 | 15 min/day | 11 TB | ~$100 |

## What NOT to build

- **TTS-on-demand for Lodestar text.** Lodestar is a read-the-page
  product, not an audiobook. Adding TTS would (a) cost per-character
  per listen and (b) compete with Akousma for no reason.
- **Live audio anything.** No Twilio, no Daily, no Agora, no WebRTC.
  The Mansion is strictly automated and single-reader (Circles and
  The Post were removed 2026-05-20).
- **User-uploaded audio.** The Personal Library is local-first text
  + EPUB. Audio uploads would explode the storage cost and create
  copyright liability.

## Hand-off to whoever builds this

When you reach the Akousma narration milestone:

1. Read `mansion/docs/INFRASTRUCTURE.md` §4 (Akousma audio).
2. Read this file.
3. Provision Spaces + CDN endpoint first. Update `.env` with
   `SPACES_BUCKET`, `SPACES_REGION`, `SPACES_ACCESS_KEY`,
   `SPACES_SECRET_KEY`, `AUDIO_URL_SIGNING_KEY`.
4. Build the sign endpoint + ingest pipeline + HLS converter
   BEFORE generating any production audio.
5. Cross-reference Kalopaideia's
   `paideia/docs/AUDIO-REMEDIATION.md` so you don't repeat its
   mistakes.

## Decisions — partial APPROVED 2026-05-20

1. **TTS provider: Azure Speech (paid).** Approved. Same voices that
   edge-tts wraps; migration is near-mechanical. Marquee texts still
   get human-recorded narration; which texts get which budget TBD.
2. **edge-tts hard sunset: 2026-08-18.** Mansion must not ship any
   edge-tts audio. Greenfield on Azure from day one.
3. **Object storage: DO Spaces stays.** Re-evaluate BunnyCDN at
   1,000 subs / 500 GB egress / $50 monthly bill (first trigger wins).
4. **Cross-site auth (CROSS-SITE-AUTH.md): Option B (HS256 JWT,
   30-min token, 4 h session)** approved. Implement before signed-
   URL gating ships.
5. **EU PD lawyer memo: commission at build week 12.** $800–1,500
   budget, green/yellow/red one-pager per title.

Still open:
- Spaces region (NYC3 vs SFO3 — pick based on subscriber geography).
- Free preview track length per work (60 s vs first chapter).
- Tier structure (Resident-only or add a "Listener" upsell).
