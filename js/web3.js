/* =========================================
   Web3 service — connects the frontend to FoodOrder / FoodOrderToken
   on whichever network the user picked. Reads everything from
   the NETWORKS registry in networks.js (which MUST load first).

   Two payment modes:
     - native: placeOrder(orderRef) payable, value = wei  (Sepolia, Base)
     - erc20:  placeOrder(orderRef, amount), preceded by token.approve  (BSC USDT)
   ========================================= */

const Web3Service = {
  provider:   null,
  signer:     null,
  contract:   null,
  token:      null,        // ERC-20 contract instance, only populated in erc20 mode
  networkKey: null,

  hasProvider() {
    return typeof window !== 'undefined' && !!window.ethereum;
  },

  /**
   * Connect MetaMask, switch/add the requested chain, and wire up the contract.
   * @param {string} [networkKey] — defaults to ActiveNetwork.get().
   */
  async connect(networkKey) {
    if (!this.hasProvider()) {
      throw new Error('MetaMask is not installed. Visit https://metamask.io to install it.');
    }

    networkKey = networkKey || ActiveNetwork.get();
    const net  = getNetwork(networkKey);

    // 1. Request account access
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    if (!accounts || accounts.length === 0) throw new Error('No accounts available');

    // 2. Make sure we're on the right chain
    const currentChainId = await window.ethereum.request({ method: 'eth_chainId' });
    if (currentChainId.toLowerCase() !== net.chainId.toLowerCase()) {
      try {
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: net.chainId }]
        });
      } catch (err) {
        if (err.code === 4902) {
          await window.ethereum.request({
            method: 'wallet_addEthereumChain',
            params: [net.chainParams]
          });
        } else {
          throw err;
        }
      }
    }

    // 3. Wire ethers contracts for the selected network
    this.networkKey = net.key;
    ActiveNetwork.set(net.key);
    this.provider = new ethers.BrowserProvider(window.ethereum);
    this.signer   = await this.provider.getSigner();
    this.contract = new ethers.Contract(net.contractAddress, net.contractAbi, this.signer);
    this.token    = (net.paymentMode === 'erc20')
      ? new ethers.Contract(net.tokenAddress, net.tokenAbi, this.signer)
      : null;

    return accounts[0];
  },

  currentNetwork() {
    return getNetwork(this.networkKey || ActiveNetwork.get());
  },

  /** Native balance (ETH/BNB/SEP) of the connected wallet. */
  async getNativeBalance() {
    if (!this.signer) await this.connect();
    const addr = await this.signer.getAddress();
    const wei  = await this.provider.getBalance(addr);
    return Number(ethers.formatEther(wei)).toFixed(4);
  },

  /** ERC-20 (e.g. USDT) balance. Only valid in erc20 mode. */
  async getTokenBalance() {
    if (!this.token) throw new Error('Active network is not token-based');
    const addr = await this.signer.getAddress();
    const raw  = await this.token.balanceOf(addr);
    const dec  = this.currentNetwork().paymentDecimals;
    return Number(ethers.formatUnits(raw, dec)).toFixed(2);
  },

  /** Allowance the user has granted to the FoodOrderToken contract. Returns 0n on native chains. */
  async getAllowance() {
    if (!this.token) return 0n;
    const addr = await this.signer.getAddress();
    const net  = this.currentNetwork();
    return await this.token.allowance(addr, net.contractAddress);
  },

  /** Send approve(spender=contract, amount). Only valid in erc20 mode. */
  async approveToken(rawAmount) {
    if (!this.token) throw new Error('Active network is not token-based');
    const net = this.currentNetwork();
    const tx  = await this.token.approve(net.contractAddress, rawAmount);
    return await tx.wait();
  },

  /**
   * Place an order on-chain.
   * @param  {string} orderRef   Off-chain reference string (Firestore doc id, ulid, etc.).
   * @param  {bigint} rawAmount  Wei (native mode) or token raw units (erc20 mode).
   * @return {{ txHash, receipt, onChainOrderId }}
   */
  async placeOrder(orderRef, rawAmount) {
    if (!this.contract) await this.connect();
    const net = this.currentNetwork();

    let tx;
    if (net.paymentMode === 'native') {
      tx = await this.contract.placeOrder(orderRef, { value: rawAmount });
    } else {
      tx = await this.contract.placeOrder(orderRef, rawAmount);
    }
    const receipt = await tx.wait();

    // Extract on-chain order id from the OrderPlaced event
    let onChainOrderId = null;
    for (const log of receipt.logs) {
      try {
        const parsed = this.contract.interface.parseLog(log);
        if (parsed?.name === 'OrderPlaced') {
          onChainOrderId = Number(parsed.args[0]);
          break;
        }
      } catch { /* not our event */ }
    }
    return { txHash: tx.hash, receipt, onChainOrderId };
  },

  async confirmOrder(onChainOrderId) {
    if (!this.contract) await this.connect();
    const tx = await this.contract.confirmOrder(onChainOrderId);
    return await tx.wait();
  },

  async markDelivered(onChainOrderId) {
    if (!this.contract) await this.connect();
    const tx = await this.contract.markDelivered(onChainOrderId);
    return await tx.wait();
  },

  async cancelOrder(onChainOrderId) {
    if (!this.contract) await this.connect();
    const tx = await this.contract.cancelOrder(onChainOrderId);
    return await tx.wait();
  },

  /**
   * Transfer native currency (ETH/BNB/SEP) from the connected wallet.
   * @param {string} to               Recipient 0x address.
   * @param {string} amountHumanStr   Human amount, e.g. "0.05".
   */
  async sendNative(to, amountHumanStr) {
    if (!this.signer) await this.connect();
    const tx = await this.signer.sendTransaction({
      to,
      value: ethers.parseEther(amountHumanStr)
    });
    return await tx.wait();
  },

  /**
   * Transfer the active network's payment token (e.g. USDT on BSC).
   * Throws on native chains.
   */
  async sendToken(to, amountHumanStr) {
    if (!this.token) throw new Error('Active network is not token-based');
    const dec = this.currentNetwork().paymentDecimals;
    const tx  = await this.token.transfer(to, ethers.parseUnits(amountHumanStr, dec));
    return await tx.wait();
  },

  /**
   * Read-only escrow balance for a chain's contract.
   * Returns a human-readable string (formatted by chain decimals), or null
   * if the contract isn't deployed yet on that chain.
   */
  async getEscrowBalance(networkKey) {
    networkKey = networkKey || this.networkKey || ActiveNetwork.get();
    const net  = getNetwork(networkKey);
    if (!isContractDeployed(networkKey)) return null;
    if (!this.provider) {
      if (!this.hasProvider()) return null;
      this.provider = new ethers.BrowserProvider(window.ethereum);
    }
    const c   = new ethers.Contract(net.contractAddress, net.contractAbi, this.provider);
    const raw = await c.escrowBalance();
    return ethers.formatUnits(raw, net.paymentDecimals);
  },

  /** Read-only owner lookup. Pass the networkKey if you want to query a specific chain. */
  async getOwner(networkKey) {
    networkKey = networkKey || this.networkKey || ActiveNetwork.get();
    const net  = getNetwork(networkKey);
    if (!isContractDeployed(networkKey)) return null;
    if (!this.provider) {
      if (!this.hasProvider()) return null;
      this.provider = new ethers.BrowserProvider(window.ethereum);
    }
    const c = new ethers.Contract(net.contractAddress, net.contractAbi, this.provider);
    return await c.owner();
  }
};

// React to MetaMask account / chain changes
if (typeof window !== 'undefined' && window.ethereum) {
  window.ethereum.on('accountsChanged', (accounts) => {
    if (accounts.length === 0) {
      localStorage.removeItem('bb_wallet');
    } else {
      localStorage.setItem('bb_wallet', accounts[0]);
    }
    location.reload();
  });
  window.ethereum.on('chainChanged', () => location.reload());
}

/* ----- Back-compat shims for old call sites that referenced the
   single-chain helpers. New code should prefer explorerTxUrl(key, hash). ----- */
function etherscanTxUrl(txHash) {
  return explorerTxUrl(ActiveNetwork.get(), txHash);
}
function etherscanAddrUrl(addr) {
  return explorerAddrUrl(ActiveNetwork.get(), addr);
}
