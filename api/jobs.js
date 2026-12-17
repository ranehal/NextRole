// Vercel Serverless Function: /api/jobs  (read-only)
// Proxies the Supabase job-listings catalog without exposing the key to browsers.
// The database stores JOBS ONLY: per-person progress (applied) lives in each
// visitor's own cookies, so this endpoint exposes no write path and strips
// any `applied` column from responses.

function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

export default async function handler(req, res) {
  setSecurityHeaders(res);

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    return res.status(503).json({ error: 'Job catalog not configured' });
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

    res.setHeader('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600');
    return res.status(200).json({ success: true, source: 'supabase', count: data.length, data });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
}
