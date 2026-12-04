/**
 * BinKind - Cloudflare Turnstile check ("are you human?")
 *
 * The booking page shows a Turnstile widget. It gives the browser a one-time
 * token, which create-payment sends here to be checked with Cloudflare before
 * any GoCardless flow is started. Scripts that call the API directly don't have
 * a valid token, so they're refused.
 *
 * Needs TURNSTILE_SECRET_KEY in Netlify (Cloudflare > Turnstile > BinKind).
 * The site key is public and lives in book-your-clean.html.
 */

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// Hostnames the token must have been issued on. Override with a comma-separated
// TURNSTILE_ALLOWED_HOSTNAMES (e.g. for local testing with Cloudflare's test keys).
function allowedHostnames() {
  const custom = process.env.TURNSTILE_ALLOWED_HOSTNAMES;
  if (custom) return custom.split(',').map(h => h.trim()).filter(Boolean);
  return ['binkind.co.uk', 'www.binkind.co.uk'];
}

/**
 * Returns { ok: true } or { ok: false, reason, status }.
 * Fails closed: no secret, no token or Cloudflare unreachable = not allowed.
 */
async function verifyHuman(token, ip) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    console.error('TURNSTILE_SECRET_KEY is not set, refusing bookings');
    return { ok: false, status: 503, reason: 'Online booking is temporarily unavailable. Please call us on 07494 250556.' };
  }

  if (typeof token !== 'string' || token.length < 10 || token.length > 2048) {
    return { ok: false, status: 400, reason: 'Please complete the security check before paying' };
  }

  const form = new URLSearchParams({ secret, response: token });
  if (ip) form.set('remoteip', ip);

  let result;
  try {
    const res = await fetch(VERIFY_URL, { method: 'POST', body: form });
    result = await res.json();
  } catch (error) {
    console.error('Turnstile verify request failed:', error.message);
    return { ok: false, status: 503, reason: 'Security check unavailable, please try again in a minute' };
  }

  if (!result.success) {
    console.warn('Turnstile rejected:', JSON.stringify(result['error-codes'] || []));
    return { ok: false, status: 400, reason: 'Security check failed, please refresh the page and try again' };
  }

  if (!allowedHostnames().includes(result.hostname)) {
    console.warn('Turnstile token from wrong hostname:', result.hostname);
    return { ok: false, status: 400, reason: 'Security check failed, please refresh the page and try again' };
  }

  return { ok: true };
}

module.exports = { verifyHuman };
