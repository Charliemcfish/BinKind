/**
 * BinKind - Tamper-proof booking data
 *
 * The booking travels to GoCardless and back inside the callback URL. Before,
 * anyone could edit that URL (or build their own) and change the price. Now the
 * data is signed with a server-only key, and tied to the GoCardless session
 * token, so payment-callback can tell if it has been changed.
 */

const crypto = require('crypto');

// Use BOOKING_SIGNING_SECRET if it's set in Netlify. Otherwise derive a key from
// the GoCardless access token, which is already secret and server-only.
function signingKey() {
  const secret = process.env.BOOKING_SIGNING_SECRET;
  if (secret) return secret;

  const token = process.env.GOCARDLESS_ACCESS_TOKEN;
  if (!token) throw new Error('No signing key available');
  return crypto.createHash('sha256').update(`binkind-booking-v1:${token}`).digest('hex');
}

function signature(payload, sessionToken) {
  return crypto
    .createHmac('sha256', signingKey())
    .update(`${sessionToken}.${payload}`)
    .digest('base64url');
}

function encodeBooking(booking, sessionToken) {
  const payload = Buffer.from(JSON.stringify(booking)).toString('base64url');
  return `${payload}.${signature(payload, sessionToken)}`;
}

// Returns the booking object, or null if the data is missing or was altered.
function decodeBooking(encoded, sessionToken) {
  if (typeof encoded !== 'string' || typeof sessionToken !== 'string') return null;

  const parts = encoded.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;

  const expected = Buffer.from(signature(payload, sessionToken));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) {
    return null;
  }

  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
  } catch (e) {
    return null;
  }
}

module.exports = { encodeBooking, decodeBooking };
