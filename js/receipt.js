/* Receipt page: load order from Firestore by ?id= and render it as a printable receipt. */

const receiptBody = document.getElementById('receiptBody');
const printBtn    = document.getElementById('printBtn');
const shareBtn    = document.getElementById('shareBtn');
const etherscanBtn = document.getElementById('etherscanBtn');

function showLoading() {
  if (!receiptBody) return;
  receiptBody.innerHTML = `
    <div class="empty-state">
      <div class="icon"><i data-lucide="loader" class="icon-2xl spinning"></i></div>
      <h3>Loading receipt…</h3>
    </div>`;
  renderIcons();
}

function showError(msg) {
  if (!receiptBody) return;
  receiptBody.innerHTML = `
    <div class="empty-state">
      <div class="icon"><i data-lucide="file-x" class="icon-2xl" style="color:var(--danger);"></i></div>
      <h3>Receipt not found</h3>
      <p>${esc(msg)}</p>
      <a href="orders.html" class="btn btn-primary" style="margin-top:1rem;">Go to Orders</a>
    </div>`;
  renderIcons();
}

function statusLabel(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Unknown';
}

function renderReceipt(order) {
  const subtotal = order.subtotal ?? (order.total - (order.deliveryFee || 0));
  const delivery = order.deliveryFee ?? 0;
  const total    = order.total;

  const dateStr  = formatOrderDate(order.createdAt);
  const fullTime = order.createdAt?.toDate?.()?.toLocaleString?.() || dateStr;

  // Pre-multichain orders default to Sepolia/native ETH.
  const chainKey      = order.chainKey || 'sepolia';
  const net           = getNetwork(chainKey);
  const paySymbol     = order.paymentSymbol || 'ETH';
  const payAmount     = order.tokenAmount || order.ethAmount;
  const contractAddr  = order.contractAddress || net.contractAddress;

  receiptBody.innerHTML = `
    <div class="receipt-card" id="printArea">
      <!-- Header -->
      <div class="receipt-head">
        <div class="receipt-brand">
          <i data-lucide="utensils-crossed" class="icon-xl"></i>
          <div>
            <h1>BlockBite</h1>
            <p>Decentralized Food Ordering</p>
          </div>
        </div>
        <div class="receipt-status status-badge status-${esc(order.status)}">
          ${statusLabel(order.status)}
        </div>
      </div>

      <div class="receipt-divider"></div>

      <!-- Title + IDs -->
      <div class="receipt-title-row">
        <div>
          <h2>Order Receipt</h2>
          <p class="muted">Thank you for your purchase!</p>
        </div>
        <div class="receipt-meta">
          <div><strong>Order ID:</strong> <span class="mono">${esc(order.id)}</span></div>
          <div><strong>Date:</strong> ${esc(fullTime)}</div>
          ${order.onChainOrderId
            ? `<div><strong>On-chain ID:</strong> <span class="mono" style="color:var(--accent);">#${esc(order.onChainOrderId)}</span></div>`
            : ''}
        </div>
      </div>

      <div class="receipt-divider"></div>

      <!-- Customer + Delivery -->
      <div class="receipt-grid-2">
        <div>
          <h4 class="receipt-section-title"><i data-lucide="user" class="icon-sm"></i> Customer</h4>
          <p>${esc(order.userName) || '—'}</p>
          <p class="muted">${esc(order.userEmail) || ''}</p>
        </div>
        <div>
          <h4 class="receipt-section-title"><i data-lucide="map-pin" class="icon-sm"></i> Delivery</h4>
          <p>${esc(order.delivery?.name) || '—'}</p>
          <p class="muted">${esc(order.delivery?.phone) || ''}</p>
          <p class="muted">${esc(order.delivery?.address) || ''}</p>
          ${order.delivery?.notes
            ? `<p class="muted" style="font-style:italic; margin-top:0.5rem;">"${esc(order.delivery.notes)}"</p>`
            : ''}
        </div>
      </div>

      <div class="receipt-divider"></div>

      <!-- Items -->
      <h4 class="receipt-section-title"><i data-lucide="utensils" class="icon-sm"></i> Order Items</h4>
      <div class="table-responsive">
        <table class="receipt-items-table">
          <thead>
            <tr>
              <th>Item</th>
              <th style="text-align:center;">Qty</th>
              <th style="text-align:right;">Price</th>
              <th style="text-align:right;">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${(order.items || []).map(i => `
              <tr>
                <td>${esc(i.name)}</td>
                <td style="text-align:center;">${i.qty}</td>
                <td style="text-align:right;">${formatNaira(i.price)}</td>
                <td style="text-align:right;">${formatNaira(i.price * i.qty)}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>

      <!-- Totals -->
      <div class="receipt-totals">
        <div class="receipt-total-row">
          <span>Subtotal</span>
          <span>${formatNaira(subtotal)}</span>
        </div>
        <div class="receipt-total-row">
          <span>Delivery Fee</span>
          <span>${formatNaira(delivery)}</span>
        </div>
        <div class="receipt-total-row receipt-total-final">
          <span>TOTAL</span>
          <span>${formatNaira(total)}</span>
        </div>
        ${payAmount
          ? `<div class="receipt-total-row receipt-eth">
               <span>Paid in crypto</span>
               <span>${payAmount} ${esc(paySymbol)}</span>
             </div>` : ''}
      </div>

      <div class="receipt-divider"></div>

      <!-- Blockchain proof -->
      <div class="receipt-blockchain">
        <h4 class="receipt-section-title">
          <i data-lucide="link-2" class="icon-sm"></i> Blockchain Proof
        </h4>
        <div class="proof-row">
          <span class="proof-label">Network</span>
          <span class="proof-value">${esc(net.label)}</span>
        </div>
        ${order.tokenAddress ? `
          <div class="proof-row">
            <span class="proof-label">Payment Token</span>
            <a class="proof-value mono" href="${esc(explorerAddrUrl(chainKey, order.tokenAddress))}" target="_blank"
               style="color:var(--accent); text-decoration:underline;">
              ${esc(paySymbol)} (${esc(order.tokenAddress)})
            </a>
          </div>` : ''}
        <div class="proof-row">
          <span class="proof-label">Customer Wallet</span>
          <span class="proof-value mono">${esc(order.wallet) || '—'}</span>
        </div>
        ${order.txHash ? `
          <div class="proof-row">
            <span class="proof-label">Transaction</span>
            <a class="proof-value mono" href="${esc(explorerTxUrl(chainKey, order.txHash))}" target="_blank"
               style="color:var(--accent); text-decoration:underline; word-break:break-all;">
              ${esc(order.txHash)}
            </a>
          </div>` : ''}
        ${order.blockNumber ? `
          <div class="proof-row">
            <span class="proof-label">Block</span>
            <span class="proof-value mono">#${esc(order.blockNumber)}</span>
          </div>` : ''}
        <div class="proof-row">
          <span class="proof-label">Smart Contract</span>
          <a class="proof-value mono" href="${esc(explorerAddrUrl(chainKey, contractAddr))}" target="_blank"
             style="color:var(--accent); text-decoration:underline;">
            ${esc(contractAddr)}
          </a>
        </div>
      </div>

      <div class="receipt-divider"></div>

      <!-- Footer -->
      <div class="receipt-foot">
        <p>This receipt is cryptographically secured on the blockchain.</p>
        <p class="muted">Verify any time at ${net.explorer.replace(/^https?:\/\//, '')} · BlockBite © 2026</p>
      </div>
    </div>`;

  // Hook up explorer button if there's a tx
  if (order.txHash && etherscanBtn) {
    etherscanBtn.href = explorerTxUrl(chainKey, order.txHash);
    etherscanBtn.style.display = 'inline-flex';
    const label = document.getElementById('etherscanBtnLabel');
    if (label) label.textContent = `View on ${net.explorer.replace(/^https?:\/\//, '')}`;
  }

  renderIcons();

  // Mount the order chat once we know who the order belongs to
  mountOrderChat(order);
  populateFlexCard(order);
}

// Populate the hidden shareable flex card
function populateFlexCard(order) {
  const card = document.getElementById('receiptFlexCard');
  if (!card) return;

  // Order ID (shortened)
  const orderIdEl = document.getElementById('flexOrderId');
  if (orderIdEl) orderIdEl.textContent = order.id?.substring(0, 8) || '';

  // Items
  const itemsEl = document.getElementById('flexItems');
  if (itemsEl && order.items?.length > 0) {
    itemsEl.innerHTML = order.items.map(i => `
      <div class="flex-item">
        <span>
          <span class="flex-item-name">${i.name}</span>
          <span class="flex-item-qty">× ${i.qty}</span>
        </span>
        <span class="flex-item-price">${formatNaira(i.price * i.qty)}</span>
      </div>
    `).join('');
  }

  // Total
  const totalEl = document.getElementById('flexTotal');
  if (totalEl) totalEl.textContent = formatNaira(order.total || 0);

  // Crypto amount
  const cryptoEl = document.getElementById('flexCrypto');
  if (cryptoEl) {
    const amt = order.tokenAmount || order.ethAmount;
    const sym = order.paymentSymbol || 'ETH';
    cryptoEl.textContent = amt ? `${amt} ${sym}` : sym;
  }

  // Tx Hash
  const txEl = document.getElementById('flexTxHash');
  if (txEl) txEl.textContent = order.txHash ? `Tx: ${order.txHash}` : 'Tx: Pending';

  // Network
  const netEl = document.getElementById('flexNetwork');
  if (netEl) netEl.textContent = getNetwork(order.chainKey || 'sepolia')?.label || '';
}

// ---------- BlockBite Assistant — pattern-based auto-replies with order context ----------
const BOT = {
  // Friendly stage descriptions used in status answers
  STAGE_BLURB: {
    confirmed:  "We've received it and the restaurant will start preparing it shortly.",
    preparing:  "It's being prepared right now — usually about 25 minutes from confirmation.",
    delivered:  "It was delivered already. Hope it was great!",
    cancelled:  "This order was cancelled and the funds were refunded to your wallet."
  },

  /** Decide what the bot should say in response to `text` for this `order`. */
  respond(text, order) {
    const lc       = (text || '').toLowerCase().trim();
    const status   = order.status || 'confirmed';
    const itemList = (order.items || []).map(i => `${i.name} × ${i.qty}`).join(', ');
    const total    = '₦' + (order.total || 0).toLocaleString();
    const paySym   = order.paymentSymbol || 'ETH';
    const payAmt   = order.tokenAmount || order.ethAmount || '?';
    const chain    = order.chainLabel || 'Sepolia';
    const txShort  = order.txHash ? `${order.txHash.slice(0, 10)}…${order.txHash.slice(-6)}` : 'pending confirmation';

    // Greetings
    if (/^(hi|hello|hey|yo|hola|good (morning|afternoon|evening))\b/.test(lc)) {
      return `Hi! I'm BlockBite Assistant. I can answer about your order's status, items, payment, or cancellation. What would you like to know?`;
    }

    // Status / where / ETA
    if (/(where|status|track|update|how (long|much longer)|eta|when|arrive|deliver|ready|coming|come)/.test(lc)) {
      return `Your order is currently *${status}*. ${this.STAGE_BLURB[status] || ''}`;
    }

    // What did I order?
    if (/(what|which|item|order(ed)?|food|meal|got)/.test(lc)) {
      return `You ordered: ${itemList || '(no items)'}. Subtotal makes up most of your ${total} total.`;
    }

    // Payment
    if (/(pay|paid|cost|price|total|amount|bill|charge|how much|spent)/.test(lc)) {
      return `Total: ${total} (paid as ${payAmt} ${paySym} on ${chain}). Tx hash: ${txShort}.`;
    }

    // Cancel / refund
    if (/(cancel|refund|return|stop|undo)/.test(lc)) {
      if (status === 'cancelled')  return 'This order is already cancelled — your refund went back to your wallet on-chain.';
      if (status === 'delivered')  return "This order was delivered already so it can't be cancelled. If something was wrong, type 'human' and our team will look into it.";
      return `Yes — ${status} orders can still be cancelled. The smart contract refunds your ${paySym} from escrow back to your wallet automatically. I've flagged this for the team — type 'human' if you want me to escalate it now.`;
    }

    // Thanks
    if (/(thanks|thank you|thx|cheers|appreciate|gracias)/.test(lc)) {
      return "You're welcome! Anything else I can help with?";
    }

    // Escalate to human
    if (/(human|agent|person|talk|real|manager|owner|staff|representative)/.test(lc)) {
      return "Got it — I've flagged this for the team. They'll reply here as soon as they can. For anything urgent, the WhatsApp button at the bottom-right reaches us faster.";
    }

    // Blockchain explainer
    if (/(chain|blockchain|crypto|wallet|tx|hash|escrow|smart contract|ethereum|usdt|bsc|base|sepolia)/.test(lc)) {
      return `Your payment is held in escrow on ${chain} until the restaurant marks the order delivered. Then the smart contract releases the funds automatically — no middleman holds your money. You can verify the tx on-chain: ${txShort}.`;
    }

    // Address / delivery details
    if (/(address|deliver to|where to|location|courier|driver)/.test(lc)) {
      const a = order.delivery?.address || '(no address on file)';
      return `Delivering to: ${a}. If anything's wrong, reply with the corrected address and the team will fix it before dispatch.`;
    }

    // Help menu
    if (/^(help|menu|commands|options|\?)/.test(lc)) {
      return `I can answer:\n• Status / ETA — "where is my order?"\n• Items — "what did I order?"\n• Payment — "how much did I pay?"\n• Cancellation — "can I cancel?"\n• Or type "human" to talk to the team.`;
    }

    // Fallback
    return "I'm not sure how to answer that — but a human will follow up shortly. For anything urgent, please use the WhatsApp button at the bottom-right.";
  }
};

// Returns true if a real human (admin) replied within the last `windowMs`.
// Used so the bot doesn't talk over a live human conversation.
function _adminRepliedRecently(messages, windowMs = 60_000) {
  const now = Date.now();
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    const ts = m.createdAt?.toDate?.()?.getTime?.() || 0;
    if (m.role === 'admin' && (now - ts) < windowMs) return true;
    if ((now - ts) > windowMs) break;
  }
  return false;
}

// ---------- Order chat ----------
let _chatUnsub = null;
let _lastBotReplyTo = null;   // id of the last customer message we already replied to
let _chatReady = false;        // true after the first snapshot has been processed
async function mountOrderChat(order) {
  await Auth.onReady();
  const wrap = document.getElementById('receiptChatWrap');
  if (!wrap) return;
  // Only show chat to the order's owner OR an admin
  const isOwner = Auth.currentUser && Auth.currentUser.uid === order.userId;
  const isAdmin = Auth.currentUser && Auth.currentUser.role === 'admin';
  console.log('[Chat] mountOrderChat — isOwner:', isOwner, 'isAdmin:', isAdmin, 'order.userId:', order.userId, 'currentUid:', Auth.currentUser?.uid);
  if (!isOwner && !isAdmin) return;

  wrap.style.display = '';
  wrap.innerHTML = `
    <div class="chat-panel">
      <h4><i data-lucide="message-square" class="icon-sm"></i> Order chat</h4>
      <div id="chatThread" class="chat-thread">
        <div class="chat-empty">Loading messages...</div>
      </div>
      <form id="chatForm" class="chat-form">
        <input id="chatInput" class="form-control" type="text" placeholder="${isAdmin ? 'Reply to customer...' : 'Send a note to the restaurant...'}" maxlength="500" />
        <button class="btn btn-primary" type="submit">
          <i data-lucide="send" class="icon-sm"></i>
        </button>
      </form>
    </div>`;
  renderIcons();

  const thread = document.getElementById('chatThread');
  const form   = document.getElementById('chatForm');
  const input  = document.getElementById('chatInput');

  // Reset state for this mount
  _lastBotReplyTo = null;
  _chatReady = false;

  // Live subscribe
  if (_chatUnsub) _chatUnsub();
  _chatUnsub = DB.Messages.listen(order.id, (msgs) => {
    if (msgs.length === 0) {
      thread.innerHTML = `<div class="chat-empty">No messages yet.${isAdmin ? '' : ' Send a note about your order.'}</div>`;
      _chatReady = true;
      return;
    }
    thread.innerHTML = msgs.map(m => {
      const fromMe = m.senderId === Auth.currentUser?.uid;
      const sideClass = fromMe ? 'from-me' : 'from-them';
      const botClass  = m.role === 'bot' ? ' is-bot' : '';
      const who = fromMe ? 'You' : (m.senderName || (m.role === 'admin' ? 'Restaurant' : 'Customer'));
      return `
        <div class="chat-bubble ${sideClass}${botClass}">
          <div class="who">${m.role === 'bot' ? '<i data-lucide="bot" class="icon-xs"></i> ' : ''}${who}</div>
          <div>${esc(m.text || '')}</div>
        </div>`;
    }).join('');
    thread.scrollTop = thread.scrollHeight;
    renderIcons();

    // On the very first snapshot, seed _lastBotReplyTo so we don't re-reply to
    // customer messages that already have a bot response earlier in the thread.
    if (!_chatReady) {
      _chatReady = true;
      // Walk backwards: if the last message is a bot reply, find the customer
      // message it was replying to and mark it as handled.
      if (msgs.length >= 2) {
        const last = msgs[msgs.length - 1];
        if (last.role === 'bot') {
          // The bot's last reply — find the most recent customer message before it
          for (let i = msgs.length - 2; i >= 0; i--) {
            if (msgs[i].role === 'customer' && msgs[i].senderId === Auth.currentUser?.uid) {
              _lastBotReplyTo = msgs[i].id;
              break;
            }
            // Stop if we hit an admin message (conversation context changed)
            if (msgs[i].role === 'admin') break;
          }
        }
      }
    }

    // ----- Auto-reply -----
    // Only the order owner's own browser triggers auto-reply (avoids double posting).
    // The role check on `last.message` ensures admin replies don't trigger bot responses.
    if (isOwner) {
      const last = msgs[msgs.length - 1];
      if (
        last &&
        last.role === 'customer' &&
        last.senderId === Auth.currentUser?.uid &&
        last.id !== _lastBotReplyTo &&
        !_adminRepliedRecently(msgs)
      ) {
        console.log('[Bot] Triggering auto-reply for:', last.text?.substring(0, 50));
        _lastBotReplyTo = last.id;
        const reply = BOT.respond(last.text, order);
        // Slight delay so it feels like the bot is "typing"
        setTimeout(() => {
          DB.Messages.sendBot(order.id, reply)
            .then(() => console.log('[Bot] Reply sent successfully'))
            .catch((err) => {
              console.error('[Bot] Failed to send reply:', err);
              showToast('Assistant reply failed — please try again.', 'error');
            });
        }, 1100);
      }
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = '';
    try {
      await DB.Messages.send(order.id, text);
    } catch (err) {
      showToast(err.message || 'Failed to send', 'error');
      input.value = text;   // restore so user doesn't lose their typing
    }
  });

  renderIcons();
}

async function loadReceipt() {
  showLoading();

  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  if (!id) {
    showError('No order ID provided in the URL.');
    return;
  }

  if (!FIREBASE_READY || !fbDb) {
    showError('Firebase is not configured.');
    return;
  }

  try {
    // Live subscribe so the receipt re-renders when admin updates status
    let lastStatus = null;
    DB.Orders.listenOne(id, (order) => {
      renderReceipt(order);
      // Notify on status change while the receipt page is open
      if (lastStatus && lastStatus !== order.status) {
        if (typeof Notify !== 'undefined') {
          Notify.show(`Order is now ${order.status}`, {
            body: order.status === 'delivered' ? 'Your food has been delivered.' : `Status updated to ${order.status}.`,
            data: { url: `/receipt.html?id=${order.id}` },
            tag: `order-${order.id}`
          });
        }
        showToast(`Status: ${order.status}`);
      }
      lastStatus = order.status;
    });
  } catch (err) {
    console.error(err);
    showError(err.message || 'Failed to load order.');
  }
}

// Print
if (printBtn) printBtn.addEventListener('click', () => window.print());

// Share Flex Card
if (shareBtn) shareBtn.addEventListener('click', async () => {
  shareBtn.disabled = true;
  shareBtn.innerHTML = '<i data-lucide="loader" class="icon-sm spinning"></i> Generating...';
  renderIcons();
  
  try {
    if (typeof html2canvas === 'undefined') throw new Error('Image generator not loaded');
    
    renderIcons(); // Ensure card icons are rendered
    const card = document.getElementById('receiptFlexCard');
    if (!card) throw new Error('Card template missing');
    
    // Small delay to allow icon rendering
    await new Promise(r => setTimeout(r, 50));
    
    // html2canvas renders the DOM element to a canvas
    const canvas = await html2canvas(card, {
      backgroundColor: null,
      scale: 2, // Higher resolution
      useCORS: true, // Allow cross-origin images
      logging: false
    });
    
    canvas.toBlob(async (blob) => {
      if (!blob) throw new Error('Failed to generate image');
      
      const file = new File([blob], 'blockbite-receipt.png', { type: 'image/png' });
      
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        // Mobile share with file
        try {
          await navigator.share({
            title: 'My BlockBite Receipt',
            text: 'Paid with crypto on BlockBite!',
            files: [file]
          });
        } catch { /* cancelled */ }
      } else {
        // Fallback: download image
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'blockbite-receipt.png';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('Receipt image downloaded');
      }
      
      shareBtn.disabled = false;
      shareBtn.innerHTML = '<i data-lucide="share-2" class="icon-sm"></i> Share';
      renderIcons();
    }, 'image/png');
  } catch (err) {
    console.error(err);
    showToast('Failed to generate receipt image', 'error');
    shareBtn.disabled = false;
    shareBtn.innerHTML = '<i data-lucide="share-2" class="icon-sm"></i> Share';
    renderIcons();
  }
});

loadReceipt();
