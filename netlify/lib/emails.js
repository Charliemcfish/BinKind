/**
 * BinKind - Booking emails (Resend)
 *
 * Sends the two confirmation emails after a GoCardless payment or subscription
 * has been set up:
 * 1. Client (business owner) - detailed booking information
 * 2. Customer - friendly confirmation email
 *
 * This used to be a public function (/api/send-emails) that anyone could call.
 * It is now only called from inside payment-callback, after GoCardless has
 * confirmed the mandate.
 *
 * Needs RESEND_API_KEY (and optionally CLIENT_EMAIL, FROM_EMAIL) in Netlify.
 */

/**
 * Format booking data for email display
 */
function formatBookingForEmail(bookingData) {
  const binNames = {
    waste: 'General Waste Bin (Up to 240L)',
    food: 'Food Caddy (Up to 55L)',
    recycling: 'Recycling Container (Boxes & Bags)',
    garden: 'Garden Waste Bin (Up to 240L)',
    recyclingBag: 'Recycling Bag (Bags Only)'
  };

  let binsList = '';
  Object.keys(bookingData.bins).forEach(binType => {
    const quantity = bookingData.bins[binType];
    if (quantity > 0) {
      binsList += `- ${binNames[binType]} x${quantity}\n`;
    }
  });

  return binsList;
}

/**
 * Generate client (business owner) email content
 */
function generateClientEmail(bookingData, paymentInfo) {
  const binsList = formatBookingForEmail(bookingData);
  const isRecurring = bookingData.frequency === 'every6weeks';
  const paymentStatus = isRecurring ? 'Confirmed (Recurring Subscription)' : 'Confirmed (One-time Payment)';

  return `
NEW BOOKING RECEIVED - BinKind Cleaning

CUSTOMER DETAILS:
Name: ${bookingData.customerName}
Email: ${bookingData.email}
Phone: ${bookingData.mobilePhone}
Address: ${bookingData.streetAddress}, ${bookingData.townCity}, ${bookingData.postcode}

CLEANING DETAILS:
Council Collection Day: ${bookingData.collectionDay}
Frequency: ${isRecurring ? 'Every 6 Weeks (Recurring)' : 'One-Off Cleaning'}

BINS SELECTED:
${binsList}
TOTAL BINS: ${bookingData.totalBins}
TOTAL PAYMENT: £${bookingData.totalPrice.toFixed(2)}

PAYMENT STATUS: ${paymentStatus}
${isRecurring ? `\nRECURRING: Customer will be automatically charged £${bookingData.totalPrice.toFixed(2)} every 6 weeks via Direct Debit.` : ''}

BOOKING REFERENCE: ${bookingData.bookingReference}

${paymentInfo.paymentId ? `GoCardless Payment ID: ${paymentInfo.paymentId}` : ''}
${paymentInfo.subscriptionId ? `GoCardless Subscription ID: ${paymentInfo.subscriptionId}` : ''}

---
ACTION REQUIRED: This booking needs to be manually added to Squeegee.
---
  `.trim();
}

/**
 * Generate customer confirmation email content
 */
function generateCustomerEmail(bookingData) {
  const binsList = formatBookingForEmail(bookingData);
  const isRecurring = bookingData.frequency === 'every6weeks';

  return `
Thank you for booking with BinKind!

We've received your booking and scheduled your bin cleaning based on your council collection day.

HOW OUR SCHEDULING WORKS

We clean bins within 24 hours of your bin collection and always endeavour to clean on the collection day, depending on our routes and operational conditions.

You'll receive a confirmation message once your service date has been scheduled.

BOOKING SUMMARY

Address:
${bookingData.streetAddress}, ${bookingData.townCity}, ${bookingData.postcode}

Council Collection Day:
${bookingData.collectionDay}

Service Window:
Within 24 hours of collection

Bins:
${binsList}
Total: £${bookingData.totalPrice.toFixed(2)}

IMPORTANT – PLEASE READ

✔ Bins must be empty
✔ Bins must be left out and accessible after collection

If bins are not left out after collection, we may be unable to clean them.

PAYMENT DETAILS

${isRecurring ? `Your first payment of £${bookingData.totalPrice.toFixed(2)} has been successfully processed via Direct Debit.
You'll be automatically charged £${bookingData.totalPrice.toFixed(2)} every 6 weeks for your regular bin cleaning service.` : `Your payment of £${bookingData.totalPrice.toFixed(2)} has been successfully processed via Direct Debit.`}

NEED TO CANCEL OR MAKE A CHANGE?

📞 07494 250556
✉️ binkindsw@gmail.com

If you need to change your collection day, please contact us as soon as possible.

Thank you for choosing BinKind
Reliable, hygienic bin cleaning—without the hassle.

Kind Regards,
The BinKind Team

---
Booking Reference: ${bookingData.bookingReference}
  `.trim();
}

async function sendBookingEmails(bookingData, paymentInfo) {
  const clientEmailContent = generateClientEmail(bookingData, paymentInfo);
  const customerEmailContent = generateCustomerEmail(bookingData);

  if (!process.env.RESEND_API_KEY) {
    console.error('RESEND_API_KEY not configured');
    throw new Error('Email service not configured');
  }

  const clientEmail = process.env.CLIENT_EMAIL || 'charlielfisher@hotmail.com';
  const fromEmail = process.env.FROM_EMAIL || 'onboarding@resend.dev';

  const clientResponse = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: fromEmail,
      to: clientEmail,
      subject: `New Booking - ${bookingData.bookingReference}`,
      text: clientEmailContent
    })
  });

  if (!clientResponse.ok) {
    console.error('Failed to send client email:', await clientResponse.text());
    throw new Error('Failed to send client notification email');
  }

  const customerResponse = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: fromEmail,
      to: bookingData.email,
      subject: 'Booking Confirmation - BinKind',
      text: customerEmailContent
    })
  });

  if (!customerResponse.ok) {
    // Don't fail the booking if only the customer email fails
    console.error('Failed to send customer email:', await customerResponse.text());
  }

  console.log('Emails sent successfully');
}

module.exports = { sendBookingEmails };
