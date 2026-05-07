// routes/auth.js — Supabase Auth handoff (placeholders until SUPABASE_URL/KEY are set)
import { Router } from 'express';
import { layout, escapeHtml } from '../views/layout.js';

const router = Router();

router.get('/login', (req, res) => {
  const body = `
<div style="max-width: 420px; margin: 80px auto; text-align:center;">
  <h1 class="page-title" style="font-size: 40px;">Enter</h1>
  <p class="page-subtitle">A magic link, a Google sign-in, an Apple sign-in.</p>
  <div style="border: var(--hairline); padding: 32px; background: var(--paper);">
    ${process.env.SUPABASE_URL ? `
    <form method="POST" action="/mansion/auth/magic-link">
      <input type="email" name="email" required placeholder="you@somewhere" style="width:100%; padding:11px 14px; font-family:var(--sans); font-size:15px; border: var(--hairline); margin-bottom: 14px; background: var(--paper-warm);">
      <button type="submit" class="btn btn-primary" style="width:100%;">Send a magic link</button>
    </form>
    <hr style="margin: 24px 0; border: 0; border-top: var(--hairline);">
    <a class="btn" style="width:100%; margin-bottom: 10px; box-sizing: border-box;" href="/mansion/auth/oauth/google">Continue with Google</a>
    <a class="btn" style="width:100%; box-sizing: border-box;" href="/mansion/auth/oauth/apple">Continue with Apple</a>
    ` : `
    <p style="font-family: var(--serif-old); font-style: italic; color: var(--ink-2);">
      Auth is not configured yet. Set <code>SUPABASE_URL</code> and <code>SUPABASE_ANON_KEY</code> env vars to enable sign-in. The Mansion is browsable without an account.
    </p>
    <a class="btn" href="/mansion/" style="margin-top: 20px;">Continue browsing</a>
    `}
  </div>
</div>`;
  res.send(layout({ title: 'Enter', body, user: null }));
});

router.post('/auth/magic-link', (req, res) => {
  // Placeholder. Real implementation calls supabase.auth.signInWithOtp({ email })
  res.send('<p>Auth not configured. (Placeholder.)</p><p><a href="/mansion/login">← Back</a></p>');
});

router.get('/auth/oauth/:provider', (req, res) => {
  res.send(`<p>OAuth (${escapeHtml(req.params.provider)}) not configured. (Placeholder.)</p><p><a href="/mansion/login">← Back</a></p>`);
});

router.post('/logout', (req, res) => {
  req.session = null;
  res.redirect('/mansion/');
});

export default router;
