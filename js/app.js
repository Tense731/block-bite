/* =========================================
   Shared utilities: Auth (Firebase), Cart, Wallet, toast, navbar
   ========================================= */

// ---------- XSS-safe HTML escaping ----------
function esc(str) {
  if (str == null) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}

// ---------- Theme (light / dark) — applied as early as possible to avoid flash ----------
(function bootstrapTheme() {
  try {
    const saved = localStorage.getItem('bb_theme');
    const sys   = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', saved || sys);
  } catch { /* localStorage may be blocked */ }
})();

const Theme = {
  get() {
    return document.documentElement.getAttribute('data-theme') || 'dark';
  },
  set(value) {
    document.documentElement.setAttribute('data-theme', value);
    try { localStorage.setItem('bb_theme', value); } catch {}
    // Update all theme toggle icons (desktop + mobile)
    document.querySelectorAll('.theme-toggle').forEach(btn => {
      btn.innerHTML = `<i data-lucide="${value === 'light' ? 'moon' : 'sun'}" class="icon-md"></i>`;
    });
    if (typeof renderIcons === 'function') renderIcons();
  },
  toggle() {
    this.set(this.get() === 'light' ? 'dark' : 'light');
  }
};

// ---------- Cart State (localStorage — stays client-side) ----------
const Cart = {
  get() {
    try {
      return JSON.parse(localStorage.getItem('bb_cart') || '[]');
    } catch {
      return [];
    }
  },
  save(items) {
    localStorage.setItem('bb_cart', JSON.stringify(items));
    this.updateBadge();
  },
  add(item) {
    const items = this.get();
    const existing = items.find(i => i.id === item.id);
    if (existing) {
      existing.qty += 1;
    } else {
      items.push({ ...item, qty: 1 });
    }
    localStorage.setItem('bb_cart', JSON.stringify(items));
    this.updateBadge({ pulse: true });
    showToast(`${item.name} added to cart`);
  },
  remove(id) {
    this.save(this.get().filter(i => i.id !== id));
  },
  updateQty(id, qty) {
    const items = this.get();
    const it = items.find(i => i.id === id);
    if (it) {
      it.qty = Math.max(1, qty);
      this.save(items);
    }
  },
  clear() {
    this.save([]);
  },
  count() {
    return this.get().reduce((sum, i) => sum + i.qty, 0);
  },
  total() {
    return this.get().reduce((sum, i) => sum + i.price * i.qty, 0);
  },
  updateBadge({ pulse = false } = {}) {
    const badges = document.querySelectorAll('.cart-badge');
    const count = this.count();
    badges.forEach(b => {
      b.textContent = count;
      b.style.display = count > 0 ? 'inline-block' : 'none';
      if (pulse && count > 0) {
        b.classList.remove('pulse');
        // Force reflow so the animation can be re-triggered
        // eslint-disable-next-line no-unused-expressions
        void b.offsetWidth;
        b.classList.add('pulse');
      }
    });
  }
};

// ---------- Auth (Firebase email/password + Firestore role) ----------
const Auth = {
  currentUser: null,     // { uid, email, name, phone, role, wallet? }
  _readyPromise: null,
  _readyResolve: null,
  _listeners: [],

  // Resolves once Firebase has determined initial auth state.
  // Falls back after 5s if onAuthStateChanged never fires.
  onReady() {
    if (!this._readyPromise) {
      this._readyPromise = new Promise(res => {
        this._readyResolve = res;
        // Safety timeout: if Firebase takes too long, resolve with null
        setTimeout(() => {
          if (this._readyResolve) {
            this._readyResolve(null);
            this._readyResolve = null;
          }
        }, 5000);
      });
    }
    return this._readyPromise;
  },

  onChange(cb) {
    this._listeners.push(cb);
    if (this._readyResolve === null) cb(this.currentUser); // already ready
  },

  _emit() {
    this._listeners.forEach(cb => {
      try { cb(this.currentUser); } catch (e) { console.error(e); }
    });
  },

  async _loadUserDoc(firebaseUser) {
    if (!firebaseUser) return null;
    try {
      const doc = await fbDb.collection('users').doc(firebaseUser.uid).get();
      if (doc.exists) {
        const data = doc.data();
        return {
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          name: data.name || (firebaseUser.email ? firebaseUser.email.split('@')[0] : 'User'),
          phone: data.phone || '',
          role: data.role || 'customer',
          wallet: data.wallet || null
        };
      }
      // Doc missing — create a default one
      const fallback = {
        name: firebaseUser.email ? firebaseUser.email.split('@')[0] : 'User',
        email: firebaseUser.email,
        phone: '',
        role: 'customer',
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      };
      await fbDb.collection('users').doc(firebaseUser.uid).set(fallback);
      return { uid: firebaseUser.uid, ...fallback, createdAt: null };
    } catch (err) {
      console.error('Failed to load user doc:', err);
      return {
        uid: firebaseUser.uid,
        email: firebaseUser.email,
        name: firebaseUser.email ? firebaseUser.email.split('@')[0] : 'User',
        role: 'customer'
      };
    }
  },

  _requireFirebase() {
    if (!FIREBASE_READY || !fbAuth) {
      throw new Error('Firebase is not configured. Please update js/firebase-config.js with your Firebase project credentials.');
    }
  },

  async register(name, email, phone, password) {
    this._requireFirebase();
    const cred = await fbAuth.createUserWithEmailAndPassword(email, password);
    await fbDb.collection('users').doc(cred.user.uid).set({
      name,
      email,
      phone,
      role: 'customer',
      createdAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    return cred.user;
  },

  async login(email, password) {
    this._requireFirebase();
    const cred = await fbAuth.signInWithEmailAndPassword(email, password);
    return cred.user;
  },

  async logout() {
    if (FIREBASE_READY && fbAuth) {
      try { await fbAuth.signOut(); } catch (e) { console.error(e); }
    }
    Wallet.disconnect();
    window.location.href = 'login.html';
  },

  isLoggedIn() {
    // True if either Firebase user OR (Phase 3) wallet-connected mock
    return !!this.currentUser || !!Wallet.get();
  },

  isAdmin() {
    return this.currentUser?.role === 'admin';
  }
};

// Listen for Firebase auth state changes (fires on page load + login/logout)
if (typeof FIREBASE_READY !== 'undefined' && FIREBASE_READY && fbAuth) {
  fbAuth.onAuthStateChanged(async (firebaseUser) => {
    Auth.currentUser = await Auth._loadUserDoc(firebaseUser);
    if (Auth._readyResolve) {
      Auth._readyResolve(Auth.currentUser);
      Auth._readyResolve = null;
    }
    Auth._emit();
    updateNavAuth();
  });
} else {
  // No Firebase — resolve immediately so pages that await Auth.onReady() don't hang
  Auth.onReady();
  if (Auth._readyResolve) {
    Auth._readyResolve(null);
    Auth._readyResolve = null;
  }
}

// ---------- Wallet State (real MetaMask via Web3Service) ----------
const Wallet = {
  get() {
    return localStorage.getItem('bb_wallet') || null;
  },

  /** Connect MetaMask on the requested network (defaults to ActiveNetwork.get()). */
  async connect(networkKey) {
    if (typeof Web3Service === 'undefined' || !Web3Service.hasProvider()) {
      throw new Error('MetaMask is not installed. Visit https://metamask.io to install it.');
    }
    const addr = await Web3Service.connect(networkKey);
    localStorage.setItem('bb_wallet', addr);
    return addr;
  },

  /** Locally clear wallet state (real MetaMask disconnect must be done in the extension). */
  disconnect() {
    localStorage.removeItem('bb_wallet');
  },

  short(addr) {
    if (!addr) return '';
    return addr.slice(0, 6) + '...' + addr.slice(-4);
  },

  /** Map a Web3/ethers error to a friendly message. */
  errorMessage(err) {
    const code = err?.code;
    if (code === 4001 || code === 'ACTION_REJECTED') return 'You rejected the request in MetaMask.';
    if (code === -32002) return 'A MetaMask request is already pending — open the extension to handle it.';
    if (err?.reason) return err.reason;
    return err?.shortMessage || err?.message || 'Wallet error';
  }
};

// ---------- Lucide icons ----------
function renderIcons() {
  if (typeof lucide !== 'undefined' && lucide.createIcons) {
    lucide.createIcons();
  }
}

// ---------- Password visibility toggle ----------
function initPasswordToggles() {
  document.querySelectorAll('.password-toggle').forEach(btn => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', () => {
      const input = btn.parentElement.querySelector('input');
      if (!input) return;
      const isHidden = input.type === 'password';
      input.type = isHidden ? 'text' : 'password';
      btn.innerHTML = `<i data-lucide="${isHidden ? 'eye-off' : 'eye'}" class="icon-sm"></i>`;
      renderIcons();
    });
  });
}

// ---------- Image fallback: swap broken <img> for a themed placeholder ----------
function attachImageFallback(root = document) {
  root.querySelectorAll('img.food-img, img.food-img-sm').forEach(img => {
    if (img.dataset.fallbackBound) return;
    img.dataset.fallbackBound = '1';
    img.addEventListener('error', () => {
      const isSmall = img.classList.contains('food-img-sm');
      const size = isSmall ? 'icon-lg' : 'icon-xl';
      const name = img.dataset.foodName || img.alt || '';
      const parent = img.parentElement;
      parent.classList.add('fallback');
      parent.innerHTML = `
        <div class="food-fallback">
          <i data-lucide="utensils" class="${size}"></i>
          ${!isSmall && name ? `<span class="fallback-label">${name}</span>` : ''}
        </div>`;
      renderIcons();
    });
  });
}

let _toastTimeout = null;
function showToast(message, type = 'success') {
  let toast = document.querySelector('.toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.className = 'toast';
    document.body.appendChild(toast);
  }
  if (_toastTimeout) {
    clearTimeout(_toastTimeout);
    toast.classList.remove('show');
  }
  toast.textContent = message;
  toast.className = 'toast ' + (type === 'error' ? 'error' : '');
  requestAnimationFrame(() => toast.classList.add('show'));
  _toastTimeout = setTimeout(() => {
    toast.classList.remove('show');
    _toastTimeout = null;
  }, 2500);
}

// ---------- Format helpers ----------
function formatNaira(n) {
  return '₦' + n.toLocaleString('en-NG');
}

function formatEth(naira) {
  const eth = naira * ETH_RATE;
  return eth.toFixed(6) + ' ETH';
}

// ---------- Navbar: dynamic login/user display ----------
function updateNavAuth() {
  const authEl = document.getElementById('navAuth');
  if (!authEl) return;

  const user = Auth.currentUser;
  const wallet = Wallet.get();

  if (user) {
    const crown = user.role === 'admin'
      ? '<i data-lucide="crown" class="icon-sm" style="color:var(--warning);"></i> '
      : '';
    const avatar = user.photoURL
      ? `<img class="nav-user-avatar" src="${esc(user.photoURL)}" alt="" />`
      : '';
    authEl.innerHTML = `
      <div class="nav-user">
        <a href="profile.html" class="user-name" title="View profile">${avatar}${crown}${esc(user.name)}</a>
        <button class="btn btn-secondary btn-sm" id="logoutBtn">
          <i data-lucide="log-out" class="icon-sm"></i> Logout
        </button>
      </div>`;
    document.getElementById('logoutBtn').addEventListener('click', () => Auth.logout());
  } else if (wallet) {
    authEl.innerHTML = `
      <div class="nav-user">
        <span class="user-name" title="${wallet}">
          <i data-lucide="wallet" class="icon-sm"></i> ${Wallet.short(wallet)}
        </span>
        <button class="btn btn-secondary btn-sm" id="logoutBtn">Disconnect</button>
      </div>`;
    document.getElementById('logoutBtn').addEventListener('click', () => Auth.logout());
  } else {
    authEl.innerHTML = `<a href="login.html" class="btn btn-primary btn-sm">Login</a>`;
  }

  renderIcons();
  injectNotifyBell();
}

// ---------- Notification bell — injected as a nav item beside the menu ----------
function injectNotifyBell() {
  const existing = document.getElementById('navNotifyBell');
  if (existing) existing.remove();
  const existingMobile = document.getElementById('navNotifyBellMobile');
  if (existingMobile) existingMobile.remove();

  const navbar = document.querySelector('.navbar');
  if (!navbar) return;

  const bellHTML = `
    <div class="nav-bell-wrap" title="Notifications">
      <i data-lucide="bell" class="icon-md"></i>
      <span id="notifyBadge" class="notify-badge" style="display:none;"></span>
    </div>`;

  // Mobile-only bell (visible only on small screens, beside hamburger)
  const mobileBell = document.createElement('div');
  mobileBell.id = 'navNotifyBellMobile';
  mobileBell.className = 'nav-bell-mobile';
  mobileBell.innerHTML = bellHTML;
  mobileBell.querySelector('.nav-bell-wrap').addEventListener('click', (e) => {
    e.stopPropagation();
    toggleNotifyDropdown();
  });

  // Desktop bell (inside nav-links)
  const navLinks = document.querySelector('.nav-links');
  if (navLinks) {
    const authLi = document.getElementById('navAuth');
    const bellLi = document.createElement('li');
    bellLi.id = 'navNotifyBell';
    bellLi.className = 'nav-bell-desktop';
    bellLi.innerHTML = `
      <div class="nav-bell-link" title="Notifications">
        <i data-lucide="bell" class="icon-md"></i>
        <span class="notify-badge" style="display:none;"></span>
      </div>`;
    bellLi.querySelector('.nav-bell-link').addEventListener('click', (e) => {
      e.stopPropagation();
      toggleNotifyDropdown();
    });
    if (authLi) navLinks.insertBefore(bellLi, authLi);
    else navLinks.appendChild(bellLi);
  }

  // Insert mobile bell before hamburger
  const menuToggle = document.querySelector('.menu-toggle');
  if (menuToggle && menuToggle.parentNode) {
    menuToggle.parentNode.insertBefore(mobileBell, menuToggle);
  } else {
    (navbar.querySelector('.navbar-inner') || navbar).appendChild(mobileBell);
  }

  if (typeof NotifyApp !== 'undefined') {
    NotifyApp._updateBell();
  }
  renderIcons();
}

// ---------- Notification dropdown ----------
function toggleNotifyDropdown() {
  let dropdown = document.getElementById('notifyDropdown');
  if (dropdown) {
    dropdown.remove();
    return;
  }

  dropdown = document.createElement('div');
  dropdown.id = 'notifyDropdown';
  dropdown.className = 'notify-dropdown';
  if (typeof NotifyApp !== 'undefined') {
    dropdown.innerHTML = NotifyApp.renderInboxPanel();
  }
  document.body.appendChild(dropdown);

  // Position: mobile = full width below navbar, desktop = anchored under bell
  const isMobile = window.innerWidth <= 768;
  if (!isMobile) {
    const bell = document.getElementById('navNotifyBell');
    if (bell) {
      const rect = bell.getBoundingClientRect();
      dropdown.style.top = (rect.bottom + 8) + 'px';
      dropdown.style.right = (window.innerWidth - rect.right) + 'px';
    }
  }

  if (typeof NotifyApp !== 'undefined') {
    NotifyApp.wireInboxListeners();
  }
  renderIcons();

  setTimeout(() => {
    const clickOutside = (e) => {
      const bell = document.getElementById('navNotifyBell');
      const bellMobile = document.getElementById('navNotifyBellMobile');
      if (!dropdown.contains(e.target) && e.target !== bell && e.target !== bellMobile && !bell?.contains(e.target) && !bellMobile?.contains(e.target)) {
        dropdown.remove();
        document.removeEventListener('click', clickOutside);
      }
    };
    document.addEventListener('click', clickOutside);
  }, 0);
}

/* ─── Global Scroll Effects ─── */
document.addEventListener('DOMContentLoaded', function() {
  var nav = document.getElementById('navbar');
  if (nav) {
    window.addEventListener('scroll', function() {
      nav.classList.toggle('scrolled', window.scrollY > 24);
    }, { passive: true });
  }

  var revealObserver = new IntersectionObserver(function(entries) {
    entries.forEach(function(entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

  document.querySelectorAll('.reveal').forEach(function(el) {
    revealObserver.observe(el);
  });
});

// ---------- Mobile nav toggle + active link ----------
let _navClickHandler = null;
let _navKeyHandler = null;
function initNav() {
  const toggle = document.querySelector('.menu-toggle');
  const links  = document.querySelector('.nav-links');
  if (toggle && links) {
    // Remove any previously attached global handlers
    if (_navClickHandler) document.removeEventListener('click', _navClickHandler);
    if (_navKeyHandler) document.removeEventListener('keydown', _navKeyHandler);

    const setOpen = (open) => {
      links.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.innerHTML = `<i data-lucide="${open ? 'x' : 'menu'}"></i>`;
      renderIcons();
    };
    toggle.setAttribute('aria-controls', 'mobileNavLinks');
    toggle.setAttribute('aria-expanded', 'false');
    links.id = links.id || 'mobileNavLinks';

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(!links.classList.contains('open'));
    });
    // Tap outside the navbar closes the menu
    _navClickHandler = (e) => {
      if (!links.classList.contains('open')) return;
      if (e.target.closest('.navbar')) return;
      setOpen(false);
    };
    document.addEventListener('click', _navClickHandler);
    // Esc closes
    _navKeyHandler = (e) => {
      if (e.key === 'Escape' && links.classList.contains('open')) setOpen(false);
    };
    document.addEventListener('keydown', _navKeyHandler);
    // Tapping a link closes (matters for in-page anchors)
    links.querySelectorAll('a').forEach(a => {
      a.addEventListener('click', () => {
        if (links.classList.contains('open')) setOpen(false);
      });
    });
  }

  // Inject theme toggle into nav (desktop in nav-links + mobile in navbar top bar)
  const navLinks = document.querySelector('.nav-links');
  const navAuth  = document.getElementById('navAuth');
  const navbar   = document.querySelector('.navbar');
  const isLight  = Theme.get() === 'light';
  const themeIcon = isLight ? 'moon' : 'sun';

  if (navLinks && !navLinks.querySelector('.theme-toggle')) {
    const themeLi = document.createElement('li');
    themeLi.className = 'nav-theme-desktop';
    themeLi.innerHTML = `
      <button class="theme-toggle" type="button" aria-label="Toggle theme" title="Toggle light / dark">
        <i data-lucide="${themeIcon}" class="icon-md"></i>
      </button>`;
    if (navAuth) navLinks.insertBefore(themeLi, navAuth);
    else navLinks.appendChild(themeLi);
    themeLi.querySelector('.theme-toggle').addEventListener('click', () => Theme.toggle());
  }

  if (navbar && !navbar.querySelector('.theme-toggle-mobile')) {
    const mobileThemeBtn = document.createElement('button');
    mobileThemeBtn.type = 'button';
    mobileThemeBtn.className = 'theme-toggle theme-toggle-mobile';
    mobileThemeBtn.setAttribute('aria-label', 'Toggle theme');
    mobileThemeBtn.setAttribute('title', 'Toggle light / dark');
    mobileThemeBtn.innerHTML = `<i data-lucide="${themeIcon}" class="icon-md"></i>`;
    mobileThemeBtn.addEventListener('click', () => Theme.toggle());
    const menuToggle = navbar.querySelector('.menu-toggle');
    if (menuToggle && menuToggle.parentNode) menuToggle.parentNode.insertBefore(mobileThemeBtn, menuToggle);
    else (navbar.querySelector('.navbar-inner') || navbar).appendChild(mobileThemeBtn);
  }

  const normalizePage = (href) => {
    const clean = (href || '').split('?')[0].split('#')[0].replace(/^\/+/, '').replace(/\.html$/, '');
    return clean === '' || clean === 'index' ? 'index' : clean;
  };
  const current = normalizePage(window.location.pathname.split('/').pop());
  document.querySelectorAll('.nav-links a:not(.btn)').forEach(a => {
    if (normalizePage(a.getAttribute('href')) === current) a.classList.add('active');
    else a.classList.remove('active');
  });

  // Inject mobile bottom navigation bar on customer pages (not admin)
  if (!document.querySelector('.admin-layout') && !document.getElementById('mobileBottomNav')) {
    const bnav = document.createElement('nav');
    bnav.id = 'mobileBottomNav';
    bnav.className = 'mobile-bottom-nav no-print';
    bnav.setAttribute('aria-label', 'Mobile navigation');
    const items = [
      { href: 'index.html', key: 'index', icon: 'home', label: 'Home' },
      { href: 'menu.html', key: 'menu', icon: 'utensils', label: 'Menu' },
      { href: 'cart.html', key: 'cart', icon: 'shopping-bag', label: 'Cart', badge: true },
      { href: 'orders.html', key: 'orders', icon: 'package', label: 'Orders' },
      { href: 'profile.html', key: 'profile', icon: 'user', label: 'Account' }
    ];
    bnav.innerHTML = items.map(it => `
      <a href="${it.href}" class="mbn-item ${current === it.key ? 'active' : ''}">
        <span class="mbn-icon-wrap">
          <i data-lucide="${it.icon}" class="icon-md"></i>
          ${it.badge ? '<span class="cart-badge mbn-badge" style="display:none;">0</span>' : ''}
        </span>
        <span class="mbn-label">${it.label}</span>
      </a>
    `).join('');
    document.body.appendChild(bnav);
    document.body.classList.add('has-bottom-nav');
  }

  Cart.updateBadge();
  updateNavAuth();
  initPasswordToggles();
  renderIcons();
}

document.addEventListener('DOMContentLoaded', initNav);

// ---------- WhatsApp floating support button ----------
// Reads the number from DB.Config (admin-editable in Settings).
// Hidden if no number is configured.
async function initWhatsAppFab() {
  if (typeof DB === 'undefined' || !DB.Config) return;
  try { await DB.Config.load(); } catch {}
  const raw = (DB.Config.get('RESTAURANT_WHATSAPP', '') || '').replace(/[^\d]/g, '');
  if (!raw) return;
  if (document.querySelector('.whatsapp-fab')) return;
  const a = document.createElement('a');
  a.className = 'whatsapp-fab';
  a.href = `https://wa.me/${raw}?text=${encodeURIComponent('Hi BlockBite — I have a question about my order.')}`;
  a.target = '_blank';
  a.rel = 'noopener';
  a.setAttribute('aria-label', 'Chat with us on WhatsApp');
  a.innerHTML = '<i data-lucide="message-circle"></i>';
  document.body.appendChild(a);
  if (typeof renderIcons === 'function') renderIcons();
}
document.addEventListener('DOMContentLoaded', initWhatsAppFab);

// ---------- Service worker (for notification clicks) ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Swallow — sw is optional and failures are common on file:// or non-root paths
    });
  });
}

// ---------- Notifications helper ----------
const Notify = {
  /** True if the browser supports Notifications and user has granted permission. */
  ready() {
    return typeof Notification !== 'undefined' && Notification.permission === 'granted';
  },
  /** Ask once. Returns the resolved permission string. */
  async request() {
    if (typeof Notification === 'undefined') return 'denied';
    if (Notification.permission === 'granted' || Notification.permission === 'denied') {
      return Notification.permission;
    }
    return await Notification.requestPermission();
  },
  /** Show a notification (no-op if not granted). */
  show(title, opts = {}) {
    if (!this.ready()) return;
    try {
      new Notification(title, {
        icon: '/assets/og-blockbite.png',
        badge: '/assets/og-blockbite.png',
        ...opts
      });
    } catch (e) { /* user might have denied since */ }
  }
};
