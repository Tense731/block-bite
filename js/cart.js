/* Cart page: render items, qty updates, remove, summary */

document.addEventListener('DOMContentLoaded', () => {
  const cartContent = document.getElementById('cartContent');
  if (!cartContent) return;

  async function getDeliveryFee() {
    try {
      if (typeof DB !== 'undefined' && DB.Config) {
        await DB.Config.load();
        return DB.Config.get('DELIVERY_FEE', 500);
      }
    } catch {}
    return 500;
  }

  async function renderCart() {
    const items = Cart.get();

    if (items.length === 0) {
      cartContent.innerHTML = `
        <div class="empty-state">
          <div class="icon"><i data-lucide="shopping-cart" class="icon-2xl"></i></div>
          <h3>Your cart is empty</h3>
          <p>Browse our menu and add some delicious meals.</p>
          <a href="menu.html" class="btn btn-primary" style="margin-top:1rem;">Go to Menu</a>
        </div>`;
      renderIcons();
      return;
    }

    const subtotal = Cart.total();
    const deliveryFee = await getDeliveryFee();
    const total = subtotal + deliveryFee;

    cartContent.innerHTML = `
      <div class="cart-wrapper">
        <div class="cart-items">
          ${items.map(i => `
            <div class="cart-item">
              <div class="cart-item-img">
                ${i.image
                  ? `<img src="${i.image}" alt="${i.name}" data-food-name="${i.name}" loading="lazy" class="food-img-sm" />`
                  : '<i data-lucide="utensils" class="icon-lg"></i>'}
              </div>
              <div class="cart-item-info">
                <h4>${i.name}</h4>
                <div class="cart-item-prices">
                  <span class="price">${formatNaira(i.price)}</span>
                  ${i.qty > 1 ? `<span class="line-subtotal">Subtotal: ${formatNaira(i.price * i.qty)}</span>` : ''}
                </div>
                <div class="qty-controls">
                  <button class="qty-btn" data-action="dec" data-id="${i.id}" aria-label="Decrease quantity"><i data-lucide="minus" class="icon-sm"></i></button>
                  <span class="qty-value">${i.qty}</span>
                  <button class="qty-btn" data-action="inc" data-id="${i.id}" aria-label="Increase quantity"><i data-lucide="plus" class="icon-sm"></i></button>
                </div>
              </div>
              <button class="remove-btn" data-action="remove" data-id="${i.id}" title="Remove" aria-label="Remove item"><i data-lucide="trash-2" class="icon-sm"></i></button>
            </div>
          `).join('')}
        </div>

        <div class="cart-summary">
          <h3>Order Summary</h3>
          <div class="summary-row">
            <span>Subtotal</span>
            <span>${formatNaira(subtotal)}</span>
          </div>
          <div class="summary-row">
            <span>Delivery Fee</span>
            <span>${formatNaira(deliveryFee)}</span>
          </div>
          <div class="summary-row">
            <span>Items</span>
            <span>${Cart.count()}</span>
          </div>
          <div class="summary-row total">
            <span>Total</span>
            <span>${formatNaira(total)}</span>
          </div>
          <div class="summary-row" style="font-size:0.875rem;">
            <span>≈ Crypto</span>
            <span style="color:var(--accent);">${formatEth(total)}</span>
          </div>
          <a href="checkout.html" class="btn btn-primary btn-block" style="margin-top:1rem;">
            Proceed to Checkout
          </a>
          <button class="btn btn-secondary btn-block" id="clearCart" style="margin-top:0.5rem;">
            Clear Cart
          </button>
        </div>
      </div>`;

    // Attach handlers
    cartContent.querySelectorAll('[data-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = parseInt(btn.dataset.id, 10);
        const action = btn.dataset.action;
        const item = Cart.get().find(i => i.id === id);
        if (!item) return;
        if (action === 'inc') Cart.updateQty(id, item.qty + 1);
        else if (action === 'dec') Cart.updateQty(id, item.qty - 1);
        else if (action === 'remove') Cart.remove(id);
        renderCart();
      });
    });

    const clearBtn = document.getElementById('clearCart');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (confirm('Clear all items from cart?')) {
          Cart.clear();
          renderCart();
        }
      });
    }
    renderIcons();
    attachImageFallback(cartContent);
  }

  renderCart();
});
