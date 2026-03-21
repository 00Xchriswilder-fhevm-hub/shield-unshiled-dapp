import { getAddress, parseAbi } from "viem";

export const MAINNET_CHAIN_ID = 1;
export const SEPOLIA_CHAIN_ID = 11155111;

export type TokenKey = "usdc" | "usdt";

export type TokenAddresses = {
  usdc: `0x${string}`;
  confUsdc: `0x${string}`;
  usdt: `0x${string}`;
  confUsdt: `0x${string}`;
};

export type NetworkContractsConfig = {
  mainnet: TokenAddresses;
  sepolia: TokenAddresses;
};

export const DEFAULT_CONTRACTS: NetworkContractsConfig = {
  mainnet: {
    usdc: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
    confUsdc: "0xe978F22157048E5DB8E5d07971376e86671672B2",
    usdt: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
    confUsdt: "0xAe0207C757Aa2B4019Ad96edD0092ddc63EF0c50",
  },
  sepolia: {
    usdc: "0x0000000000000000000000000000000000000000",
    confUsdc: "0x0000000000000000000000000000000000000000",
    usdt: "0x0000000000000000000000000000000000000000",
    confUsdt: "0x0000000000000000000000000000000000000000",
  },
};

function checksum(addr: string): `0x${string}` {
  if (!addr || addr === "0x0000000000000000000000000000000000000000") {
    return "0x0000000000000000000000000000000000000000";
  }
  try {
    return getAddress(addr) as `0x${string}`;
  } catch {
    return addr as `0x${string}`;
  }
}

export function getContractsForChainId(
  chainId: number,
  overrides?: Partial<NetworkContractsConfig>
): TokenAddresses | null {
  const config: NetworkContractsConfig = {
    mainnet: {
      ...DEFAULT_CONTRACTS.mainnet,
      ...(overrides?.mainnet ?? {}),
    },
    sepolia: {
      ...DEFAULT_CONTRACTS.sepolia,
      ...(overrides?.sepolia ?? {}),
    },
  };

  if (chainId === MAINNET_CHAIN_ID) {
    return {
      usdc: checksum(config.mainnet.usdc),
      confUsdc: checksum(config.mainnet.confUsdc),
      usdt: checksum(config.mainnet.usdt),
      confUsdt: checksum(config.mainnet.confUsdt),
    };
  }

  if (chainId === SEPOLIA_CHAIN_ID) {
    return {
      usdc: checksum(config.sepolia.usdc),
      confUsdc: checksum(config.sepolia.confUsdc),
      usdt: checksum(config.sepolia.usdt),
      confUsdt: checksum(config.sepolia.confUsdt),
    };
  }

  return null;
}

export const TOKEN_CONFIGS: Record<
  TokenKey,
  { symbol: string; underlyingSymbol: string; decimals: number }
> = {
  usdc: { symbol: "cUSDC", underlyingSymbol: "USDC", decimals: 6 },
  usdt: { symbol: "cUSDT", underlyingSymbol: "USDT", decimals: 6 },
};

export function getUnderlyingAddress(
  key: TokenKey,
  contracts: TokenAddresses
): `0x${string}` {
  return key === "usdc" ? contracts.usdc : contracts.usdt;
}

export function getConfTokenAddress(
  key: TokenKey,
  contracts: TokenAddresses
): `0x${string}` {
  return key === "usdc" ? contracts.confUsdc : contracts.confUsdt;
}

export const ERC20_ABI = parseAbi([
  "function balanceOf(address account) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
]);

export const CONF_TOKEN_ABI = parseAbi([
  "function wrap(address to, uint256 amount)",
  "function unwrap(address from, address to, bytes32 encryptedAmount, bytes inputProof)",
  "function finalizeUnwrap(bytes32 burntAmount, uint64 burntAmountCleartext, bytes decryptionProof)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
  "function confidentialTransfer(address to, bytes32 encryptedAmount, bytes inputProof)",
  "function setOperator(address operator, uint48 until)",
  "function isOperator(address account, address operator) view returns (bool)",
  "function underlying() view returns (address)",
  "function rate() view returns (uint256)",
  "event UnwrapRequested(address indexed receiver, bytes32 amount)",
  "event UnwrapFinalized(address indexed receiver, bytes32 encryptedAmount, uint64 cleartextAmount)",
]);

