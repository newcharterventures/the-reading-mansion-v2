// lib/supabase.js — Supabase Auth client (server-side).
// Auth project shared with Kalopaideia: one user_id everywhere.

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || null;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || null;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || null;

export const isAuthConfigured = () => !!(SUPABASE_URL && SUPABASE_ANON_KEY);

// Anon client — used for sign-in flows that don't need elevated privileges
export const supabaseAnon = isAuthConfigured()
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

// Service-role client — used to verify a user's JWT or admin actions
export const supabaseAdmin = (SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY)
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;

export { SUPABASE_URL, SUPABASE_ANON_KEY };
