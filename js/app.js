import { STORE_CONFIG } from './config.js';
import {
  CATEGORIES,
  PRODUCTS,
  LOOKBOOK_ITEMS,
  TRUST_STATS,
  REVIEWS,
} from './products.js';

const STORAGE_CART_KEY = 'alaa_haddad_cart_v1';
const STORAGE_CURRENCY_KEY = 'alaa_haddad_currency_v1';

const state = {
  currency: loadCurrency(),
  cart: loadCart(),
  activeFilters: Object.fromEntries(CATEGORIES.map((c) => [c.id, 'الكل'])),
  selectedCardColor: Object.fromEntries(PRODUCTS.map((p) => [p.id, p.colors[0].name])),
  quickView: {
    productId: null,
    color: null,
    size: null,
    qty: 1,
  },
  activeSectionId: CATEGORIES[0].id,
  lastOrder: null,
};

let revealObserver = null;
let lastFocusedElement = null;

// ---------------------------------------------------------------------------
// Utilities
// ---------------------------------------------------------------------------

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function normalizeArabic(text = '') {
  return String(text)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .trim();
}

function formatNumber(num) {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(Math.round(num));
}

function formatAmount(amountIQD, amountUSD) {
  if (state.currency === 'USD') {
    return `$${formatNumber(amountUSD)}`;
  }
  return `${formatNumber(amountIQD)} ${STORE_CONFIG.currencies.IQD.symbol}`;
}

function formatProductPrice(product) {
  return formatAmount(product.priceIQD, product.priceUSD);
}

function getCategoryById(id) {
  return CATEGORIES.find((c) => c.id === id);
}

function getProductById(id) {
  return PRODUCTS.find((p) => p.id === id);
}

function loadCurrency() {
  try {
    const saved = localStorage.getItem(STORAGE_CURRENCY_KEY);
    if (saved === 'IQD' || saved === 'USD') return saved;
  } catch {
    // Ignore storage errors
  }
  return STORE_CONFIG.defaultCurrency;
}

function saveCurrency() {
  try {
    localStorage.setItem(STORAGE_CURRENCY_KEY, state.currency);
  } catch {
    // Ignore storage errors
  }
}

function loadCart() {
  try {
    const raw = localStorage.getItem(STORAGE_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) => item && getProductById(item.productId) && Number(item.qty) > 0,
    );
  } catch {
    return [];
  }
}

function saveCart() {
  try {
    localStorage.setItem(STORAGE_CART_KEY, JSON.stringify(state.cart));
  } catch {
    // Ignore storage errors
  }
}

function getCartTotals() {
  let count = 0;
  let totalIQD = 0;
  let totalUSD = 0;
  for (const item of state.cart) {
    const product = getProductById(item.productId);
    if (!product) continue;
    count += item.qty;
    totalIQD += product.priceIQD * item.qty;
    totalUSD += product.priceUSD * item.qty;
  }
  return { count, totalIQD, totalUSD };
}

function buildWhatsAppUrl(message) {
  const number = STORE_CONFIG.whatsappNumber.replace(/[^\d]/g, '');
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

function showToast(message) {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 260);
  }, 2600);
}

// ---------------------------------------------------------------------------
// Store Metadata Setup
// ---------------------------------------------------------------------------

function hydrateStoreMeta() {
  const waBtn = document.getElementById('footer-whatsapp-link');
  if (waBtn) {
    waBtn.href = buildWhatsAppUrl('مرحباً وكالة علاء حداد، أود الاستفسار عن التشكيلة المتوفرة.');
  }
  const fbLink = document.getElementById('footer-facebook-link');
  if (fbLink) fbLink.href = STORE_CONFIG.facebookUrl;

  const igLink = document.getElementById('footer-instagram-link');
  if (igLink) igLink.href = STORE_CONFIG.instagramUrl;

  const hoursEl = document.getElementById('footer-hours');
  if (hoursEl) hoursEl.textContent = STORE_CONFIG.workingHours;

  const addrEl = document.getElementById('footer-address');
  if (addrEl) addrEl.textContent = STORE_CONFIG.address;

  const phoneEl = document.getElementById('footer-phone');
  if (phoneEl) phoneEl.textContent = STORE_CONFIG.displayPhone;

  const yearEl = document.getElementById('current-year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  updateCurrencyButton();
}

function updateCurrencyButton() {
  const label = document.getElementById('currency-label');
  if (label) {
    label.textContent = STORE_CONFIG.currencies[state.currency].shortLabel;
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderCategoriesStrip() {
  const grid = document.getElementById('categories-grid');
  if (!grid) return;

  grid.innerHTML = CATEGORIES.map((cat) => {
    const count = PRODUCTS.filter((p) => p.categoryId === cat.id).length;
    return `
      <a href="#${escapeHtml(cat.id)}" class="category-chip-card reveal">
        <div class="category-chip-thumb">
          <img
            src="${escapeHtml(cat.thumbnail)}"
            alt="${escapeHtml(cat.title)}"
            width="96"
            height="120"
            loading="lazy"
          />
        </div>
        <div class="category-chip-info">
          <span class="category-chip-title">${escapeHtml(cat.navLabel)}</span>
          <span class="category-chip-count">${count} قطع مختارة</span>
        </div>
      </a>
    `;
  }).join('');
}

function renderProductCard(product, isVisibleInitially = false) {
  const selectedColor = state.selectedCardColor[product.id] || product.colors[0].name;
  const swatchesHtml = product.colors
    .map((color) => {
      const isActive = color.name === selectedColor;
      return `
        <button
          type="button"
          class="swatch-btn${isActive ? ' is-active' : ''}"
          style="--swatch-color: ${escapeHtml(color.hex)}"
          data-card-swatch="${escapeHtml(product.id)}"
          data-color-name="${escapeHtml(color.name)}"
          aria-label="اختيار لون ${escapeHtml(color.name)}"
          aria-pressed="${isActive}"
          title="${escapeHtml(color.name)}"
        ></button>
      `;
    })
    .join('');

  return `
    <article class="product-card reveal${isVisibleInitially ? ' is-visible' : ''}" data-product-id="${escapeHtml(product.id)}">
      <div class="product-media" data-open-qv="${escapeHtml(product.id)}" role="button" tabindex="0" aria-label="معاينة ${escapeHtml(product.name)}">
        <img
          src="${escapeHtml(product.image)}"
          alt="${escapeHtml(product.name)}"
          width="800"
          height="1067"
          loading="lazy"
        />
        ${product.badge ? `<span class="product-badge">${escapeHtml(product.badge)}</span>` : ''}
      </div>
      <div class="product-body">
        <span class="product-subcat">${escapeHtml(product.subcategory)}</span>
        <h3 class="product-title">
          <button type="button" class="product-title-btn" data-open-qv="${escapeHtml(product.id)}">
            ${escapeHtml(product.name)}
          </button>
        </h3>
        <p class="product-desc">${escapeHtml(product.shortDesc)}</p>

        <div class="product-meta-row">
          <span class="product-price" data-price-id="${escapeHtml(product.id)}">${formatProductPrice(product)}</span>
          <div class="swatch-list" role="group" aria-label="خيارات اللون">${swatchesHtml}</div>
        </div>

        <div class="product-actions">
          <button type="button" class="btn btn-primary btn-card-add" data-quick-add="${escapeHtml(product.id)}">
            إضافة إلى السلة
          </button>
          <button type="button" class="btn btn-outline btn-card-view" data-open-qv="${escapeHtml(product.id)}">
            معاينة سريعة
          </button>
        </div>
      </div>
    </article>
  `;
}

function renderCatalogSections() {
  const container = document.getElementById('catalog-sections');
  if (!container) return;

  container.innerHTML = CATEGORIES.map((cat) => {
    const activeFilter = state.activeFilters[cat.id] || 'الكل';
    const items = PRODUCTS.filter(
      (p) => p.categoryId === cat.id && (activeFilter === 'الكل' || p.subcategory === activeFilter),
    );

    const pillsHtml = cat.filters
      .map(
        (filterName) => `
          <button
            type="button"
            class="filter-pill${filterName === activeFilter ? ' is-active' : ''}"
            data-filter-cat="${escapeHtml(cat.id)}"
            data-filter-val="${escapeHtml(filterName)}"
            aria-pressed="${filterName === activeFilter}"
          >
            ${escapeHtml(filterName)}
          </button>
        `,
      )
      .join('');

    const cardsHtml = items.length
      ? items.map((p) => renderProductCard(p, false)).join('')
      : `<div class="empty-filter-note">لا توجد قطع ضمن هذا التصنيف الفرعي حالياً.</div>`;

    return `
      <section
        id="${escapeHtml(cat.id)}"
        class="section-block catalog-section"
        data-surface="${escapeHtml(cat.surface)}"
        data-spy-section="${escapeHtml(cat.id)}"
        aria-labelledby="heading-${escapeHtml(cat.id)}"
      >
        <div class="container">
          <div class="catalog-header reveal">
            <div class="catalog-header-text">
              <span class="section-eyebrow">${escapeHtml(cat.eyebrow)}</span>
              <h2 class="section-title" id="heading-${escapeHtml(cat.id)}">${escapeHtml(cat.title)}</h2>
              <p class="section-desc">${escapeHtml(cat.subtitle)}</p>
            </div>
            <div class="filter-pills" role="group" aria-label="تصفية ${escapeHtml(cat.title)}">
              ${pillsHtml}
            </div>
          </div>

          <div class="products-grid" id="grid-${escapeHtml(cat.id)}">
            ${cardsHtml}
          </div>
        </div>
      </section>
    `;
  }).join('');
}

function updateCategoryGrid(categoryId) {
  const grid = document.getElementById(`grid-${categoryId}`);
  const cat = getCategoryById(categoryId);
  if (!grid || !cat) return;

  const activeFilter = state.activeFilters[categoryId] || 'الكل';
  const items = PRODUCTS.filter(
    (p) => p.categoryId === categoryId && (activeFilter === 'الكل' || p.subcategory === activeFilter),
  );

  grid.innerHTML = items.length
    ? items.map((p) => renderProductCard(p, true)).join('')
    : `<div class="empty-filter-note">لا توجد قطع ضمن هذا التصنيف الفرعي حالياً.</div>`;

  // Update active state on filter pills
  document.querySelectorAll(`[data-filter-cat="${categoryId}"]`).forEach((btn) => {
    const isSelected = btn.getAttribute('data-filter-val') === activeFilter;
    btn.classList.toggle('is-active', isSelected);
    btn.setAttribute('aria-pressed', String(isSelected));
  });
}

function renderLookbook() {
  const grid = document.getElementById('lookbook-grid');
  if (!grid) return;

  grid.innerHTML = LOOKBOOK_ITEMS.map((look) => {
    const tagsHtml = look.productIds
      .map((pid) => {
        const product = getProductById(pid);
        if (!product) return '';
        return `
          <button type="button" class="piece-tag" data-open-qv="${escapeHtml(product.id)}">
            <span>+ ${escapeHtml(product.name)}</span>
          </button>
        `;
      })
      .join('');

    return `
      <article class="lookbook-card reveal">
        <div class="lookbook-media">
          <img
            src="${escapeHtml(look.image)}"
            alt="${escapeHtml(look.title)}"
            width="900"
            height="1200"
            loading="lazy"
          />
        </div>
        <div class="lookbook-body">
          <h3 class="lookbook-title">${escapeHtml(look.title)}</h3>
          <p class="lookbook-subtitle">${escapeHtml(look.subtitle)}</p>
          <div class="lookbook-pieces" aria-label="القطع المنسقة">${tagsHtml}</div>
        </div>
      </article>
    `;
  }).join('');
}

function renderTrustAndReviews() {
  const statsEl = document.getElementById('trust-stats');
  if (statsEl) {
    statsEl.innerHTML = TRUST_STATS.map(
      (stat) => `
        <div class="trust-stat">
          <div class="trust-value">${escapeHtml(stat.value)}</div>
          <div class="trust-label">${escapeHtml(stat.label)}</div>
        </div>
      `,
    ).join('');
  }

  const reviewsGrid = document.getElementById('reviews-grid');
  if (reviewsGrid) {
    const starSvg = `
      <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2.5l2.9 6.1 6.7.8-4.9 4.6 1.2 6.6L12 17.4l-5.9 3.2 1.2-6.6-4.9-4.6 6.7-.8L12 2.5z" />
      </svg>
    `;

    reviewsGrid.innerHTML = REVIEWS.map(
      (rev) => `
        <article class="review-card reveal">
          <div class="review-stars" aria-label="تقييم ${rev.rating} من 5 نجوم">
            ${starSvg.repeat(rev.rating)}
          </div>
          <p class="review-quote">“${escapeHtml(rev.quote)}”</p>
          <div class="review-author">
            <div class="review-name">${escapeHtml(rev.name)}</div>
            <div class="review-meta">${escapeHtml(rev.city)} · ${escapeHtml(rev.productName)}</div>
          </div>
        </article>
      `,
    ).join('');
  }
}

function refreshAllDisplayedPrices() {
  document.querySelectorAll('[data-price-id]').forEach((el) => {
    const p = getProductById(el.getAttribute('data-price-id'));
    if (p) el.textContent = formatProductPrice(p);
  });

  if (state.quickView.productId) {
    const qvProduct = getProductById(state.quickView.productId);
    const qvPrice = document.getElementById('qv-price');
    if (qvProduct && qvPrice) {
      qvPrice.textContent = formatProductPrice(qvProduct);
      updateQuickViewWhatsApp();
    }
  }

  const searchInput = document.getElementById('search-input');
  const searchModal = document.getElementById('search-modal');
  if (searchModal && !searchModal.hidden && searchInput) {
    renderSearchResults(searchInput.value);
  }

  renderCart();
}

// ---------------------------------------------------------------------------
// Quick View Modal
// ---------------------------------------------------------------------------

function openQuickView(productId) {
  const product = getProductById(productId);
  if (!product) return;

  state.quickView = {
    productId: product.id,
    color: state.selectedCardColor[product.id] || product.colors[0].name,
    size: product.sizes[0],
    qty: 1,
  };

  const cat = getCategoryById(product.categoryId);
  document.getElementById('qv-image').src = product.image;
  document.getElementById('qv-image').alt = product.name;

  const badgeEl = document.getElementById('qv-badge');
  if (product.badge) {
    badgeEl.textContent = product.badge;
    badgeEl.hidden = false;
  } else {
    badgeEl.hidden = true;
  }

  document.getElementById('qv-category').textContent = `${cat ? cat.title : ''} · ${product.subcategory}`;
  document.getElementById('qv-title').textContent = product.name;
  document.getElementById('qv-price').textContent = formatProductPrice(product);
  document.getElementById('qv-desc').textContent = product.shortDesc;
  document.getElementById('qv-material').textContent = product.materialDetails;
  document.getElementById('qv-care').textContent = product.careNote;
  document.getElementById('qv-qty-val').textContent = '1';

  renderQuickViewOptions(product);
  updateQuickViewWhatsApp();

  openOverlay('quick-view-modal', '#qv-add-btn');
}

function renderQuickViewOptions(product) {
  document.getElementById('qv-color-name').textContent = state.quickView.color;
  const swatchesEl = document.getElementById('qv-swatches');
  swatchesEl.innerHTML = product.colors
    .map((color) => {
      const isActive = color.name === state.quickView.color;
      return `
        <button
          type="button"
          class="swatch-btn${isActive ? ' is-active' : ''}"
          style="--swatch-color: ${escapeHtml(color.hex)}"
          data-qv-color="${escapeHtml(color.name)}"
          aria-label="اختيار لون ${escapeHtml(color.name)}"
          aria-pressed="${isActive}"
          title="${escapeHtml(color.name)}"
        ></button>
      `;
    })
    .join('');

  document.getElementById('qv-size-name').textContent = state.quickView.size;
  const sizesEl = document.getElementById('qv-sizes');
  sizesEl.innerHTML = product.sizes
    .map((sz) => {
      const isActive = sz === state.quickView.size;
      return `
        <button
          type="button"
          class="size-btn${isActive ? ' is-active' : ''}"
          data-qv-size="${escapeHtml(sz)}"
          aria-pressed="${isActive}"
        >
          ${escapeHtml(sz)}
        </button>
      `;
    })
    .join('');
}

function updateQuickViewWhatsApp() {
  const product = getProductById(state.quickView.productId);
  const waLink = document.getElementById('qv-whatsapp-btn');
  if (!product || !waLink) return;

  const lines = [
    `مرحباً وكالة علاء حداد، أرغب بطلب القطعة التالية:`,
    `• المنتج: ${product.name}`,
    `• اللون: ${state.quickView.color}`,
    `• المقاس: ${state.quickView.size}`,
    `• الكمية: ${state.quickView.qty}`,
    `• السعر الإجمالي: ${formatAmount(product.priceIQD * state.quickView.qty, product.priceUSD * state.quickView.qty)}`,
  ];
  waLink.href = buildWhatsAppUrl(lines.join('\n'));
}

// ---------------------------------------------------------------------------
// Cart Logic & Drawer Rendering
// ---------------------------------------------------------------------------

function addToCart(productId, color, size, qty = 1) {
  const product = getProductById(productId);
  if (!product) return;

  const chosenColor = color || state.selectedCardColor[productId] || product.colors[0].name;
  const chosenSize = size || product.sizes[0];
  const existing = state.cart.find(
    (item) =>
      item.productId === productId &&
      item.color === chosenColor &&
      item.size === chosenSize,
  );

  if (existing) {
    existing.qty += qty;
  } else {
    state.cart.push({
      key: `${productId}__${chosenColor}__${chosenSize}`,
      productId,
      color: chosenColor,
      size: chosenSize,
      qty,
    });
  }

  state.lastOrder = null;
  saveCart();
  renderCart();
  showToast(`تمت إضافة "${product.name}" إلى السلة`);
}

function updateCartItemQty(key, delta) {
  const idx = state.cart.findIndex((item) => item.key === key);
  if (idx === -1) return;
  state.cart[idx].qty += delta;
  if (state.cart[idx].qty <= 0) {
    state.cart.splice(idx, 1);
  }
  saveCart();
  renderCart();
}

function removeCartItem(key) {
  state.cart = state.cart.filter((item) => item.key !== key);
  saveCart();
  renderCart();
}

function renderCart() {
  const { count, totalIQD, totalUSD } = getCartTotals();

  const badge = document.getElementById('cart-count');
  if (badge) {
    badge.textContent = String(count);
    badge.classList.toggle('is-empty', count === 0);
  }

  const itemsLabel = document.getElementById('cart-items-label');
  if (itemsLabel) {
    itemsLabel.textContent = count === 1 ? 'منتج واحد' : count === 2 ? 'منتجان' : `${count} منتجات`;
  }

  // Shipping progress bar
  const threshold =
    state.currency === 'USD'
      ? STORE_CONFIG.freeShippingThresholdUSD
      : STORE_CONFIG.freeShippingThresholdIQD;
  const currentTotal = state.currency === 'USD' ? totalUSD : totalIQD;
  const progressPct = Math.min(100, Math.round((currentTotal / threshold) * 100));
  const remaining = Math.max(0, threshold - currentTotal);

  const progressText = document.getElementById('shipping-progress-text');
  const progressFill = document.getElementById('shipping-fill');
  const progressTrack = document.getElementById('shipping-track');

  if (progressText && progressFill && progressTrack) {
    if (count === 0) {
      progressText.textContent = `شحن مجاني للطلبات فوق ${formatAmount(
        STORE_CONFIG.freeShippingThresholdIQD,
        STORE_CONFIG.freeShippingThresholdUSD,
      )}`;
    } else if (remaining <= 0) {
      progressText.textContent = 'مبارك! حصلت على توصيل مجاني لهذا الطلب.';
    } else {
      const remLabel =
        state.currency === 'USD'
          ? `$${formatNumber(remaining)}`
          : `${formatNumber(remaining)} ${STORE_CONFIG.currencies.IQD.symbol}`;
      progressText.textContent = `أضف بقيمة ${remLabel} للحصول على توصيل مجاني.`;
    }
    progressFill.style.width = `${progressPct}%`;
    progressTrack.setAttribute('aria-valuenow', String(progressPct));
  }

  const body = document.getElementById('cart-body');
  const footer = document.getElementById('cart-footer');
  if (!body || !footer) return;

  if (state.lastOrder) {
    footer.hidden = true;
    body.innerHTML = `
      <div class="order-confirmation">
        <div class="order-check" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <h3>تم تسجيل طلبك بنجاح</h3>
        <div class="order-code">#${escapeHtml(state.lastOrder.code)}</div>
        <p>
          شكراً لك ${escapeHtml(state.lastOrder.name)}. تم حفظ تفاصيل طلبك بقيمة
          <strong>${escapeHtml(state.lastOrder.totalLabel)}</strong>، وسيتواصل معك فريق وكالة علاء حداد على الرقم
          <span dir="ltr">${escapeHtml(state.lastOrder.phone)}</span> لتأكيد التوصيل إلى ${escapeHtml(state.lastOrder.city)}.
        </p>
        <button type="button" class="btn btn-primary btn-block" data-close-modal="cart-drawer">
          العودة للتسوق
        </button>
      </div>
    `;
    return;
  }

  if (state.cart.length === 0) {
    footer.hidden = true;
    body.innerHTML = `
      <div class="cart-empty">
        <div class="cart-empty-icon" aria-hidden="true">
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 8h12l1 12H5L6 8z" />
            <path d="M9 8V6a3 3 0 0 1 6 0v2" />
          </svg>
        </div>
        <h3>سلة التسوق فارغة حالياً</h3>
        <p>تصفح تشكيلات الأحذية، الحقائب، السترات، البدلات الرسمية والملابس واختر ما يناسب إطلالتك.</p>
        <button type="button" class="btn btn-outline" data-close-modal="cart-drawer">
          تصفح التشكيلة
        </button>
      </div>
    `;
    return;
  }

  body.innerHTML = state.cart
    .map((item) => {
      const product = getProductById(item.productId);
      if (!product) return '';
      const lineTotal = formatAmount(product.priceIQD * item.qty, product.priceUSD * item.qty);
      return `
        <div class="cart-item">
          <div class="cart-item-img">
            <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" width="136" height="180" loading="lazy" />
          </div>
          <div class="cart-item-info">
            <div class="cart-item-head">
              <h3 class="cart-item-title">${escapeHtml(product.name)}</h3>
              <button
                type="button"
                class="cart-remove-btn"
                data-cart-remove="${escapeHtml(item.key)}"
                aria-label="حذف ${escapeHtml(product.name)}"
                title="حذف"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
                  <line x1="6" y1="6" x2="18" y2="18" />
                  <line x1="18" y1="6" x2="6" y2="18" />
                </svg>
              </button>
            </div>
            <p class="cart-item-meta">اللون: ${escapeHtml(item.color)} · المقاس: ${escapeHtml(item.size)}</p>
            <div class="cart-item-bottom">
              <div class="qty-stepper">
                <button type="button" class="qty-btn" data-cart-dec="${escapeHtml(item.key)}" aria-label="تقليل الكمية">−</button>
                <span class="qty-val">${item.qty}</span>
                <button type="button" class="qty-btn" data-cart-inc="${escapeHtml(item.key)}" aria-label="زيادة الكمية">+</button>
              </div>
              <span class="cart-item-total">${lineTotal}</span>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  footer.hidden = false;
  const subtotalEl = document.getElementById('cart-subtotal');
  if (subtotalEl) subtotalEl.textContent = formatAmount(totalIQD, totalUSD);

  const shipNote = document.getElementById('cart-shipping-note');
  if (shipNote) {
    shipNote.textContent =
      remaining <= 0
        ? 'طلبك مؤهل للتوصيل المجاني داخل بغداد والمحافظات.'
        : 'التوصيل متاح خلال 24–48 ساعة والدفع عند الاستلام.';
  }

  const waOrderBtn = document.getElementById('cart-whatsapp-btn');
  if (waOrderBtn) {
    const lines = ['مرحباً وكالة علاء حداد، أود إتمام الطلب التالي:', ''];
    state.cart.forEach((item, idx) => {
      const p = getProductById(item.productId);
      if (!p) return;
      lines.push(
        `${idx + 1}. ${p.name} — اللون: ${item.color} — المقاس: ${item.size} — الكمية: ${item.qty} (${formatAmount(
          p.priceIQD * item.qty,
          p.priceUSD * item.qty,
        )})`,
      );
    });
    lines.push('');
    lines.push(`المجموع الفرعي: ${formatAmount(totalIQD, totalUSD)}`);
    waOrderBtn.href = buildWhatsAppUrl(lines.join('\n'));
  }
}

// ---------------------------------------------------------------------------
// Instant Search Modal
// ---------------------------------------------------------------------------

function renderSearchResults(rawQuery) {
  const resultsEl = document.getElementById('search-results');
  const countEl = document.getElementById('search-results-count');
  const clearBtn = document.getElementById('search-clear-btn');
  const suggestions = document.getElementById('search-suggestions');
  if (!resultsEl || !countEl) return;

  const query = normalizeArabic(rawQuery);
  if (clearBtn) clearBtn.hidden = rawQuery.length === 0;
  if (suggestions) suggestions.hidden = query.length > 0;

  const matches = query
    ? PRODUCTS.filter((p) => {
        const cat = getCategoryById(p.categoryId);
        const haystack = normalizeArabic(
          [
            p.name,
            p.subcategory,
            p.shortDesc,
            p.materialDetails,
            cat ? cat.title : '',
            ...p.colors.map((c) => c.name),
          ].join(' '),
        );
        return haystack.includes(query);
      })
    : PRODUCTS.slice(0, 6);

  if (query) {
    countEl.textContent = matches.length
      ? `تم العثور على ${matches.length} ${matches.length === 1 ? 'نتيجة' : 'نتائج'} لـ "${rawQuery.trim()}"`
      : '';
  } else {
    countEl.textContent = 'مختارات مقترحة من التشكيلة:';
  }

  if (matches.length === 0) {
    resultsEl.innerHTML = `<div class="search-empty">لم نجد منتجات مطابقة لـ "${escapeHtml(rawQuery.trim())}". جرّب البحث بكلمة أخرى مثل: بدلة، أوكسفورد، حقيبة، أو جينز.</div>`;
    return;
  }

  resultsEl.innerHTML = matches
    .map((product) => {
      const cat = getCategoryById(product.categoryId);
      return `
        <div class="search-result-item">
          <div class="search-result-thumb">
            <img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" width="112" height="148" loading="lazy" />
          </div>
          <div class="search-result-info">
            <div class="search-result-cat">${escapeHtml(cat ? cat.title : '')} · ${escapeHtml(product.subcategory)}</div>
            <div class="search-result-title">${escapeHtml(product.name)}</div>
            <div class="search-result-price">${formatProductPrice(product)}</div>
          </div>
          <button type="button" class="btn btn-outline btn-card-view" data-search-open-qv="${escapeHtml(product.id)}">
            معاينة
          </button>
        </div>
      `;
    })
    .join('');
}

// ---------------------------------------------------------------------------
// Overlays / Modals Management
// ---------------------------------------------------------------------------

function openOverlay(id, focusSelector = null) {
  const el = document.getElementById(id);
  if (!el) return;

  // Close other open overlays first
  document.querySelectorAll('.overlay').forEach((ov) => {
    if (ov.id !== id) ov.hidden = true;
  });

  lastFocusedElement = document.activeElement;
  el.hidden = false;
  document.body.classList.add('modal-open');

  if (focusSelector) {
    requestAnimationFrame(() => {
      const target = el.querySelector(focusSelector);
      if (target) target.focus();
    });
  }
}

function closeOverlay(id) {
  const el = document.getElementById(id);
  if (!el || el.hidden) return;
  el.hidden = true;

  const anyOpen = Array.from(document.querySelectorAll('.overlay')).some((ov) => !ov.hidden);
  if (!anyOpen) {
    document.body.classList.remove('modal-open');
    if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
      lastFocusedElement.focus();
    }
  }
}

function closeAllOverlays() {
  document.querySelectorAll('.overlay').forEach((ov) => {
    ov.hidden = true;
  });
  document.body.classList.remove('modal-open');
}

// ---------------------------------------------------------------------------
// Scroll Spy & Subtle Scroll Reveal
// ---------------------------------------------------------------------------

function updateHeaderScrollState() {
  const header = document.getElementById('site-header');
  if (header) {
    header.classList.toggle('is-scrolled', window.scrollY > 18);
  }
}

function setActiveNavSection(sectionId) {
  if (state.activeSectionId === sectionId) return;
  state.activeSectionId = sectionId;

  document.querySelectorAll('.nav-link[data-section], .mobile-nav-link[data-section]').forEach((link) => {
    const active = link.getAttribute('data-section') === sectionId;
    link.classList.toggle('is-active', active);
    if (active) {
      link.setAttribute('aria-current', 'true');
    } else {
      link.removeAttribute('aria-current');
    }
  });
}

function initScrollSpy() {
  const sections = Array.from(document.querySelectorAll('[data-spy-section]'));
  if (!sections.length) return;

  const computeCurrentSection = () => {
    const probeY = window.scrollY + 180;
    let current = sections[0].getAttribute('data-spy-section');
    for (const sec of sections) {
      if (sec.offsetTop <= probeY) {
        current = sec.getAttribute('data-spy-section');
      }
    }
    // If near top hero, clear active highlight gracefully
    if (window.scrollY < 260) {
      state.activeSectionId = null;
      document.querySelectorAll('.nav-link[data-section], .mobile-nav-link[data-section]').forEach((link) => {
        link.classList.remove('is-active');
        link.removeAttribute('aria-current');
      });
      return;
    }
    setActiveNavSection(current);
  };

  let ticking = false;
  window.addEventListener(
    'scroll',
    () => {
      updateHeaderScrollState();
      if (!ticking) {
        requestAnimationFrame(() => {
          computeCurrentSection();
          ticking = false;
        });
        ticking = true;
      }
    },
    { passive: true },
  );

  updateHeaderScrollState();
  computeCurrentSection();
}

function initScrollReveal() {
  const elements = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    elements.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { rootMargin: '0px 0px -40px 0px', threshold: 0.06 },
  );

  elements.forEach((el) => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96) {
      el.classList.add('is-visible');
    } else {
      revealObserver.observe(el);
    }
  });
}

// ---------------------------------------------------------------------------
// Events Wiring
// ---------------------------------------------------------------------------

function bindEvents() {
  // Mobile menu toggle
  const mobileBtn = document.getElementById('mobile-menu-btn');
  const mobileNav = document.getElementById('mobile-nav');
  if (mobileBtn && mobileNav) {
    mobileBtn.addEventListener('click', () => {
      const expanded = mobileBtn.getAttribute('aria-expanded') === 'true';
      mobileBtn.setAttribute('aria-expanded', String(!expanded));
      mobileNav.hidden = expanded;
    });

    mobileNav.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        mobileBtn.setAttribute('aria-expanded', 'false');
        mobileNav.hidden = true;
      });
    });
  }

  // Currency toggle
  const currencyBtn = document.getElementById('currency-toggle-btn');
  if (currencyBtn) {
    currencyBtn.addEventListener('click', () => {
      state.currency = state.currency === 'IQD' ? 'USD' : 'IQD';
      saveCurrency();
      updateCurrencyButton();
      refreshAllDisplayedPrices();
      showToast(
        state.currency === 'USD'
          ? 'تم تحويل الأسعار إلى الدولار الأمريكي ($)'
          : 'تم تحويل الأسعار إلى الدينار العراقي (د.ع)',
      );
    });
  }

  // Open Search Modal
  document.getElementById('open-search-btn')?.addEventListener('click', () => {
    const input = document.getElementById('search-input');
    renderSearchResults(input ? input.value : '');
    openOverlay('search-modal', '#search-input');
  });

  // Search input & clear
  const searchInput = document.getElementById('search-input');
  searchInput?.addEventListener('input', (e) => {
    renderSearchResults(e.target.value);
  });

  document.getElementById('search-clear-btn')?.addEventListener('click', () => {
    if (!searchInput) return;
    searchInput.value = '';
    renderSearchResults('');
    searchInput.focus();
  });

  // Open Cart Drawer
  document.getElementById('open-cart-btn')?.addEventListener('click', () => {
    state.lastOrder = null;
    renderCart();
    openOverlay('cart-drawer', '[data-close-modal="cart-drawer"]');
  });

  // Quick View controls
  document.getElementById('qv-qty-dec')?.addEventListener('click', () => {
    if (state.quickView.qty > 1) {
      state.quickView.qty -= 1;
      document.getElementById('qv-qty-val').textContent = String(state.quickView.qty);
      updateQuickViewWhatsApp();
    }
  });

  document.getElementById('qv-qty-inc')?.addEventListener('click', () => {
    state.quickView.qty += 1;
    document.getElementById('qv-qty-val').textContent = String(state.quickView.qty);
    updateQuickViewWhatsApp();
  });

  document.getElementById('qv-add-btn')?.addEventListener('click', () => {
    if (!state.quickView.productId) return;
    addToCart(
      state.quickView.productId,
      state.quickView.color,
      state.quickView.size,
      state.quickView.qty,
    );
    closeOverlay('quick-view-modal');
    openOverlay('cart-drawer', '[data-close-modal="cart-drawer"]');
  });

  // Quick Order inline form toggle & submit
  const toggleQoBtn = document.getElementById('toggle-quick-order-btn');
  const qoForm = document.getElementById('quick-order-form');
  if (toggleQoBtn && qoForm) {
    toggleQoBtn.addEventListener('click', () => {
      qoForm.hidden = !qoForm.hidden;
      if (!qoForm.hidden) {
        qoForm.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        document.getElementById('qo-name')?.focus();
      }
    });

    qoForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('qo-name').value.trim();
      const phone = document.getElementById('qo-phone').value.trim();
      const city = document.getElementById('qo-city').value.trim();
      const errorEl = document.getElementById('qo-error');

      if (!name || name.length < 3) {
        errorEl.textContent = 'يرجى كتابة الاسم الكامل بشكل صحيح.';
        return;
      }
      if (!phone || phone.replace(/[^\d]/g, '').length < 9) {
        errorEl.textContent = 'يرجى إدخال رقم هاتف صحيح للتواصل.';
        return;
      }
      if (!city || city.length < 3) {
        errorEl.textContent = 'يرجى تحديد المحافظة والعنوان.';
        return;
      }

      errorEl.textContent = '';
      const { totalIQD, totalUSD } = getCartTotals();
      const orderCode = `${STORE_CONFIG.orderPrefix}-${Math.floor(100000 + Math.random() * 900000)}`;
      state.lastOrder = {
        code: orderCode,
        name,
        phone,
        city,
        totalLabel: formatAmount(totalIQD, totalUSD),
      };
      state.cart = [];
      saveCart();
      qoForm.reset();
      qoForm.hidden = true;
      renderCart();
      showToast(`تم تسجيل الطلب بنجاح (#${orderCode})`);
    });
  }

  // Newsletter form
  const newsForm = document.getElementById('newsletter-form');
  if (newsForm) {
    newsForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const emailInput = document.getElementById('newsletter-email');
      const feedback = document.getElementById('newsletter-feedback');
      const email = emailInput.value.trim();

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        feedback.textContent = 'يرجى إدخال عنوان بريد إلكتروني صحيح.';
        feedback.classList.add('is-error');
        return;
      }

      feedback.textContent = 'شكراً لاشتراكك! ستصلك أخبار التشكيلات الجديدة قريباً.';
      feedback.classList.remove('is-error');
      newsForm.reset();
      showToast('تم الاشتراك في النشرة البريدية بنجاح');
    });
  }

  // Delegated clicks across catalog, modals, search, cart
  document.addEventListener('click', (e) => {
    const closeTarget = e.target.closest('[data-close-modal]');
    if (closeTarget) {
      closeOverlay(closeTarget.getAttribute('data-close-modal'));
      return;
    }

    const filterBtn = e.target.closest('[data-filter-cat]');
    if (filterBtn) {
      const catId = filterBtn.getAttribute('data-filter-cat');
      const val = filterBtn.getAttribute('data-filter-val');
      state.activeFilters[catId] = val;
      updateCategoryGrid(catId);
      return;
    }

    const cardSwatch = e.target.closest('[data-card-swatch]');
    if (cardSwatch) {
      const pid = cardSwatch.getAttribute('data-card-swatch');
      const colorName = cardSwatch.getAttribute('data-color-name');
      state.selectedCardColor[pid] = colorName;
      const group = cardSwatch.closest('.swatch-list');
      group?.querySelectorAll('.swatch-btn').forEach((btn) => {
        const active = btn === cardSwatch;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      return;
    }

    const quickAdd = e.target.closest('[data-quick-add]');
    if (quickAdd) {
      const pid = quickAdd.getAttribute('data-quick-add');
      const product = getProductById(pid);
      if (product) {
        addToCart(pid, state.selectedCardColor[pid], product.sizes[0], 1);
      }
      return;
    }

    const openQvBtn = e.target.closest('[data-open-qv]');
    if (openQvBtn) {
      openQuickView(openQvBtn.getAttribute('data-open-qv'));
      return;
    }

    const searchOpenQv = e.target.closest('[data-search-open-qv]');
    if (searchOpenQv) {
      const pid = searchOpenQv.getAttribute('data-search-open-qv');
      closeOverlay('search-modal');
      openQuickView(pid);
      return;
    }

    const chipBtn = e.target.closest('[data-search-term]');
    if (chipBtn && searchInput) {
      searchInput.value = chipBtn.getAttribute('data-search-term');
      renderSearchResults(searchInput.value);
      searchInput.focus();
      return;
    }

    const qvColor = e.target.closest('[data-qv-color]');
    if (qvColor && state.quickView.productId) {
      const p = getProductById(state.quickView.productId);
      state.quickView.color = qvColor.getAttribute('data-qv-color');
      if (p) renderQuickViewOptions(p);
      updateQuickViewWhatsApp();
      return;
    }

    const qvSize = e.target.closest('[data-qv-size]');
    if (qvSize && state.quickView.productId) {
      const p = getProductById(state.quickView.productId);
      state.quickView.size = qvSize.getAttribute('data-qv-size');
      if (p) renderQuickViewOptions(p);
      updateQuickViewWhatsApp();
      return;
    }

    const cartInc = e.target.closest('[data-cart-inc]');
    if (cartInc) {
      updateCartItemQty(cartInc.getAttribute('data-cart-inc'), 1);
      return;
    }

    const cartDec = e.target.closest('[data-cart-dec]');
    if (cartDec) {
      updateCartItemQty(cartDec.getAttribute('data-cart-dec'), -1);
      return;
    }

    const cartRem = e.target.closest('[data-cart-remove]');
    if (cartRem) {
      removeCartItem(cartRem.getAttribute('data-cart-remove'));
    }
  });

  // Keyboard support for product image quick view + Escape + Ctrl/Cmd+K
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeAllOverlays();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const input = document.getElementById('search-input');
      renderSearchResults(input ? input.value : '');
      openOverlay('search-modal', '#search-input');
      return;
    }

    if (
      (e.key === 'Enter' || e.key === ' ') &&
      e.target.matches('[data-open-qv][role="button"]')
    ) {
      e.preventDefault();
      openQuickView(e.target.getAttribute('data-open-qv'));
    }
  });
}

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

function init() {
  hydrateStoreMeta();
  renderCategoriesStrip();
  renderCatalogSections();
  renderLookbook();
  renderTrustAndReviews();
  renderCart();
  bindEvents();
  initScrollSpy();
  initScrollReveal();
}

init();
