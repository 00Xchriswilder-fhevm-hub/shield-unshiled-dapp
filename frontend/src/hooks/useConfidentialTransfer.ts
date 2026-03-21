/**
 * Confidential transfer: encrypt amount and call confidentialTransfer(to, handle, inputProof).
 * No relayer; SDK only.
 */

import { useCallback, useState } from 'react';
import { useAccount, useWriteContract } from 'wagmi';
import { CONF_TOKEN_ABI, TOKEN_CONFIGS, getConfTokenAddress, type TokenKey } from '../lib/contracts';
import { parseAmount } from '../lib/utils';
import { useFhevmEncrypt } from './useFhevmEncrypt';

export function useConfidentialTransfer(tokenKey: TokenKey) {
  const { address, isConnected } = useAccount();
  const { encryptAmount, isReady: fheReady } = useFhevmEncrypt();
  const { writeContractAsync, isPending } = useWriteContract();
  const confToken = getConfTokenAddress(tokenKey);
  const config = TOKEN_CONFIGS[tokenKey];

  const [isTransferring, setIsTransferring] = useState(false);

  const transfer = useCallback(
    async (toAddress: `0x${string}`, amountHuman: string) => {
      if (!address || !isConnected || !fheReady) return null;
      const amount = parseAmount(amountHuman, config.decimals);
      if (amount <= 0n) return null;
      if (!toAddress || toAddress.length !== 42) return null;
      setIsTransferring(true);
      try {
        const encrypted = await encryptAmount(amount, confToken);
        if (!encrypted?.handles?.[0]) throw new Error('Encryption failed');
        const hash = await writeContractAsync({
          address: confToken,
          abi: CONF_TOKEN_ABI,
          functionName: 'confidentialTransfer',
          args: [toAddress, encrypted.handles[0], encrypted.inputProof as `0x${string}`],
        });
        return hash;
      } finally {
        setIsTransferring(false);
      }
    },
    [address, isConnected, fheReady, encryptAmount, writeContractAsync, confToken, config.decimals]
  );

  return {
    transfer,
    isTransferring: isTransferring || isPending,
    fheReady,
  };
}
