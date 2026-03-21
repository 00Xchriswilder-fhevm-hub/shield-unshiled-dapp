/**
 * ERC-7984 two-step unwrap: unwrap() then finalizeUnwrap() after tx is confirmed.
 */

import { useCallback, useState } from 'react';
import { createPublicClient, http, decodeEventLog, type TransactionReceipt } from 'viem';
import { useAccount, useWriteContract } from 'wagmi';
import { CONF_TOKEN_ABI, TOKEN_CONFIGS, getConfTokenAddress, CHAIN, CHAIN_RPC_URL, type TokenKey } from '../lib/contracts';
import { parseAmount } from '../lib/utils';
import { useFhevm } from '../providers/useFhevmContext';
import { useFhevmEncrypt } from './useFhevmEncrypt';

const publicClient = createPublicClient({
  chain: CHAIN,
  transport: http(CHAIN_RPC_URL, { retryCount: 3, timeout: 10_000 }),
});

type PublicDecryptInstance = {
  publicDecrypt: (handles: string[]) => Promise<{ decryptionProof?: string; clearValues?: Record<string, bigint | number> }>;
};

function parseBurntHandleFromReceipt(receipt: TransactionReceipt, tokenAddress: `0x${string}`): `0x${string}` | null {
  const tokenLower = tokenAddress.toLowerCase();
  for (const log of receipt.logs) {
    if (log.address?.toLowerCase() !== tokenLower) continue;
    try {
      const decoded = decodeEventLog({ abi: CONF_TOKEN_ABI, data: log.data, topics: log.topics });
      if (decoded.eventName === 'UnwrapRequested' && decoded.args && 'amount' in decoded.args) {
        const amount = decoded.args.amount;
        if (typeof amount === 'string' && amount.startsWith('0x') && amount.length === 66) return amount as `0x${string}`;
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function getDecryptionProof(
  instance: PublicDecryptInstance,
  handle: string,
  maxAttempts = 8,
  delayMs = 2000
): Promise<{ cleartext: bigint; decryptionProof: `0x${string}` } | null> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const result = await instance.publicDecrypt([handle]);
      const proof = result?.decryptionProof ?? (result as { decryptionProof?: string })?.decryptionProof;
      const clearValues = result?.clearValues ?? (result as { clearValues?: Record<string, bigint | number> })?.clearValues;
      if (proof && clearValues != null && handle in clearValues) {
        const val = clearValues[handle];
        const cleartext = typeof val === 'bigint' ? val : BigInt(Number(val));
        return {
          cleartext,
          decryptionProof: proof.startsWith('0x') ? (proof as `0x${string}`) : (`0x${proof}` as `0x${string}`),
        };
      }
    } catch {
      /* gateway not ready */
    }
    if (i < maxAttempts - 1) await new Promise((r) => setTimeout(r, delayMs));
  }
  return null;
}

export type UnwrapStep = 'idle' | 'encrypting' | 'confirming' | 'getting_proof' | 'finalizing';

export function useUnwrapToken(tokenKey: TokenKey) {
  const { address, isConnected } = useAccount();
  const { instance, isReady: fheReady } = useFhevm();
  const { encryptAmount } = useFhevmEncrypt();
  const { writeContractAsync, isPending } = useWriteContract();
  const confToken = getConfTokenAddress(tokenKey);
  const config = TOKEN_CONFIGS[tokenKey];

  const [isUnwrapping, setIsUnwrapping] = useState(false);
  const [unwrapStep, setUnwrapStep] = useState<UnwrapStep>('idle');

  const unwrapStepLabels: Record<UnwrapStep, string> = {
    idle: 'Unwrap/Unshield',
    encrypting: 'Preparing…',
    confirming: 'Confirming unwrap…',
    getting_proof: 'Getting decryption proof…',
    finalizing: `Finalizing (receiving ${config.underlyingSymbol})…`,
  };

  /** Unwrap by passing the balance handle directly. Step 1 (unwrap tx) does not need the relayer; step 2 (finalize) needs public decryption via relayer (API key on mainnet). */
  const unwrapByHandle = useCallback(
    async (balanceHandle: `0x${string}`): Promise<string | { hash: string; needsFinalize: true }> => {
      if (!address || !isConnected) throw new Error('Wallet not connected');
      if (!balanceHandle || balanceHandle.length !== 66) throw new Error('Invalid balance handle');
      setIsUnwrapping(true);
      setUnwrapStep('confirming');
      try {
        const hash = await writeContractAsync({
          address: confToken,
          abi: CONF_TOKEN_ABI,
          functionName: 'unwrap',
          args: [address, address, balanceHandle, '0x' as `0x${string}`],
        });
        if (!hash) throw new Error('Unwrap tx failed');
        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        if (receipt.status !== 'success') throw new Error('Unwrap transaction reverted');
        const burntHandle = parseBurntHandleFromReceipt(receipt, confToken) ?? balanceHandle;
        if (!instance) {
          return { hash, needsFinalize: true };
        }
        setUnwrapStep('getting_proof');
        const proofResult = await getDecryptionProof(instance as unknown as PublicDecryptInstance, burntHandle);
        if (!proofResult) throw new Error('Decryption proof not ready. Relayer may be unavailable (mainnet needs API key). Try again when the relayer is set up.');
        setUnwrapStep('finalizing');
        const cleartextU64 = proofResult.cleartext <= 0xffff_ffff_ffff_ffffn ? proofResult.cleartext : 0n;
        const finalizeHash = await writeContractAsync({
          address: confToken,
          abi: CONF_TOKEN_ABI,
          functionName: 'finalizeUnwrap',
          args: [burntHandle, cleartextU64, proofResult.decryptionProof],
        });
        if (finalizeHash) {
          await publicClient.waitForTransactionReceipt({ hash: finalizeHash });
        }
        return finalizeHash ?? hash;
      } finally {
        setIsUnwrapping(false);
        setUnwrapStep('idle');
      }
    },
    [address, isConnected, instance, writeContractAsync, confToken]
  );

  const unwrap = useCallback(
    async (amountHuman: string) => {
      if (!address || !isConnected) throw new Error('Wallet not connected');
      if (!fheReady || !instance) throw new Error('Confidential app not ready. Refresh the page or check your connection.');
      const amount = parseAmount(amountHuman, config.decimals);
      if (amount <= 0n) throw new Error('Enter a valid amount to unwrap');
      setIsUnwrapping(true);
      setUnwrapStep('encrypting');
      try {
        const encrypted = await encryptAmount(amount, confToken);
        if (!encrypted?.handles?.[0]) throw new Error('Encryption failed');
        const handle = encrypted.handles[0];
        setUnwrapStep('confirming');
        const hash = await writeContractAsync({
          address: confToken,
          abi: CONF_TOKEN_ABI,
          functionName: 'unwrap',
          args: [address, address, handle, encrypted.inputProof as `0x${string}`],
        });
        if (!hash) throw new Error('Unwrap tx failed');
        const receipt = await publicClient.waitForTransactionReceipt({ hash });
        if (receipt.status !== 'success') throw new Error('Unwrap transaction reverted');
        const burntHandle = parseBurntHandleFromReceipt(receipt, confToken) ?? handle;
        setUnwrapStep('getting_proof');
        const proofResult = await getDecryptionProof(instance as unknown as PublicDecryptInstance, burntHandle);
        if (!proofResult) throw new Error('Decryption proof not ready. Try again in a few seconds.');
        setUnwrapStep('finalizing');
        const cleartextU64 = proofResult.cleartext <= 0xffff_ffff_ffff_ffffn ? proofResult.cleartext : 0n;
        const finalizeHash = await writeContractAsync({
          address: confToken,
          abi: CONF_TOKEN_ABI,
          functionName: 'finalizeUnwrap',
          args: [burntHandle, cleartextU64, proofResult.decryptionProof],
        });
        if (finalizeHash) {
          await publicClient.waitForTransactionReceipt({ hash: finalizeHash });
        }
        return finalizeHash ?? hash;
      } finally {
        setIsUnwrapping(false);
        setUnwrapStep('idle');
      }
    },
    [address, isConnected, fheReady, instance, encryptAmount, writeContractAsync, confToken, config.decimals, config.underlyingSymbol]
  );

  return {
    unwrap,
    unwrapByHandle,
    isUnwrapping: isUnwrapping || isPending,
    unwrapStep,
    unwrapStepLabel: unwrapStepLabels[unwrapStep],
    fheReady: !!instance && fheReady,
  };
}
