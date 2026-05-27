# SSO between The Reading Mansion and Kalopaideia (Akousma access)

_Filed 2026-05-20 in response to Claude Design's review of the infra
README. Documents the cross-site auth question as an open issue, NOT a
solution. No code changes yet \u2014 this doc precedes the entitlement-code
work._

## The situation

The Resident subscription at $12.99/mo (now under review at $89.99/yr
per Jae 2026-05-20) is sold on **The Reading Mansion** but unlocks
**Akousma audio** which is served from **Kalopaideia**. Two separate
Node processes, two separate hostnames (in production both live under
`https://newcharterventures.com/` at different path prefixes \u2014
`/mansion/` and `/paideia/`), two separate session cookies, one shared
identity store.

## What's actually wired today (verified, not assumed)

### Identity store (shared)

- File: `/home/jae/.openclaw/workspace/mansion/data/shared/accounts.db`
  (SQLite, WAL mode).
- Owned conceptually by the Mansion (path lives under `mansion/`) but
  both sites read AND write it.
- Paideia points at it via the `MANSION_ACCOUNTS_DB` env var
  (`paideia/start.sh` sets it).
- Tables include user records, sub status (`sub_status = 'active'`),
  per-book Stoa entitlements (`hasStoaAccess`), Stripe customer IDs.

### Session stores (separate)

- **Mansion**: own session cookie + own session DB
  (`mansion/data/sessions.db` presumably; not audited in this pass).
- **Paideia**: cookie `paideia.sid`, session DB
  `paideia/data/sessions.db`, store via `better-sqlite3-session-store`.
- The cookies have NO shared domain (each site sets its own cookie on
  its own path prefix under the same hostname).

### Sign-in flow (per-site)

- Each site runs its own Supabase Auth flow (OTP / magic link), pointing
  at the same Supabase project (`SUPABASE_URL`,
  `SUPABASE_ANON_KEY` both shared via env).
- When Supabase confirms the email, the site that initiated the flow
  writes/updates the user row in `accounts.db` and creates a session
  in ITS OWN session DB.
- **The other site does not know the user is signed in until they sign
  in there separately.**

## The user experience this produces

1. Visitor lands on `mansion/`, signs up, pays $12.99 (or $89.99/yr).
   Mansion session cookie is set. `accounts.db` records sub_status
   = active.
2. Visitor clicks an Akousma link. They land on `paideia/akousma/...`.
   Paideia checks `req.user` \u2014 **null**, because Paideia has no
   session for this user yet.
3. The `/library-audio` route returns 402 "subscription_required".
4. Visitor is bewildered. They JUST paid. They have to sign in again
   on Paideia to prove they're the same person.

This is not catastrophic (signing in twice with OTP is one extra
click), but it IS a friction point at the exact moment of activation,
which is where conversion is most fragile.

## Three possible solutions

Listed from least to most invasive.

### Option A \u2014 "Sign in again" with same-hostname cookie set

Both sites live under `newcharterventures.com`. Configure both session
cookies to set `Domain=newcharterventures.com` instead of
defaulting to the path-prefixed origin. Then add a one-time Paideia
auto-login flow that recognizes a Supabase access-token cookie set by
the Mansion sign-in.

- **Pro**: smallest change. Cookie scope tweak + one extra route on
  Paideia (`/paideia/auth/from-mansion?token=...`).
- **Con**: still requires the user to be redirected to Paideia at
  least once with the token; a click, not a re-sign-in. Less bad than
  status quo, not invisible.
- **Risk**: cross-site cookie pollution; Mansion logout doesn't
  automatically clear Paideia session.

### Option B \u2014 Shared signed JWT

Both sites accept a JWT signed with a shared HMAC secret
(`MANSION_SSO_SECRET`). Mansion mints the JWT on sign-in and stores
it in a `mansion_sso` cookie scoped to `newcharterventures.com`.
Paideia validates the JWT on every request that needs auth; if valid
and no Paideia session exists, it mints a Paideia session.

- **Pro**: invisible to the user. One sign-in unlocks both sites.
- **Pro**: works for the future case where these sites are on
  different hostnames (`themansion.com`, `kalopaideia.com`) if we
  ever split them apart.
- **Con**: ~100 lines of new code split across both sites, plus the
  shared-secret env var rotation discipline.
- **Risk**: JWT revocation is annoying. A stolen JWT is valid until
  expiry. Use short expiries (1 hour) + Supabase refresh on top.

### Option C \u2014 Centralize sign-in on a third path

Both sites delegate sign-in to a single `/auth/` service. The user
lands on `/auth/sign-in`, the auth service writes both Mansion AND
Paideia sessions on success, redirects to wherever the user came
from.

- **Pro**: clean separation; the cleanest mental model.
- **Con**: most code to write; requires a third process or a shared
  module mounted in both sites.
- **Con**: probably overkill for two sites.

## My recommendation

**Option B (shared JWT).** The Mansion is the canonical front door for
subscriptions; Akousma is a secondary surface for the same user. The
user experience needs to be: "sign in once on the Mansion, get
everything." A JWT in a `newcharterventures.com`-scoped cookie is the
cleanest way to get that, and it survives the eventual hostname split.

Option A is acceptable as a quick stopgap if Jae wants to ship audio
to existing subscribers tomorrow.

Option C is overkill until we have three or more sites needing shared
auth.

## What needs to happen before code lands

1. **Decide which option.** Default to B unless Jae says otherwise.
2. **Pick the JWT shape.** Standard claims (sub, iat, exp) plus
   `sub_status` and `email`. 1-hour expiry, refresh against Supabase.
3. **Provision `MANSION_SSO_SECRET`.** Random 32+ bytes, stored in
   both sites' systemd Environment= lines.
4. **Write the test:**
   sign in on Mansion \u2192 visit Paideia Akousma \u2192 audio plays without
   re-sign-in. Sign out on Mansion \u2192 visit Paideia Akousma \u2192 still
   plays until JWT expires (acceptable for a 1-hour window).
5. **Document in `MEMORY.md`** so future sites use the same pattern.

## What NOT to do

- **Don't share the session-cookie value directly.** Cookie sharing
  is fragile (path scoping, SameSite quirks). A signed JWT is the
  right abstraction.
- **Don't write user records from Paideia.** Mansion owns the
  accounts.db schema; Paideia is a reader. Keeps the data ownership
  story clean for any future split.
- **Don't trust the JWT without HMAC verification.** Express has
  half a dozen ways to footgun this. Use `jose` or `jsonwebtoken`,
  not custom crypto.

## Status — APPROVED 2026-05-20

Jae approved **Option B (shared HMAC-signed JWT)** with these
parameters:

- **Algorithm**: HS256 (HMAC-SHA256). Symmetric secret shared
  between Mansion and Paideia. Suitable for two trusted processes
  on the same host.
- **Access-token lifetime**: 30 minutes. Short enough that a stolen
  token is bounded; long enough that the user doesn't notice.
- **Session lifetime**: 4 hours. The user's overall "signed in"
  window. Within this window the access token can be silently
  refreshed from the Supabase session.
- **Cookie name**: `ncv_sso` (suggested; final name TBD at code
  time).
- **Cookie scope**: `Domain=newcharterventures.com; Path=/;
  Secure; HttpOnly; SameSite=Lax`.

### JWT payload shape

```
{
  "sub": "<accounts.db user_id>",
  "email": "<user email, for display only>",
  "sub_status": "active" | "inactive" | "trialing",
  "iat": <unix seconds>,
  "exp": <unix seconds, iat + 1800>,
  "iss": "newcharterventures.com",
  "aud": ["mansion", "paideia"]
}
```

Receiving site verifies:
1. HMAC signature against `MANSION_SSO_SECRET`.
2. `exp` in the future.
3. `iss` matches.
4. `aud` contains the receiving site's name.
5. User row still exists in `accounts.db` (defense against
   compromised-but-not-yet-expired tokens for deleted users).

On pass, the receiving site mints its own session if none exists.
On fail, the cookie is deleted and the user is sent to sign-in.

### Refresh strategy

At 25 minutes (5 min before expiry), the front end pings
`/api/sso/refresh` on whichever site the user is on. That endpoint
checks the underlying Supabase session is still valid, then re-mints
the JWT cookie. If the Supabase session is gone (4-hour window
expired or user signed out), the cookie is cleared and the user is
asked to sign in again.

### What lands in code (next implementation pass)

1. `lib/sso.js` in BOTH `mansion/` and `paideia/` — same code, same
   secret env var.
2. Mansion's sign-in flow writes the `ncv_sso` cookie after Supabase
   confirms.
3. Paideia's session middleware checks for `ncv_sso` BEFORE its own
   cookie. If valid JWT, mint Paideia session silently.
4. `MANSION_SSO_SECRET` provisioned in both systemd unit
   `Environment=` lines (32+ random bytes).
5. Test: sign in on Mansion → visit Paideia Akousma → audio plays
   without re-sign-in. Sign out on Mansion → visit Paideia Akousma
   → still plays until token expires (acceptable for the 30-min
   window per Jae).
6. Filed in `MEMORY.md` so this pattern is reusable for any future
   newcharterventures.com sub-site.

### Open items handed back to Claude Design

No design changes needed up front — per Jae 2026-05-20, design will
follow up on the Akousma handoff UX (the visual moment when a user
crosses from Mansion to Paideia) only after the auth implementation
is live. The implementation itself is invisible: a working JWT means
the Akousma link just works.
