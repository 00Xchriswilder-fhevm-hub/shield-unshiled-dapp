import { useCallback, useEffect, useState } from 'react';
import { createPublicClient, http } from 'viem';
import { useAccount } from 'wagmi';
import { CONF_TOKEN_ABI, CHAIN, CHAIN_RPC_URL } from '../lib/contracts';
import { useFhevmDecrypt } from './useFhevmDecrypt';

const client = createPublicClient({
  chain: CHAIN,
  transport: http(CHAIN_RPC_URL, { retryCount: 3, timeout: 10_000 }),
});

const ZERO_HANDLE = '0x' + '0'.repeat(64);

export function useConfidentialBalance(confTokenAddress: `0x${string}`) {
  const { address, isConnected } = useAccount();
  const { decryptHandle, isDecrypting, isReady: fheReady } = useFhevmDecrypt();

  const [handle, setHandle] = useState<string | null>(null);
  const [decryptedBalance, setDecryptedBalance] = useState<bigint | null>(null);
  const [isLoadingHandle, setIsLoadingHandle] = useState(false);

  const fetchHandle = useCallback(async (): Promise<string | null> => {
    if (!address) {
      setHandle(null);
      setDecryptedBalance(null);
      return null;
    }
    setIsLoadingHandle(true);
    try {
      const result = await client.readContract({
        address: confTokenAddress,
        abi: CONF_TOKEN_ABI,
        functionName: 'confidentialBalanceOf',
        args: [address],
      });
      const h = result as string;
      const newHandle = h && h !== ZERO_HANDLE ? h : null;
      setHandle(newHandle);
      setDecryptedBalance(null);
      return newHandle;
    } catch {
      setHandle(null);
      setDecryptedBalance(null);
      return null;
    } finally {
      setIsLoadingHandle(false);
    }
  }, [address, confTokenAddress]);

  useEffect(() => {
    if (isConnected && address) void fetchHandle();
    else {
      setHandle(null);
      setDecryptedBalance(null);
    }
  }, [isConnected, address, fetchHandle]);

  const decrypt = useCallback(async () => {
    if (!handle || !fheReady) return null;
    const value = await decryptHandle(handle, confTokenAddress);
    if (value !== null) setDecryptedBalance(value);
    return value;
  }, [handle, fheReady, decryptHandle, confTokenAddress]);

  const refetchAndDecrypt = useCallback(async () => {
    const newHandle = await fetchHandle();
    if (newHandle && fheReady) {
      const value = await decryptHandle(newHandle, confTokenAddress);
      if (value !== null) setDecryptedBalance(value);
    }
  }, [fetchHandle, fheReady, decryptHandle, confTokenAddress]);

  return {
    handle,
    hasBalance: !!handle,
    decryptedBalance,
    isDecrypted: decryptedBalance !== null,
    isLoadingHandle,
    isDecrypting,
    fheReady,
    decrypt,
    refetch: fetchHandle,
    refetchAndDecrypt,
  };
}
