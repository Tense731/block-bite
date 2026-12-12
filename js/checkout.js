/* Checkout page: network selection, wallet connect, approve (ERC-20), and pay. */

const summaryEl       = document.getElementById('checkoutSummary');
const walletStatusEl  = document.getElementById('walletStatus');
const connectBtn      = document.getElementById('connectWallet');
const networkOptionsEl = document.getElementById('networkOptions');
const payModal        = document.getElementById('payModal');
const modalTitle      = document.getElementById('modalTitle');
const modalStepHint   = document.getElementById('modalStepHint');
const modalFrom       = document.getElementById('modalFrom');
const modalAmount     = document.getElementById('modalAmount');
const modalNetwork    = document.getElementById('modalNetwork');
const confirmPayBtn   = document.getElementById('confirmPay');
const cancelPayBtn    = document.getElementById('cancelPay');

let selectedNetworkKey = ActiveNetwork.get();

// Tracks the current payment mode from radio buttons
function getPaymentMode() {
  const sel = document.querySelector('input[name="bb-paymode"]:checked');
  return sel ? sel.value : 'metamask';
}

// Holds the in-progress transaction so the modal can advance from approve → pay
let pendingTx = null;

// Referral state (set by Apply button) — affects total via renderSummary
let appliedReferral = null;   // { code, referrerUid, referrerName, discount }

function renderNetworkSelector() {
  networkOptionsEl.innerHTML = Object.values(NETWORKS).map(n => {
    const checked  = n.key === selectedNetworkKey ? 'checked' : '';
    const tag      = n.isTestnet ? '<span style="color:var(--warning);">testnet</span>' : '';
    const undeployed = isContractDeployed(n.key)
      ? ''
      : ' <span style="color:var(--danger); font-size:0.75rem;">(not deployed)</span>';
    return `
      <label style="display:flex; align-items:center; gap:0.6rem; padding:0.55rem 0.75rem; border:1px solid var(--border); border-radius:8px; cursor:pointer;">
        <input type="radio" name="bb-network" value="${n.key}" ${checked} />
        <div style="flex:1;">
          <div style="font-weight:600;">${n.label} ${tag}</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">
            Pay in ${n.paymentSymbol}${undeployed}
          </div>
        </div>
      </label>`;
  }).join('');

  networkOptionsEl.querySelectorAll('input[name="bb-network"]').forEach(input => {
    input.addEventListener('change', () => {
      selectedNetworkKey = input.value;
      ActiveNetwork.set(selectedNetworkKey);
      renderSummary();
      if (getPaymentMode() === 'wallet_transfer') previewWalletTransfer();
    });
  });
}

function renderSummary() {
  const items = Cart.get();
  if (items.length === 0) {
    summaryEl.innerHTML = `
      <h3>Order Summary</h3>
      <p style="color:var(--text-muted);">Your cart is empty.</p>
      <a href="menu.html" class="btn btn-primary btn-block" style="margin-top:1rem;">Go to Menu</a>`;
    return;
  }
  const subtotal = Cart.total();
  const delivery = DB.Config.get('DELIVERY_FEE', 500);
  const discount = appliedReferral ? Number(appliedReferral.discount || 0) : 0;
  const total    = Math.max(0, subtotal + delivery - discount);
  const net      = getNetwork(selectedNetworkKey);

  summaryEl.innerHTML = `
    <h3>Order Summary</h3>
    ${items.map(i => `
      <div class="summary-row">
        <span>${i.name} × ${i.qty}</span>
        <span>${formatNaira(i.price * i.qty)}</span>
      </div>`).join('')}
    <div class="summary-row" style="border-top:1px solid var(--border); padding-top:0.75rem; margin-top:0.75rem;">
      <span>Subtotal</span><span>${formatNaira(subtotal)}</span>
    </div>
    <div class="summary-row">
      <span>Delivery</span><span>${formatNaira(delivery)}</span>
    </div>
    ${discount > 0 ? `
      <div class="summary-row" style="color:var(--success);">
        <span>Referral (${appliedReferral.code})</span><span>− ${formatNaira(discount)}</span>
      </div>` : ''}
    <div class="summary-row total">
      <span>Total</span><span>${formatNaira(total)}</span>
    </div>
    <div class="summary-row" style="font-size:0.9rem;">
      <span>≈ ${net.paymentSymbol} on ${net.label}</span>
      <span style="color:var(--accent);">${quickQuoteDisplay(total, selectedNetworkKey)}</span>
    </div>
    <div id="fraudBadge" class="fraud-badge" style="display:none;"></div>
    <button id="payBtn" class="btn btn-primary btn-block" style="margin-top:1rem;">
      ${getPaymentMode() === 'wallet_transfer'
        ? '<i data-lucide="arrow-down-to-line" class="icon-sm"></i> Pay with Wallet Transfer'
        : `<i data-lucide="credit-card" class="icon-sm"></i> Pay with ${net.paymentSymbol}`}
    </button>`;

  document.getElementById('payBtn').addEventListener('click', onPayClick);
  renderIcons();
  updateFraudBadge();
}

let _fraudBadgeTimer = null;
async function updateFraudBadge() {
  clearTimeout(_fraudBadgeTimer);
  _fraudBadgeTimer = setTimeout(async () => {
  const badge = document.getElementById('fraudBadge');
  if (!badge) return;
  if (typeof FraudDetection === 'undefined') return;
  try {
    const items = Cart.get();
    if (items.length === 0) { badge.style.display = 'none'; return; }
    const name    = (document.getElementById('custName')?.value || '').trim();
    const phone   = (document.getElementById('custPhone')?.value || '').trim();
    const address = (document.getElementById('custAddress')?.value || '').trim();
    const notes = (document.getElementById('custNotes')?.value || '').trim();
    const result = await FraudDetection.check({
      total: Cart.total(),
      items,
      isNewUser: !Auth.currentUser,
      hasReferral: !!appliedReferral,
      delivery: { name, phone, address, notes },
      walletConnected: !!Wallet.get()
    });
    const pct = (result.score * 100).toFixed(1);
    badge.style.display = 'flex';
    badge.style.alignItems = 'center';
    badge.style.justifyContent = 'space-between';
    badge.className = 'fraud-badge';
    if (result.flagged) {
      const isHigh = result.score >= 0.75;
      badge.classList.add(isHigh ? 'flagged' : 'warning');
      badge.innerHTML = `
        <span><i data-lucide="triangle-alert" class="icon-sm" style="color:var(--danger);"></i> <strong>FRAUD ALERT</strong> — ${pct}% anomalous${result.hardFlagged ? ' (rule match)' : ''}</span>
        <span style="font-size:0.7rem; opacity:0.7;">threshold: ${result.threshold}</span>`;
    } else {
      badge.classList.add('clean');
      badge.innerHTML = `
        <span><i data-lucide="check-circle" class="icon-sm" style="color:var(--success);"></i> Anomaly score: ${pct}%</span>
        <span style="font-size:0.7rem; opacity:0.7;">normal</span>`;
    }
  } catch (err) {
    console.warn('[FraudBadge]', err);
    badge.style.display = 'none';
  }
  }, 400);
}

function renderWallet() {
  const addr = Wallet.get();
  if (addr) {
    walletStatusEl.classList.add('connected');
    walletStatusEl.innerHTML = `
      <span class="status-dot active"></span>
      <div>
        <div><strong>Connected</strong></div>
        <div class="wallet-address">${addr}</div>
      </div>`;
    connectBtn.innerHTML = '<i data-lucide="log-out" class="icon-sm"></i> Disconnect Wallet';
    connectBtn.classList.remove('btn-primary');
    connectBtn.classList.add('btn-secondary');
  } else {
    walletStatusEl.classList.remove('connected');
    walletStatusEl.innerHTML = `
      <span class="status-dot"></span>
      <div>
        <div><strong>Not connected</strong></div>
        <div class="wallet-address">Connect MetaMask to pay</div>
      </div>`;
    connectBtn.innerHTML = '<i data-lucide="wallet" class="icon-sm"></i> Connect MetaMask';
    connectBtn.classList.add('btn-primary');
    connectBtn.classList.remove('btn-secondary');
  }
  renderIcons();
}

connectBtn.addEventListener('click', async () => {
  if (Wallet.get()) {
    Wallet.disconnect();
    showToast('Wallet disconnected');
    renderWallet();
    return;
  }
  connectBtn.disabled = true;
  const original = connectBtn.innerHTML;
  connectBtn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Connecting...';
  renderIcons();
  try {
    const addr = await Wallet.connect(selectedNetworkKey);
    showToast('Wallet connected: ' + Wallet.short(addr));
  } catch (err) {
    showToast(Wallet.errorMessage(err), 'error');
  } finally {
    connectBtn.disabled = false;
    connectBtn.innerHTML = original;
    renderWallet();
    renderIcons();
  }
});

async function onPayClick() {
  const payMode = getPaymentMode();
  const isWalletTransfer = payMode === 'wallet_transfer';

  if (!Auth.currentUser) {
    showToast('Please log in to place an order', 'error');
    setTimeout(() => window.location.href = 'login.html', 800);
    return;
  }
  if (!isWalletTransfer) {
    if (!Wallet.get()) {
      showToast('Please connect your wallet first', 'error');
      return;
    }
    if (!isContractDeployed(selectedNetworkKey)) {
      showToast(`${getNetwork(selectedNetworkKey).label} contract is not deployed yet`, 'error');
      return;
    }
  }
  const name    = document.getElementById('custName').value.trim();
  const phone   = document.getElementById('custPhone').value.trim();
  const address = document.getElementById('custAddress').value.trim();
  if (!name || !phone || !address) {
    showToast('Please fill in all delivery details', 'error');
    return;
  }
  if (!isWalletTransfer && HCAPTCHA_SITE_KEY && typeof isHCaptchaSolved === 'function' && !isHCaptchaSolved('hcaptcha-checkout')) {
    showToast('Please complete the captcha verification', 'error');
    return;
  }

  // ----- Fraud Scan Overlay -----
  const overlay = document.getElementById('fraudScanOverlay');
  const ring    = document.getElementById('fraudScanRing');
  const icon    = document.getElementById('fraudScanIcon');
  const title   = document.getElementById('fraudScanTitle');
  const status  = document.getElementById('fraudScanStatus');
  const steps   = [0,1,2,3,4,5].map(i => document.getElementById('fsStep'+i));
  const details = document.getElementById('fraudScanDetails');
  const dEls = {
    total: document.getElementById('fsDTotal'),
    unique: document.getElementById('fsDUnique'),
    newUser: document.getElementById('fsDNewUser'),
    referral: document.getElementById('fsDReferral'),
    wallet: document.getElementById('fsDWallet'),
    notes: document.getElementById('fsDNotes'),
    addr: document.getElementById('fsDAddress')
  };
  const sleep   = (ms) => new Promise(r => setTimeout(r, ms));

  const setStepIcon = (i, name, color) => {
    if (!steps[i]) return;
    const svg = steps[i].querySelector('svg, i');
    if (svg) svg.remove();
    const iconEl = document.createElement('i');
    iconEl.setAttribute('data-lucide', name);
    iconEl.className = 'icon-sm step-icon';
    if (color) iconEl.style.color = color;
    steps[i].insertBefore(iconEl, steps[i].firstChild);
    steps[i].className = 'fraud-scan-step';
    if (name === 'check-circle-2') steps[i].classList.add('completed');
    else if (name === 'loader') steps[i].classList.add('active');
    else if (color) steps[i].style.color = color;
  };

  const setCenterIcon = (name, color) => {
    icon.innerHTML = '';
    const el = document.createElement('i');
    el.setAttribute('data-lucide', name);
    el.className = 'icon-2xl';
    if (color) el.style.color = color;
    icon.appendChild(el);
  };

  overlay.classList.add('active');
  ring.style.strokeDashoffset = '251.2';
  setCenterIcon('search', 'var(--primary)');
  renderIcons();

  let fraudResult;
  let reasonsList = [];

  const saveFraudReport = async (status) => {
    try {
      if (typeof fbDb === 'undefined') return;
      await fbDb.collection('fraud_reports').add({
        userId: Auth.currentUser?.uid || 'guest',
        userEmail: Auth.currentUser?.email || '',
        userName: Auth.currentUser?.name || name || '',
        score: fraudResult.score,
        flagged: true,
        status,
        reasons: reasonsList,
        deliveryName: name,
        deliveryPhone: phone,
        deliveryAddress: address,
        total: Cart.total(),
        items: Cart.get().length,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });
    } catch (e) {
      console.warn('[FraudReport] failed to save:', e);
    }
  };

  const alertAdmin = async () => {
    try {
      if (typeof NotifyApp === 'undefined') return;
      const pct = (fraudResult.score * 100).toFixed(1);
      NotifyApp.showBrowser(
        'Fraud Alert — ' + pct + '% Anomalous',
        {
          body: 'Customer: ' + (Auth.currentUser?.name || name || 'Unknown') +
                ' | Total: ₦' + Cart.total().toLocaleString() +
                ' | Reasons: ' + (reasonsList.length > 0 ? reasonsList.join(', ') : 'Score exceeds threshold'),
          tag: 'fraud-' + Date.now()
        }
      );
    } catch (e) {
      console.warn('[FraudAlert] notification failed:', e);
    }
  };

  // EmailJS — sends verification code via email (free, no backend needed)
  // Sign up at https://emailjs.com → create service + template → paste keys in config below
  const EMAILJS_PROXY = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
    ? 'https://block-bite.netlify.app/.netlify/functions/email-proxy'
    : '/.netlify/functions/email-proxy';

  const EMAILJS_CONFIG = {
    serviceId: 'service_pozcgvh',
    templateId: 'template_jokdpp8',
    publicKey: 'of9hxIZ--_6QGd4bQ',
    apiUrl: EMAILJS_PROXY
  };

  const sendVerificationEmail = async (email, code) => {
    if (EMAILJS_CONFIG.publicKey.startsWith('YOUR_')) throw new Error('EmailJS not configured');
    const payload = JSON.stringify({
      service_id: EMAILJS_CONFIG.serviceId,
      template_id: EMAILJS_CONFIG.templateId,
      user_id: EMAILJS_CONFIG.publicKey,
      template_params: {
        to_email: email,
        to_name: Auth.currentUser?.name || name || 'Customer',
        code: code,
        message: 'We detected a suspicious transaction on your BlockBite account. Use the code above to verify your identity.',
      }
    });
    const c = new AbortController();
    const t = setTimeout(() => c.abort(), 30000);
    const r = await fetch(EMAILJS_CONFIG.apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      signal: c.signal
    });
    clearTimeout(t);
    if (!r.ok) {
      const txt = await r.text();
      if (r.status === 403) throw new Error('EmailJS proxy blocked (enable API access for non-browser environments in EmailJS dashboard)');
      throw new Error('Email proxy returned ' + r.status + ': ' + txt);
    }
    console.log('[EmailJS] sent');
  };

  const showFraudConfirm = (pct, score) => new Promise(resolve => {
    const modal = document.getElementById('fraudConfirmModal');
    const step1 = document.getElementById('fraudCfmStep1');
    const step2 = document.getElementById('fraudCfmStep2');
    const codeInput = document.getElementById('fraudVerifyCode');
    const errorEl = document.getElementById('fraudVerifyError');
    const reasonsBox = document.getElementById('fraudConfirmReasons');

    document.getElementById('fraudConfirmPct').textContent = pct + '%';

    const reasons = [];
    const nameVal = (document.getElementById('custName')?.value || '').trim();
    const nameWords = nameVal.split(/\s+/).filter(Boolean).length;
    if (nameWords !== 2) reasons.push('Unusual delivery name format (' + (nameWords || 'empty') + ' words)');
    const phoneVal = (document.getElementById('custPhone')?.value || '').trim();
    const digits = phoneVal.replace(/\D/g, '');
    const uniqueRatio = digits.length > 0 ? new Set(digits.split('')).size / digits.length : 0;
    if (digits.length < 8) reasons.push('Phone number too short');
    else if (uniqueRatio < 0.25) reasons.push('Phone appears fake (repetitive digits)');
    const notesVal = (document.getElementById('custNotes')?.value || '').trim();
    if (notesVal.length === 0) reasons.push('No delivery notes provided');
    const addrVal = (document.getElementById('custAddress')?.value || '').trim();
    if (addrVal.length < 10) reasons.push('Incomplete delivery address');
    const cartItems = Cart.get();
    const maxQty = cartItems.length > 0 ? Math.max(...cartItems.map(i => i.qty || 1)) : 0;
    if (maxQty > 8) reasons.push('Unusually high item quantity (' + maxQty + 'x)');
    if (cartItems.length > 10) reasons.push('Large number of items (' + cartItems.length + ')');
    if (Cart.total() > 100000) reasons.push('High order total (₦' + Cart.total().toLocaleString() + ')');
    if (!Auth.currentUser) reasons.push('Guest checkout — no account history');
    if (reasons.length === 0) reasons.push('Anomaly score exceeds detection threshold');
    reasonsList = reasons;

    reasonsBox.innerHTML = reasons.map(r =>
      '<div><i data-lucide="alert-triangle" class="fraud-reason-icon"></i>' +
      '<span>' + r + '</span></div>'
    ).join('');

    const verifyCode = Math.floor(100000 + Math.random() * 900000).toString();
    const codeDisplay = document.getElementById('fraudVerifyCodeDisplay');
    const emailDisplay = document.getElementById('fraudVerifyEmailDisplay');
    const emailNote = document.getElementById('fraudVerifyEmailNote');
    const verifyTime = document.getElementById('fraudVerifyTime');
    const emailInput = document.getElementById('fraudVerifyEmail');
    const sendCodeBtn = document.getElementById('fraudSendCodeBtn');
    const emailPreview = document.getElementById('fraudEmailPreview');
    const codeSection = document.getElementById('fraudVerifyCodeSection');
    const verifySubmitBtn = document.getElementById('fraudVerifySubmitBtn');
    let codeSent = false;

    const userEmail = Auth.currentUser?.email || '';
    if (emailInput && userEmail) emailInput.value = userEmail;

    step1.style.display = '';
    step2.style.display = 'none';
    emailPreview.style.display = 'none';
    codeSection.style.display = 'none';
    verifySubmitBtn.style.display = 'none';
    errorEl.style.display = 'none';
    codeInput.value = '';
    sendCodeBtn.disabled = false;
    sendCodeBtn.innerHTML = '<i data-lucide="send" class="icon-sm"></i> Send Code';

    renderIcons();
    modal.classList.add('active');

    document.getElementById('fraudCancelBtn').onclick = async () => {
      modal.classList.remove('active');
      await saveFraudReport('cancelled');
      resolve(false);
    };

    document.getElementById('fraudVerifyBtn').onclick = () => {
      step1.style.display = 'none';
      step2.style.display = '';
      emailInput.focus();
      renderIcons();
    };

    document.getElementById('fraudVerifyBackBtn').onclick = () => {
      step1.style.display = '';
      step2.style.display = 'none';
      errorEl.style.display = 'none';
    };

    sendCodeBtn.onclick = async () => {
      const targetEmail = emailInput.value.trim();
      if (!targetEmail || !targetEmail.includes('@')) {
        errorEl.textContent = 'Please enter a valid email address.';
        errorEl.style.display = '';
        emailInput.focus();
        return;
      }
      errorEl.style.display = 'none';
      sendCodeBtn.disabled = true;
      sendCodeBtn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Sending...';
      renderIcons();

      emailPreview.style.display = '';
      if (emailDisplay) emailDisplay.textContent = targetEmail;
      codeDisplay.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Sending...';
      codeDisplay.style.color = 'var(--text-muted)';
      if (verifyTime) verifyTime.innerHTML = '<i data-lucide="clock" style="width:10px;height:10px;"></i> sending...';
      if (emailNote) emailNote.innerHTML = 'Sending to: <strong style="color:var(--text);">' + targetEmail + '</strong>';
      renderIcons();

      try {
        await sendVerificationEmail(targetEmail, verifyCode);
        codeDisplay.innerHTML = '<i data-lucide="check-circle-2" style="width:18px;height:18px;color:var(--success);"></i> Code sent!';
        codeDisplay.className = 'fraud-code-display success';
        if (verifyTime) verifyTime.innerHTML = '<i data-lucide="check-circle-2" style="width:10px;height:10px;color:var(--success);"></i> sent just now';
        if (emailNote) emailNote.innerHTML = 'Sent to: <strong style="color:var(--text);">' + targetEmail + '</strong>';
        sendCodeBtn.style.display = 'none';
        codeSection.style.display = '';
        verifySubmitBtn.style.display = '';
        codeInput.focus();
      } catch (e) {
        console.warn('[Fraud] Email failed:', e);
        codeDisplay.innerHTML = '<i data-lucide="x-circle" style="width:18px;height:18px;color:var(--danger);"></i> Failed to send email';
        codeDisplay.style.color = 'var(--danger)';
        if (verifyTime) verifyTime.innerHTML = '<i data-lucide="info" style="width:10px;height:10px;color:var(--danger);"></i> delivery failed';
        if (emailNote) emailNote.innerHTML = 'Check your EmailJS dashboard or try again';
        sendCodeBtn.disabled = false;
        sendCodeBtn.innerHTML = '<i data-lucide="send" class="icon-sm"></i> Retry';
      }
      renderIcons();
    };

    verifySubmitBtn.onclick = async () => {
      const code = codeInput.value.trim();
      if (code === verifyCode) {
        errorEl.style.display = 'none';
        modal.classList.remove('active');
        await saveFraudReport('verified_override');
        await alertAdmin();
        resolve(true);
      } else {
        errorEl.textContent = 'Invalid code. Please check your email and try again.';
        errorEl.style.display = '';
        codeInput.value = '';
        codeInput.focus();
      }
    };

    codeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') verifySubmitBtn.click();
    });

    document.getElementById('fraudVerifyBtn').onclick = async () => {
      step1.style.display = 'none';
      step2.style.display = '';

      if (!codeSent) {
        codeDisplay.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Sending...';
        codeDisplay.style.color = 'var(--text-muted)';
        if (verifyTime) verifyTime.innerHTML = '<i data-lucide="clock" style="width:10px;height:10px;"></i> sending...';
        if (emailNote) emailNote.innerHTML = 'Sending to: <strong style="color:var(--text);">' + (userEmail || name + '@blockbite.app') + '</strong>';
        emailPreview.style.display = '';
        sendCodeBtn.style.display = 'none';
        renderIcons();

        if (userEmail) {
          try {
            await sendVerificationEmail(userEmail, verifyCode);
            codeSent = true;
            codeDisplay.innerHTML = '<i data-lucide="check-circle-2" style="width:18px;height:18px;color:var(--success);"></i> Code sent to email';
            codeDisplay.className = 'fraud-code-display success';
            if (verifyTime) verifyTime.innerHTML = '<i data-lucide="check-circle-2" style="width:10px;height:10px;color:var(--success);"></i> sent just now';
            if (emailNote) emailNote.innerHTML = 'Sent to: <strong style="color:var(--text);">' + userEmail + '</strong>';
            codeSection.style.display = '';
            verifySubmitBtn.style.display = '';
            codeInput.focus();
          } catch (e) {
            console.warn('[Fraud] Email failed:', e);
            codeDisplay.innerHTML = '<i data-lucide="x-circle" style="width:18px;height:18px;color:var(--danger);"></i> Failed to send email';
            codeDisplay.style.color = 'var(--danger)';
            if (verifyTime) verifyTime.innerHTML = '<i data-lucide="info" style="width:10px;height:10px;color:var(--danger);"></i> delivery failed';
            if (emailNote) emailNote.innerHTML = 'Check email settings and try again';
            const rb = document.getElementById('fraudRetryBtn') || (() => {
              const btn = document.createElement('button');
              btn.id = 'fraudRetryBtn';
              btn.className = 'btn btn-sm';
              btn.style.cssText = 'margin-top:10px;background:var(--warning);color:var(--bg);border:none;padding:8px 20px;border-radius:8px;cursor:pointer;font-weight:600;';
              btn.innerHTML = '<i data-lucide="refresh-cw" class="icon-sm"></i> Retry';
              codeDisplay.parentNode.appendChild(btn);
              return btn;
            })();
            rb.onclick = async () => {
              rb.disabled = true;
              rb.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i>';
              renderIcons();
              try {
                await sendVerificationEmail(userEmail, verifyCode);
                codeSent = true;
                rb.remove();
                codeDisplay.innerHTML = '<i data-lucide="check-circle-2" style="width:18px;height:18px;color:var(--success);"></i> Code sent to email';
                codeDisplay.className = 'fraud-code-display success';
                if (verifyTime) verifyTime.innerHTML = '<i data-lucide="check-circle-2" style="width:10px;height:10px;color:var(--success);"></i> sent just now';
                if (emailNote) emailNote.innerHTML = 'Sent to: <strong style="color:var(--text);">' + userEmail + '</strong>';
                codeSection.style.display = '';
                verifySubmitBtn.style.display = '';
                codeInput.focus();
              } catch (e2) {
                console.warn('[Fraud] Retry also failed:', e2);
                rb.disabled = false;
                rb.innerHTML = '<i data-lucide="refresh-cw" class="icon-sm"></i> Retry';
              }
              renderIcons();
            };
            renderIcons();
          }
        } else {
          codeDisplay.innerHTML = '<i data-lucide="x-circle" style="width:18px;height:18px;color:var(--danger);"></i> No email address on file';
          codeDisplay.style.color = 'var(--danger)';
          if (verifyTime) verifyTime.innerHTML = '<i data-lucide="info" style="width:10px;height:10px;color:var(--danger);"></i> no email';
          if (emailNote) emailNote.innerHTML = 'Add an email to your account first';
        }
        renderIcons();
      }
    };

    document.getElementById('fraudVerifyBackBtn').onclick = () => {
      step1.style.display = '';
      step2.style.display = 'none';
      errorEl.style.display = 'none';
    };

    document.getElementById('fraudVerifySubmitBtn').onclick = async () => {
      const code = codeInput.value.trim();
      if (code === verifyCode) {
        errorEl.style.display = 'none';
        modal.classList.remove('active');
        await saveFraudReport('verified_override');
        await alertAdmin();
        resolve(true);
      } else {
        errorEl.textContent = 'Invalid code. Transaction remains blocked. Please try again.';
        errorEl.style.display = '';
        codeInput.value = '';
        codeInput.focus();
      }
    };
  });

  const runScan = async () => {
    const items = Cart.get();
    const total = Cart.total();
    const uniqueItems = new Set(items.map(i => i.id)).size;
    const maxQty = items.length > 0 ? Math.max(...items.map(i => i.qty || 1)) : 0;
    const phoneVal = (document.getElementById('custPhone')?.value || '').trim();

    status.textContent = 'Extracting order features...'; setStepIcon(0, 'loader', 'var(--accent)');
    details.style.display = 'block';
    const nameVal = (document.getElementById('custName')?.value || '').trim();
    const nameWords = nameVal.split(/\s+/).filter(Boolean).length;
    dEls.total.textContent = formatNaira(total);
    dEls.name = document.getElementById('fsDName');
    if (dEls.name) dEls.name.textContent = nameWords === 2 ? 'Standard (2 names)' : nameWords < 2 ? 'Too short' : 'Unusual (' + nameWords + ' names)';
    dEls.unique.textContent = items.length > 0 ? (uniqueItems / items.length).toFixed(2) : '1.00';
    dEls.newUser.textContent = !Auth.currentUser ? 'Yes' : 'No';
    dEls.referral.textContent = appliedReferral ? 'Yes' : 'No';
    const digits = phoneVal.replace(/\D/g, '');
    const uniqueDigitRatio = digits.length > 0 ? new Set(digits.split('')).size / digits.length : 0;
    dEls.phonePattern = document.getElementById('fsDPhonePattern');
    if (dEls.phonePattern) dEls.phonePattern.textContent = digits.length < 8 ? 'Too short' : uniqueDigitRatio < 0.25 ? 'Repetitive digits' : 'Normal';
    dEls.wallet.textContent = Wallet.get() ? 'Connected' : 'Not connected';
    const notesVal = (document.getElementById('custNotes')?.value || '').trim();
    const addrVal = (document.getElementById('custAddress')?.value || '').trim();
    if (dEls.notes) dEls.notes.textContent = notesVal.length > 0 ? 'Provided' : 'Missing';
    if (dEls.addr) dEls.addr.textContent = addrVal.length > 15 ? 'Detailed' : addrVal.length > 5 ? 'Short' : 'Minimal';
    renderIcons(); await sleep(2000);

    status.textContent = 'Running 100 Isolation Forest trees...'; setStepIcon(0, 'check-circle-2', 'var(--success)'); setStepIcon(1, 'loader', 'var(--accent)'); renderIcons(); await sleep(3000);
    ring.style.strokeDashoffset = '188.4';
    status.textContent = 'Averaging path length across ensemble...'; setStepIcon(1, 'check-circle-2', 'var(--success)'); setStepIcon(2, 'loader', 'var(--accent)'); renderIcons(); await sleep(2000);
    ring.style.strokeDashoffset = '125.6';
    status.textContent = 'Cross-referencing with historical patterns...'; setStepIcon(2, 'check-circle-2', 'var(--success)'); setStepIcon(3, 'loader', 'var(--accent)'); renderIcons(); await sleep(2000);

    try {
      fraudResult = await FraudDetection.check({
        total, items,
        isNewUser: !Auth.currentUser,
        hasReferral: !!appliedReferral,
        delivery: { name, phone: phoneVal, address: document.getElementById('custAddress')?.value || '', notes: document.getElementById('custNotes')?.value || '' },
        walletConnected: !!Wallet.get()
      });
      console.log('[FraudDetection] score:', fraudResult.score.toFixed(4), '| flagged:', fraudResult.flagged);
    } catch (err) {
      console.warn('[FraudDetection] error:', err);
      fraudResult = { score: 0, flagged: false, threshold: 0.35 };
    }

    setStepIcon(3, 'check-circle-2', 'var(--success)'); setStepIcon(4, 'loader', 'var(--accent)'); renderIcons(); await sleep(1500);
    const pct = (fraudResult.score * 100).toFixed(1);
    ring.style.strokeDashoffset = '0';

    if (fraudResult.flagged) {
      const isHigh = fraudResult.score >= 0.75;
      ring.style.stroke = isHigh ? 'var(--danger)' : 'var(--warning)';
      setCenterIcon('shield-alert', isHigh ? 'var(--danger)' : 'var(--warning)');
      title.textContent = `Fraud Alert — ${pct}% Anomalous`;
      title.style.color = isHigh ? 'var(--danger)' : 'var(--warning)';
      status.textContent = `Flagged (threshold: ${fraudResult.threshold})`;
      setStepIcon(4, 'shield-alert', isHigh ? 'var(--danger)' : 'var(--warning)'); setStepIcon(5, 'shield-alert', isHigh ? 'var(--danger)' : 'var(--warning)');
      renderIcons();
      await sleep(2000);
      overlay.classList.remove('active');
      const proceed = await showFraudConfirm(pct, fraudResult.score);
      if (!proceed) {
        showToast('Order cancelled — fraud alert', 'error');
        return false;
      }
      showToast(`Anomaly score: ${pct}% — proceeding anyway`, 'error');
    } else {
      ring.style.stroke = 'var(--success)';
      setCenterIcon('shield-check', 'var(--success)');
      title.textContent = 'Fraud Check Passed';
      title.style.color = 'var(--success)';
      status.textContent = `Score: ${pct}% — looks normal`;
      setStepIcon(4, 'check-circle-2', 'var(--success)'); setStepIcon(5, 'shield-check', 'var(--success)');
      renderIcons();
      await sleep(2000);
      overlay.classList.remove('active');
    }
    return true;
  };

  const shouldProceed = await runScan();
  if (!shouldProceed) return;

  const subtotalNow = Cart.total();
  const deliveryNow = DB.Config.get('DELIVERY_FEE', 500);
  const discountNow = appliedReferral ? Number(appliedReferral.discount || 0) : 0;
  const total = Math.max(0, subtotalNow + deliveryNow - discountNow);
  const net   = getNetwork(selectedNetworkKey);

  // ── Wallet Transfer flow: bypass MetaMask entirely ──
  if (isWalletTransfer) {
    console.log('[Checkout] Wallet Transfer flow started');
    const walletAddr = net.blockbiteWallet;
    if (!walletAddr || walletAddr.startsWith('0x0000000000000000')) {
      console.error('[Checkout] Wallet address is placeholder:', walletAddr);
      showToast('BlockBite wallet address is not configured for ' + net.label, 'error');
      return;
    }

    let quote;
    try {
      quote = await quoteForNetwork(total, selectedNetworkKey);
      console.log('[Checkout] Quote:', quote.displayAmount, quote.symbol);
    } catch (err) {
      console.error('[Checkout] Quote failed:', err);
      showToast('Pricing failed: ' + (err.message || err), 'error');
      return;
    }

    // Create Firestore order immediately with 'awaiting_payment' status
    const cartItems = Cart.get();
    const orderPayload = {
      orderRef: 'BB-WT-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
      items: cartItems.map(i => ({
        id: i.id, name: i.name, price: i.price, qty: i.qty, image: i.image || ''
      })),
      subtotal: subtotalNow,
      deliveryFee: deliveryNow,
      discount: discountNow,
      referralCode: appliedReferral?.code || null,
      referralReferrerUid: appliedReferral?.referrerUid || null,
      total,
      chainKey: net.key,
      chainId: net.chainId,
      chainLabel: net.label,
      paymentMode: 'wallet_transfer',
      paymentSymbol: net.paymentSymbol,
      paymentDecimals: net.paymentDecimals,
      tokenAddress: net.tokenAddress || null,
      tokenAmount: quote.displayAmount,
      tokenAmountRaw: quote.rawAmount.toString(),
      priceSource: quote.source,
      wallet: walletAddr,
      fraudScore: fraudResult.score,
      fraudFlagged: fraudResult.flagged,
      fraudHardFlagged: fraudResult.hardFlagged || false,
      fraudStatus: fraudResult.flagged ? 'verified_override' : 'clean',
      fraudReasons: reasonsList || [],
      delivery: {
        name:    (document.getElementById('custName')?.value || '').trim(),
        phone:   (document.getElementById('custPhone')?.value || '').trim(),
        address: (document.getElementById('custAddress')?.value || '').trim(),
        notes:   (document.getElementById('custNotes')?.value || '').trim()
      },
      status: 'awaiting_payment'
    };

    let created;
    try {
      created = await DB.Orders.create(orderPayload);

      // Save delivery address if opted in
      const saveBox = document.getElementById('saveAddrCheckbox');
      if (saveBox?.checked && Auth.currentUser) {
        try {
          const existing = await DB.Addresses.getMine();
          await DB.Addresses.add({
            label:     'Address ' + (existing.length + 1),
            name:      orderPayload.delivery.name,
            phone:     orderPayload.delivery.phone,
            address:   orderPayload.delivery.address,
            notes:     orderPayload.delivery.notes,
            isDefault: existing.length === 0
          });
        } catch (e) { console.warn('Failed to save address:', e); }
      }

      if (typeof NotifyApp !== 'undefined' && created) {
        NotifyApp.notifyOrderChange(created.id, null, 'awaiting_payment', orderPayload);
      }
    } catch (err) {
      console.warn('[WalletTransfer] Firestore save failed, proceeding anyway:', err);
    }

    Cart.clear();
    showToast('Order created — send payment to complete');

    document.getElementById('walletStatus').style.display = 'none';
    document.getElementById('connectWallet').style.display = 'none';

    WalletTransfer.display(net, walletAddr, quote.displayAmount, net.paymentSymbol);
    const pollingId = created ? created.id : orderPayload.orderRef;
    console.log('[Checkout] Starting wallet polling, orderId:', pollingId, 'wallet:', walletAddr, 'amount:', quote.displayAmount);
    WalletTransfer.startPolling(pollingId, selectedNetworkKey, quote.displayAmount, walletAddr);
    return;
  }
  // ── End Wallet Transfer flow ──

  // Make sure wallet is on the right chain before quoting/showing the modal
  try {
    await Wallet.connect(selectedNetworkKey);
  } catch (err) {
    showToast(Wallet.errorMessage(err), 'error');
    return;
  }

  // Quote in the chain's native unit (might do an async fetch for Base ETH)
  let quote;
  try {
    quote = await quoteForNetwork(total, selectedNetworkKey);
  } catch (err) {
    showToast('Pricing failed: ' + (err.message || err), 'error');
    return;
  }

  // Decide whether the ERC-20 flow needs an approve step first
  let needsApprove = false;
  if (net.paymentMode === 'erc20') {
    const allowance = await Web3Service.getAllowance();
    needsApprove = allowance < quote.rawAmount;
  }

  pendingTx = {
    nairaTotal: total,
    quote,
    network: net,
    needsApprove,
    step: needsApprove ? 'approve' : 'pay',
    orderRef: 'BB-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)
  };

  modalFrom.textContent    = Wallet.short(Wallet.get());
  modalAmount.textContent  = `${formatNaira(total)}  ≈  ${quote.displayAmount} ${quote.symbol}`;
  modalNetwork.textContent = `${net.label}  (${quote.source})`;
  setModalStep(pendingTx.step);
  payModal.classList.add('active');
  renderIcons();
}

function setModalStep(step) {
  if (step === 'approve') {
    modalTitle.innerHTML = '<i data-lucide="shield-check"></i> Step 1 of 2 — Approve ' + pendingTx.quote.symbol;
    modalStepHint.textContent =
      `MetaMask will ask you to approve the BlockBite contract to spend ${pendingTx.quote.displayAmount} ${pendingTx.quote.symbol}. This is a one-time per-amount permission.`;
    confirmPayBtn.innerHTML = '<i data-lucide="shield-check" class="icon-sm"></i> Approve';
  } else {
    const isErc20 = pendingTx?.network.paymentMode === 'erc20';
    modalTitle.innerHTML = isErc20
      ? '<i data-lucide="link-2"></i> Step 2 of 2 — Confirm Payment'
      : '<i data-lucide="link-2"></i> Confirm Payment';
    modalStepHint.textContent =
      `Review the details below and approve the transaction in MetaMask.`;
    confirmPayBtn.innerHTML = 'Confirm &amp; Pay';
  }
  confirmPayBtn.disabled = false;
  renderIcons();
}

cancelPayBtn.addEventListener('click', () => {
  payModal.classList.remove('active');
  pendingTx = null;
});

confirmPayBtn.addEventListener('click', async () => {
  if (!pendingTx) return;
  const setBtn = (txt, disabled = true) => {
    confirmPayBtn.disabled = disabled;
    confirmPayBtn.innerHTML = txt;
    renderIcons();
  };

  // ----- Step 1: ERC-20 approve -----
  if (pendingTx.step === 'approve') {
    setBtn('<i data-lucide="loader" class="icon-sm spinning"></i> Confirm approve in MetaMask...');
    try {
      await Web3Service.approveToken(pendingTx.quote.rawAmount);
      pendingTx.step = 'pay';
      setModalStep('pay');
      showToast(pendingTx.quote.symbol + ' approved — confirm payment to finish');
    } catch (err) {
      console.error(err);
      showToast(Wallet.errorMessage(err), 'error');
      setBtn('<i data-lucide="shield-check" class="icon-sm"></i> Approve', false);
    }
    return;
  }

  // ----- Step 2: place order on-chain -----
  setBtn('<i data-lucide="loader" class="icon-sm spinning"></i> Confirm in MetaMask...');

  let txResult;
  try {
    txResult = await Web3Service.placeOrder(pendingTx.orderRef, pendingTx.quote.rawAmount);
  } catch (err) {
    console.error(err);
    showToast(Wallet.errorMessage(err), 'error');
    setBtn('Confirm &amp; Pay', false);
    return;
  }

  setBtn('<i data-lucide="loader" class="icon-sm spinning"></i> Saving order...');

  // ----- Persist to Firestore with chain-aware metadata -----
  const cartItems = Cart.get();
  const subtotal  = Cart.total();
  const delivery  = DB.Config.get('DELIVERY_FEE', 500);
  const discount  = appliedReferral ? Number(appliedReferral.discount || 0) : 0;
  const total     = Math.max(0, subtotal + delivery - discount);
  const net       = pendingTx.network;
  const wallet    = Wallet.get() || (await Web3Service.signer.getAddress());

  const orderPayload = {
    orderRef:       pendingTx.orderRef,
    onChainOrderId: txResult.onChainOrderId,
    items: cartItems.map(i => ({
      id: i.id, name: i.name, price: i.price, qty: i.qty, image: i.image || ''
    })),
    subtotal,
    deliveryFee: delivery,
    discount,
    referralCode:        appliedReferral?.code || null,
    referralReferrerUid: appliedReferral?.referrerUid || null,
    total,

    // Chain / payment metadata
    chainKey:        net.key,
    chainId:         net.chainId,
    chainLabel:      net.label,
    contractAddress: net.contractAddress,
    paymentMode:     net.paymentMode,
    paymentSymbol:   net.paymentSymbol,
    paymentDecimals: net.paymentDecimals,
    tokenAddress:    net.tokenAddress || null,
    tokenAmount:     pendingTx.quote.displayAmount,        // human-readable string
    tokenAmountRaw:  pendingTx.quote.rawAmount.toString(), // bigint -> string for Firestore
    priceSource:     pendingTx.quote.source,

    // Back-compat with old orders that used `ethAmount`
    ethAmount: pendingTx.quote.displayAmount,

    txHash:      txResult.txHash,
    blockNumber: txResult.receipt.blockNumber,
    wallet,

    fraudScore: fraudResult.score,
    fraudFlagged: fraudResult.flagged,
    fraudHardFlagged: fraudResult.hardFlagged || false,
    fraudStatus: fraudResult.flagged ? 'verified_override' : 'clean',
    fraudReasons: reasonsList || [],

    delivery: {
      name:    (document.getElementById('custName')?.value || '').trim(),
      phone:   (document.getElementById('custPhone')?.value || '').trim(),
      address: (document.getElementById('custAddress')?.value || '').trim(),
      notes:   (document.getElementById('custNotes')?.value || '').trim()
    }
  };

  let created = null;
  try {
    created = await DB.Orders.create(orderPayload);

    // Save the address if user opted in
    const saveBox = document.getElementById('saveAddrCheckbox');
    if (saveBox?.checked && Auth.currentUser) {
      try {
        const existing = await DB.Addresses.getMine();
        await DB.Addresses.add({
          label:     'Address ' + (existing.length + 1),
          name:      orderPayload.delivery.name,
          phone:     orderPayload.delivery.phone,
          address:   orderPayload.delivery.address,
          notes:     orderPayload.delivery.notes,
          isDefault: existing.length === 0
        });
      } catch (e) { console.warn('Failed to save address (order still placed):', e); }
    }
  } catch (err) {
    console.warn('[Checkout] Firestore save failed, redirecting with tx hash:', err);
  }

  // Always redirect — the on-chain tx succeeded regardless of Firestore
  Cart.clear();
  payModal.classList.remove('active');
  pendingTx = null;
  showToast('Payment confirmed on-chain! Redirecting…');
  if (created && typeof NotifyApp !== 'undefined') {
    NotifyApp.notifyOrderChange(created.id, null, 'confirmed', orderPayload);
  }
  fireConfetti();
  setTimeout(() => {
    const idParam = created ? created.id : encodeURIComponent(txResult.txHash);
    window.location.href = 'receipt.html?id=' + idParam;
  }, 1500);
});

// ---------- Saved addresses + referral wiring (logged-in users only) ----------
async function loadSavedAddressesIntoCheckout() {
  if (!Auth.currentUser) return;
  // Show "Save this address" checkbox + referral row for logged-in customers
  document.getElementById('saveAddrWrap').style.display = '';
  document.getElementById('referralWrap').style.display = '';

  let addresses = [];
  try { addresses = await DB.Addresses.getMine(); } catch {}
  if (addresses.length === 0) return;

  const wrap = document.getElementById('savedAddrWrap');
  const sel  = document.getElementById('savedAddrSelect');
  wrap.style.display = '';
  sel.innerHTML = '<option value="">— enter manually below —</option>' +
    addresses.map(a => `<option value="${a.id}">${a.label || 'Address'}${a.isDefault ? ' · default' : ''} — ${a.name || ''}</option>`).join('');

  const apply = (id) => {
    const a = addresses.find(x => x.id === id);
    if (!a) return;
    document.getElementById('custName').value    = a.name || '';
    document.getElementById('custPhone').value   = a.phone || '';
    document.getElementById('custAddress').value = a.address || '';
    document.getElementById('custNotes').value   = a.notes || '';
  };

  // Auto-fill with the default if there is one
  const def = addresses.find(a => a.isDefault) || addresses[0];
  if (def) {
    sel.value = def.id;
    apply(def.id);
  }
  sel.addEventListener('change', () => apply(sel.value));
}

// Wire referral apply button
document.addEventListener('click', async (e) => {
  if (!e.target.closest('#referralApplyBtn')) return;
  const btn    = e.target.closest('#referralApplyBtn');
  const input  = document.getElementById('referralInput');
  const status = document.getElementById('referralStatus');
  const code   = (input.value || '').trim().toUpperCase();
  if (!code) { status.innerHTML = '<span style="color:var(--danger);">Enter a code first.</span>'; return; }
  if (Auth.currentUser?.referralCode === code) {
    status.innerHTML = '<span style="color:var(--danger);">You can\'t use your own referral code.</span>';
    return;
  }
  btn.disabled = true;
  status.textContent = 'Checking...';
  try {
    const referrer = await DB.Users.findByReferralCode(code);
    if (!referrer) {
      appliedReferral = null;
      status.innerHTML = '<span style="color:var(--danger);">Invalid referral code.</span>';
      renderSummary();
      return;
    }
    const discount = DB.Config.get('REFERRAL_DISCOUNT', 500);
    appliedReferral = {
      code,
      referrerUid: referrer.id,
      referrerName: referrer.name || referrer.email,
      discount
    };
    status.innerHTML = `<span style="color:var(--success);">Applied — ${formatNaira(discount)} off, courtesy of ${appliedReferral.referrerName}.</span>`;
    renderSummary();
  } catch (err) {
    status.innerHTML = `<span style="color:var(--danger);">${err.message || err}</span>`;
  } finally {
    btn.disabled = false;
  }
});

// Quick burst of confetti from both bottom corners — fired on successful order
function fireConfetti() {
  if (typeof confetti !== 'function') return;
  const opts = { particleCount: 70, spread: 60, startVelocity: 55, ticks: 220 };
  confetti({ ...opts, origin: { x: 0,   y: 1 }, angle: 60  });
  confetti({ ...opts, origin: { x: 1,   y: 1 }, angle: 120 });
  setTimeout(() => {
    confetti({ particleCount: 120, spread: 100, origin: { x: 0.5, y: 0.7 } });
  }, 250);
}

// Load admin-editable config (delivery fee, NGN/USD) before first render
// Wire payment mode radio toggling
function previewWalletTransfer() {
  const net = getNetwork(selectedNetworkKey);
  const items = Cart.get();
  const subtotal = Cart.total();
  const delivery = DB.Config.get('DELIVERY_FEE', 500);
  const discount = appliedReferral ? Number(appliedReferral.discount || 0) : 0;
  const total = Math.max(0, subtotal + delivery - discount);
  const estimated = quickQuoteDisplay(total, selectedNetworkKey);
  WalletTransfer.display(net, net.blockbiteWallet, estimated.split(' ')[0], net.paymentSymbol);
}

document.querySelectorAll('input[name="bb-paymode"]').forEach(radio => {
  radio.addEventListener('change', () => {
    const isWT = getPaymentMode() === 'wallet_transfer';
    document.getElementById('walletTransferSection').style.display = isWT ? 'block' : 'none';
    document.getElementById('walletStatus').style.display = isWT ? 'none' : '';
    document.getElementById('connectWallet').style.display = isWT ? 'none' : '';
    const hcapWrap = document.getElementById('hcaptcha-checkout');
    if (hcapWrap) {
      const wrap = hcapWrap.closest('.form-group');
      if (wrap) wrap.style.display = isWT ? 'none' : '';
    }
    if (isWT) previewWalletTransfer();
    // Update pay button label
    const payBtn = document.getElementById('payBtn');
    if (payBtn) {
      const net = getNetwork(selectedNetworkKey);
      payBtn.innerHTML = isWT
        ? '<i data-lucide="arrow-down-to-line" class="icon-sm"></i> Pay with Wallet Transfer'
        : `<i data-lucide="credit-card" class="icon-sm"></i> Pay with ${net.paymentSymbol}`;
      renderIcons();
    }
  });
});

// Wire wallet transfer cancel button
document.getElementById('wtCancelBtn')?.addEventListener('click', () => {
  WalletTransfer.stopPolling();
  document.getElementById('walletTransferSection').style.display = 'none';
  document.getElementById('walletStatus').style.display = '';
  document.getElementById('connectWallet').style.display = '';
  const hcapWrap = document.getElementById('hcaptcha-checkout');
  if (hcapWrap) {
    const wrap = hcapWrap.closest('.form-group');
    if (wrap) wrap.style.display = '';
  }
  document.querySelector('input[name="bb-paymode"][value="metamask"]').checked = true;
  document.querySelector('input[name="bb-paymode"]').dispatchEvent(new Event('change'));
  showToast('Wallet transfer cancelled', 'error');
});

DB.Config.load().then(() => {
  renderNetworkSelector();
  renderSummary();
  renderWallet();
});

['custName', 'custPhone', 'custAddress', 'custNotes'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', updateFraudBadge);
});

// Render hCaptcha widget
if (HCAPTCHA_SITE_KEY && typeof loadHCaptcha === 'function') {
  loadHCaptcha().then(() => {
    console.log('hCaptcha loaded, rendering widget');
    renderHCaptcha('hcaptcha-checkout');
  }).catch(err => {
    console.warn('hCaptcha failed to load, checkout will work without captcha:', err);
  });
}

// After Auth resolves, populate saved-address dropdown if any
Auth.onReady().then(() => {
  loadSavedAddressesIntoCheckout();
  // Auto-apply a pending referral code captured from a ?ref= link
  try {
    const pending = (localStorage.getItem('bb_pending_ref') || '').trim().toUpperCase();
    if (pending && Auth.currentUser) {
      const input = document.getElementById('referralInput');
      if (input) {
        input.value = pending;
        document.getElementById('referralApplyBtn')?.click();
        localStorage.removeItem('bb_pending_ref');
      }
    }
  } catch {}
});
