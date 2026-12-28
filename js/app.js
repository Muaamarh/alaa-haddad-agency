import { STORE_CONFIG } from './config.js';
import {
  CATEGORIES,
  PRODUCTS,
  LOOKBOOK_ITEMS,
} from './products.js';

const state = {
  activeFilters: Object.fromEntries(CATEGORIES.map((c) => [c.id, 'الكل'])),
  selectedCardColor: Object.fromEntries(PRODUCTS.map((p) => [p.id, p.colors[0].name])),
  quickView: {
    productId: null,
    color: null,
    size: null,
  },
  activeSectionId: CATEGORIES[0].id,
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

function formatProductPrice(product) {
  return `${formatNumber(product.priceIQD)} ${STORE_CONFIG.currencies.IQD.symbol}`;
}

function getCategoryById(id) {
  return CATEGORIES.find((c) => c.id === id);
}

function getProductById(id) {
  return PRODUCTS.find((p) => p.id === id);
}

function buildWhatsAppUrl(message) {
  const number = STORE_CONFIG.whatsappNumber.replace(/[^\d]/g, '');
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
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
          <button type="button" class="btn btn-outline btn-card-view btn-block" data-open-qv="${escapeHtml(product.id)}">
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

  renderQuickViewOptions(product);
  updateQuickViewWhatsApp();

  openOverlay('quick-view-modal', '#qv-whatsapp-btn');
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
    'مرحباً وكالة علاء حداد، أود الاستفسار عن القطعة التالية:',
    `• المنتج: ${product.name}`,
    `• اللون: ${state.quickView.color}`,
    `• المقاس: ${state.quickView.size}`,
    `• السعر المعروض: ${formatProductPrice(product)}`,
  ];
  waLink.href = buildWhatsAppUrl(lines.join('\n'));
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

  document.getElementById('open-search-btn')?.addEventListener('click', () => {
    const input = document.getElementById('search-input');
    renderSearchResults(input ? input.value : '');
    openOverlay('search-modal', '#search-input');
  });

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
    }
  });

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
  bindEvents();
  initScrollSpy();
  initScrollReveal();
}

init();
