// routes/auth.js — Supabase Auth integration.
//
// Flow (magic link):
//   1. User submits email at /login.
//   2. POST /auth/magic-link → supabase.auth.signInWithOtp({ email, emailRedirectTo: '/auth/callback' })
//      Supabase emails the user a link.
//   3. User clicks the link → arrives at /auth/callback?code=… (PKCE)
//   4. Server exchanges code for a session, hydrates user, sets server cookie.
//
// Flow (OAuth):
//   1. /auth/oauth/google or /apple → 302 to Supabase's OAuth start URL
//   2. Provider redirects back to /auth/callback?code=…
//   3. Same exchange + cookie set.
//
// All sessions live in our SQLite-backed express-session store; we only
// touch Supabase to verify the OTP/OAuth code and look up the user.

import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';
import { supabaseAnon, isAuthConfigured } from '../lib/supabase.js';
import { findOrCreateUser } from '../lib/db.js';

const router = Router();

function origin(req) {
  return `${req.protocol}://${req.get('host')}`;
}

// ───── /login ─────
router.get('/login', (req, res) => {
  const next = req.query.next ? `?next=${encodeURIComponent(req.query.next)}` : '';
  const sent = req.query.sent === '1';
  const err  = req.query.err;

  let inner;
  if (!isAuthConfigured()) {
    inner = `
<p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-2);">
  Auth is not configured yet. Set <code>SUPABASE_URL</code> and <code>SUPABASE_ANON_KEY</code> to enable sign-in. The Mansion is browsable without an account.
</p>
<a class="btn" href="/mansion/" style="margin-top: 20px;">Continue browsing</a>`;
  } else if (sent) {
    inner = `
<p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-2);">
  A sign-in link is on its way to your inbox. Click it from the same browser to enter the Mansion.
</p>
<a class="btn btn-quiet" href="/mansion/login${next}" style="margin-top: 16px;">Send another</a>`;
  } else {
    const errMsg = err ? `<p style="color: var(--accent); font-family: var(--sans); font-size: 13px; margin-bottom: 14px;">${escapeHtml(err)}</p>` : '';
    inner = `
${errMsg}
<form method="POST" action="/mansion/auth/magic-link${next}">
  <input type="email" name="email" required autofocus placeholder="you@somewhere"
    style="width:100%; padding:11px 14px; font-family:var(--sans); font-size:15px; border: var(--hairline); margin-bottom: 14px; background: var(--paper-warm);">
  <button type="submit" class="btn btn-primary" style="width:100%;">Send a magic link</button>
</form>
<hr style="margin: 24px 0; border: 0; border-top: var(--hairline);">
<a class="btn" style="display:block; width:100%; margin-bottom: 10px; box-sizing: border-box;" href="/mansion/auth/oauth/google${next}">Continue with Google</a>
<a class="btn" style="display:block; width:100%; box-sizing: border-box;" href="/mansion/auth/oauth/apple${next}">Continue with Apple</a>`;
  }

  const body = `
<div style="max-width: 420px; margin: 80px auto; text-align:center;">
  <h1 class="page-title" style="font-size: 40px;">Enter</h1>
  <p class="page-subtitle">A magic link, a Google sign-in, an Apple sign-in.</p>
  <div style="border: var(--hairline); padding: 32px; background: var(--paper);">
    ${inner}
  </div>
  <p style="margin-top: 24px; font-family: var(--serif-old); font-style: italic; color: var(--ink-3); font-size: 14px;">
    The Mansion is browsable without an account.
    Sign in only when you want to keep what you buy.
  </p>
</div>`;
  res.send(layout({ title: 'Enter', body, user: null }));
});

// ───── POST /auth/magic-link ─────
router.post('/auth/magic-link', async (req, res, next) => {
  if (!isAuthConfigured() || !supabaseAnon) {
    return res.redirect('/mansion/login?err=' + encodeURIComponent('Auth not configured'));
  }
  const email = String(req.body?.email || '').trim();
  if (!email) return res.redirect('/mansion/login?err=' + encodeURIComponent('Email is required'));

  const nextPath = String(req.query.next || '/mansion/');
  const redirectTo = `${origin(req)}/mansion/auth/callback?next=${encodeURIComponent(nextPath)}`;

  try {
    const { error } = await supabaseAnon.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
    });
    if (error) {
      console.error('[auth] otp error:', error.message);
      return res.redirect('/mansion/login?err=' + encodeURIComponent(error.message));
    }
    return res.redirect('/mansion/login?sent=1');
  } catch (e) {
    next(e);
  }
});

// ───── /auth/oauth/:provider ─────
router.get('/auth/oauth/:provider', async (req, res, next) => {
  const provider = req.params.provider;
  if (!['google', 'apple', 'github'].includes(provider)) {
    return res.status(400).send('unknown provider');
  }
  if (!isAuthConfigured() || !supabaseAnon) {
    return res.redirect('/mansion/login?err=' + encodeURIComponent('Auth not configured'));
  }
  const nextPath = String(req.query.next || '/mansion/');
  const redirectTo = `${origin(req)}/mansion/auth/callback?next=${encodeURIComponent(nextPath)}`;
  try {
    const { data, error } = await supabaseAnon.auth.signInWithOAuth({
      provider,
      options: { redirectTo, skipBrowserRedirect: true },
    });
    if (error) {
      return res.redirect('/mansion/login?err=' + encodeURIComponent(error.message));
    }
    return res.redirect(data.url);
  } catch (e) { next(e); }
});

// ───── /auth/callback ─────
// Supabase redirects here with ?code=… (PKCE) for both magic-link and OAuth.
router.get('/auth/callback', async (req, res, next) => {
  if (!isAuthConfigured() || !supabaseAnon) {
    return res.redirect('/mansion/login?err=' + encodeURIComponent('Auth not configured'));
  }
  const code = String(req.query.code || '');
  const nextPath = String(req.query.next || '/mansion/');
  if (!code) {
    // some providers / magic links send token_hash instead of code
    const tokenHash = String(req.query.token_hash || '');
    const type = String(req.query.type || 'email');
    if (tokenHash) {
      try {
        const { data, error } = await supabaseAnon.auth.verifyOtp({ token_hash: tokenHash, type });
        if (error || !data?.user) throw error || new Error('no user');
        await persistUserAndLogin(req, data.user);
        return res.redirect(nextPath);
      } catch (e) {
        console.error('[auth] verifyOtp failed:', e.message);
        return res.redirect('/mansion/login?err=' + encodeURIComponent('Sign-in link expired or invalid'));
      }
    }
    return res.redirect('/mansion/login?err=' + encodeURIComponent('Missing code'));
  }
  try {
    const { data, error } = await supabaseAnon.auth.exchangeCodeForSession(code);
    if (error || !data?.user) throw error || new Error('no user');
    await persistUserAndLogin(req, data.user);
    return res.redirect(nextPath);
  } catch (e) {
    console.error('[auth] exchange failed:', e.message);
    return res.redirect('/mansion/login?err=' + encodeURIComponent('Sign-in failed: ' + e.message));
  }
});

async function persistUserAndLogin(req, supabaseUser) {
  const email = supabaseUser.email || supabaseUser.user_metadata?.email;
  const display_name =
    supabaseUser.user_metadata?.full_name ||
    supabaseUser.user_metadata?.name ||
    (email ? email.split('@')[0] : null);

  const u = findOrCreateUser({ id: supabaseUser.id, email, display_name });
  // bind the session to our shared user_id
  req.session.userId = u.id;
}

// ───── POST /logout ─────
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('mansion.sid');
    res.redirect('/mansion/');
  });
});

export default router;
