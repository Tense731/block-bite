/* =========================================
   Network registry — single source of truth for chain config,
   contract addresses, ABIs, and payment modes.

   MUST be loaded BEFORE web3.js, pricing.js, and any page script
   that touches the chain.

   Add a new chain by adding an entry to NETWORKS — everything
   downstream (web3, pricing, checkout UI, receipts, admin) reads
   from here.
   ========================================= */

// USDT (BEP-20) on BSC mainnet — 18 decimals.
// NOTE: Ethereum mainnet USDT is 6 decimals; BSC's is 18. Don't mix them up.
const BSC_USDT_ADDRESS = '0x55d398326f99059fF775485246999027B3197955';

// Minimal ERC-20 ABI: just what the frontend needs (approve flow + display).
const ERC20_MIN_ABI = [
  { "constant": true,  "inputs": [], "name": "decimals",
    "outputs": [{ "name": "", "type": "uint8" }],  "type": "function", "stateMutability": "view" },
  { "constant": true,  "inputs": [], "name": "symbol",
    "outputs": [{ "name": "", "type": "string" }], "type": "function", "stateMutability": "view" },
  { "constant": true,  "inputs": [{ "name": "_owner", "type": "address" }],
    "name": "balanceOf",
    "outputs": [{ "name": "balance", "type": "uint256" }], "type": "function", "stateMutability": "view" },
  { "constant": true,  "inputs": [
      { "name": "_owner",   "type": "address" },
      { "name": "_spender", "type": "address" }
    ], "name": "allowance",
    "outputs": [{ "name": "", "type": "uint256" }], "type": "function", "stateMutability": "view" },
  { "constant": false, "inputs": [
      { "name": "_spender", "type": "address" },
      { "name": "_value",   "type": "uint256" }
    ], "name": "approve",
    "outputs": [{ "name": "", "type": "bool" }], "type": "function", "stateMutability": "nonpayable" },
  { "constant": false, "inputs": [
      { "name": "_to",    "type": "address" },
      { "name": "_value", "type": "uint256" }
    ], "name": "transfer",
    "outputs": [{ "name": "", "type": "bool" }], "type": "function", "stateMutability": "nonpayable" }
];

// FoodOrder (native-currency) ABI — used by Sepolia + Base.
const FOOD_ORDER_NATIVE_ABI = [
  { "inputs": [], "stateMutability": "nonpayable", "type": "constructor" },
  { "anonymous": false, "inputs": [
      { "indexed": true,  "internalType": "uint256", "name": "orderId",      "type": "uint256" },
      { "indexed": false, "internalType": "uint256", "name": "refundAmount", "type": "uint256" }
    ], "name": "OrderCancelled", "type": "event" },
  { "anonymous": false, "inputs": [
      { "indexed": true, "internalType": "uint256", "name": "orderId", "type": "uint256" }
    ], "name": "OrderConfirmed", "type": "event" },
  { "anonymous": false, "inputs": [
      { "indexed": true,  "internalType": "uint256", "name": "orderId", "type": "uint256" },
      { "indexed": false, "internalType": "uint256", "name": "amount",  "type": "uint256" }
    ], "name": "OrderDelivered", "type": "event" },
  { "anonymous": false, "inputs": [
      { "indexed": true,  "internalType": "uint256", "name": "orderId",  "type": "uint256" },
      { "indexed": true,  "internalType": "address", "name": "customer", "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "amount",   "type": "uint256" },
      { "indexed": false, "internalType": "string",  "name": "orderRef", "type": "string"  }
    ], "name": "OrderPlaced", "type": "event" },
  { "inputs": [{ "internalType": "uint256", "name": "_orderId", "type": "uint256" }],
    "name": "cancelOrder", "outputs": [], "stateMutability": "nonpayable", "type": "function" },
  { "inputs": [{ "internalType": "uint256", "name": "_orderId", "type": "uint256" }],
    "name": "confirmOrder", "outputs": [], "stateMutability": "nonpayable", "type": "function" },
  { "inputs": [], "name": "escrowBalance",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [{ "internalType": "address", "name": "_customer", "type": "address" }],
    "name": "getCustomerOrders",
    "outputs": [{ "internalType": "uint256[]", "name": "", "type": "uint256[]" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [{ "internalType": "uint256", "name": "_orderId", "type": "uint256" }],
    "name": "getOrder",
    "outputs": [{ "components": [
      { "internalType": "uint256", "name": "id",        "type": "uint256" },
      { "internalType": "address", "name": "customer",  "type": "address" },
      { "internalType": "uint256", "name": "amount",    "type": "uint256" },
      { "internalType": "string",  "name": "orderRef",  "type": "string"  },
      { "internalType": "enum FoodOrder.Status", "name": "status", "type": "uint8" },
      { "internalType": "uint256", "name": "createdAt", "type": "uint256" }
    ], "internalType": "struct FoodOrder.Order", "name": "", "type": "tuple" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [{ "internalType": "uint256", "name": "_orderId", "type": "uint256" }],
    "name": "markDelivered", "outputs": [], "stateMutability": "nonpayable", "type": "function" },
  { "inputs": [], "name": "orderCount",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [], "name": "owner",
    "outputs": [{ "internalType": "address", "name": "", "type": "address" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [{ "internalType": "string", "name": "_orderRef", "type": "string" }],
    "name": "placeOrder",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "payable", "type": "function" }
];

// FoodOrderToken (ERC-20) ABI — used by BSC.
// Same shape as native, except placeOrder(string, uint256) is non-payable.
const FOOD_ORDER_TOKEN_ABI = [
  { "inputs": [{ "internalType": "address", "name": "_token", "type": "address" }],
    "stateMutability": "nonpayable", "type": "constructor" },
  { "anonymous": false, "inputs": [
      { "indexed": true,  "internalType": "uint256", "name": "orderId",      "type": "uint256" },
      { "indexed": false, "internalType": "uint256", "name": "refundAmount", "type": "uint256" }
    ], "name": "OrderCancelled", "type": "event" },
  { "anonymous": false, "inputs": [
      { "indexed": true, "internalType": "uint256", "name": "orderId", "type": "uint256" }
    ], "name": "OrderConfirmed", "type": "event" },
  { "anonymous": false, "inputs": [
      { "indexed": true,  "internalType": "uint256", "name": "orderId", "type": "uint256" },
      { "indexed": false, "internalType": "uint256", "name": "amount",  "type": "uint256" }
    ], "name": "OrderDelivered", "type": "event" },
  { "anonymous": false, "inputs": [
      { "indexed": true,  "internalType": "uint256", "name": "orderId",  "type": "uint256" },
      { "indexed": true,  "internalType": "address", "name": "customer", "type": "address" },
      { "indexed": false, "internalType": "uint256", "name": "amount",   "type": "uint256" },
      { "indexed": false, "internalType": "string",  "name": "orderRef", "type": "string"  }
    ], "name": "OrderPlaced", "type": "event" },
  { "inputs": [{ "internalType": "uint256", "name": "_orderId", "type": "uint256" }],
    "name": "cancelOrder", "outputs": [], "stateMutability": "nonpayable", "type": "function" },
  { "inputs": [{ "internalType": "uint256", "name": "_orderId", "type": "uint256" }],
    "name": "confirmOrder", "outputs": [], "stateMutability": "nonpayable", "type": "function" },
  { "inputs": [], "name": "escrowBalance",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [{ "internalType": "address", "name": "_customer", "type": "address" }],
    "name": "getCustomerOrders",
    "outputs": [{ "internalType": "uint256[]", "name": "", "type": "uint256[]" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [{ "internalType": "uint256", "name": "_orderId", "type": "uint256" }],
    "name": "getOrder",
    "outputs": [{ "components": [
      { "internalType": "uint256", "name": "id",        "type": "uint256" },
      { "internalType": "address", "name": "customer",  "type": "address" },
      { "internalType": "uint256", "name": "amount",    "type": "uint256" },
      { "internalType": "string",  "name": "orderRef",  "type": "string"  },
      { "internalType": "enum FoodOrderToken.Status", "name": "status", "type": "uint8" },
      { "internalType": "uint256", "name": "createdAt", "type": "uint256" }
    ], "internalType": "struct FoodOrderToken.Order", "name": "", "type": "tuple" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [{ "internalType": "uint256", "name": "_orderId", "type": "uint256" }],
    "name": "markDelivered", "outputs": [], "stateMutability": "nonpayable", "type": "function" },
  { "inputs": [], "name": "orderCount",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [], "name": "owner",
    "outputs": [{ "internalType": "address", "name": "", "type": "address" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [], "name": "token",
    "outputs": [{ "internalType": "contract IERC20", "name": "", "type": "address" }],
    "stateMutability": "view", "type": "function" },
  { "inputs": [
      { "internalType": "string",  "name": "_orderRef", "type": "string"  },
      { "internalType": "uint256", "name": "_amount",   "type": "uint256" }
    ], "name": "placeOrder",
    "outputs": [{ "internalType": "uint256", "name": "", "type": "uint256" }],
    "stateMutability": "nonpayable", "type": "function" }
];

const NETWORKS = {
  sepolia: {
    key:        'sepolia',
    label:      'Sepolia (Testnet)',
    chainId:    '0xaa36a7',     // 11155111
    chainIdNum: 11155111,
    chainParams: {
      chainId:    '0xaa36a7',
      chainName:  'Sepolia Test Network',
      nativeCurrency:  { name: 'Sepolia ETH', symbol: 'SEP', decimals: 18 },
      rpcUrls:         ['https://ethereum-sepolia.publicnode.com'],
      blockExplorerUrls: ['https://sepolia.etherscan.io']
    },
    contractAddress: '0x1373ca2eC68f57026d509C3eFF360F1EE8828992',
    contractAbi:     FOOD_ORDER_NATIVE_ABI,
    paymentMode:     'native',
    paymentSymbol:   'SEP',
    paymentDecimals: 18,
    explorer:        'https://sepolia.etherscan.io',
    pricing:         'sepoliaEth',
    isTestnet:       true,
    blockbiteWallet: '0x9DCe1B6c95831e9C6B3580e6654c004B1ED1BBED' // contract owner — funds go here
  },

  bsc: {
    key:        'bsc',
    label:      'BNB Smart Chain (USDT)',
    chainId:    '0x38',         // 56
    chainIdNum: 56,
    chainParams: {
      chainId:   '0x38',
      chainName: 'BNB Smart Chain',
      nativeCurrency:    { name: 'BNB', symbol: 'BNB', decimals: 18 },
      rpcUrls:           ['https://bsc-dataseed.binance.org'],
      blockExplorerUrls: ['https://bscscan.com']
    },
    contractAddress: '0x0000000000000000000000000000000000000000', // PLACEHOLDER — fill after deploy:bsc
    contractAbi:     FOOD_ORDER_TOKEN_ABI,
    paymentMode:     'erc20',
    paymentSymbol:   'USDT',
    paymentDecimals: 18,
    tokenAddress:    BSC_USDT_ADDRESS,
    tokenAbi:        ERC20_MIN_ABI,
    explorer:        'https://bscscan.com',
    pricing:         'usdt',
    isTestnet:       false,
    blockbiteWallet: '0x0000000000000000000000000000000000000002' // ← REPLACE with your receiving EOA wallet address
  },

  base: {
    key:        'base',
    label:      'Base (ETH)',
    chainId:    '0x2105',       // 8453
    chainIdNum: 8453,
    chainParams: {
      chainId:   '0x2105',
      chainName: 'Base',
      nativeCurrency:    { name: 'Ether', symbol: 'ETH', decimals: 18 },
      rpcUrls:           ['https://mainnet.base.org'],
      blockExplorerUrls: ['https://basescan.org']
    },
    contractAddress: '0x0000000000000000000000000000000000000000', // PLACEHOLDER — fill after deploy:base
    contractAbi:     FOOD_ORDER_NATIVE_ABI,
    paymentMode:     'native',
    paymentSymbol:   'ETH',
    paymentDecimals: 18,
    explorer:        'https://basescan.org',
    pricing:         'baseEth',
    isTestnet:       false,
    blockbiteWallet: '0x0000000000000000000000000000000000000003' // ← REPLACE with your receiving EOA wallet address
  }
};

const DEFAULT_NETWORK_KEY = 'sepolia';

function getNetwork(key) {
  return NETWORKS[key] || NETWORKS[DEFAULT_NETWORK_KEY];
}

function getNetworkByChainId(chainIdHex) {
  if (!chainIdHex) return null;
  const target = String(chainIdHex).toLowerCase();
  return Object.values(NETWORKS).find(n => n.chainId.toLowerCase() === target) || null;
}

function isContractDeployed(networkKey) {
  const a = getNetwork(networkKey).contractAddress;
  return a && a !== '0x0000000000000000000000000000000000000000';
}

function explorerTxUrl(networkKey, txHash) {
  return `${getNetwork(networkKey).explorer}/tx/${txHash}`;
}

function explorerAddrUrl(networkKey, addr) {
  return `${getNetwork(networkKey).explorer}/address/${addr}`;
}

// Persist user's selected network across pages (checkout → receipt).
const ActiveNetwork = {
  get() {
    const v = localStorage.getItem('bb_network');
    return (v && NETWORKS[v]) ? v : DEFAULT_NETWORK_KEY;
  },
  set(key) {
    if (!NETWORKS[key]) throw new Error('Unknown network: ' + key);
    localStorage.setItem('bb_network', key);
  }
};
