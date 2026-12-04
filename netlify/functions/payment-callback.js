/**
 * BinKind - Payment Callback Function
 *
 * GoCardless sends the customer back here after they authorise their bank
 * account.
 *
 * Flow:
 * 1. Check the signed booking data hasn't been altered
 * 2. Re-price the booking on the server (never trust the URL's price)
 * 3. Complete the redirect flow to get the mandate
 * 4. Create the payment (one-off) or subscription (every 6 weeks)
 * 5. Send confirmation emails
 * 6. Redirect to the success page
 */

const gocardless = require('gocardless-nodejs');
const constants = require('gocardless-nodejs/constants');
const { priceBooking } = require('../lib/pricing');
const { decodeBooking } = require('../lib/booking-token');
const { sendBookingEmails } = require('../lib/emails');

const siteUrl = () => process.env.SITE_URL || 'https://binkind.co.uk';

function redirectTo(path, params = {}) {
  const url = new URL(path, siteUrl());
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.append(key, value);
  }
  return { statusCode: 302, headers: { Location: url.toString() }, body: '' };
}

function fail(reason, logMessage) {
  console.warn('Payment callback rejected:', logMessage || reason);
  return redirectTo('/booking-failed.html', { error: reason });
}

exports.handler = async (event) => {
  const params = event.queryStringParameters || {};
  const redirectFlowId = params.redirect_flow_id;
  const sessionToken = params.session_token;

  if (!redirectFlowId || !sessionToken) {
    return fail('Missing payment details');
  }

  // 1. The booking must be exactly what create-payment signed.
  const signedBooking = decodeBooking(params.booking_data, sessionToken);
  if (!signedBooking) {
    return fail('Booking details could not be verified', 'bad or missing booking signature');
  }

  // 2. Price it again on the server. Anything under the minimum or with no
  //    bins stops here, before a mandate is used.
  let priced;
  try {
    priced = priceBooking(signedBooking);
  } catch (error) {
    return fail('Booking details could not be verified', `pricing: ${error.message}`);
  }

  const bookingData = {
    ...signedBooking,
    bins: priced.bins,
    totalBins: priced.totalBins,
    totalPrice: priced.totalPrice,
    discountCode: priced.discountCode
  };

  try {
    const environment = process.env.GOCARDLESS_ENVIRONMENT === 'Live'
      ? constants.Environments.Live
      : constants.Environments.Sandbox;

    const client = gocardless(process.env.GOCARDLESS_ACCESS_TOKEN, environment);

    // 3. Complete the flow. GoCardless refuses if the session token doesn't
    //    match or the flow was already completed, so each flow pays out once.
    const completedFlow = await client.redirectFlows.complete(redirectFlowId, {
      session_token: sessionToken
    });

    const mandateId = completedFlow.links.mandate;

    // Belt and braces: only UK Direct Debit mandates.
    const mandate = await client.mandates.find(mandateId);
    if (mandate.scheme !== 'bacs') {
      await client.mandates.cancel(mandateId).catch(() => {});
      return fail('Only UK bank accounts are accepted', `non-bacs mandate ${mandateId} (${mandate.scheme})`);
    }

    // 4. Take payment
    let paymentId = null;
    let subscriptionId = null;
    const metadata = {
      booking_ref: bookingData.bookingReference,
      customer: bookingData.customerName.slice(0, 500),
      collectionDay: bookingData.collectionDay
    };

    if (bookingData.frequency === 'every6weeks') {
      const subscription = await client.subscriptions.create({
        amount: priced.amountInPence,
        currency: 'GBP',
        name: 'BinKind Bin Cleaning - Every 6 Weeks',
        interval_unit: 'weekly',
        interval: 6,
        links: { mandate: mandateId },
        metadata
      });
      subscriptionId = subscription.id;
    } else {
      const payment = await client.payments.create({
        amount: priced.amountInPence,
        currency: 'GBP',
        description: `BinKind Bin Cleaning - ${bookingData.bookingReference}`,
        links: { mandate: mandateId },
        metadata
      });
      paymentId = payment.id;
    }

    const ip = (event.headers || {})['x-nf-client-connection-ip'] || '';
    console.log('Booking paid:', bookingData.bookingReference, `£${priced.totalPrice.toFixed(2)}`, bookingData.frequency, JSON.stringify(priced.bins), paymentId || subscriptionId, ip);

    // 5. Emails (a failure here shouldn't undo a successful payment)
    try {
      await sendBookingEmails(bookingData, { paymentId, subscriptionId });
    } catch (emailError) {
      console.error('Error sending emails:', emailError.message);
    }

    // 6. Success page
    return redirectTo('/booking-success.html', {
      ref: bookingData.bookingReference,
      name: bookingData.customerName,
      email: bookingData.email,
      date: bookingData.collectionDay,
      bins: bookingData.totalBins,
      total: bookingData.totalPrice,
      frequency: bookingData.frequency,
      payment_type: bookingData.frequency === 'every6weeks' ? 'subscription' : 'one-time'
    });
  } catch (error) {
    // Log the GoCardless reason only, not the whole HTTP object
    const gcErrors = error.response?.body?.error?.errors;
    console.error('Error in payment callback:', error.message, gcErrors ? JSON.stringify(gcErrors) : '');
    return redirectTo('/booking-failed.html', { error: 'Payment processing failed' });
  }
};
