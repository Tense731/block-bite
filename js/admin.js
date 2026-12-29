/* Admin dashboard — Firestore-backed */

// --- IMMEDIATE DIAGNOSTIC ---
(function() {
  console.log('[Admin] Script executed.');
  const main = document.querySelector('.admin-main');
  if (!main) {
    console.error('[Admin] Admin page structure not found!');
    document.body.innerHTML = '<h1 style="color:white; padding:2rem;">Error: Admin layout missing. Ensure you are on admin.html</h1>';
    return;
  }
  
  const diag = document.getElementById('adminDiagnostic');
  if (!diag) {
    // Inject it immediately if HTML doesn't have it yet
    main.insertAdjacentHTML('afterbegin', `
      <div id="adminDiagnostic" class="admin-diagnostic" style="background:rgba(255,71,87,0.15); border:1px solid var(--danger); border-radius:12px; padding:1.5rem; margin-bottom:1.5rem;">
        <h3 style="color:var(--danger); margin-bottom:0.75rem;">⏳ Initializing...</h3>
        <div id="diagContent" style="font-family:monospace; font-size:0.85rem; color:var(--text);">Checking Firebase and Auth state...</div>
      </div>
    `);
  }
})();

console.log('[Admin] Auth object available?', typeof Auth !== 'undefined');
console.log('[Admin] FIREBASE_READY?', typeof FIREBASE_READY !== 'undefined' ? FIREBASE_READY : 'UNKNOWN');

// ---------- Admin guard ----------
let adminUser = null;

if (typeof Auth === 'undefined') {
  document.getElementById('diagContent').innerHTML = '<span style="color:var(--danger);">Error: Auth object not found. App.js might be blocked or failed to load.</span>';
} else {
  Auth.onReady().then(user => {
    console.log('[Admin] Auth resolved:', user ? user.email : 'Not logged in');
    const content = document.getElementById('diagContent');
    if (!user) {
      if (content) content.innerHTML = '<span style="color:var(--danger);">Not logged in. Redirecting...</span>';
      showToast('Please log in as admin', 'error');
      setTimeout(() => window.location.href = 'login.html', 2000);
      return;
    }
    console.log('[Admin] User role:', user.role);
    if (content) content.innerHTML = `<span style="color:var(--warning);">Logged in as ${user.email}. Checking role...</span>`;
    if (user.role !== 'admin') {
      showToast('Admin access required', 'error');
      if (content) content.innerHTML = '<span style="color:var(--danger);">Access denied: You are not an admin.</span>';
      setTimeout(() => window.location.href = 'index.html', 2000);
      return;
    }
    adminUser = user;
    console.log('[Admin] Starting init...');
    init();
  }).catch(err => {
    console.error('[Admin] Auth.onReady() failed:', err);
    const content = document.getElementById('diagContent');
    if (content) content.innerHTML = `<span style="color:var(--danger);">Auth Error: ${err.message}</span>`;
  });
}

let adminMenu   = [];
let adminOrders = [];
let adminUsers  = [];
let editingId   = null;

// Treasury tab state
let treasuryNetworkKey = null;
let treasuryBalances   = {};   // { native: '0.123', token: '12.50' (BSC only) }

// ---------- Sidebar navigation ----------
document.querySelectorAll('.sidebar-nav a').forEach(link => {
  link.addEventListener('click', () => {
    document.querySelectorAll('.sidebar-nav a').forEach(a => a.classList.remove('active'));
    link.classList.add('active');
    const section = link.dataset.section;
    document.querySelectorAll('.admin-panel').forEach(p => p.style.display = 'none');
    document.getElementById('section-' + section).style.display = 'block';
    // Re-render charts on tab switch — Chart.js sizes badly on hidden canvases
    if (section === 'reports') renderReports();
    if (section === 'settings') renderSettingsForm();
  });
});

// ---------- Overview stats ----------
function renderOverview() {
  const el1 = document.getElementById('statOrders');
  const el2 = document.getElementById('statRevenue');
  const el3 = document.getElementById('statTx');
  const el4 = document.getElementById('statUsers');
  const el5 = document.getElementById('statUsersChange');
  const tbody = document.getElementById('recentOrdersTable');
  if (!el1 || !el2 || !el3 || !el4 || !el5) {
    console.warn('[Admin] Missing overview stats elements');
  }
  if (el1) el1.textContent = adminOrders.length;
  const revenue = adminOrders.reduce((s, o) => s + (o.total || 0), 0);
  if (el2) el2.textContent = formatNaira(revenue);
  if (el3) el3.textContent = adminOrders.length;
  if (el4) el4.textContent = adminUsers.length;
  if (el5) {
    const customers = adminUsers.filter(u => u.role !== 'admin').length;
    const admins    = adminUsers.length - customers;
    el5.textContent = `${customers} customer${customers === 1 ? '' : 's'}, ${admins} admin${admins === 1 ? '' : 's'}`;
  }

  if (tbody) {
    tbody.innerHTML = adminOrders.slice(0, 5).map(o => `
      <tr>
        <td class="tx-hash">${esc(o.id).substring(0, 12)}...</td>
        <td>${formatOrderDate(o.createdAt)}</td>
        <td>${(o.items || []).length} item(s)</td>
        <td>${formatNaira(o.total)}</td>
        <td><span class="status-badge status-${esc(o.status)}">${esc(o.status)}</span></td>
      </tr>`).join('');
    renderIcons();
  }
}

// ---------- Menu admin ----------
function renderMenuTable() {
  const tbody = document.getElementById('menuTable');
  if (adminMenu.length === 0) {
    tbody.innerHTML = `
      <tr><td colspan="6" style="text-align:center; padding:2rem; color:var(--text-muted);">
        No menu items yet. Click "Add Item" to create one.
      </td></tr>`;
    return;
  }
  tbody.innerHTML = adminMenu.map(i => `
    <tr>
      <td>#${i.id}</td>
      <td>
        <div style="display:flex; align-items:center; gap:0.75rem;">
          <div class="admin-thumb">
            ${i.image
              ? `<img src="${esc(i.image)}" alt="${esc(i.name)}" loading="lazy" class="food-img-sm" />`
              : '<i data-lucide="utensils"></i>'}
          </div>
          <span>${esc(i.name)}</span>
        </div>
      </td>
      <td>${esc(i.category)}</td>
      <td>${formatNaira(i.price)}</td>
      <td>
        <span class="status-badge ${i.available ? 'status-delivered' : 'status-cancelled'}">
          ${i.available ? 'Available' : 'Unavailable'}
        </span>
      </td>
      <td>
        <div class="action-icons">
          <button data-act="edit" data-id="${i.id}" title="Edit"><i data-lucide="pencil" class="icon-sm"></i></button>
          <button data-act="toggle" data-id="${i.id}" title="${i.available ? 'Disable' : 'Enable'}">
            <i data-lucide="${i.available ? 'ban' : 'check-circle-2'}" class="icon-sm"></i>
          </button>
          <button data-act="delete" data-id="${i.id}" title="Delete"><i data-lucide="trash-2" class="icon-sm"></i></button>
        </div>
      </td>
    </tr>`).join('');
  renderIcons();
  attachImageFallback(tbody);

  tbody.querySelectorAll('button[data-act]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = parseInt(btn.dataset.id, 10);
      const act = btn.dataset.act;
      try {
        if (act === 'edit') openEditModal(id);
        else if (act === 'toggle') {
          await DB.Menu.toggleAvailable(id);
          showToast('Item updated');
          await reloadMenu();
        } else if (act === 'delete') {
          if (!confirm('Delete this item permanently?')) return;
          await DB.Menu.delete(id);
          showToast('Item deleted');
          await reloadMenu();
        }
      } catch (err) {
        showToast('Failed: ' + err.message, 'error');
      }
    });
  });
}

// ---------- Item modal ----------
const itemModal = document.getElementById('itemModal');
const modalTitle = document.getElementById('modalTitle');
const inputName = document.getElementById('itemName');
const inputCat = document.getElementById('itemCategory');
const inputDesc = document.getElementById('itemDesc');
const inputPrice = document.getElementById('itemPrice');
const inputImage = document.getElementById('itemImage');
const inputEmoji = document.getElementById('itemEmoji');

function openAddModal() {
  editingId = null;
  modalTitle.textContent = 'Add Food Item';
  inputName.value = '';
  inputCat.value = '';
  inputDesc.value = '';
  inputPrice.value = '';
  inputImage.value = '';
  inputEmoji.value = '';
  itemModal.classList.add('active');
}

function openEditModal(id) {
  const item = adminMenu.find(i => i.id === id);
  if (!item) return;
  editingId = id;
  modalTitle.textContent = 'Edit Food Item';
  inputName.value = item.name;
  inputCat.value = item.category;
  inputDesc.value = item.description || '';
  inputPrice.value = item.price;
  inputImage.value = item.image || '';
  inputEmoji.value = item.emoji || '';
  itemModal.classList.add('active');
}

document.getElementById('addItemBtn').addEventListener('click', openAddModal);
document.getElementById('modalCancel').addEventListener('click', () =>
  itemModal.classList.remove('active'));

document.getElementById('modalSave').addEventListener('click', async () => {
  const name = inputName.value.trim();
  const category = inputCat.value.trim();
  const description = inputDesc.value.trim();
  const price = parseFloat(inputPrice.value);
  const image = inputImage.value.trim();
  const emoji = inputEmoji.value.trim() || '';

  if (!name || !category || !price) {
    showToast('Please fill in all required fields', 'error');
    return;
  }

  const saveBtn = document.getElementById('modalSave');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving...';
  try {
    if (editingId) {
      await DB.Menu.update(editingId, { name, category, description, price, image, emoji });
      showToast('Item updated');
    } else {
      await DB.Menu.add({ name, category, description, price, image, emoji });
      showToast('Item added');
    }
    itemModal.classList.remove('active');
    await reloadMenu();
  } catch (err) {
    showToast('Failed: ' + err.message, 'error');
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = 'Save Item';
  }
});

// ---------- Orders admin ----------
function filterOrders() {
  const q      = (document.getElementById('ordersSearch')?.value || '').toLowerCase().trim();
  const status = document.getElementById('ordersStatusFilter')?.value || '';
  return adminOrders.filter(o => {
    if (status && o.status !== status) return false;
    if (!q) return true;
    const hay = [
      o.id, o.userName, o.userEmail, o.txHash,
      o.delivery?.name, o.delivery?.phone, o.wallet,
      o.paymentMode, // "wallet_transfer" searchable
      o.onChainOrderId != null ? '#' + o.onChainOrderId : ''
    ].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

function renderOrdersTable() {
  const tbody   = document.getElementById('ordersTable');
  const visible = filterOrders();
  if (visible.length === 0) {
    tbody.innerHTML = `
      <tr><td colspan="6" style="text-align:center; padding:2rem; color:var(--text-muted);">
        ${adminOrders.length === 0 ? 'No orders yet.' : 'No orders match your filters.'}
      </td></tr>`;
    return;
  }
  tbody.innerHTML = visible.map(o => {
    const onChain  = o.onChainOrderId ? `#${esc(o.onChainOrderId)}` : '';
    const chainKey = o.chainKey || 'sepolia';
    const net      = getNetwork(chainKey);
    const canCancel = o.status === 'confirmed' || o.status === 'preparing';
    const isWalletTransfer = o.paymentMode === 'wallet_transfer';
    const isAwaitingPayment = o.status === 'awaiting_payment';
    return `
    <tr>
      <td class="tx-hash">${esc(o.id).substring(0, 10)}...${onChain ? ` <span style="color:var(--accent);">${onChain}</span>` : ''}</td>
      <td>${formatOrderDate(o.createdAt)}<div style="font-size:0.7rem;color:var(--text-muted);">${esc(net.label)}${isWalletTransfer ? ' · wallet transfer' : ''}</div></td>
      <td>${(o.items || []).length} item(s)</td>
      <td>${formatNaira(o.total)}</td>
      <td><span class="status-badge status-${esc(o.status)}">${esc(o.status)}</span></td>
      <td>
        <div class="action-icons">
          ${isAwaitingPayment && isWalletTransfer ? `
            <button data-order-id="${esc(o.id)}" data-act="wt-confirm" title="Manually confirm wallet transfer payment"
                    style="color:var(--success);">
              <i data-lucide="check-circle-2" class="icon-sm"></i>
            </button>` : ''}
          ${o.status === 'confirmed' ? `
            <button data-order-id="${esc(o.id)}" data-act="confirm-onchain" title="Accept on-chain (confirmOrder)">
              <i data-lucide="check-circle-2" class="icon-sm"></i>
            </button>` : ''}
          ${(o.status === 'confirmed' || o.status === 'preparing') ? `
            <button data-order-id="${esc(o.id)}" data-act="deliver" title="Mark delivered + release escrow">
              <i data-lucide="truck" class="icon-sm"></i>
            </button>` : ''}
          ${canCancel ? `
            <button data-order-id="${esc(o.id)}" data-act="cancel-refund" title="Cancel + refund customer on-chain"
                    style="color:var(--danger);">
              <i data-lucide="x-circle" class="icon-sm"></i>
            </button>` : ''}
          <a href="receipt.html?id=${esc(o.id)}" target="_blank" title="View receipt"
             style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border:1px solid var(--border);border-radius:6px;color:var(--text);">
            <i data-lucide="receipt" class="icon-sm"></i>
          </a>
          ${isWalletTransfer && o.wallet ? `
            <a href="${esc(explorerAddrUrl(chainKey, o.wallet))}" target="_blank" title="View wallet on ${esc(net.explorer.replace(/^https?:\/\//, ''))}"
               style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border:1px solid var(--border);border-radius:6px;color:var(--text);">
              <i data-lucide="external-link" class="icon-sm"></i>
            </a>` : ''}
          ${o.txHash ? `
            <a href="${esc(explorerTxUrl(chainKey, o.txHash))}" target="_blank" title="View tx on ${esc(net.explorer.replace(/^https?:\/\//, ''))}"
               style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border:1px solid var(--border);border-radius:6px;color:var(--text);">
              <i data-lucide="external-link" class="icon-sm"></i>
            </a>` : ''}
          <button data-order-id="${esc(o.id)}" data-act="delete-order" title="Delete order permanently"
                  style="color:var(--danger);">
            <i data-lucide="trash-2" class="icon-sm"></i>
          </button>
        </div>
      </td>
    </tr>`;
  }).join('');
  renderIcons();

  tbody.querySelectorAll('button[data-act]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const orderId = btn.dataset.orderId;
      const act     = btn.dataset.act;
      const order   = adminOrders.find(o => o.id === orderId);
      if (!order) return;

      // Wallet transfer manual confirm does not need on-chain ID
      if (act === 'wt-confirm') {
        const ok = confirm(
          `Manually confirm wallet transfer payment for order ${order.id.slice(0, 10)}…?\n\n` +
          `Make sure you have received the payment in your wallet before confirming.`
        );
        if (!ok) return;
      } else if (act === 'delete-order') {
        const ok = confirm(
          `Delete order ${order.id.slice(0, 10)}… permanently?\n\n` +
          `This will remove the order record and all associated chat messages.\n` +
          `This cannot be undone.`
        );
        if (!ok) return;
      } else if (!order.onChainOrderId) {
        showToast('Order has no on-chain ID — cannot perform action', 'error');
        return;
      }

      // Cancel-refund needs explicit confirmation since it moves real money back to the customer
      if (act === 'cancel-refund') {
        const sym = order.paymentSymbol || 'ETH';
        const amt = order.tokenAmount || order.ethAmount || '?';
        const ok = confirm(
          `Cancel order ${order.id.slice(0, 10)}…?\n\n` +
          `This will refund ${amt} ${sym} from escrow to:\n${order.wallet || '(unknown wallet)'}\n\n` +
          `This is irreversible on-chain.`
        );
        if (!ok) return;
      }

      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i>';
      renderIcons();

      try {
        if (act === 'delete-order') {
          await DB.Orders.delete(orderId);
          showToast('Order deleted');
          await reloadOrders();
          return;
        }

        if (act === 'wt-confirm') {
          await DB.Orders.updateStatus(orderId, 'confirmed');
          showToast('Wallet transfer payment confirmed manually');
          NotifyApp.notifyOrderChange(orderId, 'awaiting_payment', 'confirmed', order);
          await reloadOrders();
          return;
        }

        const orderChainKey = order.chainKey || 'sepolia';
        await Wallet.connect(orderChainKey);

        if (act === 'confirm-onchain') {
          await Web3Service.confirmOrder(order.onChainOrderId);
          await DB.Orders.updateStatus(orderId, 'preparing');
          showToast('Order confirmed on-chain');
          NotifyApp.notifyOrderChange(orderId, 'confirmed', 'preparing', order);
        } else if (act === 'deliver') {
          await Web3Service.markDelivered(order.onChainOrderId);
          await DB.Orders.updateStatus(orderId, 'delivered');
          showToast('Delivered — funds released to restaurant');
          NotifyApp.notifyOrderChange(orderId, 'preparing', 'delivered', order);
        } else if (act === 'cancel-refund') {
          await Web3Service.cancelOrder(order.onChainOrderId);
          await DB.Orders.updateStatus(orderId, 'cancelled');
          showToast('Order cancelled — customer refunded');
          NotifyApp.notifyOrderChange(orderId, order.status, 'cancelled', order);
        }
        await reloadOrders();
      } catch (err) {
        console.error(err);
        showToast(Wallet.errorMessage(err), 'error');
        btn.disabled = false;
        btn.innerHTML = original;
        renderIcons();
      }
    });
  });
}

// Wire up search + status filter (idempotent — only attaches once)
['ordersSearch', 'ordersStatusFilter'].forEach(id => {
  const el = document.getElementById(id);
  if (el && !el.dataset.bound) {
    el.dataset.bound = '1';
    el.addEventListener('input',  renderOrdersTable);
    el.addEventListener('change', renderOrdersTable);
  }
});

// ---------- Transactions ----------
function renderTxTable() {
  const tbody = document.getElementById('txTable');
  if (adminOrders.length === 0) {
    tbody.innerHTML = `
      <tr><td colspan="5" style="text-align:center; padding:2rem; color:var(--text-muted);">
        No transactions yet.
      </td></tr>`;
    return;
  }
  tbody.innerHTML = adminOrders.map(o => {
    const chainKey  = o.chainKey || 'sepolia';
    const net       = getNetwork(chainKey);
    const paySymbol = o.paymentSymbol || 'ETH';
    const payAmount = o.tokenAmount || o.ethAmount || formatEth(o.total).replace(' ETH', '');
    const isWT = o.paymentMode === 'wallet_transfer';
    const txCell = o.txHash
      ? `<a href="${explorerTxUrl(chainKey, o.txHash)}" target="_blank" style="color:var(--accent);text-decoration:underline;">${o.txHash}</a>`
      : isWT && o.wallet
        ? `<span class="tx-hash" style="color:var(--text-muted);">wallet transfer</span>`
        : '—';
    const statusLabel = isWT ? (o.status === 'awaiting_payment' ? 'Awaiting Payment' : 'Confirmed') : 'Confirmed';
    const statusClass = isWT && o.status === 'awaiting_payment' ? 'status-awaiting_payment' : 'status-delivered';
    return `
    <tr>
      <td class="tx-hash">${txCell}</td>
      <td>${o.id.substring(0, 12)}...</td>
      <td>${payAmount} ${paySymbol}</td>
      <td>${net.label}</td>
      <td><span class="status-badge ${statusClass}">${statusLabel}</span></td>
    </tr>`;
  }).join('');
  renderIcons();
}

// ---------- Users ----------
function filterUsers() {
  const q = (document.getElementById('usersSearch')?.value || '').toLowerCase().trim();
  if (!q) return adminUsers;
  return adminUsers.filter(u => {
    return [u.name, u.email, u.phone, u.wallet, u.role]
      .filter(Boolean).join(' ').toLowerCase().includes(q);
  });
}

function renderUsersTable() {
  const tbody   = document.getElementById('usersTable');
  const visible = filterUsers();
  if (visible.length === 0) {
    tbody.innerHTML = `
      <tr><td colspan="8" style="text-align:center; padding:2rem; color:var(--text-muted);">
        ${adminUsers.length === 0 ? 'No users yet.' : 'No users match your search.'}
      </td></tr>`;
    return;
  }

  const ordersByUser = {};
  adminOrders.forEach(o => {
    if (!o.userId) return;
    (ordersByUser[o.userId] = ordersByUser[o.userId] || []).push(o);
  });

  // Self-id so we can prevent admin from demoting themselves
  const selfId = adminUser?.uid;

  tbody.innerHTML = visible.map(u => {
    const orders = ordersByUser[u.id] || [];
    const spent  = orders.reduce((s, o) => s + (o.total || 0), 0);
    const joined = u.createdAt?.toDate?.()?.toISOString().split('T')[0] || '—';
    const wallet = u.wallet ? `<span class="tx-hash">${Wallet.short(u.wallet)}</span>` : '<span style="color:var(--text-muted);">—</span>';
    const isAdmin = u.role === 'admin';
    const role = isAdmin
      ? '<span class="status-badge status-delivered">Admin</span>'
      : '<span class="status-badge status-confirmed">Customer</span>';
    const isSelf = u.id === selfId;

    const roleBtn = isSelf
      ? `<button class="btn btn-secondary btn-sm" disabled title="You cannot change your own role">
           <i data-lucide="shield" class="icon-sm"></i> You
         </button>`
      : `<button data-act="toggle-role" data-user-id="${u.id}"
                 data-current-role="${u.role || 'customer'}"
                 class="btn btn-secondary btn-sm"
                 title="${isAdmin ? 'Demote to customer' : 'Promote to admin'}">
           <i data-lucide="${isAdmin ? 'user-minus' : 'user-plus'}" class="icon-sm"></i>
           ${isAdmin ? 'Demote' : 'Make admin'}
         </button>`;

    const historyBtn = orders.length > 0
      ? `<button data-act="toggle-history" data-user-id="${u.id}" class="btn btn-secondary btn-sm">
           <i data-lucide="chevron-down" class="icon-sm"></i> History
         </button>`
      : '';

    const deleteBtn = isSelf
      ? ''
      : `<button data-act="delete-user" data-user-id="${u.id}"
                 class="btn btn-secondary btn-sm" style="color:var(--danger);"
                 title="Delete user and all their data">
           <i data-lucide="trash-2" class="icon-sm"></i> Delete
         </button>`;

    return `
    <tr data-user-id="${esc(u.id)}">
      <td>${esc(u.name) || '—'}</td>
      <td>
        <div>${esc(u.email) || '—'}</div>
        <div style="font-size:0.75rem; color:var(--text-muted);">${esc(u.phone) || ''}</div>
      </td>
      <td>${wallet}</td>
      <td>${role}</td>
      <td>${esc(joined)}</td>
      <td>${orders.length}</td>
      <td>${formatNaira(spent)}</td>
      <td>
        <div style="display:flex; gap:0.4rem; flex-wrap:wrap;">
          ${roleBtn}
          ${historyBtn}
          ${deleteBtn}
        </div>
      </td>
    </tr>
    <tr data-user-history="${esc(u.id)}" style="display:none;">
      <td colspan="8" style="background:var(--surface-2); padding:1rem;">
        ${orders.length === 0 ? '<em>No orders</em>' : renderUserOrderHistory(orders)}
      </td>
    </tr>`;
  }).join('');
  renderIcons();

  tbody.querySelectorAll('button[data-act="toggle-history"]').forEach(btn => {
    btn.addEventListener('click', () => {
      const uid = btn.dataset.userId;
      const row = tbody.querySelector(`tr[data-user-history="${uid}"]`);
      if (!row) return;
      row.style.display = row.style.display === 'none' ? 'table-row' : 'none';
    });
  });

  tbody.querySelectorAll('button[data-act="toggle-role"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const uid     = btn.dataset.userId;
      const current = btn.dataset.currentRole;
      const next    = current === 'admin' ? 'customer' : 'admin';
      const target  = adminUsers.find(u => u.id === uid);
      const label   = target?.name || target?.email || uid;
      if (!confirm(`Change ${label}'s role from "${current}" to "${next}"?`)) return;

      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i>';
      renderIcons();

      try {
        await DB.Users.updateRole(uid, next);
        showToast(`${label} is now a ${next}`);
        await reloadUsers();
      } catch (err) {
        console.error(err);
        showToast('Failed: ' + (err.message || err), 'error');
        btn.disabled = false;
        btn.innerHTML = original;
        renderIcons();
      }
    });
  });

  tbody.querySelectorAll('button[data-act="delete-user"]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const uid    = btn.dataset.userId;
      const target = adminUsers.find(u => u.id === uid);
      const label  = target?.name || target?.email || uid;
      const orders = (ordersByUser[uid] || []).length;
      if (!confirm(
        `Delete user "${label}" permanently?\n\n` +
        `This will remove their profile and all saved addresses.\n` +
        (orders > 0 ? `[!] They have ${orders} order(s) — those will remain in the database.` : '') + `\n\n` +
        `This cannot be undone.`
      )) return;

      const original = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i>';
      renderIcons();

      try {
        await DB.Users.delete(uid);
        showToast(`User "${label}" deleted`);
        await reloadUsers();
      } catch (err) {
        console.error(err);
        showToast('Failed: ' + (err.message || err), 'error');
        btn.disabled = false;
        btn.innerHTML = original;
        renderIcons();
      }
    });
  });
}

const usersSearchEl = document.getElementById('usersSearch');
if (usersSearchEl && !usersSearchEl.dataset.bound) {
  usersSearchEl.dataset.bound = '1';
  usersSearchEl.addEventListener('input', renderUsersTable);
}

function renderUserOrderHistory(orders) {
  return `
    <table class="data-table" style="margin:0;">
      <thead>
        <tr><th>Date</th><th>Order ID</th><th>Items</th><th>Total</th><th>Chain</th><th>Tx</th><th>Status</th></tr>
      </thead>
      <tbody>
        ${orders.map(o => {
          const chainKey = o.chainKey || 'sepolia';
          const net      = getNetwork(chainKey);
          const tx       = o.txHash
            ? `<a href="${explorerTxUrl(chainKey, o.txHash)}" target="_blank" class="tx-hash" style="color:var(--accent);text-decoration:underline;">${o.txHash.slice(0,10)}…</a>`
            : '—';
          return `
          <tr>
            <td>${formatOrderDate(o.createdAt)}</td>
            <td class="tx-hash">${o.id.substring(0,10)}…</td>
            <td>${(o.items || []).length}</td>
            <td>${formatNaira(o.total)}</td>
            <td>${net.label}</td>
            <td>${tx}</td>
            <td><span class="status-badge status-${o.status}">${o.status}</span></td>
          </tr>`;
        }).join('')}
      </tbody>
    </table>`;
}

// ---------- Treasury ----------
async function onTreasuryConnect(networkKey) {
  const stateEl = document.getElementById('treasuryConnState');
  stateEl.textContent = `Switching to ${getNetwork(networkKey).label}...`;
  try {
    await Wallet.connect(networkKey);
    treasuryNetworkKey = networkKey;
    await refreshTreasuryBalances();
  } catch (err) {
    stateEl.innerHTML = `<span style="color:var(--danger);">${Wallet.errorMessage(err)}</span>`;
  }
}

async function refreshTreasuryBalances() {
  const net      = getNetwork(treasuryNetworkKey);
  const stateEl  = document.getElementById('treasuryConnState');
  const wrap     = document.getElementById('treasuryBalancesWrap');
  const sendWrap = document.getElementById('treasurySendWrap');
  const tbody    = document.getElementById('treasuryBalances');

  stateEl.textContent = `Connected on ${net.label} — fetching balances...`;
  wrap.style.display = 'block';

  const addr = await Web3Service.signer.getAddress();
  treasuryBalances = {};

  // Native balance (always)
  const nativeBal = await Web3Service.getNativeBalance();
  treasuryBalances.native = nativeBal;

  // Token balance (BSC USDT only)
  if (net.paymentMode === 'erc20') {
    treasuryBalances.token = await Web3Service.getTokenBalance();
  }

  // Escrow balance (read-only, may be undeployed)
  let escrow = null;
  try {
    escrow = await Web3Service.getEscrowBalance(treasuryNetworkKey);
  } catch (e) { /* contract not deployed or call failed */ }

  const rows = [];
  rows.push(`
    <tr>
      <td>Wallet — ${net.chainParams.nativeCurrency.symbol}</td>
      <td><strong>${nativeBal} ${net.chainParams.nativeCurrency.symbol}</strong></td>
      <td><a href="${explorerAddrUrl(treasuryNetworkKey, addr)}" target="_blank" class="tx-hash" style="color:var(--accent);text-decoration:underline;">${Wallet.short(addr)}</a></td>
    </tr>`);
  if (net.paymentMode === 'erc20') {
    rows.push(`
      <tr>
        <td>Wallet — ${net.paymentSymbol}</td>
        <td><strong>${treasuryBalances.token} ${net.paymentSymbol}</strong></td>
        <td><a href="${explorerAddrUrl(treasuryNetworkKey, net.tokenAddress)}" target="_blank" class="tx-hash" style="color:var(--accent);text-decoration:underline;">${Wallet.short(net.tokenAddress)}</a></td>
      </tr>`);
  }
  rows.push(`
    <tr style="opacity:0.85;">
      <td>Escrow (locked, pending delivery)</td>
      <td>${escrow !== null ? `${escrow} ${net.paymentSymbol}` : '<em>contract not deployed</em>'}</td>
      <td>${isContractDeployed(treasuryNetworkKey)
        ? `<a href="${explorerAddrUrl(treasuryNetworkKey, net.contractAddress)}" target="_blank" class="tx-hash" style="color:var(--accent);text-decoration:underline;">${Wallet.short(net.contractAddress)}</a>`
        : '—'}</td>
    </tr>`);
  tbody.innerHTML = rows.join('');

  // Asset dropdown reflects what's available on this chain
  const assetSel = document.getElementById('treasuryAsset');
  const opts = [
    `<option value="native">${net.chainParams.nativeCurrency.symbol}  (wallet balance: ${nativeBal})</option>`
  ];
  if (net.paymentMode === 'erc20') {
    opts.push(`<option value="token" selected>${net.paymentSymbol}  (wallet balance: ${treasuryBalances.token})</option>`);
  }
  assetSel.innerHTML = opts.join('');
  // Default selection: token if available (revenue), else native
  if (net.paymentMode === 'erc20') assetSel.value = 'token';

  sendWrap.style.display = 'block';
  stateEl.innerHTML = `Connected on <strong>${net.label}</strong> as <span class="tx-hash">${Wallet.short(addr)}</span>`;
  renderIcons();
}

document.querySelectorAll('button[data-treasury-net]').forEach(btn => {
  btn.addEventListener('click', () => onTreasuryConnect(btn.dataset.treasuryNet));
});

document.getElementById('treasuryMaxBtn').addEventListener('click', () => {
  const asset = document.getElementById('treasuryAsset').value;
  const v = (asset === 'token') ? treasuryBalances.token : treasuryBalances.native;
  if (v != null) document.getElementById('treasuryAmount').value = v;
});

document.getElementById('treasurySendBtn').addEventListener('click', async () => {
  const sendBtn = document.getElementById('treasurySendBtn');
  const result  = document.getElementById('treasurySendResult');
  const asset   = document.getElementById('treasuryAsset').value;
  const to      = document.getElementById('treasuryTo').value.trim();
  const amount  = document.getElementById('treasuryAmount').value.trim();

  result.textContent = '';
  if (!treasuryNetworkKey) { result.innerHTML = '<span style="color:var(--danger);">Connect on a chain first.</span>'; return; }
  if (!ethers.isAddress(to)) { result.innerHTML = '<span style="color:var(--danger);">Invalid recipient address.</span>'; return; }
  if (!amount || Number(amount) <= 0) { result.innerHTML = '<span style="color:var(--danger);">Enter an amount > 0.</span>'; return; }

  // Confirmation — sending real money
  const symbol = (asset === 'token')
    ? getNetwork(treasuryNetworkKey).paymentSymbol
    : getNetwork(treasuryNetworkKey).chainParams.nativeCurrency.symbol;
  const ok = confirm(`Send ${amount} ${symbol} on ${getNetwork(treasuryNetworkKey).label} to:\n\n${to}\n\nThis is irreversible. Continue?`);
  if (!ok) return;

  const original = sendBtn.innerHTML;
  sendBtn.disabled = true;
  sendBtn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Confirm in MetaMask...';
  renderIcons();

  try {
    let receipt;
    if (asset === 'token') {
      receipt = await Web3Service.sendToken(to, amount);
    } else {
      receipt = await Web3Service.sendNative(to, amount);
    }
    const link = explorerTxUrl(treasuryNetworkKey, receipt.hash);
    result.innerHTML = `Sent — <a href="${link}" target="_blank" style="color:var(--accent); text-decoration:underline;">view tx</a>`;
    showToast('Transfer confirmed');
    document.getElementById('treasuryTo').value = '';
    document.getElementById('treasuryAmount').value = '';
    await refreshTreasuryBalances();
  } catch (err) {
    console.error(err);
    result.innerHTML = `<span style="color:var(--danger);">${Wallet.errorMessage(err)}</span>`;
  } finally {
    sendBtn.disabled = false;
    sendBtn.innerHTML = original;
    renderIcons();
  }
});

// ---------- Reports: sales over time + top-selling items ----------
let _salesChart = null;

function aggregateSalesByDay(days = 30) {
  // Init the last N days as zero so empty days still appear in the chart
  const buckets = {};
  const today   = new Date();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    buckets[d.toISOString().slice(0, 10)] = 0;
  }
  adminOrders.forEach(o => {
    const d = o.createdAt?.toDate?.() || (o.createdAt ? new Date(o.createdAt) : null);
    if (!d) return;
    const k = d.toISOString().slice(0, 10);
    if (k in buckets) buckets[k] += o.total || 0;
  });
  return buckets;
}

function aggregateTopItems() {
  const map = {};
  adminOrders.forEach(o => {
    if (o.status === 'cancelled') return;   // don't count refunded orders
    (o.items || []).forEach(i => {
      const key = i.id != null ? `id:${i.id}` : `name:${i.name || 'unknown'}`;
      const qty = i.qty || 1;
      if (!map[key]) map[key] = { name: i.name || 'Unknown item', qty: 0, revenue: 0 };
      map[key].qty     += qty;
      map[key].revenue += (i.price || 0) * qty;
    });
  });
  return Object.values(map).sort((a, b) => b.qty - a.qty);
}

function renderSalesChart() {
  const canvas = document.getElementById('salesChart');
  if (!canvas || typeof Chart === 'undefined') return;
  const data   = aggregateSalesByDay(30);
  const labels = Object.keys(data).map(k => k.slice(5));   // MM-DD
  const values = Object.values(data);

  if (_salesChart) _salesChart.destroy();
  _salesChart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Revenue (NGN)',
        data: values,
        backgroundColor: 'rgba(124, 58, 237, 0.55)',
        borderColor:     'rgba(124, 58, 237, 1)',
        borderWidth: 1,
        borderRadius: 4,
        hoverBackgroundColor: 'rgba(34, 211, 238, 0.7)'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: c => '₦' + c.parsed.y.toLocaleString() }
        }
      },
      scales: {
        x: { ticks: { color: '#9ca3af' }, grid: { color: 'rgba(255,255,255,0.05)' } },
        y: {
          ticks: {
            color: '#9ca3af',
            callback: v => v >= 1000 ? '₦' + (v / 1000).toFixed(0) + 'k' : '₦' + v
          },
          grid: { color: 'rgba(255,255,255,0.05)' }
        }
      }
    }
  });
}

function renderTopItemsTable() {
  const tbody = document.getElementById('topItemsTable');
  if (!tbody) return;
  const items     = aggregateTopItems();
  const totalQty  = items.reduce((s, i) => s + i.qty, 0);
  if (items.length === 0) {
    tbody.innerHTML = `
      <tr><td colspan="5" style="text-align:center; padding:2rem; color:var(--text-muted);">
        No data yet — items will show here once orders come in.
      </td></tr>`;
    return;
  }
  tbody.innerHTML = items.slice(0, 20).map((it, i) => {
    const share = totalQty ? ((it.qty / totalQty) * 100).toFixed(1) : '0';
    return `
      <tr>
        <td style="color:var(--text-muted);">${i + 1}</td>
        <td><strong>${it.name}</strong></td>
        <td>${it.qty}</td>
        <td>${formatNaira(it.revenue)}</td>
        <td>
          <div style="display:flex; align-items:center; gap:0.5rem;">
            <div style="flex:1; background:var(--card); height:6px; border-radius:3px; overflow:hidden;">
              <div style="background:linear-gradient(90deg, var(--primary), var(--accent)); width:${share}%; height:100%;"></div>
            </div>
            <span style="font-size:0.8rem; color:var(--text-muted); min-width:40px; text-align:right;">${share}%</span>
          </div>
        </td>
      </tr>`;
  }).join('');
}

function renderReports() {
  renderSalesChart();
  renderTopItemsTable();
}

// ---------- Settings ----------
function renderSettingsForm() {
  const fee   = DB.Config.get('DELIVERY_FEE', 500);
  const usd   = DB.Config.get('NGN_PER_USD', 1500);
  const name  = DB.Config.get('RESTAURANT_NAME', 'BlockBite');
  const wa    = DB.Config.get('RESTAURANT_WHATSAPP', '');
  const refer = DB.Config.get('REFERRAL_DISCOUNT', 500);
  const map   = {
    settingDeliveryFee:       fee,
    settingNgnUsd:            usd,
    settingRestaurantName:    name,
    settingWhatsapp:          wa,
    settingReferralDiscount:  refer
  };
  Object.entries(map).forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  });
}

const settingsSaveBtn = document.getElementById('settingsSaveBtn');
if (settingsSaveBtn) {
  settingsSaveBtn.addEventListener('click', async () => {
    const fee     = parseInt(document.getElementById('settingDeliveryFee').value, 10);
    const usd     = parseInt(document.getElementById('settingNgnUsd').value, 10);
    const name    = document.getElementById('settingRestaurantName').value.trim();
    const wa      = document.getElementById('settingWhatsapp').value.trim();
    const refer   = parseInt(document.getElementById('settingReferralDiscount').value, 10);
    const result  = document.getElementById('settingsSaveResult');
    if (!Number.isFinite(fee) || fee < 0) {
      result.innerHTML = '<span style="color:var(--danger);">Delivery fee must be a non-negative number.</span>';
      return;
    }
    if (!Number.isFinite(usd) || usd <= 0) {
      result.innerHTML = '<span style="color:var(--danger);">NGN per USD must be a positive number.</span>';
      return;
    }
    if (!Number.isFinite(refer) || refer < 0) {
      result.innerHTML = '<span style="color:var(--danger);">Referral discount must be a non-negative number.</span>';
      return;
    }
    const original = settingsSaveBtn.innerHTML;
    settingsSaveBtn.disabled = true;
    settingsSaveBtn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Saving...';
    renderIcons();
    try {
      await DB.Config.set({
        DELIVERY_FEE:        fee,
        NGN_PER_USD:         usd,
        RESTAURANT_NAME:     name || 'BlockBite',
        RESTAURANT_WHATSAPP: wa,
        REFERRAL_DISCOUNT:   refer
      });
      result.innerHTML = `<span style="color:var(--success);">Saved — applies on next page load for customers.</span>`;
      showToast('Settings saved');
    } catch (err) {
      console.error(err);
      result.innerHTML = `<span style="color:var(--danger);">${err.message || err}</span>`;
    } finally {
      settingsSaveBtn.disabled = false;
      settingsSaveBtn.innerHTML = original;
      renderIcons();
    }
  });
}

// ---------- Logout ----------
const logoutLink = document.getElementById('logoutLink');
if (logoutLink) {
  logoutLink.addEventListener('click', (e) => {
    e.preventDefault();
    if (confirm('Log out of admin?')) Auth.logout();
  });
}

// ---------- Loaders ----------
async function reloadMenu() {
  console.log('[Admin] Loading menu...');
  adminMenu = await DB.Menu.getAll({ force: true });
  console.log('[Admin] Menu loaded:', adminMenu.length, 'items');
  renderMenuTable();
}

async function reloadOrders() {
  console.log('[Admin] Loading orders...');
  adminOrders = await DB.Orders.getAll();
  console.log('[Admin] Orders loaded:', adminOrders.length, 'orders');
  // Re-prime fraud notified set to stay in sync after admin actions
  const thresh = (typeof FraudDetection !== 'undefined') ? FraudDetection.anomalyThreshold : 0.62;
  _fraudNotified.clear();
  for (const o of adminOrders) {
    if (o.fraudFlagged || (o.fraudScore != null && o.fraudScore >= thresh)) {
      _fraudNotified.add(`${o.id}:${o.fraudStatus || 'flagged'}`);
    }
  }
  renderOverview();
  renderOrdersTable();
  renderTxTable();
  renderUsersTable();
  renderReports();
  renderFraudTable();
  renderFraudAnalytics();
}

async function reloadUsers() {
  console.log('[Admin] Loading users...');
  adminUsers = await DB.Users.getAll();
  console.log('[Admin] Users loaded:', adminUsers.length, 'users');
  renderOverview();
  renderUsersTable();
}

async function init() {
  console.log('[Admin] init() starting...');
  document.getElementById('section-overview')?.insertAdjacentHTML('beforebegin', 
    '<div id="adminLoader" style="text-align:center;padding:2rem;color:var(--text-muted);">Loading data from Firebase...</div>');

  try {
    await DB.Config.load();
    renderSettingsForm();
    console.log('[Admin] Config loaded');
  } catch (err) {
    console.warn('[Admin] Config load failed, continuing:', err);
  }
  
  try { await reloadMenu(); } catch (err) { console.error('[Admin] Menu load failed:', err); }
  try { await reloadOrders(); } catch (err) { console.error('[Admin] Orders load failed:', err); }
  try { await reloadUsers(); } catch (err) { console.error('[Admin] Users load failed:', err); }
  
  try { await initFraudSimulator(); } catch (err) { console.error('[Admin] Fraud simulator failed:', err); }
  try { renderFraudTable(); } catch (err) { console.error('[Admin] Fraud table failed:', err); }
  try { renderFraudAnalytics(); } catch (err) { console.error('[Admin] Fraud analytics failed:', err); }
  try { initFraudWatcher(); } catch (err) { console.error('[Admin] Fraud watcher failed:', err); }
  try { renderAnnouncements(); } catch (err) { console.error('[Admin] Announcements load failed:', err); }
  
  const loader = document.getElementById('adminLoader');
  if (loader) loader.remove();
  
  // Show diagnostic if no data is found
  const menuCount = adminMenu.length;
  const orderCount = adminOrders.length;
  const userCount = adminUsers.length;
  
  if (menuCount === 0 && orderCount === 0 && userCount === 0) {
    const diag = document.getElementById('adminDiagnostic');
    const content = document.getElementById('diagContent');
    if (diag && content) {
      diag.style.display = 'block';
      content.innerHTML = `
        <p><i data-lucide="flame" class="icon-sm" style="color:var(--warning);"></i> Firebase Ready: <strong>${FIREBASE_READY ? 'YES' : 'NO'}</strong></p>
        <p><i data-lucide="user" class="icon-sm"></i> Auth User: <strong>${adminUser?.email || 'None'}</strong> (Role: ${adminUser?.role || 'None'})</p>
        <p><i data-lucide="package" class="icon-sm"></i> Firestore 'menu_items': <strong>${menuCount} items</strong></p>
        <p><i data-lucide="scroll-text" class="icon-sm"></i> Firestore 'orders': <strong>${orderCount} orders</strong></p>
        <p><i data-lucide="users" class="icon-sm"></i> Firestore 'users': <strong>${userCount} users</strong></p>
        <p style="margin-top:0.5rem; color:var(--text-muted);">
          ${FIREBASE_READY ? 'Firebase is connected. If counts are 0, check Firestore Rules or make sure you have placed test orders via the app.' : 'Firebase is NOT initializing. Check console for initialization errors.'}
        </p>
      `;
      renderIcons();
    }
  }
  
  console.log('[Admin] Init complete. Menu:', menuCount, 'Orders:', orderCount, 'Users:', userCount);
}

// ---------- Fraud Test Simulator ----------
async function initFraudSimulator() {
  const els = {
    total: document.getElementById('ftTotal'),
    items: document.getElementById('ftItems'),
    maxQty: document.getElementById('ftMaxQty'),
    newUser: document.getElementById('ftNewUser'),
    referral: document.getElementById('ftReferral'),
    realisticPhone: document.getElementById('ftRealisticPhone'),
    notesProvided: document.getElementById('ftNotesProvided'),
    addrDetailed: document.getElementById('ftAddrDetailed'),
    score: document.getElementById('fraudTestScore'),
    bar: document.getElementById('fraudTestBar'),
    label: document.getElementById('fraudTestLabel')
  };
  if (!els.total) return;

  const srcEl = document.getElementById('fraudTrainingSource');
  if (srcEl) srcEl.textContent = FraudDetection.trainingSource || 'synthetic';
  const threshEl = document.getElementById('fraudThresholdDisplay');
  if (threshEl) threshEl.textContent = FraudDetection.anomalyThreshold.toFixed(2);

  document.getElementById('fraudRetrainBtn')?.addEventListener('click', async () => {
    const btn = document.getElementById('fraudRetrainBtn');
    btn.disabled = true;
    btn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Retraining...';
    renderIcons();
    FraudDetection.trained = false;
    await FraudDetection.train();
    if (srcEl) srcEl.textContent = FraudDetection.trainingSource || 'synthetic';
    if (threshEl) threshEl.textContent = FraudDetection.anomalyThreshold.toFixed(2);
    btn.disabled = false;
    btn.innerHTML = '<i data-lucide="refresh-cw" class="icon-sm"></i> Retrain from Firestore';
    renderIcons();
    update();
    showToast('Model retrained on ' + FraudDetection.trainingSource);
  });

  const update = async () => {
    if (typeof FraudDetection === 'undefined') return;
    const result = await FraudDetection.check({
      total: Number(els.total.value),
      items: Array.from({ length: Number(els.items.value) }, (_, i) => ({
        id: i, qty: Math.floor(Math.random() * Number(els.maxQty.value)) + 1
      })),
      isNewUser: els.newUser.checked,
      hasReferral: els.referral.checked,
      delivery: {
        name: 'John Smith',
        phone: els.realisticPhone?.checked ? '08031234567' : '1111111111',
        notes: els.notesProvided?.checked ? 'Gate code: 1234' : '',
        address: els.addrDetailed?.checked ? '23 Example Street, City, State 100001' : 'Abuja'
      },
      walletConnected: true
    });
    const pct = (result.score * 100).toFixed(1);
    els.score.textContent = result.score.toFixed(3);
    els.bar.style.width = Math.min(pct, 100) + '%';
    if (result.flagged) {
      els.bar.style.background = result.score >= 0.75
        ? 'var(--danger)' : 'var(--warning)';
      els.label.textContent = `FLAGGED (${pct}% anomalous)`;
      els.label.style.color = result.score >= 0.75 ? 'var(--danger)' : 'var(--warning)';
    } else {
      els.bar.style.background = 'var(--success)';
      els.label.textContent = 'Looks normal';
      els.label.style.color = 'var(--success)';
    }
    const dt = document.getElementById('ftTotalVal');
    const di = document.getElementById('ftItemsVal');
    const dq = document.getElementById('ftMaxQtyVal');
    if (dt) dt.textContent = '\u20A6' + Number(els.total.value).toLocaleString();
    if (di) di.textContent = els.items.value;
    if (dq) dq.textContent = els.maxQty.value;
  };

  [els.total, els.items, els.maxQty, els.newUser, els.referral, els.realisticPhone]
    .forEach(el => el.addEventListener('input', update));
  els.newUser.addEventListener('change', update);
  els.referral.addEventListener('change', update);
  if (els.realisticPhone) els.realisticPhone.addEventListener('change', update);
  if (els.notesProvided) els.notesProvided.addEventListener('change', update);
  if (els.addrDetailed) els.addrDetailed.addEventListener('change', update);

  document.getElementById('ftPresetNormal')?.addEventListener('click', async () => {
    els.total.value = '5000'; els.items.value = '2'; els.maxQty.value = '2';
    els.newUser.checked = false; els.referral.checked = false;
    if (els.realisticPhone) els.realisticPhone.checked = true;
    if (els.notesProvided) els.notesProvided.checked = true;
    if (els.addrDetailed) els.addrDetailed.checked = true;
    await update();
  });
  document.getElementById('ftPresetSuspicious')?.addEventListener('click', async () => {
    els.total.value = '60000'; els.items.value = '8'; els.maxQty.value = '10';
    els.newUser.checked = true; els.referral.checked = false;
    if (els.realisticPhone) els.realisticPhone.checked = false;
    if (els.notesProvided) els.notesProvided.checked = false;
    if (els.addrDetailed) els.addrDetailed.checked = false;
    await update();
  });
  document.getElementById('ftPresetExtreme')?.addEventListener('click', async () => {
    els.total.value = '200000'; els.items.value = '18'; els.maxQty.value = '20';
    els.newUser.checked = true; els.referral.checked = true;
    if (els.realisticPhone) els.realisticPhone.checked = false;
    if (els.notesProvided) els.notesProvided.checked = false;
    if (els.addrDetailed) els.addrDetailed.checked = false;
    await update();
  });

  update();
}

// ---------- Fraud Analytics Dashboard ----------
function renderFraudAnalytics() {
  const orders = adminOrders || [];
  const threshold = (typeof FraudDetection !== 'undefined') ? FraudDetection.anomalyThreshold : 0.57;

  // Summary cards
  const flagged = orders.filter(o => o.fraudFlagged || o.fraudHardFlagged || (o.fraudScore != null && o.fraudScore >= threshold));
  const clean = orders.filter(o => !(o.fraudFlagged || o.fraudHardFlagged || (o.fraudScore != null && o.fraudScore >= threshold)));
  const scores = orders.map(o => o.fraudScore || 0);
  const avgScore = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length) : 0;

  const setText = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  setText('faTotal', orders.length);
  setText('faFlagged', flagged.length);
  setText('faClean', clean.length);
  setText('faAvgScore', avgScore.toFixed(3));

  // ── Trend chart (14 days) ──
  const canvas = document.getElementById('faTrendChart');
  if (canvas) {
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    const pad = { top: 10, bottom: 20, left: 5, right: 5 };
    const chartW = W - pad.left - pad.right;
    const chartH = H - pad.top - pad.bottom;

    // Build day buckets (last 14 days)
    const now = Date.now();
    const dayMs = 86400000;
    const days = [];
    for (let i = 13; i >= 0; i--) {
      const dayStart = new Date(now - i * dayMs);
      dayStart.setHours(0, 0, 0, 0);
      const dayEnd = new Date(dayStart.getTime() + dayMs);
      const count = flagged.filter(o => {
        const ts = o.createdAt?.seconds ? o.createdAt.seconds * 1000 : 0;
        return ts >= dayStart.getTime() && ts < dayEnd.getTime();
      }).length;
      days.push({ label: dayStart.toLocaleDateString('en', { month: 'short', day: 'numeric' }), count });
    }

    const maxCount = Math.max(1, ...days.map(d => d.count));
    const barW = Math.max(4, Math.floor(chartW / days.length) - 2);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--card').trim() || '#1a1a2e';
    ctx.fillRect(0, 0, W, H);

    // Grid lines
    const rootStyle = getComputedStyle(document.documentElement);
    const mutedColor = rootStyle.getPropertyValue('--text-muted').trim() || '#a0a0b8';
    const borderColor = rootStyle.getPropertyValue('--border').trim() || 'rgba(255,255,255,0.08)';
    ctx.strokeStyle = borderColor;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = pad.top + (chartH / 4) * i;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(W - pad.right, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // Bars
    const barColor = rootStyle.getPropertyValue('--danger').trim() || '#ff4757';
    days.forEach((d, i) => {
      const x = pad.left + (chartW / days.length) * i + (chartW / days.length - barW) / 2;
      const barH = chartH * (d.count / maxCount);
      const y = pad.top + chartH - barH;

      ctx.fillStyle = barColor + '44';
      ctx.fillRect(x, y, barW, barH);
      ctx.fillStyle = barColor;
      ctx.fillRect(x, y, barW, Math.max(2, barH));

      // Label
      if (i % 2 === 0 || days.length <= 10) {
        ctx.fillStyle = mutedColor;
        ctx.font = '8px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(d.label, x + barW / 2, H - 4);
      }
    });

    // Trend line
    ctx.strokeStyle = barColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    days.forEach((d, i) => {
      const x = pad.left + (chartW / days.length) * i + (chartW / days.length) / 2;
      const y = pad.top + chartH - chartH * (d.count / maxCount);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  // ── Score distribution chart ──
  const distCanvas = document.getElementById('faDistChart');
  if (distCanvas) {
    const ctx = distCanvas.getContext('2d');
    const W = distCanvas.width, H = distCanvas.height;
    const pad = { top: 10, bottom: 20, left: 5, right: 5 };
    const chartW = W - pad.left - pad.right;
    const chartH = H - pad.top - pad.bottom;

    const buckets = [
      { label: '0-25%', min: 0, max: 0.25, color: 'var(--success)' },
      { label: '25-50%', min: 0.25, max: 0.50, color: '#2ed573' },
      { label: '50-75%', min: 0.50, max: 0.75, color: '#ffa502' },
      { label: '75-100%', min: 0.75, max: 1.01, color: 'var(--danger)' }
    ];
    const dist = buckets.map(b => ({ ...b, count: scores.filter(s => s >= b.min && s < b.max).length }));
    const maxDist = Math.max(1, ...dist.map(d => d.count));
    const barW = Math.min(50, Math.floor((chartW - (dist.length - 1) * 8) / dist.length));

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--card').trim() || '#1a1a2e';
    ctx.fillRect(0, 0, W, H);

    const distStyle = getComputedStyle(document.documentElement);
    const distText = distStyle.getPropertyValue('--text').trim() || '#ffffff';
    const distMuted = distStyle.getPropertyValue('--text-muted').trim() || '#a0a0b8';
    const resolveColor = (c) => {
      const m = c.match(/^var\((--[^)]+)\)$/);
      return m ? (distStyle.getPropertyValue(m[1]).trim() || '#2ed573') : c;
    };

    dist.forEach((d, i) => {
      const gap = (chartW - dist.length * barW) / (dist.length + 1);
      const x = pad.left + gap + i * (barW + gap);
      const barH = chartH * (d.count / maxDist);
      const y = pad.top + chartH - barH;

      const color = resolveColor(d.color);
      ctx.fillStyle = 'rgba(128,128,160,0.12)';
      ctx.fillRect(x, pad.top, barW, chartH);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, barW, Math.max(2, barH));

      ctx.fillStyle = distText;
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(d.count, x + barW / 2, Math.max(pad.top + 10, y - 4));

      ctx.fillStyle = distMuted;
      ctx.font = '8px sans-serif';
      ctx.fillText(d.label, x + barW / 2, H - 4);
    });
  }

  // ── Top Fraud Patterns ──
  const patternsEl = document.getElementById('faPatterns');
  if (patternsEl) {
    const reasonsMap = {};
    flagged.forEach(o => {
      (o.fraudReasons || []).forEach(r => {
        const key = r.replace(/\(\d+[^)]*\)/, '(N)').replace(/\d+/g, 'N');
        reasonsMap[key] = (reasonsMap[key] || 0) + 1;
      });
      if (o.fraudHardFlagged) {
        reasonsMap['Hard Rule Match'] = (reasonsMap['Hard Rule Match'] || 0) + 1;
      }
    });
    const entries = Object.entries(reasonsMap).sort((a, b) => b[1] - a[1]).slice(0, 6);
    const maxEntry = entries.length ? Math.max(...entries.map(e => e[1])) : 1;

    if (entries.length === 0) {
      patternsEl.innerHTML = '<em style="color:var(--text-muted);">No flagged data yet</em>';
    } else {
      patternsEl.innerHTML = entries.map(([reason, count]) => `
        <div class="fraud-pattern-bar">
          <span class="fraud-pattern-bar-label">${esc(reason).slice(0, 28)}</span>
          <div class="fraud-pattern-bar-track">
            <div class="fraud-pattern-bar-fill" style="width:${(count / maxEntry) * 100}%;background:var(--danger);"></div>
          </div>
          <span class="fraud-pattern-bar-count">${count}</span>
        </div>
      `).join('');
    }
  }

  // ── Status Breakdown ──
  const statusEl = document.getElementById('faStatusBreakdown');
  if (statusEl) {
    const statusCounts = {};
    flagged.forEach(o => {
      const s = o.fraudStatus || (o.fraudFlagged ? 'flagged' : 'clean');
      statusCounts[s] = (statusCounts[s] || 0) + 1;
    });
    if (clean.length) statusCounts['clean'] = (statusCounts['clean'] || 0) + clean.length;

    const statusLabels = { clean: 'Clean', flagged: 'Unreviewed', verified_override: 'Verified', blocked: 'Blocked', cancelled: 'Cancelled' };
    const statusColors = { clean: 'var(--success)', flagged: 'var(--warning)', verified_override: '#2ed573', blocked: 'var(--danger)', cancelled: 'var(--text-muted)' };
    const entries = Object.entries(statusCounts);
    const maxStatus = entries.length ? Math.max(...entries.map(e => e[1])) : 1;

    if (entries.length === 0) {
      statusEl.innerHTML = '<em style="color:var(--text-muted);">No data yet</em>';
    } else {
      statusEl.innerHTML = entries.map(([key, count]) => `
        <div class="fraud-pattern-bar">
          <span class="fraud-pattern-bar-label">${statusLabels[key] || key}</span>
          <div class="fraud-pattern-bar-track">
            <div class="fraud-pattern-bar-fill" style="width:${(count / maxStatus) * 100}%;background:${statusColors[key] || 'var(--warning)'};"></div>
          </div>
          <span class="fraud-pattern-bar-count">${count}</span>
        </div>
      `).join('');
    }
  }
}

// ---------- Fraud Detection ----------
function renderFraudTable() {
  const tbody = document.getElementById('fraudTable');
  const empty = document.getElementById('fraudEmpty');
  const stats = document.getElementById('fraudStats');
  if (!tbody) return;

  const threshold = (typeof FraudDetection !== 'undefined') ? FraudDetection.anomalyThreshold : 0.62;

  // Show ALL orders, sorted by score descending (highest anomaly first)
  const sorted = [...adminOrders].sort((a, b) => (b.fraudScore || 0) - (a.fraudScore || 0));
  const total = sorted.length;
  const flaggedCount = sorted.filter(o => o.fraudFlagged || o.fraudHardFlagged || (o.fraudScore != null && o.fraudScore >= threshold)).length;

  if (stats) {
    stats.textContent = `${flaggedCount} flagged (≥${threshold}) · ${total - flaggedCount} clean · ${total} total`;
  }

  if (sorted.length === 0) {
    tbody.innerHTML = '';
    if (empty) empty.style.display = 'block';
    return;
  }
  if (empty) empty.style.display = 'none';

  const statusColors = {
    clean: 'var(--success)',
    verified_override: 'var(--warning)',
    blocked: 'var(--danger)',
    cancelled: 'var(--text-muted)'
  };

  tbody.innerHTML = sorted.map(o => {
    const chainKey = o.chainKey || 'sepolia';
    const net = getNetwork(chainKey);
    const rawScore = o.fraudScore || 0;
    const score = rawScore.toFixed(3);
    const pct = (rawScore * 100).toFixed(0);
    const isFlagged = o.fraudFlagged || o.fraudHardFlagged || rawScore >= threshold;
    const isCritical = rawScore >= 0.80;
    const fStatus = o.fraudStatus || (o.fraudFlagged ? 'flagged' : 'clean');

    // Determine colors based on flagged status
    const barColor = isFlagged ? (isCritical ? 'var(--danger)' : 'var(--warning)') : 'var(--success)';
    const borderColor = isFlagged ? (isCritical ? 'var(--danger)' : 'var(--warning)') : 'var(--success)';
    const textColor = isFlagged ? (isCritical ? 'var(--danger)' : 'var(--warning)') : 'var(--success)';
    const statusColor = statusColors[fStatus] || 'var(--warning)';

    return `
    <tr style="border-left: 4px solid ${borderColor};">
      <td class="tx-hash">${esc(o.id).substring(0, 12)}...</td>
      <td>${esc(o.userName) || esc(o.userEmail) || '—'}</td>
      <td>${formatNaira(o.total)}</td>
      <td>
        <div style="display:flex; align-items:center; gap:0.5rem;">
          <div style="flex:1; background:var(--card); height:6px; border-radius:3px; overflow:hidden; min-width:60px;">
            <div style="background:${barColor}; width:${Math.min(rawScore * 100, 100)}%; height:100%;"></div>
          </div>
          <span style="font-weight:600; color:${textColor};">${pct}%</span>
        </div>
      </td>
      <td>
        <span style="display:inline-flex;align-items:center;gap:0.3rem;padding:0.2rem 0.5rem;border-radius:4px;font-size:0.75rem;font-weight:600;background:${isFlagged ? 'rgba(255,71,87,0.15)' : 'rgba(0,200,83,0.15)'};color:${isFlagged ? 'var(--danger)' : 'var(--success)'};">
          <i data-lucide="${isFlagged ? 'shield-alert' : 'shield-check'}" style="width:12px;height:12px;"></i>
          ${isFlagged ? 'FLAGGED' : 'CLEAN'}
        </span>
      </td>
      <td>${(o.items || []).length}</td>
      <td>${net.label}</td>
      <td>
        <span style="display:inline-flex;align-items:center;gap:0.3rem;padding:0.2rem 0.5rem;border-radius:4px;font-size:0.75rem;font-weight:600;background:${statusColor}22;color:${statusColor};">
          <i data-lucide="${fStatus === 'verified_override' ? 'shield-check' : fStatus === 'blocked' ? 'shield-off' : fStatus === 'cancelled' ? 'x-circle' : isFlagged ? 'shield-alert' : 'shield-check'}" style="width:12px;height:12px;"></i>
          ${esc(fStatus)}
        </span>
      </td>
      <td><span class="status-badge status-${esc(o.status)}">${esc(o.status)}</span></td>
      <td>
        <div class="action-icons">
          <a href="receipt.html?id=${esc(o.id)}" target="_blank" title="View receipt"
             style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border:1px solid var(--border);border-radius:6px;color:var(--text);">
            <i data-lucide="receipt" class="icon-sm"></i>
          </a>
          ${o.txHash ? `
            <a href="${esc(explorerTxUrl(chainKey, o.txHash))}" target="_blank" title="View on explorer"
               style="display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border:1px solid var(--border);border-radius:6px;color:var(--text);">
              <i data-lucide="external-link" class="icon-sm"></i>
            </a>` : ''}
        </div>
      </td>
    </tr>`;
  }).join('');
  renderIcons();
}

const fraudRefreshBtn = document.getElementById('fraudRefreshBtn');
if (fraudRefreshBtn) {
  fraudRefreshBtn.addEventListener('click', () => {
    renderFraudTable();
    showToast('Fraud table refreshed');
  });
}

// ---------- Fraud alert banner (in-tab) ----------
function showFraudBanner(order, opts = {}) {
  const banner = document.getElementById('fraudAlertBanner');
  const title = document.getElementById('fraudAlertTitle');
  const desc = document.getElementById('fraudAlertDesc');
  if (!banner) return;

  const pct = opts.pct || ((order.fraudScore || 0) * 100).toFixed(1);
  const isCritical = opts.isCritical || (order.fraudScore || 0) >= 0.60;
  const userName = order.userName || order.userEmail || 'Unknown';

  // Remove old animation class to re-trigger
  banner.style.animation = 'none';
  void banner.offsetHeight;

  title.innerHTML = `<i data-lucide="bell-ring" class="icon-sm" style="color:var(--danger);"></i> ${isCritical ? 'CRITICAL: ' : ''}New Fraud Alert`;
  desc.innerHTML = `
    <strong>${esc(userName)}</strong> — ${pct}% anomalous score &nbsp;·&nbsp;
    Order <code style="font-size:0.8rem;background:rgba(255,255,255,0.06);padding:0.1rem 0.4rem;border-radius:4px;">${esc(order.id).slice(0, 16)}…</code>
    &nbsp;·&nbsp; <a href="receipt.html?id=${esc(order.id)}" target="_blank" style="color:var(--accent);text-decoration:underline;">View receipt</a>
  `;
  banner.style.display = 'flex';
  banner.style.animation = 'fraudBannerSlide 0.4s ease-out';
  renderIcons();
}

function dismissFraudBanner() {
  const banner = document.getElementById('fraudAlertBanner');
  if (banner) banner.style.display = 'none';
}

// Wire dismiss button (script runs at bottom of body, DOM is ready)
const _dismissBtn = document.getElementById('fraudAlertDismiss');
if (_dismissBtn) _dismissBtn.addEventListener('click', dismissFraudBanner);

// ---------- Real-time fraud alert watcher ----------
const _fraudNotified = new Set();
let _fraudWatcherReady = false;

function initFraudWatcher() {
  _fraudNotified.clear();
  _fraudWatcherReady = false;

  const unsub = DB.Orders.listenAll(({ type, order, all }) => {
    adminOrders = all;
    renderFraudTable();
    renderFraudAnalytics();

    if (!_fraudWatcherReady) return;

    if (type === 'added' && order) {
      const wThresh = (typeof FraudDetection !== 'undefined') ? FraudDetection.anomalyThreshold : 0.57;
      const isFlagged = order.fraudFlagged || order.fraudHardFlagged || (order.fraudScore != null && order.fraudScore >= wThresh);
      if (!isFlagged) return;

      const key = `${order.id}:${order.fraudStatus || 'flagged'}`;
      if (_fraudNotified.has(key)) return;
      _fraudNotified.add(key);

      const pct = ((order.fraudScore || 0) * 100).toFixed(1);
      const isCritical = (order.fraudScore || 0) >= 0.60;
      const userName = order.userName || order.userEmail || 'Unknown';

      // Show in-tab banner
      showFraudBanner(order, { pct, isCritical });

      showToast(
        `[FRAUD] ${isCritical ? 'CRITICAL ' : ''}Alert — ${userName} (${pct}% anomalous)`,
        'error',
        8000
      );

      if (typeof NotifyApp !== 'undefined') {
        NotifyApp.showBrowser(
          `[FRAUD] ${isCritical ? 'CRITICAL ' : ''}Alert`,
          {
            body: `${userName} — ${pct}% anomalous score. Order: ${order.id.slice(0, 12)}…`,
            tag: `fraud-${order.id}`,
            url: `/receipt.html?id=${order.id}`
          }
        );
      }
    }
  });

  // Prime the notified set with already-flagged orders so the first snapshot doesn't spam
  const thresh = (typeof FraudDetection !== 'undefined') ? FraudDetection.anomalyThreshold : 0.62;
  for (const o of adminOrders) {
    if (o.fraudFlagged || (o.fraudScore != null && o.fraudScore >= thresh)) {
      _fraudNotified.add(`${o.id}:${o.fraudStatus || 'flagged'}`);
    }
  }
  _fraudWatcherReady = true;

  window._fraudWatcherUnsub = unsub;
}

function stopFraudWatcher() {
  if (typeof window._fraudWatcherUnsub === 'function') {
    window._fraudWatcherUnsub();
    window._fraudWatcherUnsub = null;
  }
}

// ---------- Announcements ----------
async function renderAnnouncements() {
  const wrap = document.getElementById('announcementsList');
  if (!wrap) return;

  let list;
  try {
    list = await DB.Announcements.getAll();
  } catch (err) {
    wrap.innerHTML = `<p style="color:var(--danger);">Failed to load: ${err.message}</p>`;
    return;
  }

  if (list.length === 0) {
    wrap.innerHTML = '<p style="color:var(--text-muted);"><em>No active announcements.</em></p>';
    return;
  }

  const typeIcons = { maintenance: 'wrench', info: 'info', warning: 'triangle-alert', promo: 'party-popper' };

  wrap.innerHTML = `
    <div style="display:flex; flex-direction:column; gap:0.75rem;">
      ${list.map(a => `
        <div style="border:1px solid var(--border); border-radius:10px; padding:1rem; background:var(--card);">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:0.5rem; flex-wrap:wrap;">
            <div>
              <i data-lucide="${typeIcons[a.type] || 'megaphone'}" class="icon-sm" style="margin-right:0.4rem;"></i>
              <strong>${esc(a.title) || 'Announcement'}</strong>
              <div style="font-size:0.75rem; color:var(--text-muted); margin-top:0.25rem;">
                ${a.createdAt?.toDate?.()?.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' }) || ''}
              </div>
            </div>
            <div style="display:flex; gap:0.4rem;">
              <button data-ann-act="toggle" data-ann-id="${esc(a.id)}" class="btn btn-secondary btn-sm">
                <i data-lucide="${a.active ? 'eye-off' : 'eye'}" class="icon-sm"></i>
                ${a.active ? 'Hide' : 'Show'}
              </button>
              <button data-ann-act="delete" data-ann-id="${esc(a.id)}" class="btn btn-secondary btn-sm" style="color:var(--danger);">
                <i data-lucide="trash-2" class="icon-sm"></i> Delete
              </button>
            </div>
          </div>
          <p style="color:var(--text-muted); font-size:0.9rem; margin-top:0.75rem;">${esc(a.message) || ''}</p>
        </div>
      `).join('')}
    </div>`;

  wrap.querySelectorAll('[data-ann-act]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const act = btn.dataset.annAct;
      const id  = btn.dataset.annId;
      try {
        if (act === 'toggle') {
          await DB.Announcements.toggle(id);
          showToast('Announcement updated');
        } else if (act === 'delete') {
          if (!confirm('Delete this announcement permanently?')) return;
          await DB.Announcements.delete(id);
          showToast('Announcement deleted');
        }
        renderAnnouncements();
      } catch (err) {
        showToast('Failed: ' + err.message, 'error');
      }
    });
  });
  renderIcons();
}

// Wire post button
const postBtn = document.getElementById('annPostBtn');
if (postBtn) {
  postBtn.addEventListener('click', async () => {
    const title   = document.getElementById('annTitle').value.trim();
    const message = document.getElementById('annMessage').value.trim();
    const type    = document.getElementById('annType').value;
    const result  = document.getElementById('annResult');

    if (!title || !message) {
      result.innerHTML = '<span style="color:var(--danger);">Please fill in title and message.</span>';
      return;
    }

    postBtn.disabled = true;
    postBtn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Posting...';
    renderIcons();
    try {
      await DB.Announcements.create({ title, message, type });
      document.getElementById('annTitle').value = '';
      document.getElementById('annMessage').value = '';
      result.innerHTML = '<span style="color:var(--success);">Posted — users will see it as a notification.</span>';
      showToast('Announcement posted');
      renderAnnouncements();
    } catch (err) {
      result.innerHTML = `<span style="color:var(--danger);">${err.message || err}</span>`;
    } finally {
      postBtn.disabled = false;
      postBtn.innerHTML = '<i data-lucide="send" class="icon-sm"></i> Post Announcement';
      renderIcons();
    }
  });
}
