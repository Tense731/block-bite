/* Home page: categories, popular meals, animated stats, hero search */

// ---------- Category icons ----------
const CATEGORY_ICONS = {
  'Rice':    'wheat',
  'Grills':  'flame',
  'Pizza':   'pizza',
  'Burgers': 'sandwich',
  'Wraps':   'wrap-text',
  'Swallow': 'soup',
  'Pasta':   'utensils',
  'Drinks':  'cup-soda',
  'Dessert': 'ice-cream-cone'
};

let HOME_MENU = []; // loaded from Firestore

function renderCategories() {
  const grid = document.getElementById('categoryGrid');
  if (!grid) return;

  const cats = CATEGORIES.filter(c => c !== 'All');
  grid.innerHTML = cats.map(cat => {
    const count = HOME_MENU.filter(f => f.category === cat && f.available).length;
    const icon = CATEGORY_ICONS[cat] || 'utensils';
    return `
      <a href="menu.html?category=${encodeURIComponent(cat)}" class="category-card">
        <div class="category-icon"><i data-lucide="${icon}" class="icon-xl"></i></div>
        <h4>${cat}</h4>
        <span class="category-count">${count} item${count !== 1 ? 's' : ''}</span>
      </a>`;
  }).join('');
  renderIcons();
}

// ---------- Popular meals ----------
function renderPopularMeals() {
  const grid = document.getElementById('popularMeals');
  if (!grid) return;

  // Pick top 4 featured items (first 4 available)
  const popular = HOME_MENU.filter(f => f.available).slice(0, 4);

  grid.innerHTML = popular.map(item => `
    <div class="food-card">
      <div class="food-image">
        ${item.image
          ? `<img src="${item.image}" alt="${item.name}" data-food-name="${item.name}" loading="lazy" class="food-img" />`
          : `<div class="food-fallback"><i data-lucide="${item.icon || 'utensils'}" class="icon-xl"></i><span class="fallback-label">${item.name}</span></div>`}
        <span class="badge-popular">
          <i data-lucide="flame" class="icon-xs"></i> Popular
        </span>
      </div>
      <div class="food-info">
        <span class="food-category">${item.category}</span>
        <h3 class="food-name">${item.name}</h3>
        <p class="food-desc">${item.description}</p>
        <div class="food-footer">
          <div>
            <span class="food-price">${formatNaira(item.price)}</span>
            <span class="eth-price">${formatEth(item.price)}</span>
          </div>
          <button class="btn btn-primary btn-sm" data-id="${item.id}">
            <i data-lucide="plus" class="icon-sm"></i> Add
          </button>
        </div>
      </div>
    </div>
  `).join('');

  grid.querySelectorAll('button[data-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = parseInt(btn.dataset.id, 10);
      const item = HOME_MENU.find(f => f.id === id);
      if (item) Cart.add(item);
    });
  });

  renderIcons();
  attachImageFallback(grid);
}

// ---------- Hero search ----------
function initHeroSearch() {
  const form = document.getElementById('heroSearchForm');
  if (!form) return;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = document.getElementById('heroSearchInput').value.trim();
    window.location.href = q ? `menu.html?q=${encodeURIComponent(q)}` : 'menu.html';
  });
}

// ---------- Animated stats counter ----------
function animateCounter(el) {
  const target = parseInt(el.dataset.target, 10);
  const suffix = el.dataset.suffix || '';
  const duration = 1500;
  const start = performance.now();

  function tick(now) {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const value = Math.floor(eased * target);
    el.textContent = value.toLocaleString() + suffix;
    if (progress < 1) requestAnimationFrame(tick);
    else el.textContent = target.toLocaleString() + suffix;
  }
  requestAnimationFrame(tick);
}

function initStatsCounter() {
  const counters = document.querySelectorAll('.stat-num[data-target]');
  if (!counters.length) return;

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting && !entry.target.dataset.animated) {
        entry.target.dataset.animated = '1';
        animateCounter(entry.target);
      }
    });
  }, { threshold: 0.4 });

  counters.forEach(c => observer.observe(c));
}

// ---------- Scroll reveal for cards ----------
function initScrollReveal() {
  const items = document.querySelectorAll('.feature-card, .food-card, .category-card, .testimonial-card');
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    items.forEach(el => el.classList.add('revealed'));
    return;
  }
  const vh = window.innerHeight || 900;
  items.forEach(el => {
    const rect = el.getBoundingClientRect();
    if (rect.top < vh * 1.15) {
      el.classList.add('revealed');
    } else {
      el.classList.add('reveal-on-scroll');
    }
  });
  const pending = document.querySelectorAll('.reveal-on-scroll:not(.revealed)');
  if (!pending.length || typeof IntersectionObserver === 'undefined') {
    pending.forEach(el => el.classList.add('revealed'));
    return;
  }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.05, rootMargin: '0px 0px 80px 0px' });
  pending.forEach(i => observer.observe(i));
}

// ---------- Recommended for you (personalised based on past orders) ----------
async function loadRecommended() {
  await Auth.onReady();
  if (!Auth.currentUser) return;            // signed-out: no recs
  if (!HOME_MENU || HOME_MENU.length === 0) return;

  let myOrders = [];
  try { myOrders = await DB.Orders.getMine(); } catch { return; }
  if (myOrders.length === 0) return;        // no history yet — skip section

  // Tally categories the user orders in + items they've already had
  const categoryCount = {};
  const orderedItemIds = new Set();
  myOrders.forEach(o => {
    (o.items || []).forEach(i => {
      orderedItemIds.add(i.id);
      const item = HOME_MENU.find(m => m.id === i.id);
      if (item) categoryCount[item.category] = (categoryCount[item.category] || 0) + (i.qty || 1);
    });
  });

  const topCategories = Object.entries(categoryCount)
    .sort((a, b) => b[1] - a[1])
    .map(([c]) => c)
    .slice(0, 3);

  // Pick available items in those categories that the user hasn't tried yet
  let recs = HOME_MENU.filter(f =>
    f.available &&
    topCategories.includes(f.category) &&
    !orderedItemIds.has(f.id)
  );

  // Fallback: if everything's been ordered, suggest top-ordered items as "order again"
  let isOrderAgain = false;
  if (recs.length === 0) {
    isOrderAgain = true;
    const myItemTallies = {};
    myOrders.forEach(o => (o.items || []).forEach(i => {
      myItemTallies[i.id] = (myItemTallies[i.id] || 0) + (i.qty || 1);
    }));
    recs = Object.entries(myItemTallies)
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => HOME_MENU.find(m => m.id === Number(id)))
      .filter(Boolean);
  }
  recs = recs.slice(0, 4);
  if (recs.length === 0) return;

  // Inject the section before the Features block
  const featuresEl = document.querySelector('.features');
  if (!featuresEl) return;
  const section = document.createElement('section');
  section.className = 'features';
  section.style.background = 'var(--bg)';
  section.innerHTML = `
    <div style="max-width:1200px; margin:0 auto;">
      <div class="section-head">
        <h2>
          <i data-lucide="${isOrderAgain ? 'repeat' : 'sparkles'}" style="color:var(--accent);"></i>
          ${isOrderAgain ? 'Order again' : 'Recommended for you'}
        </h2>
        <p>${isOrderAgain
            ? `Picked from your past orders, ${Auth.currentUser.name?.split(' ')[0] || 'friend'}.`
            : `Because you order ${topCategories[0] || 'around here'} a lot.`}</p>
      </div>
      <div class="menu-grid" id="recommendedGrid"></div>
    </div>`;
  featuresEl.parentNode.insertBefore(section, featuresEl);

  const grid = section.querySelector('#recommendedGrid');
  grid.innerHTML = recs.map(item => `
    <div class="food-card">
      <div class="food-image">
        ${item.image
          ? `<img src="${item.image}" alt="${item.name}" data-food-name="${item.name}" loading="lazy" class="food-img" />`
          : `<div class="food-fallback"><i data-lucide="${item.icon || 'utensils'}" class="icon-xl"></i><span class="fallback-label">${item.name}</span></div>`}
        <span class="badge-popular" style="background:var(--accent);">
          <i data-lucide="${isOrderAgain ? 'repeat' : 'sparkles'}" class="icon-xs"></i> ${isOrderAgain ? 'Again' : 'For you'}
        </span>
      </div>
      <div class="food-info">
        <span class="food-category">${item.category}</span>
        <h3 class="food-name">${item.name}</h3>
        <p class="food-desc">${item.description}</p>
        <div class="food-footer">
          <div>
            <span class="food-price">${formatNaira(item.price)}</span>
            <span class="eth-price">${formatEth(item.price)}</span>
          </div>
          <button class="btn btn-primary btn-sm" data-id="${item.id}">
            <i data-lucide="plus" class="icon-sm"></i> Add
          </button>
        </div>
      </div>
    </div>`).join('');
  grid.querySelectorAll('button[data-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = parseInt(btn.dataset.id, 10);
      const item = HOME_MENU.find(f => f.id === id);
      if (item) Cart.add(item);
    });
  });
  renderIcons();
  attachImageFallback(grid);
}

// ---------- Live homepage stats (orders all-time, today, customers, on-chain tx) ----------
function setStatNum(id, value, opts = {}) {
  const el = document.getElementById(id);
  if (!el) return;
  el.dataset.target = value;
  if (opts.suffix) el.dataset.suffix = opts.suffix;
  // If user hasn't scrolled yet, leave the counter to animate via initStatsCounter.
  // If they're already past it, just write the value directly so they see it.
  if (el.dataset.animated) {
    el.textContent = Number(value).toLocaleString() + (opts.suffix || '');
  }
}

async function loadLiveStats() {
  if (typeof DB === 'undefined' || !DB.Orders) return;
  try {
    const orders   = await DB.Orders.getAll();
    const today    = new Date().toISOString().slice(0, 10);
    const ordersToday = orders.filter(o => {
      const d = o.createdAt?.toDate?.() || (o.createdAt ? new Date(o.createdAt) : null);
      return d && d.toISOString().slice(0, 10) === today;
    }).length;
    const delivered = orders.filter(o => o.status === 'delivered').length;
    const onChainTx = orders.filter(o => o.txHash).length;
    const customers = new Set(orders.map(o => o.userId).filter(Boolean)).size;

    setStatNum('statOrdersAllTime',  Math.max(delivered, 0));
    setStatNum('statOrdersToday',    ordersToday);
    setStatNum('statHappyCustomers', customers);
    setStatNum('statOnChainTx',      onChainTx);
    initStatsCounter();   // re-bind observer now that targets are set
  } catch (err) {
    console.warn('home: stats fetch failed (showing zeros)', err);
  }
}

// ---------- Init ----------
async function loadHome() {
  try {
    HOME_MENU = await DB.Menu.getAll();
  } catch (err) {
    console.error('home: failed to load menu', err);
    HOME_MENU = [...FOOD_ITEMS];
  }
  renderCategories();
  renderPopularMeals();
  initScrollReveal();
}

document.addEventListener('DOMContentLoaded', async () => {
  await loadHome();
  loadLiveStats();
  loadRecommended();
  initHeroSearch();
  initStatsCounter();
});
