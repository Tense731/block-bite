/* Orders page: render the current user's order history from Firestore */

const ordersList = document.getElementById('ordersList');

function statusLabel(s) {
  if (!s) return 'Unknown';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function showLoading() {
  ordersList.innerHTML = `
    <div class="empty-state">
      <div class="icon"><i data-lucide="loader" class="icon-2xl spinning"></i></div>
      <h3>Loading your orders…</h3>
    </div>`;
  renderIcons();
}

function renderEmpty() {
  ordersList.innerHTML = `
    <div class="empty-state">
      <div class="icon"><i data-lucide="package-open" class="icon-2xl"></i></div>
      <h3>No orders yet</h3>
      <p>When you place an order, it'll appear here.</p>
      <a href="menu.html" class="btn btn-primary" style="margin-top:1rem;">Browse Menu</a>
    </div>`;
  renderIcons();
}

function renderNotLoggedIn() {
  ordersList.innerHTML = `
    <div class="empty-state">
      <div class="icon"><i data-lucide="lock" class="icon-2xl"></i></div>
      <h3>Log in to view your orders</h3>
      <p>Your order history is tied to your account.</p>
      <a href="login.html" class="btn btn-primary" style="margin-top:1rem;">Log In</a>
    </div>`;
  renderIcons();
}

function renderOrders(orders) {
  if (orders.length === 0) {
    renderEmpty();
    return;
  }

  ordersList.innerHTML = `
    <div class="orders-list">
      ${orders.map(o => {
        const chainKey  = o.chainKey || 'sepolia';
        const net       = getNetwork(chainKey);
        const paySymbol = o.paymentSymbol || 'ETH';
        const payAmount = o.tokenAmount || o.ethAmount;
        const stages = ['confirmed', 'preparing', 'delivering', 'delivered'];
        const stageIdx = stages.indexOf(o.status);
        const trackerHtml = o.status !== 'cancelled' ? `
          <div class="order-tracker" aria-label="Order progress">
            ${stages.map((st, idx) => {
              const done = stageIdx >= idx;
              const current = stageIdx === idx && o.status !== 'delivered';
              return `<div class="ot-step ${done ? 'done' : ''} ${current ? 'current' : ''}"><span class="ot-dot"></span><span>${statusLabel(st)}</span></div>`;
            }).join('')}
          </div>` : '';
        return `
        <div class="order-card order-card--${o.status || 'pending'}">
          <div class="order-header">
            <div>
              <div class="order-id">${o.id}</div>
              <div class="order-date">${formatOrderDate(o.createdAt)} · <span style="color:var(--accent);">${net.label}</span></div>
            </div>
            <span class="status-badge status-${o.status}">${statusLabel(o.status)}</span>
          </div>
          ${trackerHtml}
          <div class="order-items">
            ${(o.items || []).map(i => `<div><i data-lucide="dot" class="icon-sm"></i> ${i.name} × ${i.qty}</div>`).join('')}
          </div>
          <div class="order-footer">
            <div>
              <div style="font-size:0.8rem; color:var(--text-muted);">Transaction</div>
              ${o.txHash
                ? `<a href="${explorerTxUrl(chainKey, o.txHash)}" target="_blank" class="tx-hash"
                       style="text-decoration:underline; display:inline-flex; align-items:center; gap:0.25rem;">
                     ${o.txHash.slice(0, 10)}…${o.txHash.slice(-6)}
                     <i data-lucide="external-link" class="icon-xs"></i>
                   </a>`
                : '<span class="tx-hash">—</span>'}
              ${o.onChainOrderId ? `
                <div style="font-size:0.75rem; color:var(--accent); margin-top:0.25rem;">
                  On-chain ID #${o.onChainOrderId}
                </div>` : ''}
            </div>
            <div style="text-align:right;">
              <div style="font-size:0.8rem; color:var(--text-muted);">Total</div>
              <div style="font-size:1.15rem; font-weight:700; color:var(--primary);">
                ${formatNaira(o.total)}
              </div>
              ${payAmount ? `
                <div style="font-size:0.8rem; color:var(--accent);">${payAmount} ${paySymbol}</div>` : ''}
            </div>
          </div>
          <div style="margin-top:1rem; padding-top:1rem; border-top:1px solid var(--border); display:flex; justify-content:flex-end;">
            <a href="receipt.html?id=${o.id}" class="btn btn-secondary btn-sm">
              <i data-lucide="receipt" class="icon-sm"></i> View Receipt
            </a>
          </div>
        </div>
      `;
      }).join('')}
    </div>`;
  renderIcons();
}

// Track previous statuses to detect changes for notifications
const _seenStatuses = new Map();

function maybeNotifyChanges(orders) {
  if (!Notify.ready() && typeof NotifyApp === 'undefined') return;
  orders.forEach(o => {
    const prev = _seenStatuses.get(o.id);
    if (prev && prev !== o.status) {
      if (typeof NotifyApp !== 'undefined') {
        NotifyApp.notifyOrderChange(o.id, prev, o.status, o);
      } else {
        Notify.show(`Order ${o.id.slice(0, 6)}… is ${o.status}`, {
          body: o.status === 'delivered'
            ? 'Your order was delivered. Enjoy!'
            : `Status changed: ${prev} → ${o.status}`,
          data: { url: `/receipt.html?id=${o.id}` },
          tag: `order-${o.id}`
        });
      }
    }
    _seenStatuses.set(o.id, o.status);
  });
}

function maybeShowNotifyBanner() {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission !== 'default') return;
  if (document.getElementById('notifyBanner')) return;
  if (localStorage.getItem('bb_notify_dismissed') === '1') return;

  const banner = document.createElement('div');
  banner.id = 'notifyBanner';
  banner.style.cssText = 'background:var(--card);border:1px solid var(--border);padding:0.85rem 1rem;border-radius:10px;margin-bottom:1rem;display:flex;gap:0.75rem;align-items:center;flex-wrap:wrap;';
  banner.innerHTML = `
    <i data-lucide="bell" class="icon-md" style="color:var(--primary);"></i>
    <div style="flex:1;">
      <div style="font-weight:600;">Get notified about your orders</div>
      <div style="font-size:0.85rem; color:var(--text-muted);">We'll ping you when status changes (no spam, no marketing).</div>
    </div>
    <button id="notifyEnableBtn" class="btn btn-primary btn-sm">Enable</button>
    <button id="notifyDismissBtn" class="btn btn-secondary btn-sm">Not now</button>`;
  ordersList.parentNode.insertBefore(banner, ordersList);
  renderIcons();

  document.getElementById('notifyEnableBtn').addEventListener('click', async () => {
    const result = typeof NotifyApp !== 'undefined'
      ? await NotifyApp.requestPermission()
      : await Notify.request();
    if (result === 'granted') showToast('Notifications enabled');
    banner.remove();
  });
  document.getElementById('notifyDismissBtn').addEventListener('click', () => {
    localStorage.setItem('bb_notify_dismissed', '1');
    banner.remove();
  });
}

async function loadOrders() {
  showLoading();
  await Auth.onReady();

  if (typeof NotifyApp !== 'undefined') NotifyApp.init();

  if (!Auth.currentUser) {
    renderNotLoggedIn();
    return;
  }

  // Live subscribe so admin status changes update the customer's screen instantly
  let firstSnapshot = true;
  DB.Orders.listenMine(orders => {
    renderOrders(orders);
    if (firstSnapshot) {
      // Seed seen-statuses on first snapshot so we don't notify about historical state
      orders.forEach(o => _seenStatuses.set(o.id, o.status));
      firstSnapshot = false;
      // Once orders are visible, prompt for notifications
      if (orders.length > 0) maybeShowNotifyBanner();
    } else {
      maybeNotifyChanges(orders);
    }
  });
}

loadOrders();
