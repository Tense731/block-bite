/**
 * Deploys FoodOrderToken.sol (ERC-20/BEP-20 escrow) to the active network.
 * Used for BSC (USDT BEP-20).
 *
 *   npm run deploy:bsc
 */
const hre = require("hardhat");

// Per-network token addresses. BSC USDT uses 18 decimals (NOT 6 like Ethereum mainnet USDT).
const TOKEN_ADDRESSES = {
  bsc: "0x55d398326f99059fF775485246999027B3197955"  // USDT (BEP-20)
};

async function main() {
  const network  = hre.network.name;
  const tokenAddr = TOKEN_ADDRESSES[network];
  if (!tokenAddr) {
    throw new Error(`No token address configured for network "${network}". Add it to TOKEN_ADDRESSES in this script.`);
  }

  const [deployer] = await hre.ethers.getSigners();
  console.log(`\n[deploy:token] network=${network}  deployer=${deployer.address}`);
  console.log(`[deploy:token] payment token=${tokenAddr}`);
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log(`[deploy:token] balance=${hre.ethers.formatEther(balance)}\n`);

  const factory  = await hre.ethers.getContractFactory("FoodOrderToken");
  const contract = await factory.deploy(tokenAddr);
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log(`[deploy:token] FoodOrderToken deployed to ${network}: ${address}`);
  console.log(`\nNext step: edit js/networks.js and set NETWORKS.${network}.contractAddress = "${address}"`);
  console.log(`To verify: npx hardhat verify --network ${network} ${address} ${tokenAddr}\n`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
