/**
 * Deploy mock tokens + ERC-7984 wrappers on local Hardhat network for testing.
 * Usage: npx hardhat run scripts/deploy-local.ts --network hardhat
 *
 * Then run the frontend with these addresses in .env (VITE_MAINNET=false and the four addresses).
 * Note: Hardhat local chainId is 31337; the frontend expects Sepolia (11155111) by default for
 * testnet. For local testing you may need to add Hardhat network to your wallet and use the
 * same mnemonic, or run the frontend against Sepolia and use deploy-sepolia.ts instead.
 */
import { ethers } from "hardhat";

const MINT_AMOUNT = ethers.parseUnits("1000000", 6); // 1M units (6 decimals)

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying with account:", deployer.address);

  // 1. Deploy mocks
  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const mockUsdc = await MockUSDC.deploy();
  await mockUsdc.waitForDeployment();
  const usdcAddr = await mockUsdc.getAddress();
  console.log("MockUSDC deployed to:", usdcAddr);

  const MockUSDT = await ethers.getContractFactory("MockUSDT");
  const mockUsdt = await MockUSDT.deploy();
  await mockUsdt.waitForDeployment();
  const usdtAddr = await mockUsdt.getAddress();
  console.log("MockUSDT deployed to:", usdtAddr);

  // 2. Deploy wrappers (ERC-7984)
  const Wrapper = await ethers.getContractFactory("ConfidentialTokenWrapper");

  const cUsdc = await Wrapper.deploy(usdcAddr, "Confidential USDC", "cUSDC", "");
  await cUsdc.waitForDeployment();
  const cUsdcAddr = await cUsdc.getAddress();
  console.log("ConfidentialTokenWrapper (cUSDC) deployed to:", cUsdcAddr);

  const cUsdt = await Wrapper.deploy(usdtAddr, "Confidential USDT", "cUSDT", "");
  await cUsdt.waitForDeployment();
  const cUsdtAddr = await cUsdt.getAddress();
  console.log("ConfidentialTokenWrapper (cUSDT) deployed to:", cUsdtAddr);

  // 3. Mint test tokens to deployer
  await mockUsdc.mint(deployer.address, MINT_AMOUNT);
  await mockUsdt.mint(deployer.address, MINT_AMOUNT);
  console.log("Minted 1_000_000 USDC and USDT to", deployer.address);

  console.log("\n=== Add to frontend .env (testnet / local) ===");
  console.log(`VITE_MAINNET=false`);
  console.log(`VITE_USDC_ADDRESS=${usdcAddr}`);
  console.log(`VITE_CONF_USDC_ADDRESS=${cUsdcAddr}`);
  console.log(`VITE_USDT_ADDRESS=${usdtAddr}`);
  console.log(`VITE_CONF_USDT_ADDRESS=${cUsdtAddr}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
