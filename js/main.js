// ============================================
// BinKind - Main JavaScript
// ============================================

// ============================================
// GLOBAL STATE
// ============================================

// FIRST-TIME DISCOUNT TOGGLE
// Set this to true to enable 20% off first-time discount
// Set this to false to disable the discount
const FIRST_TIME_DISCOUNT_ENABLED = false;
const FIRST_TIME_DISCOUNT_PERCENTAGE = 20;

// DISCOUNT CODE CONFIGURATION
// Set DISCOUNT_CODE_ENABLED to true/false to enable/disable the discount code feature
// Change DISCOUNT_CODE_STRING to change the accepted discount code
// Change DISCOUNT_CODE_PERCENTAGE to change the discount amount
const DISCOUNT_CODE_ENABLED = true;
const DISCOUNT_CODE_STRING = 'BIN25';
const DISCOUNT_CODE_PERCENTAGE = 25;

// MINIMUM ORDER (pounds, before any discount code) = cheapest single product
// Must match MIN_ORDER_GBP in netlify/lib/pricing.js, which is what's enforced
const MIN_ORDER_GBP = 2;

let currentStep = 1;
let bookingData = {
  // Step 1
  customerName: '',
  streetAddress: '',
  townCity: '',
  postcode: '',
  mobilePhone: '',
  email: '',
  confirmEmail: '',

  // Step 2
  frequency: '',

  // Step 3
  bins: {
    waste: 0,
    food: 0,
    recycling: 0,
    garden: 0,
    recyclingBag: 0
  },
  totalBins: 0,
  totalPrice: 0,

  // Step 4
  collectionDay: null
};

// Bin pricing - separate rates for one-off and monthly
const binPrices = {
  oneoff: {
    waste: 15,
    food: 3,
    recycling: 3,
    garden: 15,
    recyclingBag: 3
  },
  every6weeks: {
    waste: 6,
    food: 2,
    recycling: 2,
    garden: 6,
    recyclingBag: 2
  }
};

// Collection day state
let selectedCollectionDay = null;

// Discount code state
let discountCodeApplied = false;

// ============================================
// INITIALIZATION
// ============================================
document.addEventListener('DOMContentLoaded', function() {
  initMobileMenu();
  initScrollAnimations();
  initContactForm();
  initBookingForm();

  // Hide promo banner and adjust layout when discount is disabled
  if (!FIRST_TIME_DISCOUNT_ENABLED) {
    const promoBanner = document.querySelector('.promo-banner');
    if (promoBanner) {
      promoBanner.style.display = 'none';
    }
    const navbar = document.querySelector('.navbar');
    if (navbar) {
      navbar.style.top = '0';
    }
    const hero = document.querySelector('.hero');
    if (hero) {
      hero.style.marginTop = '70px';
    }
  }
});

// ============================================
// MOBILE MENU
// ============================================
function initMobileMenu() {
  const toggle = document.querySelector('.navbar-toggle');
  const mobileMenu = document.querySelector('.mobile-menu');

  if (toggle && mobileMenu) {
    toggle.addEventListener('click', function() {
      toggle.classList.toggle('active');
      mobileMenu.classList.toggle('active');
      document.body.style.overflow = mobileMenu.classList.contains('active') ? 'hidden' : '';
    });

    // Close menu when clicking a link
    const mobileLinks = mobileMenu.querySelectorAll('a');
    mobileLinks.forEach(link => {
      link.addEventListener('click', function() {
        toggle.classList.remove('active');
        mobileMenu.classList.remove('active');
        document.body.style.overflow = '';
      });
    });

    // Close menu when clicking outside
    mobileMenu.addEventListener('click', function(e) {
      if (e.target === mobileMenu) {
        toggle.classList.remove('active');
        mobileMenu.classList.remove('active');
        document.body.style.overflow = '';
      }
    });
  }
}

// ============================================
// SCROLL ANIMATIONS
// ============================================
function initScrollAnimations() {
  const animatedElements = document.querySelectorAll('.animate-on-scroll, .animate-left, .animate-right, .animate-scale');

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('animated');
        // Optionally unobserve after animation to improve performance
        // observer.unobserve(entry.target);
      }
    });
  }, {
    threshold: 0.15,
    rootMargin: '0px 0px -80px 0px'
  });

  animatedElements.forEach(el => observer.observe(el));

  // Add stagger delay to grid items
  const grids = document.querySelectorAll('.features-grid, .how-it-works-grid, .pricing-grid');
  grids.forEach(grid => {
    const cards = grid.querySelectorAll('.feature-card, .step-card, .pricing-card');
    cards.forEach((card, index) => {
      card.style.transitionDelay = `${index * 0.1}s`;
    });
  });
}

// ============================================
// CONTACT FORM
// ============================================
function initContactForm() {
  const contactForm = document.getElementById('contactForm');

  if (contactForm) {
    contactForm.addEventListener('submit', function(e) {
      // Validate form
      const name = document.getElementById('name').value.trim();
      const email = document.getElementById('email').value.trim();
      const message = document.getElementById('message').value.trim();

      let isValid = true;

      // Name validation
      if (name === '') {
        showError('nameError');
        isValid = false;
      } else {
        hideError('nameError');
      }

      // Email validation
      if (!isValidEmail(email)) {
        showError('emailError');
        isValid = false;
      } else {
        hideError('emailError');
      }

      // Message validation
      if (message === '') {
        showError('messageError');
        isValid = false;
      } else {
        hideError('messageError');
      }

      // If validation fails, prevent submission
      if (!isValid) {
        e.preventDefault();
      }
      // If valid, allow Netlify Forms to handle submission (don't prevent default)
    });
  }
}

// ============================================
// BOOKING FORM - INITIALIZATION
// ============================================
function initBookingForm() {
  const bookingForm = document.getElementById('bookingForm');

  if (bookingForm) {
    // Prevent form submission
    bookingForm.addEventListener('submit', function(e) {
      e.preventDefault();
    });

    // Initialize bin displays
    ['waste', 'food', 'recycling', 'garden', 'recyclingBag'].forEach(binType => {
      updateBinDisplay(binType);
    });

    // Update progress bar
    updateProgressBar();
  }
}

// ============================================
// BOOKING FORM - NAVIGATION
// ============================================
function nextStep() {
  // Validate current step
  if (!validateStep(currentStep)) {
    return;
  }

  // Save current step data
  saveStepData(currentStep);

  // Move to next step
  if (currentStep < 4) {
    currentStep++;
    showStep(currentStep);
    updateProgressBar();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // If moving to step 4, populate summary
    if (currentStep === 4) {
      populateSummary();
    }
  }
}

function previousStep() {
  if (currentStep > 1) {
    currentStep--;
    showStep(currentStep);
    updateProgressBar();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function showStep(step) {
  // Hide all steps
  document.querySelectorAll('.form-step').forEach(s => {
    s.classList.remove('active');
  });

  // Show current step
  const currentStepEl = document.querySelector(`.form-step[data-step="${step}"]`);
  if (currentStepEl) {
    currentStepEl.classList.add('active');
  }

  // Update progress indicator
  document.querySelectorAll('.progress-step').forEach((s, index) => {
    s.classList.remove('active', 'completed');
    if (index + 1 < step) {
      s.classList.add('completed');
    } else if (index + 1 === step) {
      s.classList.add('active');
    }
  });

  // When showing step 2 (frequency selection), restore the saved frequency selection
  if (step === 2 && bookingData.frequency) {
    const frequencyEl = document.getElementById('frequency');
    if (frequencyEl) {
      frequencyEl.value = bookingData.frequency;
    }

    // Update button styles to show the selected frequency
    document.querySelectorAll('.frequency-btn').forEach(btn => {
      if (btn.dataset.frequency === bookingData.frequency) {
        btn.style.borderColor = '#5b8855';
        btn.style.backgroundColor = 'rgba(91, 136, 85, 0.05)';
        btn.style.boxShadow = '0 4px 12px rgba(91, 136, 85, 0.2)';
      } else {
        btn.style.borderColor = '#e0e0e0';
        btn.style.backgroundColor = 'white';
        btn.style.boxShadow = 'none';
      }
    });

    // Update recurring info display
    const recurringInfo = document.getElementById('recurringInfo');
    if (recurringInfo) {
      if (bookingData.frequency === 'every6weeks') {
        recurringInfo.style.display = 'block';
      } else {
        recurringInfo.style.display = 'none';
      }
    }
  }

  // When showing step 3 (bin selection), update all pricing based on selected frequency
  if (step === 3) {
    // Sync DOM input with bookingData (for form validation purposes)
    const frequencyEl = document.getElementById('frequency');
    if (frequencyEl && bookingData.frequency) {
      frequencyEl.value = bookingData.frequency;
    } else if (frequencyEl && !bookingData.frequency) {
      // If no frequency set, default to oneoff
      bookingData.frequency = 'oneoff';
      frequencyEl.value = 'oneoff';
    }

    // Update all pricing - these functions now use bookingData.frequency directly
    updateBinPriceLabels();
    updateBundlePrices();
    updateTotal();
  }
}

function updateProgressBar() {
  const progressBar = document.getElementById('progressBar');
  if (progressBar) {
    const progress = ((currentStep - 1) / 3) * 100;
    progressBar.style.width = progress + '%';
  }
}

// ============================================
// BOOKING FORM - VALIDATION
// ============================================
function validateStep(step) {
  let isValid = true;

  switch(step) {
    case 1:
      isValid = validateStep1();
      break;
    case 2:
      isValid = validateStep2();
      break;
    case 3:
      isValid = validateStep3();
      break;
    case 4:
      isValid = validateStep4();
      break;
  }

  return isValid;
}

function validateStep1() {
  let isValid = true;

  const name = document.getElementById('customerName').value.trim();
  const streetAddress = document.getElementById('streetAddress').value.trim();
  const townCity = document.getElementById('townCity').value.trim();
  const postcode = document.getElementById('postcode').value.trim();
  const mobilePhone = document.getElementById('mobilePhone').value.trim();
  const email = document.getElementById('email').value.trim();
  const confirmEmail = document.getElementById('confirmEmail').value.trim();

  // Name
  if (name === '') {
    showError('customerNameError');
    isValid = false;
  } else {
    hideError('customerNameError');
  }

  // Street Address
  if (streetAddress === '') {
    showError('streetAddressError');
    isValid = false;
  } else {
    hideError('streetAddressError');
  }

  // Town/City
  if (townCity === '') {
    showError('townCityError');
    isValid = false;
  } else {
    hideError('townCityError');
  }

  // Postcode
  if (postcode === '') {
    showError('postcodeError');
    isValid = false;
  } else {
    hideError('postcodeError');
  }

  // Mobile Phone
  if (mobilePhone === '') {
    showError('mobilePhoneError');
    isValid = false;
  } else {
    hideError('mobilePhoneError');
  }

  // Email
  if (!isValidEmail(email)) {
    showError('emailError');
    isValid = false;
  } else {
    hideError('emailError');
  }

  // Confirm Email
  if (email !== confirmEmail) {
    showError('confirmEmailError');
    isValid = false;
  } else {
    hideError('confirmEmailError');
  }

  return isValid;
}

function validateStep2() {
  let isValid = true;

  const frequency = document.getElementById('frequency').value;

  // Frequency
  if (frequency === '') {
    showError('frequencyError');
    isValid = false;
  } else {
    hideError('frequencyError');
  }

  return isValid;
}

function validateStep3() {
  const totalBins = parseInt(document.getElementById('totalBins').textContent);

  const binsError = document.getElementById('binsError');

  if (totalBins === 0) {
    binsError.textContent = 'Please select at least 1 bin to proceed';
    binsError.style.display = 'block';
    return false;
  }

  if (bookingData.totalPrice < MIN_ORDER_GBP) {
    binsError.textContent = 'The minimum order is \u00a3' + MIN_ORDER_GBP.toFixed(2) + '. Please add another bin to continue.';
    binsError.style.display = 'block';
    return false;
  }

  binsError.style.display = 'none';
  return true;
}

function validateStep4() {
  let isValid = true;

  // Check if collection day is selected
  if (!selectedCollectionDay) {
    document.getElementById('collectionDayError').style.display = 'block';
    isValid = false;
  } else {
    document.getElementById('collectionDayError').style.display = 'none';
  }

  // Check terms agreement
  const termsAgree = document.getElementById('termsAgree').checked;
  if (!termsAgree) {
    showError('termsError');
    isValid = false;
  } else {
    hideError('termsError');
  }

  return isValid;
}

function showError(errorId) {
  const errorEl = document.getElementById(errorId);
  if (errorEl) {
    errorEl.classList.add('visible');
  }
}

function hideError(errorId) {
  const errorEl = document.getElementById(errorId);
  if (errorEl) {
    errorEl.classList.remove('visible');
  }
}

function isValidEmail(email) {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
}

// ============================================
// BOOKING FORM - DATA MANAGEMENT
// ============================================
function saveStepData(step) {
  switch(step) {
    case 1:
      bookingData.customerName = document.getElementById('customerName').value.trim();
      bookingData.streetAddress = document.getElementById('streetAddress').value.trim();
      bookingData.townCity = document.getElementById('townCity').value.trim();
      bookingData.postcode = document.getElementById('postcode').value.trim();
      bookingData.mobilePhone = document.getElementById('mobilePhone').value.trim();
      bookingData.email = document.getElementById('email').value.trim();
      bookingData.confirmEmail = document.getElementById('confirmEmail').value.trim();
      break;
    case 2:
      bookingData.frequency = document.getElementById('frequency').value;
      break;
    case 3:
      // Bins are already saved in real-time
      break;
    case 4:
      bookingData.collectionDay = selectedCollectionDay;
      break;
  }
}

// ============================================
// FREQUENCY UPDATE
// ============================================
function selectFrequency(frequency) {
  // Update hidden input
  document.getElementById('frequency').value = frequency;

  // Immediately save to bookingData to ensure consistency
  bookingData.frequency = frequency;

  // Update button styles
  document.querySelectorAll('.frequency-btn').forEach(btn => {
    if (btn.dataset.frequency === frequency) {
      btn.style.borderColor = '#5b8855';
      btn.style.backgroundColor = 'rgba(91, 136, 85, 0.05)';
      btn.style.boxShadow = '0 4px 12px rgba(91, 136, 85, 0.2)';
    } else {
      btn.style.borderColor = '#e0e0e0';
      btn.style.backgroundColor = 'white';
      btn.style.boxShadow = 'none';
    }
  });

  // Hide error if shown
  hideError('frequencyError');

  // Update recurring info display (just the info message on step 2)
  const recurringInfo = document.getElementById('recurringInfo');
  if (recurringInfo) {
    if (frequency === 'every6weeks') {
      recurringInfo.style.display = 'block';
    } else {
      recurringInfo.style.display = 'none';
    }
  }

  // DO NOT call updateFrequencyInfo() here - prices should only be updated when step 3 is shown
  // This prevents pricing confusion when switching between frequencies on step 2
}

function updateFrequencyInfo() {
  const frequencyEl = document.getElementById('frequency');
  const recurringInfo = document.getElementById('recurringInfo');

  if (!frequencyEl || !recurringInfo) return;

  const frequency = frequencyEl.value;

  if (frequency === 'every6weeks') {
    recurringInfo.style.display = 'block';
  } else {
    recurringInfo.style.display = 'none';
  }

  // Update bin price labels
  updateBinPriceLabels();

  // Update bundle prices
  updateBundlePrices();

  // Recalculate total with new frequency
  updateTotal();
}

function updateBinPriceLabels() {
  // Use bookingData.frequency as the source of truth, fallback to oneoff
  const frequency = bookingData.frequency || 'oneoff';
  const label = frequency === 'every6weeks' ? '(Every 6 Weeks)' : '(One-Off)';
  const priceSet = binPrices[frequency] || binPrices.oneoff;

  // Update labels
  const wastePriceLabel = document.getElementById('wastePriceLabel');
  const foodPriceLabel = document.getElementById('foodPriceLabel');
  const recyclingPriceLabel = document.getElementById('recyclingPriceLabel');
  const gardenPriceLabel = document.getElementById('gardenPriceLabel');
  const recyclingBagPriceLabel = document.getElementById('recyclingBagPriceLabel');

  if (wastePriceLabel) wastePriceLabel.textContent = label;
  if (foodPriceLabel) foodPriceLabel.textContent = label;
  if (recyclingPriceLabel) recyclingPriceLabel.textContent = label;
  if (gardenPriceLabel) gardenPriceLabel.textContent = label;
  if (recyclingBagPriceLabel) recyclingBagPriceLabel.textContent = label;

  // Update prices with discount if enabled
  const wastePrice = document.getElementById('wastePrice');
  const foodPrice = document.getElementById('foodPrice');
  const recyclingPrice = document.getElementById('recyclingPrice');
  const gardenPrice = document.getElementById('gardenPrice');
  const recyclingBagPrice = document.getElementById('recyclingBagPrice');

  // Get price containers for styling
  const wastePriceContainer = document.getElementById('wastePriceContainer');
  const foodPriceContainer = document.getElementById('foodPriceContainer');
  const recyclingPriceContainer = document.getElementById('recyclingPriceContainer');
  const gardenPriceContainer = document.getElementById('gardenPriceContainer');
  const recyclingBagPriceContainer = document.getElementById('recyclingBagPriceContainer');

  // Function to update price display with discount
  function updatePriceDisplay(priceElement, priceContainer, originalPrice) {
    if (!priceElement || !priceContainer) return;

    if (FIRST_TIME_DISCOUNT_ENABLED) {
      const discountedPrice = originalPrice * (1 - FIRST_TIME_DISCOUNT_PERCENTAGE / 100);
      priceContainer.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem; flex-wrap: wrap;">
          <span style="text-decoration: line-through; color: #9e9e9e; font-size: 1.25rem;">£${originalPrice}</span>
          <span style="color: #5b8855; font-size: 1.75rem; font-weight: 800;">£${discountedPrice.toFixed(2)}</span>
          <span style="color: #4caf50; font-size: 0.85rem; font-weight: 600; background: #e8f5e9; padding: 0.25rem 0.5rem; border-radius: 4px;">20% OFF</span>
        </div>
      `;
    } else {
      priceContainer.innerHTML = `<div class="price">£${originalPrice}</div>`;
    }
  }

  updatePriceDisplay(wastePrice, wastePriceContainer, priceSet.waste);
  updatePriceDisplay(foodPrice, foodPriceContainer, priceSet.food);
  updatePriceDisplay(recyclingPrice, recyclingPriceContainer, priceSet.recycling);
  updatePriceDisplay(gardenPrice, gardenPriceContainer, priceSet.garden);
  updatePriceDisplay(recyclingBagPrice, recyclingBagPriceContainer, priceSet.recyclingBag);

  // Recalculate total with new prices
  updateTotal();
}

// ============================================
// BIN SELECTION
// ============================================
function incrementBin(binType) {
  bookingData.bins[binType]++;
  updateBinDisplay(binType);
  updateTotal();
  updateCardSelection(binType);
}

function decrementBin(binType) {
  if (bookingData.bins[binType] > 0) {
    bookingData.bins[binType]--;
    updateBinDisplay(binType);
    updateTotal();
    updateCardSelection(binType);
  }
}

function updateBinDisplay(binType) {
  const quantity = bookingData.bins[binType];
  const quantityEl = document.getElementById(binType + 'Quantity');
  const decrementBtn = document.getElementById(binType + 'Decrement');

  // Only update if elements exist (on booking page)
  if (quantityEl) {
    quantityEl.textContent = quantity;
  }

  // Enable/disable decrement button
  if (decrementBtn) {
    if (quantity === 0) {
      decrementBtn.disabled = true;
    } else {
      decrementBtn.disabled = false;
    }
  }
}

function updateCardSelection(binType) {
  const card = document.querySelector(`.bin-selection-card[data-bin="${binType}"]`);
  if (card) {
    if (bookingData.bins[binType] > 0) {
      card.classList.add('selected');
    } else {
      card.classList.remove('selected');
    }
  }
}

function updateTotal() {
  let totalBins = 0;
  let totalPrice = 0;

  // Get current frequency from bookingData (source of truth), fallback to oneoff
  const frequency = bookingData.frequency || 'oneoff';
  const priceSet = binPrices[frequency] || binPrices.oneoff;

  // Count total bins
  Object.keys(bookingData.bins).forEach(binType => {
    const quantity = bookingData.bins[binType];
    totalBins += quantity;
  });

  // Check for bundle deals
  const wasteCount = bookingData.bins.waste || 0;
  const gardenCount = bookingData.bins.garden || 0;
  const foodCount = bookingData.bins.food || 0;
  const recyclingCount = bookingData.bins.recycling || 0;
  const recyclingBagCount = bookingData.bins.recyclingBag || 0;

  const largeBinsCount = wasteCount + gardenCount; // Both are 240L bins
  const smallBinsCount = foodCount + recyclingCount + recyclingBagCount;

  // Bundle Deal 1: Two large waste bins (waste or garden) for £20 one-off / £10 monthly
  const hasTwoLargeBins = largeBinsCount === 2 && smallBinsCount === 0;

  // Bundle Deal 2: Complete Bin Package for £25 one-off / £15 monthly (1 waste + 1 garden + 1 food + 2 recycling + 1 recycling bag)
  const hasAllBins = wasteCount >= 1 && gardenCount >= 1 && foodCount >= 1 && recyclingCount >= 2;

  // Check if we can apply stacked bundle deals (e.g., 2 waste + 2 garden = 2x bundle deal)
  const twoBinBundlePrice = frequency === 'oneoff' ? 25 : 10;
  const numOfTwoBinBundles = Math.floor(largeBinsCount / 2);
  const canStackBundles = largeBinsCount >= 4 && largeBinsCount % 2 === 0 && smallBinsCount === 0;

  let bundleApplied = false;

  if (hasAllBins) {
    // Apply "Complete Bin Package" pricing (1 waste + 1 garden + 1 food + 2 recycling + 1 recycling bag)
    totalPrice = frequency === 'oneoff' ? 35 : 15;
    bundleApplied = true;

    // Add extra bins beyond the bundle
    const extraWaste = Math.max(0, wasteCount - 1);
    const extraGarden = Math.max(0, gardenCount - 1);
    const extraFood = Math.max(0, foodCount - 1);
    const extraRecycling = Math.max(0, recyclingCount - 2);
    // Only charge for extra recycling bags beyond the first one (first one is included in bundle)
    const extraRecyclingBag = Math.max(0, recyclingBagCount - 1);

    totalPrice += (extraWaste * priceSet.waste);
    totalPrice += (extraGarden * priceSet.garden);
    totalPrice += (extraFood * priceSet.food);
    totalPrice += (extraRecycling * priceSet.recycling);
    totalPrice += (extraRecyclingBag * priceSet.recyclingBag);

  } else if (canStackBundles) {
    // Stack multiple 2-bin bundles (e.g., 4 large bins = 2x £20 or 2x £10)
    totalPrice = numOfTwoBinBundles * twoBinBundlePrice;
    bundleApplied = true;

  } else if (hasTwoLargeBins) {
    // Apply "two waste bins" bundle pricing
    totalPrice = twoBinBundlePrice;
    bundleApplied = true;

  } else if (largeBinsCount >= 2) {
    // Apply bundle for 2 large bins, then add remaining bins at regular price
    const bundledLargeBins = Math.floor(largeBinsCount / 2) * 2;
    const extraLargeBins = largeBinsCount - bundledLargeBins;

    totalPrice = Math.floor(largeBinsCount / 2) * twoBinBundlePrice;
    totalPrice += (extraLargeBins * priceSet.waste); // Use waste price for extra large bins
    totalPrice += (smallBinsCount * priceSet.food); // Use food price as base for small bins

    // Add proper pricing for small bins
    totalPrice -= (smallBinsCount * priceSet.food); // Remove the base
    totalPrice += (foodCount * priceSet.food);
    totalPrice += (recyclingCount * priceSet.recycling);
    totalPrice += (recyclingBagCount * priceSet.recyclingBag);
    bundleApplied = true;

  } else {
    // Regular pricing - no bundles apply
    Object.keys(bookingData.bins).forEach(binType => {
      const quantity = bookingData.bins[binType];
      totalPrice += quantity * priceSet[binType];
    });
  }

  // Store original price before discount
  const originalPrice = totalPrice;

  // Apply first-time discount if enabled
  if (FIRST_TIME_DISCOUNT_ENABLED) {
    totalPrice = totalPrice * (1 - FIRST_TIME_DISCOUNT_PERCENTAGE / 100);
  }

  bookingData.totalBins = totalBins;
  bookingData.totalPrice = totalPrice;

  const totalBinsEl = document.getElementById('totalBins');
  const totalPriceEl = document.getElementById('totalPrice');
  const originalPriceEl = document.getElementById('originalPrice');

  if (totalBinsEl) {
    totalBinsEl.textContent = totalBins;
  }
  if (totalPriceEl) {
    totalPriceEl.textContent = totalPrice.toFixed(2);
  }
  // Show original price with strikethrough if discount is enabled and bins are selected
  if (originalPriceEl) {
    if (FIRST_TIME_DISCOUNT_ENABLED && totalBins > 0) {
      originalPriceEl.textContent = '£' + originalPrice.toFixed(2);
      originalPriceEl.style.display = 'inline';
    } else {
      originalPriceEl.style.display = 'none';
    }
  }

  // Show bundle deal notification if applicable
  showBundleNotification(hasAllBins, hasTwoLargeBins, frequency);
}

function showBundleNotification(hasAllBins, hasTwoLargeBins, frequency) {
  // Remove existing bundle notification if any
  const existingNotif = document.getElementById('bundleNotification');
  if (existingNotif) {
    existingNotif.remove();
  }

  const totalContainer = document.querySelector('.booking-total');
  if (!totalContainer) return;

  let message = '';
  if (hasAllBins) {
    const price = frequency === 'oneoff' ? '£35' : '£15';
    message = `🎉 Bundle Deal Applied! Complete Bin Package for ${price}`;
  } else if (hasTwoLargeBins) {
    const price = frequency === 'oneoff' ? '£25' : '£10';
    message = `🎉 Bundle Deal Applied! Two waste bins for ${price}`;
  }

  if (message) {
    const notification = document.createElement('div');
    notification.id = 'bundleNotification';
    notification.style.cssText = 'background: linear-gradient(135deg, #e8f5e9 0%, #c8e6c9 100%); border: 2px solid #5b8855; border-radius: 8px; padding: 1rem; margin-top: 1rem; text-align: center; color: #1b5e20; font-weight: 600; font-size: 1.125rem;';
    notification.textContent = message;
    totalContainer.parentNode.insertBefore(notification, totalContainer.nextSibling);
  }
}

// ============================================
// BOOKING SUMMARY
// ============================================
function populateSummary() {
  // Reset discount code state when repopulating summary
  discountCodeApplied = false;
  const discountInput = document.getElementById('discountCodeInput');
  if (discountInput) { discountInput.value = ''; discountInput.disabled = false; }
  const discountSuccess = document.getElementById('discountCodeSuccess');
  if (discountSuccess) discountSuccess.style.display = 'none';
  const discountError = document.getElementById('discountCodeError');
  if (discountError) discountError.style.display = 'none';
  const applyBtn = document.getElementById('applyDiscountBtn');
  if (applyBtn) { applyBtn.disabled = false; applyBtn.style.opacity = '1'; }

  // Your Details
  document.getElementById('summaryName').textContent = bookingData.customerName;
  document.getElementById('summaryAddress').textContent =
    `${bookingData.streetAddress}, ${bookingData.townCity}, ${bookingData.postcode}`;
  document.getElementById('summaryPhone').textContent = bookingData.mobilePhone;
  document.getElementById('summaryEmail').textContent = bookingData.email;

  // Selected Bins
  const summaryBinsEl = document.getElementById('summaryBins');
  summaryBinsEl.innerHTML = '';

  const binNames = {
    waste: 'General Waste Bin (Up to 240L)',
    food: 'Food Caddy (Up to 55L)',
    recycling: 'Recycling Container (Boxes & Bags)',
    garden: 'Garden Waste Bin (Up to 240L)',
    recyclingBag: 'Recycling Bag (Bags Only)'
  };

  const binEmojis = {
    waste: '🗑️',
    food: '🥫',
    recycling: '♻️',
    garden: '🌿',
    recyclingBag: '♻️'
  };

  // Get price set based on frequency
  const frequency = bookingData.frequency || 'oneoff';
  const priceSet = binPrices[frequency] || binPrices.oneoff;

  Object.keys(bookingData.bins).forEach(binType => {
    const quantity = bookingData.bins[binType];
    if (quantity > 0) {
      const price = (quantity * priceSet[binType]).toFixed(2);
      const div = document.createElement('div');
      div.className = 'summary-item';
      div.innerHTML = `
        <span><span style="font-size: 1.25rem; margin-right: 0.5rem;">${binEmojis[binType]}</span>${binNames[binType]} x${quantity}</span>
        <span>£${price}</span>
      `;
      summaryBinsEl.appendChild(div);
    }
  });

  // Frequency
  const frequencyText = bookingData.frequency === 'every6weeks' ? 'Every 6 Weeks (Recurring)' : 'One-Off Clean';
  document.getElementById('summaryFrequency').textContent = frequencyText;

  // Total
  document.getElementById('summaryTotal').textContent = bookingData.totalPrice.toFixed(2);

  // Update payment method info
  const paymentMethodInfo = document.getElementById('paymentMethodInfo');
  if (paymentMethodInfo) {
    if (bookingData.frequency === 'every6weeks') {
      paymentMethodInfo.textContent = 'You will set up a Direct Debit mandate for automatic recurring payments.';
    } else {
      paymentMethodInfo.textContent = 'You will authorize a one-time Direct Debit payment.';
    }
  }
}

// ============================================
// COLLECTION DAY SELECTION
// ============================================
function selectCollectionDay(day) {
  selectedCollectionDay = day;

  // Update hidden input
  document.getElementById('collectionDay').value = day;

  // Update button styles
  document.querySelectorAll('.collection-day-btn').forEach(btn => {
    if (btn.dataset.day === day) {
      btn.style.borderColor = '#5b8855';
      btn.style.backgroundColor = 'rgba(91, 136, 85, 0.05)';
      btn.style.boxShadow = '0 4px 12px rgba(91, 136, 85, 0.2)';
    } else {
      btn.style.borderColor = '#e0e0e0';
      btn.style.backgroundColor = 'white';
      btn.style.boxShadow = 'none';
    }
  });

  // Show selected day
  document.getElementById('selectedDayDisplay').style.display = 'block';
  document.getElementById('selectedDayText').textContent = day;
  document.getElementById('collectionDayError').style.display = 'none';
}

// ============================================
// COMPLETE BOOKING
// ============================================
async function completeBooking() {
  if (!validateStep4()) {
    return;
  }

  saveStepData(4);

  // Cloudflare Turnstile token (the "are you human" check above the button)
  const turnstileToken = (window.turnstile && typeof window.turnstile.getResponse === 'function')
    ? window.turnstile.getResponse()
    : '';
  const turnstileError = document.getElementById('turnstileError');
  if (!turnstileToken) {
    if (turnstileError) turnstileError.classList.add('visible');
    return;
  }
  if (turnstileError) turnstileError.classList.remove('visible');

  // Show loading state
  const completeButton = document.querySelector('[onclick="completeBooking()"]');
  const originalButtonText = completeButton.innerHTML;
  completeButton.disabled = true;
  completeButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';

  try {
    // Prepare booking data for API
    const bookingPayload = {
      customerName: bookingData.customerName,
      email: bookingData.email,
      streetAddress: bookingData.streetAddress,
      townCity: bookingData.townCity,
      postcode: bookingData.postcode,
      mobilePhone: bookingData.mobilePhone,
      frequency: bookingData.frequency,
      bins: bookingData.bins,
      totalBins: bookingData.totalBins,
      totalPrice: discountCodeApplied ? bookingData.discountedPrice : bookingData.totalPrice,
      discountCode: discountCodeApplied ? DISCOUNT_CODE_STRING : null,
      collectionDay: selectedCollectionDay,
      website: (document.getElementById('website') || {}).value || '',
      turnstileToken: turnstileToken
    };

    // Call create-payment API
    const response = await fetch('/api/create-payment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(bookingPayload)
    });

    if (!response.ok) {
      if (response.status === 429) {
        throw new Error('Too many attempts. Please wait a minute and try again.');
      }
      let errorData = {};
      try { errorData = await response.json(); } catch (e) {}
      throw new Error(errorData.error || 'Failed to create payment');
    }

    const result = await response.json();

    // Store booking data and redirect URL for return flow
    sessionStorage.setItem('bookingData', JSON.stringify(result.bookingData));
    sessionStorage.setItem('bookingReference', result.bookingReference);

    // Redirect to GoCardless payment page
    window.location.href = result.redirectUrl;

  } catch (error) {
    console.error('Error creating payment:', error);

    // Reset button
    completeButton.disabled = false;
    completeButton.innerHTML = originalButtonText;

    // Each security token works once, so get a fresh one for the next try
    if (window.turnstile && typeof window.turnstile.reset === 'function') {
      window.turnstile.reset();
    }

    // Show error message
    alert('Payment Error: ' + error.message + '\n\nPlease try again or contact us at 07494 250556 if the problem persists.');
  }
}

// ============================================
// MODAL
// ============================================
function showModal() {
  const modal = document.getElementById('successModal');
  modal.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  const modal = document.getElementById('successModal');
  modal.classList.remove('active');
  document.body.style.overflow = '';
}

function bookAnother() {
  // Reset form
  currentStep = 1;
  bookingData = {
    customerName: '',
    streetAddress: '',
    townCity: '',
    postcode: '',
    mobilePhone: '',
    email: '',
    confirmEmail: '',
    frequency: '',
    bins: {
      waste: 0,
      food: 0,
      recycling: 0,
      garden: 0
    },
    totalBins: 0,
    totalPrice: 0,
    collectionDay: null
  };

  // Reset form inputs
  document.getElementById('bookingForm').reset();

  // Reset bins
  ['waste', 'food', 'recycling', 'garden', 'recyclingBag'].forEach(binType => {
    updateBinDisplay(binType);
    updateCardSelection(binType);
  });

  updateTotal();

  // Reset collection day selection
  selectedCollectionDay = null;
  document.querySelectorAll('.collection-day-btn').forEach(btn => {
    btn.style.borderColor = '#e0e0e0';
    btn.style.backgroundColor = 'white';
    btn.style.boxShadow = 'none';
  });
  if (document.getElementById('selectedDayDisplay')) {
    document.getElementById('selectedDayDisplay').style.display = 'none';
  }

  // Go to step 1
  showStep(1);
  updateProgressBar();

  // Close modal
  closeModal();

  // Scroll to top
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Close modal when clicking outside
document.addEventListener('click', function(e) {
  const modal = document.getElementById('successModal');
  if (e.target === modal) {
    closeModal();
  }
});

// ============================================
// BUNDLE SELECTION
// ============================================
function selectBundle(bundleType) {
  // Reset all bins first
  bookingData.bins = {
    waste: 0,
    food: 0,
    recycling: 0,
    garden: 0,
    recyclingBag: 0
  };

  // Apply bundle based on type
  if (bundleType === 'twoBins') {
    // Two large bins - 1 waste + 1 garden
    bookingData.bins.waste = 1;
    bookingData.bins.garden = 1;
  } else if (bundleType === 'fourBins') {
    // Complete Bin Package: 2 Large bins, x2 Containers, x1 Food caddy and x1 Recycling bag
    bookingData.bins.waste = 1;
    bookingData.bins.garden = 1;
    bookingData.bins.food = 1;
    bookingData.bins.recycling = 2;
    bookingData.bins.recyclingBag = 1;
  }

  // Update displays
  ['waste', 'food', 'recycling', 'garden', 'recyclingBag'].forEach(binType => {
    updateBinDisplay(binType);
    updateCardSelection(binType);
  });

  // Update total
  updateTotal();

  // Visual feedback
  document.querySelectorAll('.bundle-btn').forEach(btn => {
    btn.style.borderColor = 'transparent';
  });
  event.target.closest('.bundle-btn').style.borderColor = '#5b8855';

  // Scroll to bins section
  setTimeout(() => {
    document.querySelector('.bin-selection-grid').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, 300);
}

// Update bundle deal prices when frequency changes
function updateBundlePrices() {
  // Use bookingData.frequency as the source of truth, fallback to oneoff
  const frequency = bookingData.frequency || 'oneoff';

  // Two bins bundle
  const twoBinsPrice = document.getElementById('twoBinsPrice');
  const twoBinsLabel = document.getElementById('twoBinsLabel');
  const twoBinsMonthly = document.getElementById('twoBinsMonthly');

  if (twoBinsPrice) {
    twoBinsPrice.textContent = frequency === 'oneoff' ? '25' : '10';
  }
  if (twoBinsLabel) {
    twoBinsLabel.textContent = frequency === 'oneoff' ? 'one-off' : 'every 6 weeks';
  }
  if (twoBinsMonthly) {
    twoBinsMonthly.textContent = frequency === 'oneoff' ? '£10/month' : 'subscription';
  }

  // Four bins bundle
  const fourBinsPrice = document.getElementById('fourBinsPrice');
  const fourBinsLabel = document.getElementById('fourBinsLabel');
  const fourBinsMonthly = document.getElementById('fourBinsMonthly');

  if (fourBinsPrice) {
    fourBinsPrice.textContent = frequency === 'oneoff' ? '35' : '15';
  }
  if (fourBinsLabel) {
    fourBinsLabel.textContent = frequency === 'oneoff' ? 'one-off' : 'every 6 weeks';
  }
  if (fourBinsMonthly) {
    fourBinsMonthly.textContent = frequency === 'oneoff' ? '£15/month' : 'subscription';
  }
}

// ============================================
// DISCOUNT CODE SYSTEM
// ============================================
function applyDiscountCode() {
  const input = document.getElementById('discountCodeInput');
  const errorEl = document.getElementById('discountCodeError');
  const successEl = document.getElementById('discountCodeSuccess');
  const detailEl = document.getElementById('discountDetail');

  if (!input) return;

  const code = input.value.trim().toUpperCase();

  if (!DISCOUNT_CODE_ENABLED || code !== DISCOUNT_CODE_STRING) {
    errorEl.style.display = 'block';
    successEl.style.display = 'none';
    discountCodeApplied = false;
    updateSummaryWithDiscount();
    return;
  }

  // Valid code
  discountCodeApplied = true;
  errorEl.style.display = 'none';
  successEl.style.display = 'block';
  detailEl.textContent = DISCOUNT_CODE_PERCENTAGE + '% off with code ' + DISCOUNT_CODE_STRING;
  input.disabled = true;
  document.getElementById('applyDiscountBtn').disabled = true;
  document.getElementById('applyDiscountBtn').style.opacity = '0.5';

  updateSummaryWithDiscount();
}

function removeDiscountCode() {
  discountCodeApplied = false;

  const input = document.getElementById('discountCodeInput');
  const errorEl = document.getElementById('discountCodeError');
  const successEl = document.getElementById('discountCodeSuccess');

  if (input) {
    input.value = '';
    input.disabled = false;
  }
  if (errorEl) errorEl.style.display = 'none';
  if (successEl) successEl.style.display = 'none';

  const applyBtn = document.getElementById('applyDiscountBtn');
  if (applyBtn) {
    applyBtn.disabled = false;
    applyBtn.style.opacity = '1';
  }

  updateSummaryWithDiscount();
}

function updateSummaryWithDiscount() {
  const summaryTotalEl = document.getElementById('summaryTotal');
  if (!summaryTotalEl) return;

  if (discountCodeApplied) {
    const originalPrice = bookingData.totalPrice;
    const discountedPrice = originalPrice * (1 - DISCOUNT_CODE_PERCENTAGE / 100);
    bookingData.discountedPrice = discountedPrice;
    summaryTotalEl.innerHTML = '<span style="text-decoration: line-through; color: #999; margin-right: 0.5rem; font-size: 0.85em;">' + originalPrice.toFixed(2) + '</span> ' + discountedPrice.toFixed(2);
  } else {
    bookingData.discountedPrice = null;
    summaryTotalEl.textContent = bookingData.totalPrice.toFixed(2);
  }
}

// Hide discount code section if feature is disabled
document.addEventListener('DOMContentLoaded', function() {
  if (!DISCOUNT_CODE_ENABLED) {
    const discountSection = document.getElementById('discountCodeSection');
    if (discountSection) {
      discountSection.style.display = 'none';
    }
  }

  // Initialize commercial form validation
  initCommercialForm();
});

// ============================================
// COMMERCIAL FORM
// ============================================
function initCommercialForm() {
  const commercialForm = document.getElementById('commercialForm');

  if (commercialForm) {
    commercialForm.addEventListener('submit', function(e) {
      const businessName = document.getElementById('businessName').value.trim();
      const name = document.getElementById('commercialName').value.trim();
      const email = document.getElementById('commercialEmail').value.trim();
      const message = document.getElementById('commercialMessage').value.trim();

      let isValid = true;

      if (businessName === '') {
        showError('businessNameError');
        isValid = false;
      } else {
        hideError('businessNameError');
      }

      if (name === '') {
        showError('commercialNameError');
        isValid = false;
      } else {
        hideError('commercialNameError');
      }

      if (!isValidEmail(email)) {
        showError('commercialEmailError');
        isValid = false;
      } else {
        hideError('commercialEmailError');
      }

      if (message === '') {
        showError('commercialMessageError');
        isValid = false;
      } else {
        hideError('commercialMessageError');
      }

      if (!isValid) {
        e.preventDefault();
      }
    });
  }
}
