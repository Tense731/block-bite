/* Menu page: render, search, filter, sort — backed by Firestore */

const grid = document.getElementById('menuGrid');
const emptyResult = document.getElementById('emptyResult');
const search = document.getElementById('searchInput');
const catFilter = document.getElementById('categoryFilter');
const sortFilter = document.getElementById('sortFilter');
const categoryPills = document.getElementById('categoryPills');
const resultsMeta = document.getElementById('menuResultsMeta');

let menuItems = []; // populated from Firestore

// Populate category options + quick filter pills
CATEGORIES.forEach(c => {
  const opt = document.createElement('option');
  opt.value = c;
  opt.textContent = c;
  catFilter.appendChild(opt);
});

function renderCategoryPills() {
  if (!categoryPills) return;
  const active = catFilter.value || 'All';
  categoryPills.innerHTML = CATEGORIES.map(c => `
    <button type="button" class="category-pill ${c === active ? 'active' : ''}" data-cat="${c}" role="tab" aria-selected="${c === active}">
      ${c}
    </button>
  `).join('');
  categoryPills.querySelectorAll('.category-pill').forEach(btn => {
    btn.addEventListener('click', () => {
      catFilter.value = btn.dataset.cat;
      renderCategoryPills();
      renderMenu();
    });
  });
}

// Pre-fill search/category from URL (?q=... or ?category=...)
const urlParams = new URLSearchParams(window.location.search);
const initialQuery = urlParams.get('q');
const initialCategory = urlParams.get('category');
if (initialQuery) search.value = initialQuery;
if (initialCategory && CATEGORIES.includes(initialCategory)) catFilter.value = initialCategory;
renderCategoryPills();

function renderMenu() {
  const q = search.value.trim().toLowerCase();
  const cat = catFilter.value;
  const sort = sortFilter.value;

  let items = menuItems.filter(f => f.available);

  if (q) {
    items = items.filter(f =>
      f.name.toLowerCase().includes(q) ||
      f.description.toLowerCase().includes(q));
  }
  if (cat && cat !== 'All') {
    items = items.filter(f => f.category === cat);
  }

  if (sort === 'price-asc') items.sort((a, b) => a.price - b.price);
  else if (sort === 'price-desc') items.sort((a, b) => b.price - a.price);
  else if (sort === 'name') items.sort((a, b) => a.name.localeCompare(b.name));

  if (resultsMeta) {
    const totalAvail = menuItems.filter(f => f.available).length;
    resultsMeta.textContent = items.length === totalAvail
      ? `${items.length} meal${items.length !== 1 ? 's' : ''}`
      : `Showing ${items.length} of ${totalAvail} meals`;
  }

  if (items.length === 0) {
    grid.innerHTML = '';
    emptyResult.style.display = 'block';
    return;
  }
  emptyResult.style.display = 'none';

  grid.innerHTML = items.map(item => `
    <div class="food-card">
      <div class="food-image">
        ${item.image
          ? `<img src="${item.image}" alt="${item.name}" data-food-name="${item.name}" loading="lazy" class="food-img" />`
          : `<div class="food-fallback"><i data-lucide="${item.icon || 'utensils'}" class="icon-xl"></i><span class="fallback-label">${item.name}</span></div>`}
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
  renderIcons();
  attachImageFallback(grid);

  grid.querySelectorAll('button[data-id]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = parseInt(btn.dataset.id, 10);
      const item = menuItems.find(f => f.id === id);
      if (item) Cart.add(item);
    });
  });
}

function showLoading() {
  grid.innerHTML = Array.from({ length: 8 }).map(() => `
    <div class="skeleton-card">
      <div class="skeleton skeleton-img">&nbsp;</div>
      <div class="skeleton-body">
        <div class="skeleton skeleton-line w-40">&nbsp;</div>
        <div class="skeleton skeleton-line w-90">&nbsp;</div>
        <div class="skeleton skeleton-line w-60">&nbsp;</div>
        <div style="margin-top:auto;" class="skeleton skeleton-line w-40">&nbsp;</div>
      </div>
    </div>`).join('');
}

async function loadMenu() {
  showLoading();
  try {
    menuItems = await DB.Menu.getAll();
    renderMenu();
  } catch (err) {
    console.error(err);
    showToast('Failed to load menu', 'error');
    menuItems = [...FOOD_ITEMS];
    renderMenu();
  }
}

search.addEventListener('input', renderMenu);
catFilter.addEventListener('change', () => {
  renderCategoryPills();
  renderMenu();
});
sortFilter.addEventListener('change', renderMenu);

loadMenu();
