/**
 * Deploy ERC-7984 wrappers on Sepolia using real USDC (and optional USDT).
 * Usage: npx hardhat run scripts/deploy-sepolia.ts --network sepolia
 *
 * Requires PRIVATE_KEY in .env (funded Sepolia wallet).
 * Uses real USDC on Sepolia. If you don't have Sepolia USDT, set VITE_USDT_ADDRESS and
 * VITE_CONF_USDT_ADDRESS to zero or omit USDT in the app.
 */
import { ethers } from "hardhat";

// Real USDC on Sepolia (Circle)
const USDC_SEPOLIA = "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238";
// Sepolia often has a USDT-equivalent or test token; set if you have one, or deploy MockUSDT first
const USDT_SEPOLIA = process.env.USDT_SEPOLIA ?? "0x0000000000000000000000000000000000000000";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log("Account balance:", (await ethers.provider.getBalance(deployer.address)).toString());

  const Wrapper = await ethers.getContractFactory("ConfidentialTokenWrapper");

  // cUSDC
  const cUsdc = await Wrapper.deploy(USDC_SEPOLIA, "Confidential USDC", "cUSDC", "");
  await cUsdc.waitForDeployment();
  const cUsdcAddr = await cUsdc.getAddress();
  console.log("ConfidentialTokenWrapper (cUSDC) deployed to:", cUsdcAddr);

  let cUsdtAddr = "0x0000000000000000000000000000000000000000";
  if (USDT_SEPOLIA !== "0x0000000000000000000000000000000000000000") {
    const cUsdt = await Wrapper.deploy(USDT_SEPOLIA, "Confidential USDT", "cUSDT", "");
    await cUsdt.waitForDeployment();
    cUsdtAddr = await cUsdt.getAddress();
    console.log("ConfidentialTokenWrapper (cUSDT) deployed to:", cUsdtAddr);
  } else {
    console.log("Skipping cUSDT (no USDT_SEPOLIA in .env).");
  }

  console.log("\n=== Add to frontend .env (Sepolia) ===");
  console.log(`VITE_MAINNET=false`);
  console.log(`VITE_USDC_ADDRESS=${USDC_SEPOLIA}`);
  console.log(`VITE_CONF_USDC_ADDRESS=${cUsdcAddr}`);
  console.log(`VITE_USDT_ADDRESS=${USDT_SEPOLIA}`);
  console.log(`VITE_CONF_USDT_ADDRESS=${cUsdtAddr}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
