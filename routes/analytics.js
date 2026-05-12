// /mansion/api/analytics/* — endpoints for the opt-out reading analytics
// (Jae 2026-05-12). Phase A: schema + opt-out infrastructure only.
// No tracking is wired in the client yet; this file establishes the
// contract so client tracking (Phase B) can land cleanly on top.
//
// All endpoints require an authenticated user (logged-in only per Jae).
// All write endpoints are silently no-op'd if the user has opted out
// or sent DNT: 1, so the client doesn't need branching logic.

import express from 'express';
import {
  getAnalyticsPrefs,
  setAnalyticsPrefs,
  isAnalyticsAllowed,
  upsertAnalyticsSession,
  insertAnalyticsEvents,
  purgeAnalyticsForUser,
  exportAnalyticsForUser,
  getAnalyticsSummary,
  getAdminAnalyticsSummary,
} from '../lib/db.js';
import { layout, escapeHtml } from '../views/layout.js';

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'jae@newcharterventures.com';
function isAdmin(user) { return !!user && user.email === ADMIN_EMAIL; }
function requireAdmin(req, res, next) {
  const isApi = req.path.includes('/api/');
  if (!req.user) {
    if (isApi) return res.status(401).json({ error: 'sign in required' });
    return res.redirect('/mansion/login?next=' + encodeURIComponent(req.originalUrl));
  }
  if (!isAdmin(req.user)) {
    if (isApi) return res.status(403).json({ error: 'forbidden' });
    return res.status(403).send(layout({
      title: 'Admin', body: '<h1 class="page-title">Forbidden</h1><p class="page-subtitle">This page is for the proprietor.</p>',
      user: req.user, surface: 'admin',
    }));
  }
  next();
}

const SITE = 'mansion';
const router = express.Router();
router.use(express.json({ limit: '64kb' })); // events are tiny; cap the surface area

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'sign in required' });
  next();
}

// Lightweight identity probe used by client-side analytics.js. Returns the
// minimum the client needs to decide whether to track. Unauthenticated
// callers get { user: null } and 200 OK — we don't want a noisy console
// error on every page load for anonymous browsers.
router.get('/api/whoami', (req, res) => {
  if (!req.user) return res.json({ user: null });
  const prefs = getAnalyticsPrefs(req.user.id);
  res.json({
    user: { id: req.user.id, display_name: req.user.display_name || null },
    analytics: {
      tracking_enabled: prefs.tracking_enabled,
      daily_goal_minutes: prefs.daily_goal_minutes,
      banner_dismissed_at: prefs.banner_dismissed_at,
    },
  });
});

// GET /api/analytics/prefs — return the caller's prefs row.
router.get('/api/analytics/prefs', requireUser, (req, res) => {
  res.json(getAnalyticsPrefs(req.user.id));
});

// PUT /api/analytics/prefs — patch any subset of:
//   { tracking_enabled, daily_goal_minutes, banner_dismissed_at }
router.put('/api/analytics/prefs', requireUser, (req, res) => {
  const body = req.body || {};
  const patch = {};
  if (typeof body.tracking_enabled === 'boolean') patch.tracking_enabled = body.tracking_enabled;
  if (Number.isFinite(body.daily_goal_minutes)) {
    patch.daily_goal_minutes = Math.max(1, Math.min(600, Math.floor(body.daily_goal_minutes)));
  }
  if (body.banner_dismissed_at === null || typeof body.banner_dismissed_at === 'string') {
    patch.banner_dismissed_at = body.banner_dismissed_at;
  }
  setAnalyticsPrefs(req.user.id, patch);
  res.json(getAnalyticsPrefs(req.user.id));
});

// PUT /api/analytics/session — upsert a session row.
// Body: { id, site, surface, context_id, started_at, ended_at, duration_ms,
//         pages_turned, words_read, device }
function handleSessionUpsert(req, res) {
  const dnt = req.get('DNT') || req.get('dnt');
  if (!isAnalyticsAllowed(req.user.id, dnt)) return res.status(204).end();
  const body = req.body || {};
  const site = body.site === 'paideia' ? 'paideia' : SITE;
  upsertAnalyticsSession(req.user.id, {
    ...body,
    site,
    user_agent: req.get('user-agent')?.slice(0, 256) || null,
  });
  res.status(204).end();
}
router.put('/api/analytics/session', requireUser, handleSessionUpsert);
// POST alias for sendBeacon (which only supports POST). Same handler.
router.post('/api/analytics/session-beacon', requireUser, handleSessionUpsert);

// POST /api/analytics/events — batched event upload.
// Body: { events: [{ session_id?, site, event_type, payload?, occurred_at? }, ...] }
function handleEventsUpload(req, res) {
  const dnt = req.get('DNT') || req.get('dnt');
  if (!isAnalyticsAllowed(req.user.id, dnt)) return res.status(204).end();
  const events = Array.isArray(req.body?.events) ? req.body.events.slice(0, 200) : [];
  for (const e of events) {
    if (e && e.site !== 'paideia') e.site = SITE;
  }
  const n = insertAnalyticsEvents(req.user.id, events);
  res.json({ accepted: n });
}
router.post('/api/analytics/events', requireUser, handleEventsUpload);
// sendBeacon-friendly alias. Returns 204 instead of JSON (beacons ignore
// response bodies anyway and most browsers warn about non-204 beacons).
router.post('/api/analytics/events-beacon', requireUser, (req, res) => {
  handleEventsUpload(req, res);
});

// GET /api/analytics/summary — dashboard data in one call.
// Query params: days (1..365, default 30), site ('paideia' | 'mansion').
router.get('/api/analytics/summary', requireUser, (req, res) => {
  const days = Number(req.query.days);
  const site = req.query.site;
  res.json(getAnalyticsSummary(req.user.id, {
    days: Number.isFinite(days) ? days : 30,
    site,
  }));
});

// GET /api/analytics/export — caller's own data, JSON download.
router.get('/api/analytics/export', requireUser, (req, res) => {
  const data = exportAnalyticsForUser(req.user.id);
  res.setHeader('Content-Disposition', `attachment; filename="analytics-${req.user.id}.json"`);
  res.json(data);
});

// DELETE /api/analytics/data — caller wipes their own analytics.
router.delete('/api/analytics/data', requireUser, (req, res) => {
  purgeAnalyticsForUser(req.user.id);
  res.status(204).end();
});

// GET /api/admin/analytics/summary — sitewide aggregate, admin only.
router.get('/api/admin/analytics/summary', requireAdmin, (req, res) => {
  const days = Number(req.query.days);
  const site = req.query.site;
  res.json(getAdminAnalyticsSummary({
    days: Number.isFinite(days) ? days : 30,
    site,
  }));
});

// GET /admin/analytics — sitewide dashboard page, admin only.
router.get('/admin/analytics', requireAdmin, (req, res) => {
  const body = `
    <section class="analytics-page">
      <div class="page-head">
        <h1>Sitewide Analytics</h1>
        <p class="page-sub">All readers, anonymized. For the proprietor.</p>
      </div>
      <div id="admin-dash-root" class="dash-root" data-site="mansion">
        <div class="dash-loading">Loading…</div>
      </div>
    </section>
    <link rel="stylesheet" href="/mansion/css/analytics-dashboard.css?v=1778700000">
    <script src="/mansion/admin-analytics.js?v=1778800000" defer></script>
  `;
  res.send(layout({
    title: 'Sitewide Analytics', body,
    user: req.user, surface: 'admin',
  }));
});

// GET /analytics — user-facing dashboard page. Renders the Mansion layout
// shell with a placeholder body that analytics-dashboard.js fills in.
router.get('/analytics', (req, res) => {
  if (!req.user) return res.redirect('/mansion/login?next=/mansion/analytics');
  const body = `
    <section class="analytics-page">
      <div class="page-head">
        <h1>Reading Analytics</h1>
        <p class="page-sub">A small mirror of how you've been reading.</p>
      </div>
      <div id="dash-root" class="dash-root" data-site="mansion">
        <div class="dash-loading">Loading…</div>
      </div>
    </section>
    <link rel="stylesheet" href="/mansion/css/analytics-dashboard.css?v=1778700000">
    <script src="/mansion/analytics-dashboard.js?v=1778700000" defer></script>
  `;
  res.send(layout({
    title: 'Reading Analytics',
    body,
    user: req.user,
    surface: 'analytics',
  }));
});

export default router;
