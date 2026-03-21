/// <reference types="vite/client" />
import { getAddress, parseAbi } from 'viem';
import { mainnet, sepolia } from 'viem/chains';

const env = import.meta.env;

export const MAINNET_CHAIN_ID = 1;
export const SEPOLIA_CHAIN_ID = 11155111;

/** Set to "true" for mainnet, anything else (or unset) = testnet (Sepolia) */
export const isMainnet = env.VITE_MAINNET === 'true';

export const CHAIN = isMainnet ? mainnet : sepolia;

/** Normalize to EIP-55 checksum so viem accepts the address */
function checksum(addr: string): `0x${string}` {
  if (!addr || addr === '0x0000000000000000000000000000000000000000') return '0x0000000000000000000000000000000000000000' as `0x${string}`;
  try {
    return getAddress(addr) as `0x${string}`;
  } catch {
    return addr as `0x${string}`;
  }
}

/** Mainnet: default Token–Wrapper pairs (EIP-55 checksummed for viem); optional env overrides */
const MAINNET_CONTRACTS = {
  USDC: checksum(env.VITE_MAINNET_USDC_ADDRESS || '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48'),
  CONF_USDC: checksum(env.VITE_MAINNET_CONF_USDC_ADDRESS || '0xe978F22157048E5DB8E5d07971376e86671672B2'),
  USDT: checksum(env.VITE_MAINNET_USDT_ADDRESS || '0xdAC17F958D2ee523a2206206994597C13D831ec7'),
  CONF_USDT: checksum(env.VITE_MAINNET_CONF_USDT_ADDRESS || '0xAe0207C757Aa2B4019Ad96edD0092ddc63EF0c50'),
} as const;

/** Testnet: from env (Sepolia) */
const SEPOLIA_CONTRACTS = {
  USDC: checksum(env.VITE_USDC_ADDRESS || '0x0000000000000000000000000000000000000000'),
  CONF_USDC: checksum(env.VITE_CONF_USDC_ADDRESS || '0x0000000000000000000000000000000000000000'),
  USDT: checksum(env.VITE_USDT_ADDRESS || '0x0000000000000000000000000000000000000000'),
  CONF_USDT: checksum(env.VITE_CONF_USDT_ADDRESS || '0x0000000000000000000000000000000000000000'),
} as const;

export const CONTRACTS = isMainnet ? MAINNET_CONTRACTS : SEPOLIA_CONTRACTS;

/** Contracts for a given chainId (use connected wallet's chain so balance reads match) */
export function getContractsForChainId(chainId: number) {
  if (chainId === MAINNET_CHAIN_ID) return MAINNET_CONTRACTS;
  if (chainId === SEPOLIA_CHAIN_ID) return SEPOLIA_CONTRACTS;
  return null;
}

/** RPC URL for a given chainId; mainnet uses a reliable public RPC by default */
export function getRpcUrlForChainId(chainId: number): string {
  if (chainId === MAINNET_CHAIN_ID) {
    return env.VITE_MAINNET_RPC_URL || 'https://ethereum.publicnode.com';
  }
  if (chainId === SEPOLIA_CHAIN_ID) {
    return env.VITE_SEPOLIA_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com';
  }
  return '';
}

/** RPC URL for the active chain (used by WalletProvider when not connected) */
export const CHAIN_RPC_URL = isMainnet
  ? (env.VITE_MAINNET_RPC_URL || 'https://ethereum.publicnode.com')
  : (env.VITE_SEPOLIA_RPC_URL || 'https://ethereum-sepolia-rpc.publicnode.com');

export type TokenKey = 'usdc' | 'usdt';

export const TOKEN_CONFIGS: Record<TokenKey, { symbol: string; underlyingSymbol: string; decimals: number }> = {
  usdc: { symbol: 'cUSDC', underlyingSymbol: 'USDC', decimals: 6 },
  usdt: { symbol: 'cUSDT', underlyingSymbol: 'USDT', decimals: 6 },
};

export function getUnderlyingAddress(key: TokenKey): `0x${string}` {
  return key === 'usdc' ? CONTRACTS.USDC : CONTRACTS.USDT;
}

export function getConfTokenAddress(key: TokenKey): `0x${string}` {
  return key === 'usdc' ? CONTRACTS.CONF_USDC : CONTRACTS.CONF_USDT;
}

export const ERC20_ABI = parseAbi([
  'function balanceOf(address account) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
]);

/** ERC-7984 confidential token (wrap, unwrap, finalizeUnwrap, confidentialTransfer) */
export const CONF_TOKEN_ABI = parseAbi([
  'function wrap(address to, uint256 amount)',
  'function unwrap(address from, address to, bytes32 encryptedAmount, bytes inputProof)',
  'function finalizeUnwrap(bytes32 burntAmount, uint64 burntAmountCleartext, bytes decryptionProof)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
  'function confidentialTransfer(address to, bytes32 encryptedAmount, bytes inputProof)',
  'function setOperator(address operator, uint48 until)',
  'function isOperator(address account, address operator) view returns (bool)',
  'function underlying() view returns (address)',
  'function rate() view returns (uint256)',
  'event UnwrapRequested(address indexed receiver, bytes32 amount)',
  'event UnwrapFinalized(address indexed receiver, bytes32 encryptedAmount, uint64 cleartextAmount)',
]);
