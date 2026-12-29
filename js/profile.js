/* Profile page: view + edit user info, change password, notification settings */

let profileContent, addressesContent, notificationsContent;

document.addEventListener('DOMContentLoaded', () => {
  profileContent = document.getElementById('profileContent');
  addressesContent = document.getElementById('addressesContent');
  notificationsContent = document.getElementById('notificationsContent');

  // Tab switching
  document.querySelectorAll('.profile-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.profile-tab-btn').forEach(b => {
        b.classList.remove('active');
        b.classList.replace('btn-primary', 'btn-secondary');
      });
      btn.classList.add('active');
      btn.classList.replace('btn-secondary', 'btn-primary');
      const tab = btn.dataset.tab;
      if (profileContent) profileContent.style.display = tab === 'profile' ? '' : 'none';
      if (addressesContent) addressesContent.style.display = tab === 'addresses' ? '' : 'none';
      if (notificationsContent) notificationsContent.style.display = tab === 'notifications' ? '' : 'none';
      if (tab === 'notifications' && typeof NotifyApp !== 'undefined') {
        notificationsContent.innerHTML = NotifyApp.renderSettingsHTML();
        NotifyApp.wireSettingsListeners();
        renderIcons();
      }
    });
  });

  // Guard — must be logged in
  Auth.onReady().then(user => {
    if (!user) {
      showToast('Please log in to view your profile', 'error');
      setTimeout(() => window.location.href = 'login.html', 800);
      return;
    }
    renderProfile(user);
  });

function getInitials(name) {
  if (!name) return '?';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(p => p[0].toUpperCase())
    .join('');
}

function renderProfile(user) {
  const wallet = Wallet.get();
  const isAdmin = user.role === 'admin';
  const avatarInner = user.photoURL
    ? `<img src="${esc(user.photoURL)}" alt="${esc(user.name) || 'avatar'}" />`
    : getInitials(user.name);

  profileContent.innerHTML = `
    <!-- Profile header -->
    <div class="profile-header">
      <div class="profile-avatar profile-avatar-uploadable" id="profileAvatar" title="Click to change photo">
        ${avatarInner}
        <span class="avatar-camera"><i data-lucide="camera" class="icon-sm"></i></span>
      </div>
      <input id="avatarFileInput" type="file" accept="image/*" style="display:none;" />
      <div class="profile-meta">
        <h2>
          ${isAdmin ? '<i data-lucide="crown" class="icon-md" style="color:var(--warning);"></i>' : ''}
          ${esc(user.name)}
        </h2>
        <p>${esc(user.email)}</p>
        <span class="role-badge ${isAdmin ? 'admin' : ''}">
          <i data-lucide="${isAdmin ? 'shield-check' : 'user'}" class="icon-xs"></i>
          ${isAdmin ? 'Administrator' : 'Customer'}
        </span>
      </div>
    </div>

    <div class="profile-grid">
      <!-- Personal Info -->
      <div class="profile-section">
        <h3><i data-lucide="user-cog"></i> Personal Information</h3>
        <form id="infoForm">
          <div class="form-group">
            <label>Full Name</label>
            <input type="text" id="profName" class="form-control" value="${esc(user.name) || ''}" required />
          </div>
          <div class="form-group">
            <label>Email Address</label>
            <input type="email" class="form-control" value="${esc(user.email)}" disabled />
            <small class="form-hint">Email cannot be changed.</small>
          </div>
          <div class="form-group">
            <label>Phone Number</label>
            <input type="tel" id="profPhone" class="form-control" value="${esc(user.phone) || ''}" placeholder="+234 800 000 0000" />
          </div>
          <button type="submit" class="btn btn-primary">
            <i data-lucide="save" class="icon-sm"></i> Save Changes
          </button>
        </form>
      </div>

      <!-- Security -->
      <div class="profile-section">
        <h3><i data-lucide="shield"></i> Security</h3>
        <p style="color:var(--text-muted); margin-bottom:1rem;">
          Change your password by sending a reset link to your email.
        </p>
        <button id="resetPwBtn" class="btn btn-secondary btn-block">
          <i data-lucide="key-round" class="icon-sm"></i> Send Password Reset Link
        </button>

        <div style="margin-top:2rem; padding-top:1.5rem; border-top:1px solid var(--border);">
          <h4 style="margin-bottom:0.5rem; color:var(--danger);">Danger Zone</h4>
          <p style="color:var(--text-muted); margin-bottom:1rem; font-size:0.875rem;">
            Sign out from this device.
          </p>
          <button id="logoutBtn2" class="btn btn-danger btn-block">
            <i data-lucide="log-out" class="icon-sm"></i> Logout
          </button>
        </div>
      </div>

      <!-- Wallet -->
      <div class="profile-section">
        <h3><i data-lucide="wallet"></i> Crypto Wallet</h3>
        ${wallet
          ? `<div class="wallet-info">
               <div class="wallet-status connected" style="margin-bottom:1rem;">
                 <span class="status-dot active"></span>
                 <div>
                   <div><strong>Connected</strong></div>
                   <div class="wallet-address">${wallet}</div>
                 </div>
               </div>
               <button id="disconnectWalletBtn" class="btn btn-secondary btn-block">
                 <i data-lucide="unplug" class="icon-sm"></i> Disconnect Wallet
               </button>
             </div>`
          : `<p style="color:var(--text-muted); margin-bottom:1rem;">
               No wallet connected. Connect MetaMask at checkout to pay with crypto.
             </p>
             <button id="connectWalletBtn" class="btn btn-primary btn-block">
               <i data-lucide="wallet" class="icon-sm"></i> Connect Wallet
             </button>`}
      </div>

      <!-- Activity Stats -->
      <div class="profile-section">
        <h3><i data-lucide="bar-chart-3"></i> Your Activity</h3>
        <div class="activity-stats" id="activityStats">
          <div class="activity-stat">
            <div class="activity-num" id="totalOrders">0</div>
            <div class="activity-label">Total Orders</div>
          </div>
          <div class="activity-stat">
            <div class="activity-num" id="totalSpent">₦0</div>
            <div class="activity-label">Total Spent</div>
          </div>
          <div class="activity-stat">
            <div class="activity-num" id="memberSince">—</div>
            <div class="activity-label">Member Since</div>
          </div>
        </div>
      </div>

      <!-- Refer a friend -->
      <div class="profile-section" id="referralSection" style="grid-column: 1 / -1;">
        <h3><i data-lucide="gift"></i> Refer a Friend</h3>
        <p style="color:var(--text-muted); margin-bottom:1rem;">
          Share your code. When a friend uses it at checkout, they get a discount on their first order.
        </p>
        <div id="referralCard">
          <em style="color:var(--text-muted);">Loading…</em>
        </div>
      </div>

      <!-- Saved Addresses -->
      <div class="profile-section" style="grid-column: 1 / -1;">
        <h3><i data-lucide="map-pin"></i> Saved Delivery Addresses</h3>
        <p style="color:var(--text-muted); margin-bottom:1rem;">
          Save addresses you order to often — pick one with a tap at checkout.
        </p>
        <div id="addressesListInner"><em style="color:var(--text-muted);">Loading…</em></div>
        <details style="margin-top:1rem;">
          <summary style="cursor:pointer; color:var(--primary); font-weight:600;">
            <i data-lucide="plus" class="icon-sm"></i> Add new address
          </summary>
          <div style="margin-top:1rem; padding:1rem; border:1px solid var(--border); border-radius:8px;">
            <div class="form-group">
              <label>Label (e.g. "Home", "Office")</label>
              <input id="addrLabel" type="text" class="form-control" placeholder="Home" />
            </div>
            <div class="form-group">
              <label>Recipient name</label>
              <input id="addrName" type="text" class="form-control" />
            </div>
            <div class="form-group">
              <label>Phone</label>
              <input id="addrPhone" type="tel" class="form-control" />
            </div>
            <div class="form-group">
              <label>Address</label>
              <textarea id="addrAddress" class="form-control" rows="2"></textarea>
            </div>
            <div class="form-group">
              <label>Notes (optional)</label>
              <input id="addrNotes" type="text" class="form-control" placeholder="Gate code, landmark, etc." />
            </div>
            <button id="addrAddBtn" class="btn btn-primary">
              <i data-lucide="plus" class="icon-sm"></i> Save address
            </button>
          </div>
        </details>
      </div>
    </div>
  `;

  attachHandlers(user);
  attachAvatarUpload(user);
  loadActivityStats(user);
  loadAddresses();
  loadReferralCard(user);
  loadAddressesTab();
  renderIcons();
}

// ---------- Avatar upload ----------
function attachAvatarUpload(user) {
  const avatar  = document.getElementById('profileAvatar');
  const input   = document.getElementById('avatarFileInput');
  if (!avatar || !input) return;
  avatar.addEventListener('click', () => input.click());

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please choose an image file', 'error');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      showToast('Image must be under 3 MB', 'error');
      return;
    }
    if (!fbStorage) {
      showToast('Firebase Storage not enabled — enable it in Firebase Console', 'error');
      return;
    }

    avatar.classList.add('uploading');
    try {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
      const ref = fbStorage.ref().child(`users/${user.uid}/avatar.${ext}`);
      await ref.put(file, { contentType: file.type });
      const url = await ref.getDownloadURL();
      await DB.Users.updateMine({ photoURL: url });
      showToast('Photo updated');
      // Re-render so the new photo appears everywhere
      renderProfile(Auth.currentUser);
      updateNavAuth();
    } catch (err) {
      console.error(err);
      const msg = err.code === 'storage/unauthorized'
        ? 'Storage permission denied — check your Firebase Storage rules'
        : (err.message || 'Upload failed');
      showToast(msg, 'error');
    } finally {
      avatar.classList.remove('uploading');
    }
  });
}

// ---------- Refer-a-friend card ----------
function makeReferralCode(uid, name) {
  // Short code like "BB-AB12CD" — derived from uid + a random suffix for memorability
  const seed = (uid || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BB-${seed}${rand}`;
}

async function loadReferralCard(user) {
  const wrap = document.getElementById('referralCard');
  if (!wrap) return;

  let code = user.referralCode;
  if (!code) {
    // First visit — mint and persist a code
    code = makeReferralCode(user.uid, user.name);
    try {
      await DB.Users.updateMine({ referralCode: code });
    } catch (err) {
      console.error('Failed to save referral code', err);
    }
  }

  const discount = (typeof DB !== 'undefined' && DB.Config) ? DB.Config.get('REFERRAL_DISCOUNT', 500) : 500;
  const shareUrl = `${window.location.origin}/register.html?ref=${encodeURIComponent(code)}`;

  wrap.innerHTML = `
    <div style="display:flex; flex-wrap:wrap; gap:1rem; align-items:center; padding:1rem; border:1px dashed var(--primary); border-radius:12px; background:var(--card);">
      <div style="flex:1; min-width:200px;">
        <div style="font-size:0.85rem; color:var(--text-muted); margin-bottom:0.25rem;">Your code</div>
        <div style="font-size:1.6rem; font-weight:800; letter-spacing:1px; color:var(--primary);">${code}</div>
        <div style="font-size:0.85rem; color:var(--text-muted); margin-top:0.5rem;">
          Friends who enter this at checkout get <strong>${formatNaira(discount)}</strong> off.
        </div>
      </div>
      <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
        <button id="referCopyBtn" class="btn btn-secondary">
          <i data-lucide="copy" class="icon-sm"></i> Copy code
        </button>
        <button id="referShareBtn" class="btn btn-primary">
          <i data-lucide="share-2" class="icon-sm"></i> Share link
        </button>
      </div>
    </div>`;

  document.getElementById('referCopyBtn').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(code); showToast('Code copied'); }
    catch { showToast('Copy failed — long-press to select', 'error'); }
  });
  document.getElementById('referShareBtn').addEventListener('click', async () => {
    const text = `Order on BlockBite and use my referral code ${code} for ${formatNaira(discount)} off your first order: ${shareUrl}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'BlockBite — Refer a Friend', text, url: shareUrl }); }
      catch { /* user cancelled */ }
    } else {
      try { await navigator.clipboard.writeText(text); showToast('Share text copied'); }
      catch { showToast('Could not share', 'error'); }
    }
  });
  renderIcons();
}

// ---------- Saved Addresses ----------
async function loadAddresses() {
  const wrap = document.getElementById('addressesListInner');
  if (!wrap) return;
  const list = await DB.Addresses.getMine();
  if (list.length === 0) {
    wrap.innerHTML = '<p style="color:var(--text-muted);"><em>No saved addresses yet.</em></p>';
    return;
  }
  wrap.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(min(260px, 100%), 1fr)); gap:0.75rem;">
      ${list.map(a => `
        <div style="border:1px solid var(--border); border-radius:10px; padding:0.85rem; background:var(--card); position:relative;">
          ${a.isDefault ? '<div style="position:absolute; top:0.5rem; right:0.5rem; font-size:0.7rem; padding:2px 8px; border-radius:999px; background:var(--primary); color:#fff;">DEFAULT</div>' : ''}
          <div style="font-weight:700; margin-bottom:0.25rem;">${a.label || 'Address'}</div>
          <div>${a.name || ''}</div>
          <div style="color:var(--text-muted); font-size:0.85rem;">${a.phone || ''}</div>
          <div style="color:var(--text-muted); font-size:0.85rem; margin-top:0.25rem;">${a.address || ''}</div>
          ${a.notes ? `<div style="color:var(--text-muted); font-size:0.8rem; font-style:italic; margin-top:0.25rem;">"${a.notes}"</div>` : ''}
          <div style="display:flex; gap:0.4rem; margin-top:0.75rem; flex-wrap:wrap;">
            ${a.isDefault ? '' : `<button data-act="set-default" data-id="${a.id}" class="btn btn-secondary btn-sm">Set default</button>`}
            <button data-act="delete" data-id="${a.id}" class="btn btn-secondary btn-sm" style="color:var(--danger);">Delete</button>
          </div>
        </div>
      `).join('')}
    </div>`;

  wrap.querySelectorAll('button[data-act]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const act = btn.dataset.act;
      const id  = btn.dataset.id;
      try {
        if (act === 'set-default') {
          await DB.Addresses.setDefault(id);
          showToast('Default address updated');
        } else if (act === 'delete') {
          if (!confirm('Delete this saved address?')) return;
          await DB.Addresses.delete(id);
          showToast('Address deleted');
        }
        loadAddresses();
      } catch (err) {
        showToast(err.message || 'Failed', 'error');
      }
    });
  });
}

// Wire the "Add address" button (idempotent — only binds once)
document.addEventListener('click', async (e) => {
  if (e.target.closest('#addrAddBtn')) {
    const btn = e.target.closest('#addrAddBtn');
    const payload = {
      label:   document.getElementById('addrLabel').value.trim() || 'Address',
      name:    document.getElementById('addrName').value.trim(),
      phone:   document.getElementById('addrPhone').value.trim(),
      address: document.getElementById('addrAddress').value.trim(),
      notes:   document.getElementById('addrNotes').value.trim()
    };
    if (!payload.name || !payload.phone || !payload.address) {
      showToast('Please fill in name, phone, and address', 'error');
      return;
    }
    btn.disabled = true;
    try {
      const all = await DB.Addresses.getMine();
      payload.isDefault = all.length === 0;   // first one is default
      await DB.Addresses.add(payload);
      ['addrLabel', 'addrName', 'addrPhone', 'addrAddress', 'addrNotes'].forEach(id => {
        document.getElementById(id).value = '';
      });
      showToast('Address saved');
      loadAddresses();
    } catch (err) {
      showToast(err.message || 'Failed', 'error');
    } finally {
      btn.disabled = false;
    }
  }
});

function attachHandlers(user) {
  // Update profile info
  const infoForm = document.getElementById('infoForm');
  infoForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('profName').value.trim();
    const phone = document.getElementById('profPhone').value.trim();
    if (!name) {
      showToast('Name cannot be empty', 'error');
      return;
    }
    const btn = infoForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.innerHTML = 'Saving...';
    try {
      await fbDb.collection('users').doc(user.uid).update({ name, phone });
      Auth.currentUser.name = name;
      Auth.currentUser.phone = phone;
      updateNavAuth();
      showToast('Profile updated successfully');
      // Update header without full reload
      document.querySelector('.profile-meta h2').lastChild.textContent = ' ' + name;
      const avatarEl = document.querySelector('.profile-avatar');
      if (avatarEl && !avatarEl.querySelector('img')) {
        avatarEl.innerHTML = `${getInitials(name)}<span class="avatar-camera"><i data-lucide="camera" class="icon-sm"></i></span>`;
      }
    } catch (err) {
      showToast('Failed to update profile: ' + err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<i data-lucide="save" class="icon-sm"></i> Save Changes';
      renderIcons();
    }
  });

  // Reset password
  document.getElementById('resetPwBtn').addEventListener('click', async () => {
    if (!confirm(`Send a password reset email to ${user.email}?`)) return;
    try {
      await fbAuth.sendPasswordResetEmail(user.email);
      showToast('Reset link sent to your email');
    } catch (err) {
      showToast('Failed: ' + err.message, 'error');
    }
  });

  // Logout
  document.getElementById('logoutBtn2').addEventListener('click', () => {
    if (confirm('Log out of your account?')) Auth.logout();
  });

  // Wallet
  const connectBtn = document.getElementById('connectWalletBtn');
  const disconnectBtn = document.getElementById('disconnectWalletBtn');
  if (connectBtn) {
    connectBtn.addEventListener('click', async () => {
      const original = connectBtn.innerHTML;
      connectBtn.disabled = true;
      connectBtn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Connecting...';
      renderIcons();
      try {
        const addr = await Wallet.connect();
        showToast('Wallet connected: ' + Wallet.short(addr));
        renderProfile(Auth.currentUser);
      } catch (err) {
        showToast(Wallet.errorMessage(err), 'error');
        connectBtn.disabled = false;
        connectBtn.innerHTML = original;
        renderIcons();
      }
    });
  }
  if (disconnectBtn) {
    disconnectBtn.addEventListener('click', () => {
      Wallet.disconnect();
      showToast('Wallet disconnected');
      renderProfile(Auth.currentUser);
    });
  }
}

async function loadActivityStats(user) {
  const totalOrdersEl = document.getElementById('totalOrders');
  const totalSpentEl  = document.getElementById('totalSpent');
  const memberSinceEl = document.getElementById('memberSince');

  totalOrdersEl.textContent = '…';
  totalSpentEl.textContent  = '…';
  memberSinceEl.textContent = '…';

  // Real orders from Firestore
  try {
    const orders = await DB.Orders.getMine();
    totalOrdersEl.textContent = orders.length;
    const spent = orders.reduce((s, o) => s + (o.total || 0), 0);
    totalSpentEl.textContent = formatNaira(spent);
  } catch (err) {
    console.error('stats: orders failed', err);
    totalOrdersEl.textContent = '0';
    totalSpentEl.textContent = formatNaira(0);
  }

  // Member since
  try {
    const doc = await fbDb.collection('users').doc(user.uid).get();
    const data = doc.data();
    if (data?.createdAt?.toDate) {
      const d = data.createdAt.toDate();
      memberSinceEl.textContent = d.toLocaleDateString('en-US', { year: 'numeric', month: 'short' });
    } else {
      memberSinceEl.textContent = 'Today';
    }
  } catch {
    memberSinceEl.textContent = 'Today';
  }
}

async function loadAddressesTab() {
  if (!addressesContent) return;
  const list = await DB.Addresses.getMine();
  if (list.length === 0) {
    addressesContent.innerHTML = `
      <div class="profile-section">
        <h3><i data-lucide="map-pin"></i> Saved Delivery Addresses</h3>
        <p style="color:var(--text-muted);"><em>No saved addresses yet.</em></p>
      </div>`;
    return;
  }
  addressesContent.innerHTML = `
    <div class="profile-section" style="grid-column: 1 / -1;">
      <h3><i data-lucide="map-pin"></i> Saved Delivery Addresses</h3>
      <div id="addressesListTab"></div>
    </div>`;
  const wrap = document.getElementById('addressesListTab');
  wrap.innerHTML = `
    <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(min(260px, 100%), 1fr)); gap:0.75rem;">
      ${list.map(a => `
        <div style="border:1px solid var(--border); border-radius:10px; padding:0.85rem; background:var(--card); position:relative;">
          ${a.isDefault ? '<div style="position:absolute; top:0.5rem; right:0.5rem; font-size:0.7rem; padding:2px 8px; border-radius:999px; background:var(--primary); color:#fff;">DEFAULT</div>' : ''}
          <div style="font-weight:700; margin-bottom:0.25rem;">${a.label || 'Address'}</div>
          <div>${a.name || ''}</div>
          <div style="color:var(--text-muted); font-size:0.85rem;">${a.phone || ''}</div>
          <div style="color:var(--text-muted); font-size:0.85rem; margin-top:0.25rem;">${a.address || ''}</div>
          ${a.notes ? `<div style="color:var(--text-muted); font-size:0.8rem; font-style:italic; margin-top:0.25rem;">"${a.notes}"</div>` : ''}
          <div style="display:flex; gap:0.4rem; margin-top:0.75rem; flex-wrap:wrap;">
            ${a.isDefault ? '' : `<button data-act="set-default-tab" data-id="${a.id}" class="btn btn-secondary btn-sm">Set default</button>`}
            <button data-act="delete-tab" data-id="${a.id}" class="btn btn-secondary btn-sm" style="color:var(--danger);">Delete</button>
          </div>
        </div>
      `).join('')}
    </div>`;

  wrap.querySelectorAll('button[data-act]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const act = btn.dataset.act;
      const id  = btn.dataset.id;
      try {
        if (act === 'set-default-tab') {
          await DB.Addresses.setDefault(id);
          showToast('Default address updated');
        } else if (act === 'delete-tab') {
          if (!confirm('Delete this saved address?')) return;
          await DB.Addresses.delete(id);
          showToast('Address deleted');
        }
        loadAddressesTab();
      } catch (err) {
        showToast(err.message || 'Failed', 'error');
      }
    });
  });
  renderIcons();
}

// Init NotifyApp
if (typeof NotifyApp !== 'undefined') {
  NotifyApp.init();
}
});
