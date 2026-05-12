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
} from '../lib/db.js';

const SITE = 'mansion';
const router = express.Router();
router.use(express.json({ limit: '64kb' })); // events are tiny; cap the surface area

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'sign in required' });
  next();
}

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
router.put('/api/analytics/session', requireUser, (req, res) => {
  const dnt = req.get('DNT') || req.get('dnt');
  if (!isAnalyticsAllowed(req.user.id, dnt)) return res.status(204).end();
  const body = req.body || {};
  // Site comes from the client to support cross-site reuse, but we
  // refuse anything that isn't paideia/mansion.
  const site = body.site === 'paideia' ? 'paideia' : SITE;
  upsertAnalyticsSession(req.user.id, {
    ...body,
    site,
    user_agent: req.get('user-agent')?.slice(0, 256) || null,
  });
  res.status(204).end();
});

// POST /api/analytics/events — batched event upload.
// Body: { events: [{ session_id?, site, event_type, payload?, occurred_at? }, ...] }
router.post('/api/analytics/events', requireUser, (req, res) => {
  const dnt = req.get('DNT') || req.get('dnt');
  if (!isAnalyticsAllowed(req.user.id, dnt)) return res.status(204).end();
  const events = Array.isArray(req.body?.events) ? req.body.events.slice(0, 200) : [];
  // Coerce each event's site to mansion if the client lies; we still
  // accept the explicit paideia site for cross-site clients.
  for (const e of events) {
    if (e && e.site !== 'paideia') e.site = SITE;
  }
  const n = insertAnalyticsEvents(req.user.id, events);
  res.json({ accepted: n });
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

export default router;
