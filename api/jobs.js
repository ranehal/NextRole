// Vercel Serverless Function: /api/jobs  (read-only, signed-in visitors only)
// Proxies the Supabase job-listings catalog without exposing the key to browsers.
// The database stores JOBS ONLY: per-person progress (applied) lives in each
// visitor's own cookies, so this endpoint exposes no write path and strips
// any `applied` column from responses.

import { readSession } from './_session.js';

// The catalog is the same for everyone, so each warm instance keeps it for a
// few minutes. It must not be cached by the CDN: that would skip the sign-in check.
const CACHE_MS = 5 * 60 * 1000;
let cache = { at: 0, data: null };

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'private, no-store');
}

export default async function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!readSession(req)) return res.status(401).json({ error: 'Sign in required' });

  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    return res.status(503).json({ error: 'Job catalog not configured' });
  }

  if (cache.data && Date.now() - cache.at < CACHE_MS) {
    return res.status(200).json({ success: true, source: 'supabase', count: cache.data.length, data: cache.data });
  }

  try {
    const endpoint = `${SUPABASE_URL.replace(/\/$/, '')}/rest/v1/jobs?select=*&order=live_url`;
    const headers = {
      apikey: SUPABASE_SECRET_KEY,
      Authorization: `Bearer ${SUPABASE_SECRET_KEY}`
    };

    // Supabase caps each response (1000 rows by default), so page until empty.
    // The stable order keeps rows from repeating or going missing across pages.
    const rows = [];
    for (;;) {
      const response = await fetch(`${endpoint}&limit=1000&offset=${rows.length}`, { headers });

      if (!response.ok) {
        console.error('Supabase upstream error', response.status, await response.text());
        return res.status(502).json({ error: 'Upstream error' });
      }

      const page = await response.json();
      if (!Array.isArray(page) || page.length === 0) break;
      rows.push(...page);
    }
    const data = rows.map(({ applied, ...job }) => job);

    cache = { at: Date.now(), data };
    return res.status(200).json({ success: true, source: 'supabase', count: data.length, data });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
