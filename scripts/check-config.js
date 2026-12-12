#!/usr/bin/env node
/**
 * Pre-deployment sanity check.
 *
 *   npm run check
 *
 * Validates, before you spend gas:
 *   - .env has a usable PRIVATE_KEY
 *   - Each configured RPC is reachable and reports the expected chain id
 *   - Deployer balance is above the minimum needed for one deploy
 *   - On BSC: the configured USDT contract responds AND reports 18 decimals
 *     (catches the "pasted Ethereum mainnet USDT by mistake" footgun)
 *
 * Exits non-zero if any required (mainnet) check fails.
 */
require('dotenv').config();
const { ethers } = require('ethers');

const RESET = '\x1b[0m', RED = '\x1b[31m', GREEN = '\x1b[32m', YELLOW = '\x1b[33m', DIM = '\x1b[2m';
const ok   = m => console.log(`  ${GREEN}[OK]${RESET}    ${m}`);
const bad  = m => console.log(`  ${RED}[FAIL]${RESET}  ${m}`);
const warn = m => console.log(`  ${YELLOW}[WARN]${RESET}  ${m}`);
const info = m => console.log(`  ${DIM}[..]${RESET}    ${m}`);

const NETWORKS = {
  sepolia: {
    label:           'Sepolia (testnet)',
    rpc:             process.env.SEPOLIA_RPC_URL || 'https://rpc.sepolia.org',
    expectedChainId: 11155111,
    minBalance:      0.01,
    nativeSymbol:    'ETH',
    required:        false   // testnet — warn but don't block
  },
  bsc: {
    label:           'BSC mainnet',
    rpc:             process.env.BSC_RPC_URL || 'https://bsc-dataseed.binance.org',
    expectedChainId: 56,
    minBalance:      0.005,
    nativeSymbol:    'BNB',
    required:        true,
    tokenCheck: {
      address:          '0x55d398326f99059fF775485246999027B3197955',
      label:            'USDT (BEP-20)',
      expectedDecimals: 18
    }
  },
  base: {
    label:           'Base mainnet',
    rpc:             process.env.BASE_RPC_URL || 'https://mainnet.base.org',
    expectedChainId: 8453,
    minBalance:      0.002,
    nativeSymbol:    'ETH',
    required:        true
  }
};

const ERC20_MIN_IFACE = [
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)'
];

const failures = [];

async function checkEnv() {
  console.log('\n=== Environment ===');
  const pk = process.env.PRIVATE_KEY;
  if (!pk) {
    bad('PRIVATE_KEY is missing from .env');
    failures.push('env: PRIVATE_KEY missing');
    return null;
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(pk)) {
    bad('PRIVATE_KEY is not a valid 0x-prefixed 32-byte hex string');
    failures.push('env: PRIVATE_KEY format');
    return null;
  }
  let wallet;
  try {
    wallet = new ethers.Wallet(pk);
  } catch (e) {
    bad('PRIVATE_KEY failed to derive a wallet: ' + e.message);
    failures.push('env: PRIVATE_KEY invalid');
    return null;
  }
  ok(`PRIVATE_KEY valid — deployer address: ${wallet.address}`);
  warn(`This wallet will be the contract owner on every chain it deploys to.`);
  warn(`It will receive escrow releases and is the only key that can call confirmOrder/markDelivered.`);
  return wallet;
}

async function checkNetwork(key, cfg, deployerAddress) {
  console.log(`\n=== ${cfg.label} ===`);
  info(`RPC: ${cfg.rpc}`);

  let provider;
  try {
    provider = new ethers.JsonRpcProvider(cfg.rpc);
  } catch (e) {
    bad('Could not construct provider: ' + e.message);
    if (cfg.required) failures.push(`${key}: provider`);
    return;
  }

  let net;
  try {
    net = await provider.getNetwork();
  } catch (e) {
    bad('RPC unreachable: ' + e.message);
    if (cfg.required) failures.push(`${key}: rpc unreachable`);
    return;
  }
  if (Number(net.chainId) !== cfg.expectedChainId) {
    bad(`Chain id mismatch — RPC reports ${net.chainId}, expected ${cfg.expectedChainId}. Wrong RPC URL?`);
    if (cfg.required) failures.push(`${key}: chain id mismatch`);
    return;
  }
  ok(`Chain id: ${net.chainId}`);

  let balanceWei;
  try {
    balanceWei = await provider.getBalance(deployerAddress);
  } catch (e) {
    bad('Failed to fetch balance: ' + e.message);
    if (cfg.required) failures.push(`${key}: balance`);
    return;
  }
  const balance = Number(ethers.formatEther(balanceWei));
  const txt     = `${balance.toFixed(6)} ${cfg.nativeSymbol}`;
  if (balance >= cfg.minBalance) {
    ok(`Balance: ${txt}  (>= ${cfg.minBalance} ${cfg.nativeSymbol} required)`);
  } else if (cfg.required) {
    bad(`Balance: ${txt}  — below ${cfg.minBalance} ${cfg.nativeSymbol} minimum. Top up before deploying.`);
    failures.push(`${key}: insufficient balance`);
  } else {
    warn(`Balance: ${txt}  — below ${cfg.minBalance} ${cfg.nativeSymbol} (testnet, fund from a faucet only if you plan to redeploy)`);
  }

  if (cfg.tokenCheck) {
    try {
      const c = new ethers.Contract(cfg.tokenCheck.address, ERC20_MIN_IFACE, provider);
      const [dec, sym] = await Promise.all([c.decimals(), c.symbol()]);
      const decN = Number(dec);
      if (decN === cfg.tokenCheck.expectedDecimals) {
        ok(`${cfg.tokenCheck.label}: live at ${cfg.tokenCheck.address} — symbol=${sym}, decimals=${decN}`);
      } else {
        bad(`${cfg.tokenCheck.label}: decimals=${decN} (expected ${cfg.tokenCheck.expectedDecimals}). WRONG TOKEN — do not deploy.`);
        failures.push(`${key}: token decimals`);
      }
    } catch (e) {
      bad(`${cfg.tokenCheck.label} probe failed at ${cfg.tokenCheck.address}: ${e.message}`);
      if (cfg.required) failures.push(`${key}: token probe`);
    }
  }
}

async function main() {
  console.log('BlockBite — pre-deployment config check');

  const wallet = await checkEnv();
  if (!wallet) {
    console.log(`\n${RED}Aborting.${RESET} Fix .env first.\n`);
    process.exit(1);
  }

  for (const [key, cfg] of Object.entries(NETWORKS)) {
    await checkNetwork(key, cfg, wallet.address);
  }

  console.log('\n=== Summary ===');
  if (failures.length === 0) {
    console.log(`${GREEN}All required checks passed.${RESET}  You are clear to run:`);
    console.log(`    npm run deploy:bsc`);
    console.log(`    npm run deploy:base\n`);
    process.exit(0);
  }
  console.log(`${RED}${failures.length} required check(s) failed:${RESET}`);
  failures.forEach(f => console.log(`  - ${f}`));
  console.log(`\n${RED}Do not deploy until these are resolved.${RESET}\n`);
  process.exit(1);
}

main().catch(err => {
  console.error('\nUnexpected error:', err);
  process.exit(1);
});
