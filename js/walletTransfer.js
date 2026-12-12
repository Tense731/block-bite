/* =========================================
   Wallet Transfer — display BlockBite wallet
   address, generate QR code, poll for
   incoming on-chain payment.

   Detection strategy:
     1. If MetaMask is installed → use window.ethereum
        provider (zero CORS issues, local IPC).
     2. Otherwise → raw fetch to RPC (may fail in
        some browsers due to CORS).
   No archive-node required — snapshots balance
   at poll start, compares against latest.
   ========================================= */

const WalletTransfer = {
  _pollTimer: null,
  _orderId: null,
  _networkKey: null,
  _walletAddress: null,
  _expectedAmount: null,
  _network: null,

  /** Extra public RPCs per network (fallbacks). */
  _fallbackRPCs: {
    sepolia: [
      'https://rpc.sepolia.org',
      'https://ethereum-sepolia-rpc.publicnode.com',
      'https://1rpc.io/sepolia'
    ],
    bsc: [
      'https://bsc-rpc.publicnode.com',
      'https://bsc-dataseed1.binance.org'
    ],
    base: [
      'https://mainnet.base.org',
      'https://base.llamarpc.com'
    ]
  },

  /** Try to use MetaMask's provider for RPC — bypasses CORS completely. */
  async _rpcViaMetaMask(method, params) {
    if (typeof window !== 'undefined' && window.ethereum && window.ethereum.request) {
      return await window.ethereum.request({ method, params });
    }
    return undefined;
  },

  /** Pick the first RPC URL that responds to eth_blockNumber via fetch. */
  async _pickRPC(networkKey) {
    const net = getNetwork(networkKey);
    const candidates = [net.chainParams.rpcUrls[0], ...(this._fallbackRPCs[networkKey] || [])];
    for (const rpc of candidates) {
      try {
        const res = await fetch(rpc, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', method: 'eth_blockNumber', params: [], id: 1 })
        });
        const j = await res.json();
        if (j.result) return rpc;
      } catch (_) { /* try next */ }
    }
    return candidates[0];
  },

  /** Make a raw JSON-RPC call via fetch. */
  async _rpcFetch(rpcUrl, method, params) {
    const res = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method, params, id: Date.now() })
    });
    const json = await res.json();
    if (json.error) throw new Error(json.error.message || 'RPC error');
    return json.result;
  },

  /** Get native balance from the specific network's RPC. */
  async _getBalance(address, rpcUrl) {
    if (!rpcUrl) throw new Error('No RPC URL');
    var hex = await this._rpcFetch(rpcUrl, 'eth_getBalance', [address, 'latest']);
    return BigInt(hex);
  },

  /** Get ERC-20 balanceOf from the specific network's RPC. */
  async _getERC20Balance(tokenAddress, holderAddress, rpcUrl) {
    if (!rpcUrl) throw new Error('No RPC URL');
    var paddedHolder = '0x' + holderAddress.slice(2).toLowerCase().padStart(64, '0');
    var data = '0x70a08231' + paddedHolder;
    var result = await this._rpcFetch(rpcUrl, 'eth_call', [
      { to: tokenAddress, data }, 'latest'
    ]);
    return BigInt(result);
  },

  /** Show the wallet address, QR code, and expected amount. */
  display(network, address, amount, symbol) {
    const section = document.getElementById('walletTransferSection');
    const addrEl  = document.getElementById('wtAddress');
    const amtEl   = document.getElementById('wtAmount');
    const qrEl    = document.getElementById('wtQrCanvas');
    const noteEl  = document.getElementById('wtNote');
    const badgeEl = document.getElementById('wtNetworkBadge');
    if (!section) return;

    this._walletAddress = address;
    this._expectedAmount = amount;
    this._network = network;

    addrEl.textContent = address;
    amtEl.textContent  = amount + ' ' + symbol;
    section.style.display = 'block';

    if (badgeEl) badgeEl.textContent = network.label;

    if (noteEl) {
      noteEl.textContent = 'Send exactly ' + amount + ' ' + symbol + ' to the address above on ' + network.label + '. Payment is detected automatically.';
    }

    if (typeof QRCode !== 'undefined') {
      qrEl.innerHTML = '';
      new QRCode(qrEl, {
        text: address,
        width: 150,
        height: 150,
        colorDark: '#ffffff',
        colorLight: '#1a1a2e',
        correctLevel: QRCode.CorrectLevel.H
      });
    }

    var copyBtn = document.getElementById('wtCopyBtn');
    if (copyBtn) {
      copyBtn.onclick = function() {
        navigator.clipboard.writeText(address).then(function() {
          copyBtn.classList.add('copied');
          copyBtn.innerHTML = '<i data-lucide="check" class="icon-xs"></i> Copied!';
          if (typeof renderIcons === 'function') renderIcons();
          setTimeout(function() {
            copyBtn.classList.remove('copied');
            copyBtn.innerHTML = '<i data-lucide="copy" class="icon-xs"></i> Copy';
            if (typeof renderIcons === 'function') renderIcons();
          }, 2000);
        }).catch(function() {
          var ta = document.createElement('textarea');
          ta.value = address;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          copyBtn.classList.add('copied');
          copyBtn.innerHTML = '<i data-lucide="check" class="icon-xs"></i> Copied!';
          if (typeof renderIcons === 'function') renderIcons();
          setTimeout(function() {
            copyBtn.classList.remove('copied');
            copyBtn.innerHTML = '<i data-lucide="copy" class="icon-xs"></i> Copy';
            if (typeof renderIcons === 'function') renderIcons();
          }, 2000);
        });
      };
    }
  },

  /** Start polling for the incoming transfer. */
  async startPolling(orderId, networkKey, expectedAmount, walletAddress) {
    this.stopPolling();
    this._orderId = orderId;
    this._networkKey = networkKey;
    this._walletAddress = walletAddress;
    this._expectedAmount = expectedAmount;
    this._network = getNetwork(networkKey);

    var self = this;
    var net = this._network;
    var decimals = net.paymentDecimals;
    var rawExpected;
    try {
      rawExpected = ethers.parseUnits(String(expectedAmount), decimals);
    } catch (e) {
      console.error('[WalletTransfer] Failed to parse expected amount:', expectedAmount, e);
      var statusEl = document.getElementById('wtStatus');
      if (statusEl) {
        statusEl.className = 'wt-status-wrap wt-status-error';
        statusEl.innerHTML = '<i data-lucide="alert-circle" class="icon-sm" style="flex-shrink:0;"></i> Amount parse error. Please refresh.';
        if (typeof renderIcons === 'function') renderIcons();
      }
      return;
    }

    var statusEl = document.getElementById('wtStatus');
    var checkCount = 0;

    // Always find a working RPC for the correct network
    var rpc = null;
    try {
      rpc = await this._pickRPC(networkKey);
      console.log('[WalletTransfer] Using RPC:', rpc, 'for', networkKey);
    } catch (e) {
      console.error('[WalletTransfer] Could not find working RPC', e);
    }

    // Snapshot starting balance (retry up to 3 times)
    var startBalance = null;
    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        if (net.paymentMode === 'erc20' && net.tokenAddress) {
          startBalance = await this._getERC20Balance(net.tokenAddress, walletAddress, rpc);
        } else {
          startBalance = await this._getBalance(walletAddress, rpc);
        }
        console.log('[WalletTransfer] Starting balance:', startBalance.toString());
        break;
      } catch (e) {
        console.warn('[WalletTransfer] Balance snapshot attempt ' + (attempt + 1) + ' failed:', e);
        if (statusEl) {
          statusEl.className = 'wt-status-wrap';
          statusEl.innerHTML = '<span class="wt-dot"></span> Connecting to blockchain... (attempt ' + (attempt + 1) + '/3)';
        }
        if (attempt < 2) await new Promise(function(r) { setTimeout(r, 2000); });
      }
    }
    if (startBalance === null) {
      console.error('[WalletTransfer] Could not read starting balance after 3 attempts');
      if (statusEl) {
        statusEl.className = 'wt-status-wrap wt-status-error';
        statusEl.innerHTML = '<i data-lucide="alert-circle" class="icon-sm" style="flex-shrink:0;"></i> Could not connect to blockchain. Check your network and refresh.';
        if (typeof renderIcons === 'function') renderIcons();
      }
      return;
    }

    var poll = async function() {
      checkCount++;
      try {
        var latest;
        if (net.paymentMode === 'erc20' && net.tokenAddress) {
          latest = await self._getERC20Balance(net.tokenAddress, walletAddress, rpc);
        } else {
          latest = await self._getBalance(walletAddress, rpc);
        }

        var elapsed = checkCount * 5;
        var m = Math.floor(elapsed / 60);
        var s = elapsed % 60;

        if (statusEl) {
          statusEl.className = 'wt-status-wrap';
          statusEl.innerHTML = '<span class="wt-dot"></span> Monitoring for payment... (' + m + 'm ' + s + 's)';
        }

        console.log('[WalletTransfer] check #' + checkCount, 'latest:', latest.toString(), 'start:', startBalance.toString(), 'expected:', rawExpected.toString());

        if (latest >= startBalance + rawExpected) {
          self._onPaymentDetected(orderId, walletAddress);
        } else if (checkCount >= 360) {
          if (statusEl) {
            statusEl.className = 'wt-status-wrap wt-status-error';
            statusEl.innerHTML = '<i data-lucide="alert-circle" class="icon-sm" style="flex-shrink:0;"></i> Timed out after 30 min. Contact support.';
            if (typeof renderIcons === 'function') renderIcons();
          }
          self.stopPolling();
        }
      } catch (err) {
        console.warn('[WalletTransfer] poll error:', err);
        if (statusEl) {
          statusEl.className = 'wt-status-wrap';
          statusEl.innerHTML = '<span class="wt-dot"></span> Retrying... (check #' + checkCount + ')';
        }
      }
    };

    console.log('[WalletTransfer] Starting polling for', walletAddress, 'on', net.label, 'every 5s');
    await poll();
    this._pollTimer = setInterval(poll, 5000);
  },

  /** Called when the on-chain payment is detected. */
  async _onPaymentDetected(orderId, walletAddress) {
    this.stopPolling();
    console.log('[WalletTransfer] Payment detected for order', orderId);

    var statusEl = document.getElementById('wtStatus');
    if (statusEl) {
      statusEl.className = 'wt-status-wrap wt-status-success';
      statusEl.innerHTML = '<i data-lucide="loader" class="icon-sm spinning" style="flex-shrink:0;"></i> Payment detected! Redirecting...';
      if (typeof renderIcons === 'function') renderIcons();
    }

    try { await DB.Orders.updateStatus(orderId, 'confirmed'); } catch (err) {
      console.warn('[WalletTransfer] Firestore update failed:', err);
    }

    var section = document.getElementById('walletTransferSection');
    if (section) {
      section.className = 'wt-section';
      section.innerHTML =
        '<div class="wt-success">' +
          '<i data-lucide="check-circle-2" class="wt-success-icon"></i>' +
          '<div class="wt-success-title">Payment Confirmed!</div>' +
          '<div class="wt-success-text">Redirecting to receipt...</div>' +
        '</div>';
      if (typeof renderIcons === 'function') renderIcons();
    }

    showToast('Payment detected — order confirmed!');
    if (typeof confetti === 'function') {
      var opts = { particleCount: 70, spread: 60, startVelocity: 55, ticks: 220 };
      confetti(Object.assign({}, opts, { origin: { x: 0, y: 1 }, angle: 60 }));
      confetti(Object.assign({}, opts, { origin: { x: 1, y: 1 }, angle: 120 }));
    }
    setTimeout(function() {
      window.location.href = 'receipt.html?id=' + encodeURIComponent(orderId);
    }, 2000);
  },

  stopPolling() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
  }
};
