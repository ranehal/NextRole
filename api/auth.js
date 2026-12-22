// Vercel Serverless Function: /api/auth
//   GET    -> { user, clientId }   who is signed in (user is null if nobody)
//   POST   -> { user }             exchange a Google ID token for a session
//   DELETE -> { user: null }       sign out
import { OAuth2Client } from 'google-auth-library';
import { readSession, startSession, endSession } from './_session.js';

const google = new OAuth2Client(); // reused, so Google's public keys stay cached

/** Only our own pages may sign someone in or out. */
function isSameOrigin(req) {
  try {
    return new URL(req.headers.origin).host === req.headers.host;
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const { GOOGLE_CLIENT_ID, AUTH_SECRET } = process.env;
  if (!GOOGLE_CLIENT_ID || !AUTH_SECRET) {
    return res.status(503).json({ error: 'Sign-in is not configured' });
  }

  if (req.method === 'GET') {
    return res.status(200).json({ user: readSession(req), clientId: GOOGLE_CLIENT_ID });
  }
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (!isSameOrigin(req)) return res.status(403).json({ error: 'Forbidden' });

  if (req.method === 'DELETE') {
    endSession(res);
    return res.status(200).json({ user: null });
  }

  let credential;
  try {
    credential = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body)?.credential;
  } catch {
    /* handled below */
  }
  if (typeof credential !== 'string') return res.status(400).json({ error: 'Missing credential' });

  try {
    // Checks the signature, the expiry, the issuer and that the token is for us.
    const ticket = await google.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
    const { sub, name, email, picture } = ticket.getPayload();
    const user = { id: sub, name: name || email, email, picture: picture || '' };
    startSession(res, user);
    return res.status(200).json({ user });
  } catch (error) {
    console.error('Google sign-in rejected:', error.message);
    return res.status(401).json({ error: 'Google sign-in could not be verified' });
  }
}
