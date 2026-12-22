// Signed session cookie shared by the API routes. (Files starting with "_" are
// not deployed as endpoints.) There is no user database: the cookie itself
// carries the Google profile, and the HMAC stops anyone from editing it.
import { createHmac, timingSafeEqual } from 'node:crypto';

const COOKIE = 'nr_session';
const MAX_AGE = 30 * 24 * 60 * 60; // 30 days, in seconds

const sign = (body) => createHmac('sha256', process.env.AUTH_SECRET).update(body).digest('base64url');

function writeCookie(res, value, maxAge) {
  // Vercel is always HTTPS; plain-http localhost would drop a Secure cookie.
  const secure = process.env.VERCEL ? '; Secure' : '';
  res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
}

export function startSession(res, user) {
  const exp = Math.floor(Date.now() / 1000) + MAX_AGE;
  const body = Buffer.from(JSON.stringify({ ...user, exp })).toString('base64url');
  writeCookie(res, `${body}.${sign(body)}`, MAX_AGE);
}

export function endSession(res) {
  writeCookie(res, '', 0);
}

/** The signed-in user, or null when the cookie is missing, forged or expired. */
export function readSession(req) {
  if (!process.env.AUTH_SECRET) return null;
  const match = (req.headers.cookie || '').match(/(?:^|;\s*)nr_session=([\w-]+)\.([\w-]+)/);
  if (!match) return null;
  const [, body, signature] = match;
  const expected = Buffer.from(sign(body));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const { exp, ...user } = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return exp > Date.now() / 1000 ? user : null;
  } catch {
    return null;
  }
}
