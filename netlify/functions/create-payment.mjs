/**
 * BinKind - Create Payment Function
 *
 * Starts the GoCardless Direct Debit flow for a booking.
 *
 * Flow:
 * 1. Check the visitor passed the Cloudflare Turnstile "are you human" check
 * 2. Check the booking and work out the price on the server (pricing.js)
 * 3. Create a GoCardless redirect flow, UK bank accounts (Bacs) only
 * 4. Customer authorises the mandate on GoCardless
 * 5. GoCardless sends them back to payment-callback with the signed booking
 *
 * Security (added Dec 2026 after spam bookings):
 * - Netlify rate limit: 5 booking attempts per minute per visitor (config below)
 * - Turnstile human check: scripts calling this API directly are refused
 * - The browser's totalPrice is ignored; the server prices the bins itself
 * - At least one bin and a minimum order value are required
 * - Only UK (Bacs) bank accounts are accepted
 * - The booking in the callback URL is signed so it can't be edited
 *
 * This uses Netlify's newer function format (default export + config) because
 * that's the only format that supports the built-in rate limit.
 */

import '../lib/require-shim.mjs'; // must stay first, see the file
import gocardless from 'gocardless-nodejs';
import constants from 'gocardless-nodejs/constants.js';
import pricing from '../lib/pricing.js';
import bookingToken from '../lib/booking-token.js';
import turnstile from '../lib/turnstile.js';

const { priceBooking, PricingError } = pricing;
const { encodeBooking } = bookingToken;
const { verifyHuman } = turnstile;

// Netlify only applies rateLimit when the function has its own path. This also
// means the old /.netlify/functions/create-payment URL no longer exists, so the
// only way in is /api/create-payment (what the booking page uses).
export const config = {
  path: '/api/create-payment',
  rateLimit: {
    windowLimit: 5,
    windowSize: 60,
    aggregateBy: ['ip', 'domain']
  }
};

const headers = {
  'Access-Control-Allow-Origin': process.env.SITE_URL || 'https://binkind.co.uk',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

const VALID_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const UK_POSTCODE = /^[A-Z]{1,2}[0-9][A-Z0-9]?\s*[0-9][A-Z]{2}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[0-9]{10,15}$/;

function json(status, data) {
  return new Response(JSON.stringify(data), { status, headers });
}

function badRequest(error) {
  return json(400, { error });
}

function cleanText(value, maxLength) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export default async (req, context) => {
  if (req.method === 'OPTIONS') {
    return new Response('', { status: 200, headers });
  }

  if (req.method !== 'POST') {
    return json(405, { error: 'Method not allowed' });
  }

  let input;
  try {
    input = JSON.parse((await req.text()) || '{}');
  } catch (e) {
    return badRequest('Invalid request');
  }

  const ip = context?.ip || req.headers.get('x-nf-client-connection-ip') || '';

  // Hidden form field that people never see or fill in. Bots often do.
  if (input.website) {
    console.warn('Booking blocked: honeypot field filled', ip);
    return badRequest('Invalid request');
  }

  // "Are you human" check, before anything else is looked at
  const human = await verifyHuman(input.turnstileToken, ip);
  if (!human.ok) {
    console.warn('Booking blocked: Turnstile', human.reason, ip);
    return json(human.status, { error: human.reason });
  }

  // Customer details
  const customerName = cleanText(input.customerName, 100);
  const email = cleanText(input.email, 200).toLowerCase();
  const streetAddress = cleanText(input.streetAddress, 200);
  const townCity = cleanText(input.townCity, 100);
  const postcode = cleanText(input.postcode, 10).toUpperCase();
  const mobilePhone = cleanText(input.mobilePhone, 20);
  const collectionDay = cleanText(input.collectionDay, 10);

  if (!customerName || !streetAddress || !townCity) {
    return badRequest('Please fill in your name and address');
  }
  if (!EMAIL.test(email)) {
    return badRequest('Please enter a valid email address');
  }
  if (!UK_POSTCODE.test(postcode)) {
    return badRequest('Please enter a valid UK postcode');
  }
  if (!PHONE.test(mobilePhone.replace(/[\s()-]/g, ''))) {
    return badRequest('Please enter a valid phone number');
  }
  if (!VALID_DAYS.includes(collectionDay)) {
    return badRequest('Please choose your bin collection day');
  }

  // Price is worked out here. input.totalPrice is deliberately not used.
  let priced;
  try {
    priced = priceBooking({
      bins: input.bins,
      frequency: input.frequency,
      discountCode: input.discountCode
    });
  } catch (error) {
    if (error instanceof PricingError) {
      console.warn('Booking blocked:', error.message, JSON.stringify({ bins: input.bins, frequency: input.frequency, totalPrice: input.totalPrice }), ip);
      return badRequest(error.message);
    }
    throw error;
  }

  try {
    const environment = process.env.GOCARDLESS_ENVIRONMENT === 'Live'
      ? constants.Environments.Live
      : constants.Environments.Sandbox;

    const client = gocardless(process.env.GOCARDLESS_ACCESS_TOKEN, environment);

    const sessionToken = `binkind-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
    const bookingReference = `BK-${Date.now().toString().slice(-8)}`;

    const booking = {
      customerName,
      email,
      streetAddress,
      townCity,
      postcode,
      mobilePhone,
      collectionDay,
      frequency: priced.frequency,
      bins: priced.bins,
      totalBins: priced.totalBins,
      totalPrice: priced.totalPrice,
      discountCode: priced.discountCode,
      bookingReference
    };

    const siteUrl = process.env.SITE_URL || 'https://binkind.co.uk';
    const successRedirectUrl = `${siteUrl}/api/payment-callback?session_token=${encodeURIComponent(sessionToken)}&booking_data=${encodeURIComponent(encodeBooking(booking, sessionToken))}`;

    const nameParts = customerName.split(/\s+/);

    const redirectFlow = await client.redirectFlows.create({
      description: `BinKind Bin Cleaning - £${priced.totalPrice.toFixed(2)} ${priced.frequency === 'every6weeks' ? 'every 6 weeks' : 'one-off'}`,
      session_token: sessionToken,
      success_redirect_url: successRedirectUrl,
      scheme: 'bacs',
      prefilled_customer: {
        given_name: nameParts[0],
        family_name: nameParts.slice(1).join(' ') || nameParts[0],
        email,
        address_line1: streetAddress,
        city: townCity,
        postal_code: postcode,
        country_code: 'GB'
      }
    });

    console.log('Booking started:', bookingReference, `£${priced.totalPrice.toFixed(2)}`, priced.frequency, ip);

    return json(200, {
      redirectUrl: redirectFlow.redirect_url,
      bookingReference,
      totalPrice: priced.totalPrice
    });
  } catch (error) {
    console.error('Error creating payment:', error.message);

    let errorMessage = 'Failed to create payment';
    let statusCode = 500;
    if (error.response) {
      errorMessage = error.response.body?.error?.message || errorMessage;
      statusCode = error.response.statusCode || 500;
    }

    return json(statusCode, { error: errorMessage });
  }
};
