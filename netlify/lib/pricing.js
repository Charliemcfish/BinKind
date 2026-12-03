/**
 * BinKind - Server-side pricing
 *
 * The price a customer pays is ALWAYS worked out here, on the server, from the
 * bins they picked. Whatever total the browser sends is ignored.
 *
 * Keep these numbers in step with js/main.js (binPrices, updateTotal and the
 * discount code settings). If they ever disagree, this file wins, because this
 * is what GoCardless actually charges.
 */

// Smallest order we accept, in pounds, BEFORE any discount code.
// Set to the cheapest single product (a small bin on the 6-weekly plan), so any
// real order of 1+ bins passes and anything empty or zero-priced is refused.
const MIN_ORDER_GBP = 2;

// GoCardless won't take a Bacs payment under £1, so never try to charge less.
const MIN_CHARGE_PENCE = 100;

// Most of any one bin type a single household booking can include.
const MAX_PER_BIN_TYPE = 10;

const BIN_TYPES = ['waste', 'food', 'recycling', 'garden', 'recyclingBag'];
const FREQUENCIES = ['oneoff', 'every6weeks'];

const binPrices = {
  oneoff: { waste: 15, food: 3, recycling: 3, garden: 15, recyclingBag: 3 },
  every6weeks: { waste: 6, food: 2, recycling: 2, garden: 6, recyclingBag: 2 }
};

const DISCOUNT_CODE_ENABLED = true;
const DISCOUNT_CODE_STRING = 'BIN25';
const DISCOUNT_CODE_PERCENTAGE = 25;

const FIRST_TIME_DISCOUNT_ENABLED = false;
const FIRST_TIME_DISCOUNT_PERCENTAGE = 20;

class PricingError extends Error {}

/**
 * Check the bins object and return a clean copy with whole-number quantities.
 * Throws PricingError for anything that isn't a real selection.
 */
function cleanBins(rawBins) {
  if (!rawBins || typeof rawBins !== 'object' || Array.isArray(rawBins)) {
    throw new PricingError('No bins selected');
  }

  const bins = {};
  for (const type of BIN_TYPES) {
    const value = rawBins[type] === undefined ? 0 : rawBins[type];
    const qty = Number(value);
    if (!Number.isInteger(qty) || qty < 0 || qty > MAX_PER_BIN_TYPE) {
      throw new PricingError('Invalid bin quantity');
    }
    bins[type] = qty;
  }

  for (const key of Object.keys(rawBins)) {
    if (!BIN_TYPES.includes(key)) {
      throw new PricingError('Unknown bin type');
    }
  }

  const totalBins = BIN_TYPES.reduce((sum, type) => sum + bins[type], 0);
  if (totalBins < 1) {
    throw new PricingError('No bins selected');
  }

  return { bins, totalBins };
}

/**
 * Same rules as updateTotal() in js/main.js, before any discount.
 */
function basePrice(bins, frequency) {
  const priceSet = binPrices[frequency];

  const wasteCount = bins.waste;
  const gardenCount = bins.garden;
  const foodCount = bins.food;
  const recyclingCount = bins.recycling;
  const recyclingBagCount = bins.recyclingBag;

  const largeBinsCount = wasteCount + gardenCount;
  const smallBinsCount = foodCount + recyclingCount + recyclingBagCount;

  const hasTwoLargeBins = largeBinsCount === 2 && smallBinsCount === 0;
  const hasAllBins = wasteCount >= 1 && gardenCount >= 1 && foodCount >= 1 && recyclingCount >= 2;

  const twoBinBundlePrice = frequency === 'oneoff' ? 25 : 10;
  const numOfTwoBinBundles = Math.floor(largeBinsCount / 2);
  const canStackBundles = largeBinsCount >= 4 && largeBinsCount % 2 === 0 && smallBinsCount === 0;

  let total = 0;

  if (hasAllBins) {
    total = frequency === 'oneoff' ? 35 : 15;
    total += Math.max(0, wasteCount - 1) * priceSet.waste;
    total += Math.max(0, gardenCount - 1) * priceSet.garden;
    total += Math.max(0, foodCount - 1) * priceSet.food;
    total += Math.max(0, recyclingCount - 2) * priceSet.recycling;
    total += Math.max(0, recyclingBagCount - 1) * priceSet.recyclingBag;
  } else if (canStackBundles) {
    total = numOfTwoBinBundles * twoBinBundlePrice;
  } else if (hasTwoLargeBins) {
    total = twoBinBundlePrice;
  } else if (largeBinsCount >= 2) {
    const extraLargeBins = largeBinsCount - numOfTwoBinBundles * 2;
    total = numOfTwoBinBundles * twoBinBundlePrice;
    total += extraLargeBins * priceSet.waste;
    total += foodCount * priceSet.food;
    total += recyclingCount * priceSet.recycling;
    total += recyclingBagCount * priceSet.recyclingBag;
  } else {
    for (const type of BIN_TYPES) {
      total += bins[type] * priceSet[type];
    }
  }

  return total;
}

/**
 * Work out the real price of a booking.
 * Returns { bins, totalBins, frequency, discountCode, totalPrice, amountInPence }.
 * Throws PricingError if the booking can't be priced or is under the minimum.
 */
function priceBooking({ bins: rawBins, frequency, discountCode }) {
  if (!FREQUENCIES.includes(frequency)) {
    throw new PricingError('Invalid frequency');
  }

  const { bins, totalBins } = cleanBins(rawBins);
  let total = basePrice(bins, frequency);

  if (Math.round(total * 100) < MIN_ORDER_GBP * 100) {
    throw new PricingError(`The minimum order is £${MIN_ORDER_GBP.toFixed(2)}`);
  }

  if (FIRST_TIME_DISCOUNT_ENABLED) {
    total = total * (1 - FIRST_TIME_DISCOUNT_PERCENTAGE / 100);
  }

  let appliedCode = null;
  const code = typeof discountCode === 'string' ? discountCode.trim().toUpperCase() : '';
  if (code && DISCOUNT_CODE_ENABLED && code === DISCOUNT_CODE_STRING) {
    total = total * (1 - DISCOUNT_CODE_PERCENTAGE / 100);
    appliedCode = DISCOUNT_CODE_STRING;
  }

  const amountInPence = Math.round(total * 100);

  if (amountInPence < MIN_CHARGE_PENCE) {
    throw new PricingError('This order is below the minimum payment amount');
  }

  return {
    bins,
    totalBins,
    frequency,
    discountCode: appliedCode,
    totalPrice: amountInPence / 100,
    amountInPence
  };
}

module.exports = {
  priceBooking,
  PricingError,
  MIN_ORDER_GBP,
  BIN_TYPES
};
