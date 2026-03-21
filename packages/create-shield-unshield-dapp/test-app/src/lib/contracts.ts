/// <reference types="vite/client" />
import { parseAbi } from 'viem';
import { mainnet, sepolia } from 'viem/chains';

const env = import.meta.env;

/** Set to "true" for mainnet, anything else (or unset) = testnet (Sepolia) */
export const isMainnet = env.VITE_MAINNET === 'true';

export const CHAIN = isMainnet ? mainnet : sepolia;

/** Mainnet: Valid Token–Wrapper pairs (Ethereum mainnet) */
const MAINNET_CONTRACTS = {
  USDC: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as `0x${string}`,
  CONF_USDC: '0xe978F22157048E5DB8E5d0797136e86671672B2' as `0x${string}`,
  USDT: '0xdAC17F958D2ee523a2206206994597C130831ec7' as `0x${string}`,
  CONF_USDT: '0xAe0207C757Aa2B4019Ad96edD0092ddc63EF0c50' as `0x${string}`,
} as const;

/** Testnet: from env (Sepolia) */
const SEPOLIA_CONTRACTS = {
  USDC: (env.VITE_USDC_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`,
  CONF_USDC: (env.VITE_CONF_USDC_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`,
  USDT: (env.VITE_USDT_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`,
  CONF_USDT: (env.VITE_CONF_USDT_ADDRESS || '0x0000000000000000000000000000000000000000') as `0x${string}`,
} as const;

export const CONTRACTS = isMainnet ? MAINNET_CONTRACTS : SEPOLIA_CONTRACTS;

/** RPC URL for the active chain (used by hooks and WalletProvider) */
export const CHAIN_RPC_URL = isMainnet
  ? (env.VITE_MAINNET_RPC_URL || 'https://eth.llamarpc.com')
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
