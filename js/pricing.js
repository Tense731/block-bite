/* =========================================
   Pricing — converts a Naira cart total into the on-chain payment amount
   for the selected network.

     - sepoliaEth : fixed ETH_RATE (test pricing, no API)
     - usdt       : fixed NGN_PER_USD constant; USDT ≈ 1 USD
     - baseEth    : live NGN/ETH from Coingecko, 60s cache, fallback floor

   Loaded AFTER networks.js + web3.js (needs ethers + getNetwork).
   ========================================= */

// NGN per USD — admin-editable via the Settings tab; falls back to DB.Config.DEFAULTS.NGN_PER_USD.
function getNgnPerUsd() {
  return (typeof DB !== 'undefined' && DB.Config) ? DB.Config.get('NGN_PER_USD', 1500) : 1500;
}

// Used as a fallback for Base if the Coingecko fetch fails on first try.
// Mirrors the legacy ETH_RATE so the UI never hard-blocks.
const FALLBACK_NGN_PER_ETH = (typeof ETH_RATE === 'number' && ETH_RATE > 0) ? (1 / ETH_RATE) : 1500000;

const _baseEthCache = { ngnPerEth: null, fetchedAt: 0 };
const BASE_ETH_TTL_MS = 60_000;

/** Live NGN per 1 ETH for Base (cached 60s). Falls back instead of throwing. */
async function fetchBaseEthRate() {
  const now = Date.now();
  if (_baseEthCache.ngnPerEth && (now - _baseEthCache.fetchedAt) < BASE_ETH_TTL_MS) {
    return _baseEthCache.ngnPerEth;
  }
  try {
    const r = await fetch('https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=ngn');
    if (!r.ok) throw new Error('Coingecko HTTP ' + r.status);
    const j = await r.json();
    const rate = j?.ethereum?.ngn;
    if (typeof rate !== 'number' || rate <= 0) throw new Error('Bad rate payload');
    _baseEthCache.ngnPerEth = rate;
    _baseEthCache.fetchedAt = now;
    return rate;
  } catch (err) {
    console.warn('[pricing] ETH/NGN fetch failed, using fallback:', err.message);
    return _baseEthCache.ngnPerEth || FALLBACK_NGN_PER_ETH;
  }
}

/**
 * Quote an NGN cart total in the selected network's payment unit.
 * @param  {number} nairaAmount
 * @param  {string} networkKey
 * @return {Promise<{ rawAmount: bigint, displayAmount: string, symbol: string, decimals: number, source: string }>}
 */
async function quoteForNetwork(nairaAmount, networkKey) {
  const net = getNetwork(networkKey);
  const dec = net.paymentDecimals;

  if (net.pricing === 'usdt') {
    const ngnPerUsd = getNgnPerUsd();
    const usd       = nairaAmount / ngnPerUsd;
    const display   = usd.toFixed(2);
    return {
      rawAmount: ethers.parseUnits(display, dec),
      displayAmount: display,
      symbol: net.paymentSymbol,
      decimals: dec,
      source: `fixed ₦${ngnPerUsd}/USD`
    };
  }

  if (net.pricing === 'baseEth') {
    const ngnPerEth = await fetchBaseEthRate();
    const eth       = nairaAmount / ngnPerEth;
    const display   = eth.toFixed(8);
    return {
      rawAmount: ethers.parseUnits(display, dec),
      displayAmount: display,
      symbol: net.paymentSymbol,
      decimals: dec,
      source: `live ₦${Math.round(ngnPerEth).toLocaleString()}/ETH`
    };
  }

  // sepoliaEth — legacy fixed test rate
  const eth     = nairaAmount * ETH_RATE;
  const display = eth.toFixed(8);
  return {
    rawAmount: ethers.parseUnits(display, dec),
    displayAmount: display,
    symbol: net.paymentSymbol,
    decimals: dec,
    source: 'fixed test rate'
  };
}

/** Synchronous quick estimate for previewing prices in the UI (no network call). */
function quickQuoteDisplay(nairaAmount, networkKey) {
  const net = getNetwork(networkKey);
  if (net.pricing === 'usdt') {
    return (nairaAmount / getNgnPerUsd()).toFixed(2) + ' ' + net.paymentSymbol;
  }
  if (net.pricing === 'baseEth') {
    const r = _baseEthCache.ngnPerEth || FALLBACK_NGN_PER_ETH;
    return (nairaAmount / r).toFixed(6) + ' ' + net.paymentSymbol;
  }
  return (nairaAmount * ETH_RATE).toFixed(6) + ' ' + net.paymentSymbol;
}
