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

const ADDR_ZERO = '0x0000000000000000000000000000000000000000' as const;

/** True when env placeholders or invalid values must not replace hardcoded Sepolia defaults. */
function looksUnsetOrPlaceholder(raw: string | undefined): boolean {
  if (raw === undefined || raw === null) return true;
  const t = typeof raw === 'string' ? raw.trim() : '';
  if (!t || t.toLowerCase() === ADDR_ZERO) return true;
  if (/^0x\.+\.?$/i.test(t)) return true;
  if (t.length < 42) return true;
  try {
    void getAddress(t);
    return false;
  } catch {
    return true;
  }
}

/** Prefer first valid checksummed address; fallback when env is missing / placeholder / zero. */
function pickAddress(primary: string | undefined, aliases: readonly (string | undefined)[], fallback: string): `0x${string}` {
  const cands = [primary, ...aliases];
  for (const c of cands) {
    if (!c || looksUnsetOrPlaceholder(c)) continue;
    try {
      return getAddress(c.trim()) as `0x${string}`;
    } catch {
      continue;
    }
  }
  return checksum(fallback);
}

/** Mainnet: Token–Wrapper pairs (EIP-55 checksummed); optional env overrides */
const MAINNET_CONTRACTS = {
  BRON: checksum(env.VITE_MAINNET_BRON_ADDRESS || '0xBA2C598E11eD093079cC324FCa5BbbA99F616E83'),
  CONF_BRON: checksum(env.VITE_MAINNET_CONF_BRON_ADDRESS || '0x85dE671c3bec1aDeD752c3Cea943521181C826bc'),
  TGBP: checksum(env.VITE_MAINNET_TGBP_ADDRESS || '0x27f6c8289550fCE67f6B50BeD1F519966aFE5287'),
  CONF_TGBP: checksum(env.VITE_MAINNET_CONF_TGBP_ADDRESS || '0xa873750ccBafD5ec7Dd13bfD5237d7129832eDD9'),
  USDC: checksum(env.VITE_MAINNET_USDC_ADDRESS || '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48'),
  CONF_USDC: checksum(env.VITE_MAINNET_CONF_USDC_ADDRESS || '0xe978F22157048E5DB8E5d07971376e86671672B2'),
  USDT: checksum(env.VITE_MAINNET_USDT_ADDRESS || '0xdAC17F958D2ee523a2206206994597C13D831ec7'),
  CONF_USDT: checksum(env.VITE_MAINNET_CONF_USDT_ADDRESS || '0xAe0207C757Aa2B4019Ad96edD0092ddc63EF0c50'),
  WETH: checksum(env.VITE_MAINNET_WETH_ADDRESS || '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2'),
  CONF_WETH: checksum(env.VITE_MAINNET_CONF_WETH_ADDRESS || '0xda9396b82634Ea99243cE51258B6A5Ae512D4893'),
  XAUT: checksum(env.VITE_MAINNET_XAUT_ADDRESS || '0x68749665FF8D2d112Fa859AA293F07A622782F38'),
  CONF_XAUT: checksum(env.VITE_MAINNET_CONF_XAUT_ADDRESS || '0x73cc9aF9d6BEFdb3c3fAf8a5E8c05Cb95FdaEEf1'),
  ZAMA: checksum(env.VITE_MAINNET_ZAMA_ADDRESS || '0xA12CC123ba206d4031D1c7f6223D1C2Ec249f4f3'),
  CONF_ZAMA: checksum(env.VITE_MAINNET_CONF_ZAMA_ADDRESS || '0x80CB147Fd86dC6dEe3Eee7e4Cee33d1397d98071'),
} as const;

/** Sepolia hardcoded pairs (always valid fallbacks — env overrides when set correctly). */
const SEPOLIA_CIRCLE_USDC = '0x1c7D4B196Cb0C7B01D743Fbc6116a902379C7238';
/** Your Sepolia USDT + cUSDT deployment */
const SEPOLIA_DEFAULT_USDT = '0xa7dA08FafDC9097Cc0E7D4f113A61e31d7e8e9b0';
const SEPOLIA_DEFAULT_CONF_USDT = '0x4E7B06D78965594eB5EF5414c357ca21E1554491';

const SEPOLIA_CONTRACTS = {
  USDC: pickAddress(
    env.VITE_USDC_ADDRESS,
    [env.VITE_SEPOLIA_USDC_ADDRESS],
    SEPOLIA_CIRCLE_USDC
  ),
  CONF_USDC: pickAddress(env.VITE_CONF_USDC_ADDRESS, [env.VITE_SEPOLIA_CONF_USDC_ADDRESS, env.VITE_SEPOLIA_CONF_USDC], ADDR_ZERO),
  USDT: pickAddress(env.VITE_USDT_ADDRESS, [], SEPOLIA_DEFAULT_USDT),
  CONF_USDT: pickAddress(env.VITE_CONF_USDT_ADDRESS, [], SEPOLIA_DEFAULT_CONF_USDT),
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

/**
 * fhEVM ACL (Sepolia): call the **proxy** for `allow` / reads. The implementation
 * address is the logic contract behind the UUPS proxy (Etherscan “implementation”).
 */
export const SEPOLIA_ACL_PROXY = checksum(
  env.VITE_SEPOLIA_ACL_PROXY || '0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D'
);
export const SEPOLIA_ACL_IMPLEMENTATION = checksum(
  env.VITE_SEPOLIA_ACL_IMPLEMENTATION || '0x2d018Af3Eb39b91ABd795D43F4afEA5dBe54ECc3'
);

/** Optional mainnet ACL proxy when multisig / ACL UI is enabled on mainnet */
export const MAINNET_ACL_PROXY = env.VITE_MAINNET_ACL_PROXY
  ? checksum(env.VITE_MAINNET_ACL_PROXY)
  : null;

/** ACL contract the dApp should target for transactions (proxy, not implementation). */
export function getAclProxyForChainId(chainId: number): `0x${string}` | null {
  if (chainId === SEPOLIA_CHAIN_ID) return SEPOLIA_ACL_PROXY;
  if (chainId === MAINNET_CHAIN_ID) return MAINNET_ACL_PROXY;
  return null;
}

/**
 * Minimal ACL ABI for Zama-style `allowHandle` → `allow(handle, account)` where
 * `account` is the confidential token (wrapper) contract address.
 */
export const ACL_ABI = parseAbi([
  'function allow(bytes32 handle, address account)',
  'function isAllowed(bytes32 handle, address account) view returns (bool)',
]);

/** Zama FHEVM multisig helper — encrypt against this contract, then call allowForSafe* (see Zama docs). */
export const MAINNET_FHEVM_MULTISIG_HELPER = checksum(
  env.VITE_MAINNET_FHEVM_MULTISIG_HELPER || '0xd430F46fE522a32b12ce92C719f437fFce35e127'
);
export const SEPOLIA_FHEVM_MULTISIG_HELPER = checksum(
  env.VITE_SEPOLIA_FHEVM_MULTISIG_HELPER || '0xc51693587A5ec99FF131Ccd8aa6Fb424B17f5F61'
);

export function getFhevmMultisigHelperForChainId(chainId: number): `0x${string}` | null {
  if (chainId === SEPOLIA_CHAIN_ID) return SEPOLIA_FHEVM_MULTISIG_HELPER;
  if (chainId === MAINNET_CHAIN_ID) return MAINNET_FHEVM_MULTISIG_HELPER;
  return null;
}

export const FHEVM_MULTISIG_HELPER_ABI = parseAbi([
  'function allowForSafeMultiSig(address safeMultisig, bytes32[] inputHandles, bytes inputProof)',
  'function allowForCustomMultiSigOwners(address multisig, address[] owners, bytes32[] inputHandles, bytes inputProof)',
]);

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
