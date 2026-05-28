import Safe from '@safe-global/protocol-kit';
import SafeApiKit from '@safe-global/api-kit';
import type { SafeMultisigConfirmationResponse } from '@safe-global/types-kit';
import { decodeFunctionData, encodeFunctionData, getAddress, parseAbi } from 'viem';
import type { Abi } from 'viem';
import {
  delegateForUserDecryptionContract,
  revokeDelegationContract,
} from '@zama-fhe/sdk';
import { ACL_ABI, CONF_TOKEN_ABI, FHEVM_MULTISIG_HELPER_ABI, getAclProxyForChainId } from './contracts';
import { buildSafeTransactionDetails, type SafeTransactionDetails } from './safeTxDecode';

export type { SafeTransactionDetails, DecodedSafeAction, DecodedParam } from './safeTxDecode';
export {
  buildSafeTransactionDetails,
  contractLabelForAddress,
  findConfidentialTransferHandleInDetails,
  detailsTargetsConfidentialToken,
} from './safeTxDecode';

function getEip1193(): unknown {
  return (window as unknown as { ethereum?: unknown }).ethereum;
}

function getSafeApiKey(): string | undefined {
  const k = import.meta.env.VITE_SAFE_API_KEY;
  return typeof k === 'string' && k.trim() ? k.trim() : undefined;
}

export function hasSafeApiKey(): boolean {
  return Boolean(getSafeApiKey());
}

function requireApiKey(): string {
  const apiKey = getSafeApiKey();
  if (!apiKey) {
    throw new Error(
      'Add VITE_SAFE_API_KEY to frontend/.env (free key: https://developer.safe.global/). Restart the dev server after saving.'
    );
  }
  return apiKey;
}

function requireEthereum(): void {
  if (typeof window === 'undefined' || !(window as unknown as { ethereum?: unknown }).ethereum) {
    throw new Error('No wallet (EIP-1193 provider) found. Connect MetaMask or another browser wallet.');
  }
}

function createApiKit(chainId: number): SafeApiKit {
  return new SafeApiKit({
    chainId: BigInt(chainId),
    apiKey: requireApiKey(),
  });
}

/** Persist Safe tx hash so co-owners on the same browser session can auto-load it. */
export function storageKeySafeTxHash(chainId: number, safeAddress: string): string {
  return `shield-unshield:safeTxHash:${chainId}:${safeAddress.toLowerCase()}`;
}

export function loadStoredSafeTxHash(chainId: number, safeAddress: string): string | null {
  try {
    return sessionStorage.getItem(storageKeySafeTxHash(chainId, safeAddress));
  } catch {
    return null;
  }
}

export function saveStoredSafeTxHash(chainId: number, safeAddress: string, safeTxHash: string): void {
  try {
    sessionStorage.setItem(storageKeySafeTxHash(chainId, safeAddress), safeTxHash);
  } catch {
    /* ignore */
  }
}

export function clearStoredSafeTxHash(chainId: number, safeAddress: string): void {
  try {
    sessionStorage.removeItem(storageKeySafeTxHash(chainId, safeAddress));
  } catch {
    /* ignore */
  }
}

export type SafeInfoSummary = {
  threshold: number;
  ownerCount: number;
  owners: string[];
};

/** On-chain Safe settings (threshold + owners) via Transaction Service. */
export async function fetchSafeInfo(chainId: number, safeAddress: string): Promise<SafeInfoSummary> {
  const apiKit = createApiKit(chainId);
  const info = await apiKit.getSafeInfo(safeAddress);
  return {
    threshold: info.threshold,
    ownerCount: info.owners.length,
    owners: [...info.owners],
  };
}

/** Safe contracts where `ownerAddress` is an owner (Safe Transaction Service index). Not every EOA appears — only Safes the service has indexed. */
export async function fetchSafeAddressesForOwner(chainId: number, ownerAddress: string): Promise<string[]> {
  const apiKit = createApiKit(chainId);
  const res = await apiKit.getSafesByOwner(ownerAddress);
  return res.safes ?? [];
}

export type SafeTxStatusSummary = {
  confirmationCount: number;
  confirmationsRequired: number;
  remainingSignatures: number;
  isExecuted: boolean;
  isSuccessful: boolean | null;
  executionTxHash: string | null;
  confirmations: SafeMultisigConfirmationResponse[];
  /** On-chain calldata for the Safe tx (e.g. confidential token transfer). */
  calldata: `0x${string}` | null;
  /** `to` of the inner call (confidential token contract). */
  to: `0x${string}` | null;
};

/** Pending multisig tx matching exact calldata (for auto-fill when co-owner opens the app). */
export async function findPendingSafeTxHashByCalldata(params: {
  chainId: number;
  safeAddress: string;
  data: `0x${string}`;
}): Promise<string | null> {
  const apiKit = createApiKit(params.chainId);
  const pending = await apiKit.getPendingTransactions(params.safeAddress, { limit: 50 });
  const want = params.data.toLowerCase();
  const match = pending.results.find((tx) => {
    if (tx.isExecuted) return false;
    const d = tx.data?.toLowerCase() ?? '';
    return d === want;
  });
  return match?.safeTxHash ?? null;
}

/** Full tx breakdown for UI (multiSend inner calls, decoded params) — same STS record as status. */
export async function fetchSafeTransactionDetails(
  chainId: number,
  safeTxHash: string
): Promise<SafeTransactionDetails | null> {
  try {
    const apiKit = createApiKit(chainId);
    const tx = await apiKit.getTransaction(safeTxHash);
    return buildSafeTransactionDetails(chainId, tx as unknown as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function getSafeTransactionStatus(
  chainId: number,
  safeTxHash: string
): Promise<SafeTxStatusSummary | null> {
  try {
    const apiKit = createApiKit(chainId);
    const tx = await apiKit.getTransaction(safeTxHash);
    const confirmationCount = tx.confirmations?.length ?? 0;
    const confirmationsRequired = tx.confirmationsRequired;
    const remainingSignatures = tx.isExecuted ? 0 : Math.max(0, confirmationsRequired - confirmationCount);
    const rawData = tx.data;
    const calldata =
      typeof rawData === 'string' && rawData.startsWith('0x') && rawData.length > 2
        ? (rawData as `0x${string}`)
        : null;
    let to: `0x${string}` | null = null;
    if (tx.to) {
      try {
        to = getAddress(tx.to) as `0x${string}`;
      } catch {
        to = null;
      }
    }
    return {
      confirmationCount,
      confirmationsRequired,
      remainingSignatures,
      isExecuted: tx.isExecuted,
      isSuccessful: tx.isSuccessful,
      executionTxHash: tx.transactionHash,
      confirmations: tx.confirmations ?? [],
      calldata,
      to,
    };
  } catch {
    return null;
  }
}

export function addressHasConfirmed(
  confirmations: SafeMultisigConfirmationResponse[],
  address: string | undefined
): boolean {
  if (!address) return false;
  const a = address.toLowerCase();
  return confirmations.some((c) => c.owner.toLowerCase() === a);
}

/** Pending Safe txs (from Transaction Service) where `signerAddress` has not yet confirmed. Not on-chain — reads Safe’s indexer API. */
export type PendingTxNeedingSignature = {
  safeTxHash: string;
  nonce?: number;
  to: string;
  confirmationCount: number;
  confirmationsRequired: number;
};

export async function getPendingTransactionsNeedingSignature(params: {
  chainId: number;
  safeAddress: string;
  signerAddress: string;
}): Promise<PendingTxNeedingSignature[]> {
  const apiKit = createApiKit(params.chainId);
  const pending = await apiKit.getPendingTransactions(params.safeAddress, { limit: 50 });
  const out: PendingTxNeedingSignature[] = [];
  for (const tx of pending.results) {
    if (tx.isExecuted) continue;
    const confirmations = tx.confirmations ?? [];
    if (addressHasConfirmed(confirmations, params.signerAddress)) continue;
    out.push({
      safeTxHash: tx.safeTxHash,
      nonce: typeof tx.nonce === 'number' ? tx.nonce : undefined,
      to: tx.to,
      confirmationCount: confirmations.length,
      confirmationsRequired: tx.confirmationsRequired,
    });
  }
  return out;
}

function pendingTxNonce(tx: { nonce?: unknown }): number {
  const n = tx.nonce;
  if (typeof n === 'number' && !Number.isNaN(n)) return n;
  if (typeof n === 'string') {
    const p = parseInt(n, 10);
    return Number.isNaN(p) ? 0 : p;
  }
  return 0;
}

/**
 * Best Safe tx hash to focus for this wallet: first pending tx that still needs this owner's signature;
 * otherwise the lowest-nonce non-executed tx (covers "already signed, waiting to execute or for others").
 */
export async function fetchBestPendingSafeTxHashForWallet(params: {
  chainId: number;
  safeAddress: string;
  signerAddress: string;
}): Promise<string | null> {
  const apiKit = createApiKit(params.chainId);
  const pending = await apiKit.getPendingTransactions(params.safeAddress, { limit: 50 });
  const list = pending.results.filter((tx) => !tx.isExecuted);
  if (list.length === 0) return null;

  const needingSig = list
    .filter((tx) => !addressHasConfirmed(tx.confirmations ?? [], params.signerAddress))
    .sort((a, b) => pendingTxNonce(a) - pendingTxNonce(b));
  if (needingSig.length > 0) {
    return needingSig[0].safeTxHash;
  }

  const sorted = [...list].sort((a, b) => pendingTxNonce(a) - pendingTxNonce(b));
  return sorted[0]?.safeTxHash ?? null;
}

export type SafeMultisigHistoryItem = {
  safeTxHash: string;
  nonce: string;
  to: string;
  isExecuted: boolean;
  submissionDate: string;
  executionDate: string | null;
  transactionHash: string | null;
  /** Function name when known; first 4 bytes (0x…) if unknown calldata; null if nothing to show. */
  methodLabel: string | null;
  confirmationsRequired: number;
  confirmationCount: number;
};

/**
 * ABIs for contracts this app uses. Safe Transaction Service often cannot decode custom/Zama
 * contracts (404 / empty method) — we match calldata locally like Etherscan.
 */
const HISTORY_LOCAL_DECODE_ABIS: Abi[] = [
  CONF_TOKEN_ABI,
  ACL_ABI,
  parseAbi([
    'function delegateForUserDecryption(address delegate, address contractAddress, uint64 expirationDate)',
    'function revokeDelegationForUserDecryption(address delegate, address contractAddress)',
  ]),
  FHEVM_MULTISIG_HELPER_ABI,
  parseAbi([
    'function transfer(address to, uint256 amount)',
    'function transferFrom(address from, address to, uint256 amount)',
  ]),
];

function normalizeMultisigTxData(raw: string | undefined): `0x${string}` | undefined {
  if (!raw || raw === '0x') return undefined;
  const d = raw.startsWith('0x') ? raw : `0x${raw}`;
  return d.length >= 10 ? (d as `0x${string}`) : undefined;
}

function tryDecodeMethodWithKnownAbis(data: `0x${string}`): string | null {
  if (data.length < 10) return null;
  for (const abi of HISTORY_LOCAL_DECODE_ABIS) {
    try {
      return decodeFunctionData({ abi, data }).functionName;
    } catch {
      /* try next ABI */
    }
  }
  return null;
}

function isNonZeroValue(value: string | undefined): boolean {
  if (value === undefined || value === null) return false;
  try {
    return BigInt(value) > 0n;
  } catch {
    return false;
  }
}

/**
 * Resolve a human-readable method label for history rows.
 *
 * We do **not** call Safe Transaction Service `POST .../data-decoder/` here: it returns HTTP 404
 * for unknown ABIs (Zama, custom tokens), which spams the browser console even when caught.
 * The list response may already include `dataDecoded.method`; otherwise we decode locally with viem
 * (known ABIs) or show the 4-byte selector.
 */
function resolveMultisigTxMethodLabel(tx: {
  data?: string;
  dataDecoded?: { method?: string } | null;
  value?: string;
}): string | null {
  const fromList = tx.dataDecoded?.method ?? null;
  if (fromList) return fromList;

  const data = normalizeMultisigTxData(tx.data);

  if (data && data.length >= 10) {
    const local = tryDecodeMethodWithKnownAbis(data);
    if (local) return local;
    return data.slice(0, 10);
  }

  if (isNonZeroValue(tx.value)) {
    return 'ETH transfer';
  }

  return null;
}

/** Recent multisig txs for a Safe from the Transaction Service (newest first). */
export async function fetchSafeMultisigTransactionHistory(
  chainId: number,
  safeAddress: string,
  limit = 25
): Promise<SafeMultisigHistoryItem[]> {
  const apiKit = createApiKit(chainId);
  const res = await apiKit.getMultisigTransactions(safeAddress, {
    limit,
    ordering: '-modified',
  });

  return res.results.map((tx) => ({
    safeTxHash: tx.safeTxHash,
    nonce: String(tx.nonce),
    to: tx.to,
    isExecuted: tx.isExecuted,
    submissionDate: tx.submissionDate,
    executionDate: tx.executionDate,
    transactionHash: tx.transactionHash,
    methodLabel: resolveMultisigTxMethodLabel(tx),
    confirmationsRequired: tx.confirmationsRequired,
    confirmationCount: tx.confirmations?.length ?? 0,
  }));
}

function blockExplorerBaseUrl(chainId: number): string {
  if (chainId === 11155111) return 'https://sepolia.etherscan.io';
  if (chainId === 1) return 'https://etherscan.io';
  return 'https://etherscan.io';
}

/**
 * Block explorer link for a Safe history row. Uses the on-chain execution tx when present;
 * otherwise the Safe contract (pending txs have no chain tx hash).
 * Safe web URLs like `safe=eth:11155111:...` often fail to load; Etherscan is reliable.
 */
export function blockExplorerSafeMultisigHistoryUrl(
  chainId: number,
  safeAddress: string,
  row: { isExecuted: boolean; transactionHash: string | null | undefined }
): string {
  const safe = safeAddress.startsWith('0x') ? safeAddress : `0x${safeAddress}`;
  const base = blockExplorerBaseUrl(chainId);
  const raw = row.transactionHash;
  if (row.isExecuted && raw && /^0x[0-9a-fA-F]{64}$/.test(raw.startsWith('0x') ? raw : `0x${raw}`)) {
    const tx = raw.startsWith('0x') ? raw : `0x${raw}`;
    return `${base}/tx/${tx}`;
  }
  return `${base}/address/${safe}`;
}

/**
 * Open a queued multisig tx in Safe{Wallet} web (same Transaction Service backend).
 * Uses `safe=eth:<chainId>:<address>` like this app’s Tx Builder links.
 */
export function safeAppTransactionUrl(chainId: number, safeAddress: string, safeTxHash: string): string {
  let safe: string;
  try {
    safe = getAddress(safeAddress);
  } catch {
    safe = safeAddress.startsWith('0x') ? safeAddress : `0x${safeAddress}`;
  }
  return `https://app.safe.global/transactions/tx?safe=eth:${chainId}:${safe}&id=${safeTxHash}`;
}

export async function proposeSafeTransaction(params: {
  chainId: number;
  safeAddress: `0x${string}`;
  to: `0x${string}`;
  data: `0x${string}`;
  senderAddress: `0x${string}`;
}): Promise<{ safeTxHash: string }> {
  requireEthereum();
  requireApiKey();
  const protocolKit = await Safe.init({
    provider: getEip1193() as never,
    signer: params.senderAddress,
    safeAddress: params.safeAddress,
  });
  const safeTransaction = await protocolKit.createTransaction({
    transactions: [{ to: params.to, data: params.data, value: '0' }],
  });
  const safeTxHash = await protocolKit.getTransactionHash(safeTransaction);
  const signature = await protocolKit.signHash(safeTxHash);
  const apiKit = createApiKit(params.chainId);
  await apiKit.proposeTransaction({
    safeAddress: params.safeAddress,
    safeTransactionData: safeTransaction.data,
    safeTxHash,
    senderAddress: params.senderAddress,
    senderSignature: signature.data,
    origin: 'shield-unshield-dapp',
  });
  return { safeTxHash };
}

/** uint64 sentinel for permanent decryption delegation (\`2^64-1\`). Matches Zama SDK default when expiry is omitted. */
export const ACL_PERMANENT_DELEGATION_EXPIRY_UINT64 = BigInt('18446744073709551615');

/** Default on-chain delegation lifetime for new grant proposals in this app. */
export const DELEGATION_GRANT_TTL_MONTHS = 2;

/** UTC unix seconds for ACL \`expirationDate\` (~N calendar months from now). */
export function delegationExpiryUnixSeconds(monthsFromNow = DELEGATION_GRANT_TTL_MONTHS): bigint {
  const expiry = new Date();
  expiry.setUTCMonth(expiry.getUTCMonth() + monthsFromNow);
  return BigInt(Math.floor(expiry.getTime() / 1000));
}

/** Calldata for `ACL.delegateForUserDecryption` (call \`to\` must be ACL proxy). */
export function encodeAclDelegateForUserDecryptionCalldata(params: {
  aclProxy: `0x${string}`;
  delegate: `0x${string}`;
  confidentialToken: `0x${string}`;
  expirationDate?: bigint;
}): `0x${string}` {
  const expiry = params.expirationDate ?? ACL_PERMANENT_DELEGATION_EXPIRY_UINT64;
  const cfg = delegateForUserDecryptionContract(
    params.aclProxy,
    params.delegate,
    params.confidentialToken,
    expiry,
  );
  return encodeFunctionData({
    abi: cfg.abi,
    functionName: cfg.functionName,
    args: cfg.args as never,
  });
}

/** Calldata for `ACL.revokeDelegationForUserDecryption`. */
export function encodeAclRevokeDelegationForUserDecryptionCalldata(params: {
  aclProxy: `0x${string}`;
  delegate: `0x${string}`;
  confidentialToken: `0x${string}`;
}): `0x${string}` {
  const cfg = revokeDelegationContract(params.aclProxy, params.delegate, params.confidentialToken);
  return encodeFunctionData({
    abi: cfg.abi,
    functionName: cfg.functionName,
    args: cfg.args as never,
  });
}

/** Propose delegation grant via Safe Transaction Service (same submission path as Confidential Tx). After execution \`delegator = Safe\`. */
export async function proposeDelegationGrantSafeTransaction(params: {
  chainId: number;
  safeAddress: `0x${string}`;
  delegateAddress: `0x${string}`;
  confidentialToken: `0x${string}`;
  senderAddress: `0x${string}`;
  expirationDate?: bigint;
}): Promise<{ safeTxHash: string }> {
  const aclProxy = getAclProxyForChainId(params.chainId);
  if (!aclProxy) {
    throw new Error('ACL proxy is not configured for this chain.');
  }
  const data = encodeAclDelegateForUserDecryptionCalldata({
    aclProxy,
    delegate: params.delegateAddress,
    confidentialToken: params.confidentialToken,
    expirationDate: params.expirationDate ?? delegationExpiryUnixSeconds(),
  });
  return proposeSafeTransaction({
    chainId: params.chainId,
    safeAddress: params.safeAddress,
    to: aclProxy,
    data,
    senderAddress: params.senderAddress,
  });
}

/** Propose delegation revoke via Safe Transaction Service. */
export async function proposeDelegationRevokeSafeTransaction(params: {
  chainId: number;
  safeAddress: `0x${string}`;
  delegateAddress: `0x${string}`;
  confidentialToken: `0x${string}`;
  senderAddress: `0x${string}`;
}): Promise<{ safeTxHash: string }> {
  const aclProxy = getAclProxyForChainId(params.chainId);
  if (!aclProxy) {
    throw new Error('ACL proxy is not configured for this chain.');
  }
  const data = encodeAclRevokeDelegationForUserDecryptionCalldata({
    aclProxy,
    delegate: params.delegateAddress,
    confidentialToken: params.confidentialToken,
  });
  return proposeSafeTransaction({
    chainId: params.chainId,
    safeAddress: params.safeAddress,
    to: aclProxy,
    data,
    senderAddress: params.senderAddress,
  });
}

/** `ACL.allow(balanceHandle, owner)` — grant each Safe owner EOA permission to user-decrypt `confidentialBalanceOf(Safe)` (Safe Wallet balance ACL flow). */
function encodeAclAllowBalanceOwnerCalldata(handle: `0x${string}`, owner: `0x${string}`): `0x${string}` {
  return encodeFunctionData({
    abi: ACL_ABI,
    functionName: 'allow',
    args: [handle, owner],
  });
}

/**
 * Propose a Safe tx that calls ACL.allow(handle, owner) once per owner (batched by protocol-kit when needed).
 * After execution, each owner can pass `isAllowed(handle, owner)` and use user-decrypt on the balance handle.
 */
export async function proposeBalanceAclAllowTransaction(params: {
  chainId: number;
  safeAddress: `0x${string}`;
  balanceHandle: `0x${string}`;
  senderAddress: `0x${string}`;
}): Promise<{ safeTxHash: string }> {
  requireEthereum();
  requireApiKey();
  const aclProxy = getAclProxyForChainId(params.chainId);
  if (!aclProxy) {
    throw new Error('ACL proxy is not configured for this chain (set env ACL proxy for mainnet / Sepolia).');
  }
  const info = await fetchSafeInfo(params.chainId, params.safeAddress);
  const owners = info.owners.map((o) => getAddress(o) as `0x${string}`);
  if (owners.length === 0) {
    throw new Error('This Safe has no owners; cannot build ACL.allow calls.');
  }

  const protocolKit = await Safe.init({
    provider: getEip1193() as never,
    signer: params.senderAddress,
    safeAddress: params.safeAddress,
  });

  const transactions = owners.map((owner) => ({
    to: aclProxy,
    data: encodeAclAllowBalanceOwnerCalldata(params.balanceHandle, owner),
    value: '0',
  }));

  const safeTransaction = await protocolKit.createTransaction({ transactions });
  const safeTxHash = await protocolKit.getTransactionHash(safeTransaction);
  const signature = await protocolKit.signHash(safeTxHash);
  const apiKit = createApiKit(params.chainId);
  await apiKit.proposeTransaction({
    safeAddress: params.safeAddress,
    safeTransactionData: safeTransaction.data,
    safeTxHash,
    senderAddress: params.senderAddress,
    senderSignature: signature.data,
    origin: 'shield-unshield-dapp-balance-acl',
  });
  return { safeTxHash };
}

export async function confirmSafeTransaction(params: {
  chainId: number;
  safeAddress: `0x${string}`;
  safeTxHash: string;
  signerAddress: `0x${string}`;
}): Promise<void> {
  requireEthereum();
  requireApiKey();
  const protocolKit = await Safe.init({
    provider: getEip1193() as never,
    signer: params.signerAddress,
    safeAddress: params.safeAddress,
  });
  const signature = await protocolKit.signHash(params.safeTxHash);
  const apiKit = createApiKit(params.chainId);
  await apiKit.confirmTransaction(params.safeTxHash, signature.data);
}

export async function executeSafeTransaction(params: {
  chainId: number;
  safeAddress: `0x${string}`;
  safeTxHash: string;
  signerAddress: `0x${string}`;
}): Promise<{ hash: string }> {
  requireEthereum();
  requireApiKey();
  const apiKit = createApiKit(params.chainId);
  const serviceTx = await apiKit.getTransaction(params.safeTxHash);
  const protocolKit = await Safe.init({
    provider: getEip1193() as never,
    signer: params.signerAddress,
    safeAddress: params.safeAddress,
  });
  const safeTx = await protocolKit.toSafeTransactionType(serviceTx);
  const result = await protocolKit.executeTransaction(safeTx);
  return { hash: result.hash };
}
