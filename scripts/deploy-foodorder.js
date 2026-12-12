/**
 * Deploys FoodOrder.sol (native-currency escrow) to the active Hardhat network.
 * Used for Sepolia (test ETH) and Base (mainnet ETH).
 *
 *   npm run deploy:sepolia
 *   npm run deploy:base
 */
const hre = require("hardhat");

async function main() {
  const network = hre.network.name;
  const [deployer] = await hre.ethers.getSigners();

  console.log(`\n[deploy:foodorder] network=${network}  deployer=${deployer.address}`);
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log(`[deploy:foodorder] balance=${hre.ethers.formatEther(balance)}\n`);

  const factory  = await hre.ethers.getContractFactory("FoodOrder");
  const contract = await factory.deploy();
  await contract.waitForDeployment();

  const address = await contract.getAddress();
  console.log(`[deploy:foodorder] FoodOrder deployed to ${network}: ${address}`);
  console.log(`\nNext step: edit js/networks.js and set NETWORKS.${network}.contractAddress = "${address}"\n`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
