# Architecture — The Reading Mansion + Kalopaideia

**One identity. One wallet. Two storefronts.**

## The shape

```
                  ┌─────────────────────────────────┐
                  │    auth.newcharterventures      │
                  │       (Supabase Auth)           │
                  │   one user, one user_id (UUID)  │
                  └────────────────┬────────────────┘
                                   │
                  ┌────────────────┴────────────────┐
                  │      Shared accounts DB         │
                  │   data/shared/accounts.db       │
                  │   (SQLite at v1; Postgres later)│
                  │                                 │
                  │   - users                       │
                  │   - holdings  (book ownership)  │
                  │   - subscriptions               │
                  │   - stripe_events               │
                  │   - stripe_customer mapping     │
                  └─────────┬─────────────┬─────────┘
                            │             │
              ┌─────────────┘             └──────────────┐
              ▼                                          ▼
   ┌──────────────────────┐                   ┌──────────────────────┐
   │  The Reading Mansion │                   │     Kalopaideia      │
   │   /mansion/          │                   │     /paideia/        │
   │                      │                   │                      │
   │   Mansion-only:      │                   │   Paideia-only:      │
   │   - Lodestar books   │                   │   - alphabet UIs     │
   │   - Quill drafts     │                   │   - grammar pages    │
   │   - Mansion mood     │                   │   - daily word, etc. │
   │   data/mansion.db    │                   │   data/paideia.db    │
   └──────────────────────┘                   └──────────────────────┘
              │                                          │
              └────────── Shared catalog ───────────────┘
                       data/shared/stoa-library/
                       (Greek/Latin/OE/Italian works)
```

## The contract

- **One Supabase Auth project.** Email magic-link, Google OAuth, Apple OAuth all flow through it. Every user has exactly one `user_id` (UUID).
- **One Stripe customer per user.** Created on first purchase. Stored in the shared DB next to the `user_id`.
- **One subscription product.** Stripe product `subscription_classics_monthly` at $11.99/month. Marketed as **"Stoa Pass"** in the Mansion and as **"All-Access"** on Kalopaideia. One billing relationship; two labels.
- **One per-work product family.** Stripe product `stoa_book` at $9.99 each, with `metadata.book_id` identifying which work. Sold at either site, granted to `user_id`.
- **One holdings table.** A user owns the same things at both sites because the holdings table is keyed by `user_id`, not by site.
- **Mansion-specific products** stay Mansion-side: Lodestar books at $0.99, bundles at $3.99/$6.99/$9.99. These don't appear on Kalopaideia.

## Entitlements check

A user has access to a Stoa work iff *any* of:
- The work is the gateway (`odyssey-book-1`)
- The user owns it (row in `holdings` with `product_kind = 'stoa_book'`)
- The user has an active subscription (`subscriptions.status = 'active'`)

This check runs the same way at both sites. The site never owns the answer — the shared DB does.

## What's shared, what's separate

**Shared (one source of truth):**
- `users` — identity
- `holdings` — what each user owns (Lodestar books, Stoa works)
- `subscriptions` — Stripe subscription state
- `stripe_customers` — `user_id` ↔ `stripe_customer_id` mapping
- `stripe_events` — idempotency log
- The Stoa library JSONs (the actual texts, line-by-line, gloss)

**Mansion-only:**
- `manuscripts` (Quill drafts)
- `current_book_id`, `current_mood` user prefs
- Mansion's UI templates, CSS, brand
- Lodestar catalog and bundles

**Kalopaideia-only:**
- Daily word, daily passage state
- Alphabet/pronunciation UI
- Kalopaideia's brand, palette, typography
- Anything Kalopaideia-specific we add later

## Marketing labels (final)

| Surface     | Subscription label | Per-work label    |
| ----------- | ------------------ | ------------------|
| Mansion     | **Stoa Pass**      | "Buy this work"   |
| Kalopaideia | **All-Access**     | "Buy this book"   |

Stripe product underneath: `subscription_classics_monthly` (one product) and `stoa_book` (one product family). Per-site marketing copy lives in the site's templates; nothing leaks into the billing layer.

## Implementation status

- [x] Mansion has its own SQLite at `data/mansion.db`
- [ ] Move `users`, `holdings`, `subscriptions`, `stripe_events`, `stripe_customers` to `data/shared/accounts.db`
- [ ] Move Stoa library JSONs to `data/shared/stoa-library/` (right now they're in `data/stoa/library/` inside the mansion)
- [ ] Build Kalopaideia backend pointing at the same shared DB
- [ ] Wire Supabase Auth in both sites (same project)
- [ ] Wire Stripe Checkout in both sites (same products)
- [ ] Build entitlement helper as a shared module both sites import

## Refund policy (shared, both sites)

**No refunds.**

What the user is told (renders on both sites' `/about/billing` page):

> **What you pay for.** Books at Lodestar are $0.99 each. They're yours forever. Cancel any subscription, lose your laptop, switch to a new email — they remain in your Holdings whenever you sign back in.
>
> Single works in the Stoa are $9.99 each. Same rule: yours forever. Owning a work is independent of any subscription.
>
> **Stoa Pass / All-Access.** $11.99 per month. While it's active, every work in the Stoa is open to you — present and future. Cancel any time, takes effect at the end of the current billing period. The works you bought separately stay yours; you only lose access to the works you didn't buy.
>
> **Refunds.** We don't offer refunds. We deliver instantly, the books are public-domain text we don't have to manufacture, and a refund policy creates more problems than it solves at this price point. If you're not sure, sample the first chapter free, or buy *Odyssey Book 1* (free) before paying for anything.
>
> **If you were charged in error** — duplicate payment, accidental subscription — contact us and we'll fix it. That's a mistake, not a refund.
