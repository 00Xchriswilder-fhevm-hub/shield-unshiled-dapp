/**
 * Deploy ERC-7984 wrapper for MAZA (ZAMA) on Sepolia.
 * Usage: npx hardhat run scripts/deploy-sepolia.ts --network sepolia
 *
 * Requires PRIVATE_KEY in .env (funded Sepolia wallet).
 * Underlying token: MAZA at 0x5341... (Sepolia). Wrapper symbols match zPayy mobile: cZAMA.
 *
 * USDC / cUSDC deployment is commented out — set addresses from a prior deploy in app .env.
 */
import { ethers } from "hardhat";

/** MAZA (ZAMA) on Sepolia — underlying ERC-20 for ConfidentialTokenWrapper */
const MAZA_SEPOLIA = "0x534133F8d297087F5C4B404EBfCD30c9A7B97906";

// Real USDC on Sepolia (Circle) — skip deploy; use existing wrapper addresses in frontend.
// const USDC_SEPOLIA = "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);
  console.log("Account balance:", (await ethers.provider.getBalance(deployer.address)).toString());

  const Wrapper = await ethers.getContractFactory("ConfidentialTokenWrapper");

  // cUSDC — already deployed; keep commented to avoid duplicate wrappers.
  // const cUsdc = await Wrapper.deploy(USDC_SEPOLIA, "Confidential USDC", "cUSDC", "");
  // await cUsdc.waitForDeployment();
  // const cUsdcAddr = await cUsdc.getAddress();
  // console.log("ConfidentialTokenWrapper (cUSDC) deployed to:", cUsdcAddr);

  // cZAMA (underlying MAZA)
  const cZama = await Wrapper.deploy(MAZA_SEPOLIA, "Confidential ZAMA", "cZAMA", "");
  await cZama.waitForDeployment();
  const cZamaAddr = await cZama.getAddress();
  console.log("ConfidentialTokenWrapper (cZAMA) deployed to:", cZamaAddr);

  console.log("\n=== zpayy-mobile: app.config.js / .env ===");
  console.log(`EXPO_PUBLIC_SEPOLIA_ZAMA_ADDRESS=${MAZA_SEPOLIA}`);
  console.log(`EXPO_PUBLIC_SEPOLIA_CONF_ZAMA_ADDRESS=${cZamaAddr}`);
  console.log("\n=== shield-unshield-dapp (Vite) ===");
  console.log(`VITE_ZAMA_ADDRESS=${MAZA_SEPOLIA}`);
  console.log(`VITE_CONF_ZAMA_ADDRESS=${cZamaAddr}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
