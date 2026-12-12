/* Push Notification Manager for BlockBite.
 *
 * Features:
 * - Notification permission management
 * - In-app notification inbox (persisted in localStorage)
 * - Sound alerts for order status changes
 * - Admin: notify customer on order status change
 * - Customer: bell icon with unread count in navbar
 */

const NotifyApp = {
  prefs: {
    enabled: true,
    sound: true,
    orderUpdates: true,
    promotions: false
  },

  inbox: [],

  init() {
    this._loadPrefs();
    this._loadInbox();
    this._loadAnnouncements();
  },

  _loadPrefs() {
    try {
      const saved = localStorage.getItem('bb_notify_prefs');
      if (saved) this.prefs = { ...this.prefs, ...JSON.parse(saved) };
    } catch {}
  },

  async _loadAnnouncements() {
    if (typeof DB === 'undefined' || !DB.Announcements) return;
    try {
      const seen = new Set(JSON.parse(localStorage.getItem('bb_ann_seen') || '[]'));
      const list = await DB.Announcements.getAll();
      for (const a of list) {
        if (seen.has(a.id)) continue;
        const typeLabels = {
          maintenance: '[Maintenance]',
          info: '[Info]',
          warning: '[Warning]',
          promo: '[Promo]'
        };
        this.addToInbox(`${typeLabels[a.type] || '[Notice]'}: ${a.title}`, {
          body: a.message || '',
          tag: `ann-${a.id}`,
          url: '/orders.html',
          orderId: null,
          status: null
        });
        seen.add(a.id);
      }
      localStorage.setItem('bb_ann_seen', JSON.stringify([...seen]));
      this._updateBell();
    } catch (err) {
      console.warn('Failed to load announcements:', err);
    }
  },

  _savePrefs() {
    try {
      localStorage.setItem('bb_notify_prefs', JSON.stringify(this.prefs));
    } catch {}
  },

  _loadInbox() {
    try {
      const saved = localStorage.getItem('bb_notify_inbox');
      if (saved) this.inbox = JSON.parse(saved);
      // Keep only last 50
      if (this.inbox.length > 50) {
        this.inbox = this.inbox.slice(0, 50);
        this._saveInbox();
      }
    } catch {
      this.inbox = [];
    }
  },

  _saveInbox() {
    try {
      localStorage.setItem('bb_notify_inbox', JSON.stringify(this.inbox));
    } catch {}
  },

  async requestPermission() {
    if (typeof Notification === 'undefined') return 'unsupported';
    if (Notification.permission === 'granted') return 'granted';
    return await Notification.requestPermission();
  },

  showBrowser(title, opts = {}) {
    if (!this.prefs.enabled) return;
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        const sw = navigator.serviceWorker;
        if (sw && sw.controller) {
          sw.controller.postMessage({
            type: 'showNotification',
            title,
            opts: {
              body: opts.body || '',
              icon: '/assets/og-blockbite.png',
              badge: '/assets/og-blockbite.png',
              tag: opts.tag || 'blockbite-general',
              data: { url: opts.url || '/orders.html' },
              ...opts
            }
          });
        } else {
          new Notification(title, {
            body: opts.body || '',
            icon: '/assets/og-blockbite.png',
            badge: '/assets/og-blockbite.png',
            tag: opts.tag || 'blockbite-general',
            data: { url: opts.url || '/orders.html' }
          });
        }
      } catch (e) { console.warn('Notification failed:', e); }
    }
    this.addToInbox(title, opts);
    if (this.prefs.sound) this.playSound();
    this._updateBell();
  },

  _audioCtx: null,
  playSound() {
    try {
      if (!this._audioCtx) {
        this._audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      const audioCtx = this._audioCtx;
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.frequency.setValueAtTime(587.33, audioCtx.currentTime);
      osc.frequency.setValueAtTime(783.99, audioCtx.currentTime + 0.15);
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.4);
      osc.start(audioCtx.currentTime);
      osc.stop(audioCtx.currentTime + 0.4);
    } catch {}
  },

  addToInbox(title, opts = {}) {
    const item = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      title,
      body: opts.body || '',
      url: opts.url || '/orders.html',
      read: false,
      timestamp: Date.now(),
      orderId: opts.orderId || null,
      status: opts.status || null
    };
    this.inbox.unshift(item);
    if (this.inbox.length > 50) this.inbox = this.inbox.slice(0, 50);
    this._saveInbox();
  },

  markRead(id) {
    const item = this.inbox.find(i => i.id === id);
    if (item) item.read = true;
    this._saveInbox();
    this._updateBell();
  },

  markAllRead() {
    this.inbox.forEach(i => i.read = true);
    this._saveInbox();
    this._updateBell();
  },

  deleteItem(id) {
    this.inbox = this.inbox.filter(i => i.id !== id);
    this._saveInbox();
    this._updateBell();
  },

  clearAll() {
    this.inbox = [];
    this._saveInbox();
    this._updateBell();
  },

  getUnreadCount() {
    return this.inbox.filter(i => !i.read).length;
  },

  _updateBell() {
    const count = this.getUnreadCount();
    document.querySelectorAll('.notify-badge').forEach(badge => {
      badge.textContent = count;
      badge.style.display = count > 0 ? 'flex' : 'none';
    });
  },

  notifyOrderChange(orderId, oldStatus, newStatus, orderDetails) {
    if (!this.prefs.enabled || !this.prefs.orderUpdates) return;
    if (!orderId) return;

    const short = orderId.slice(0, 8);
    const messages = {
      confirmed:   { title: 'Order Confirmed!', body: `Your order ${short}… has been confirmed by the restaurant.` },
      preparing:   { title: 'Preparing Your Food', body: `Order ${short}… is being prepared. Hungry yet?` },
      delivering:  { title: 'Out for Delivery', body: `Order ${short}… is on its way!` },
      delivered:   { title: 'Delivered!', body: `Order ${short}… has arrived. Enjoy your meal!` },
      cancelled:   { title: 'Order Cancelled', body: `Order ${short}… was cancelled. Refund processed.` },
    };

    const msg = messages[newStatus];
    if (!msg) return;

    this.showBrowser(msg.title, {
      body: msg.body,
      tag: `order-${orderId}`,
      url: `/receipt.html?id=${orderId}`,
      orderId,
      status: newStatus
    });
  },

  renderInboxPanel() {
    const esc = (s) => s == null ? '' : String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    return `
      <div class="notify-panel">
        <div class="notify-header">
          <h3><i data-lucide="bell"></i> Notifications</h3>
          <div class="notify-actions">
            <button id="notifyMarkAllRead" class="btn btn-secondary btn-sm">Mark all read</button>
            <button id="notifyClearAll" class="btn btn-secondary btn-sm">Clear all</button>
          </div>
        </div>
        <div class="notify-list" id="notifyList">
          ${this.inbox.length === 0 ? `
            <div class="notify-empty">
              <i data-lucide="bell-off" class="icon-xl"></i>
              <p>No notifications yet</p>
            </div>` : this.inbox.map(n => `
            <div class="notify-item ${n.read ? 'read' : ''}" data-notify-id="${esc(n.id)}">
              <div class="notify-item-content">
                <div class="notify-dot" style="${n.read ? 'opacity:0' : ''}"></div>
                <div style="flex:1;">
                  <div class="notify-item-title">${esc(n.title)}</div>
                  <div class="notify-item-body">${esc(n.body)}</div>
                  <div class="notify-item-time">${this._timeAgo(n.timestamp)}</div>
                </div>
                <button class="notify-delete" data-notify-delete="${esc(n.id)}" title="Dismiss">
                  <i data-lucide="x" class="icon-sm"></i>
                </button>
              </div>
            </div>`).join('')}
        </div>
      </div>`;
  },

  renderSettingsHTML() {
    const p = this.prefs;
    return `
      <div class="notify-settings">
        <h3 style="margin-bottom:1rem;"><i data-lucide="bell"></i> Notification Preferences</h3>
        <div class="notify-setting-row">
          <div>
            <strong>Enable Notifications</strong>
            <div style="font-size:0.85rem; color:var(--text-muted);">Show browser notifications for updates</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="notifyToggleEnabled" ${p.enabled ? 'checked' : ''} />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="notify-setting-row">
          <div>
            <strong>Sound Alerts</strong>
            <div style="font-size:0.85rem; color:var(--text-muted);">Play a sound when notifications arrive</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="notifyToggleSound" ${p.sound ? 'checked' : ''} />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="notify-setting-row">
          <div>
            <strong>Order Updates</strong>
            <div style="font-size:0.85rem; color:var(--text-muted);">Notify me when my order status changes</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="notifyToggleOrder" ${p.orderUpdates ? 'checked' : ''} />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <div class="notify-setting-row">
          <div>
            <strong>Promotions</strong>
            <div style="font-size:0.85rem; color:var(--text-muted);">Receive offers and promotions</div>
          </div>
          <label class="toggle-switch">
            <input type="checkbox" id="notifyTogglePromo" ${p.promotions ? 'checked' : ''} />
            <span class="toggle-slider"></span>
          </label>
        </div>
        <button id="notifyRequestPerm" class="btn btn-primary" style="margin-top:1rem;">
          <i data-lucide="bell-ring" class="icon-sm"></i> Request Browser Permission
        </button>
      </div>`;
  },

  wireSettingsListeners() {
    const el = (id) => document.getElementById(id);
    const toggle = (key, id) => {
      const elem = el(id);
      if (!elem) return;
      elem.addEventListener('change', () => {
        this.prefs[key] = elem.checked;
        this._savePrefs();
        showToast(`Notifications ${key}: ${elem.checked ? 'enabled' : 'disabled'}`);
      });
    };
    toggle('enabled', 'notifyToggleEnabled');
    toggle('sound', 'notifyToggleSound');
    toggle('orderUpdates', 'notifyToggleOrder');
    toggle('promotions', 'notifyTogglePromo');

    const permBtn = el('notifyRequestPerm');
    if (permBtn) {
      permBtn.addEventListener('click', async () => {
        const result = await this.requestPermission();
        showToast(result === 'granted' ? 'Notifications enabled!' : `Permission ${result}`);
      });
    }
  },

  wireInboxListeners() {
    document.querySelectorAll('[data-notify-delete]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.dataset.notifyDelete;
        this.deleteItem(id);
        const item = document.querySelector(`[data-notify-id="${id}"]`);
        if (item) item.remove();
      });
    });

    document.querySelectorAll('.notify-item:not(.read)').forEach(item => {
      item.addEventListener('click', () => {
        const id = item.dataset.notifyId;
        this.markRead(id);
        item.classList.add('read');
        const dot = item.querySelector('.notify-dot');
        if (dot) dot.style.opacity = '0';
      });
    });

    const markAllBtn = document.getElementById('notifyMarkAllRead');
    if (markAllBtn) {
      markAllBtn.addEventListener('click', () => {
        this.markAllRead();
        document.querySelectorAll('.notify-item').forEach(i => i.classList.add('read'));
        document.querySelectorAll('.notify-dot').forEach(d => d.style.opacity = '0');
        showToast('All marked as read');
      });
    }

    const clearBtn = document.getElementById('notifyClearAll');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        this.clearAll();
        const list = document.getElementById('notifyList');
        if (list) {
          list.innerHTML = `
            <div class="notify-empty">
              <i data-lucide="bell-off" class="icon-xl"></i>
              <p>No notifications yet</p>
            </div>`;
          if (typeof renderIcons === 'function') renderIcons();
        }
        showToast('Notifications cleared');
      });
    }
  },

  _timeAgo(ts) {
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }
};

// Auto-initialize on every page load
document.addEventListener('DOMContentLoaded', () => {
  NotifyApp.init();
});
