import { useCallback, useEffect, useState } from 'react';
import { useAccount, usePublicClient } from 'wagmi';
import { CONF_TOKEN_ABI } from '../lib/contracts';
import { useFhevmDecrypt } from './useFhevmDecrypt';

const ZERO_HANDLE = '0x' + '0'.repeat(64);

/**
 * Read `confidentialBalanceOf(balanceOwner)` (e.g. Safe address) independently of the connected EOA;
 * decryption signs with the connected wallet (same self-decrypt pattern as Safe Wallet).
 */
export function useConfidentialBalanceFor(balanceOwner: `0x${string}` | null, confTokenAddress: `0x${string}`) {
  const publicClient = usePublicClient();
  const { address, isConnected } = useAccount();
  const { decryptHandle, isDecrypting, isReady: fheReady } = useFhevmDecrypt();

  const [handle, setHandle] = useState<string | null>(null);
  const [decryptedBalance, setDecryptedBalance] = useState<bigint | null>(null);
  const [isLoadingHandle, setIsLoadingHandle] = useState(false);

  const fetchHandle = useCallback(async (): Promise<string | null> => {
    if (!publicClient || !balanceOwner) {
      setHandle(null);
      setDecryptedBalance(null);
      return null;
    }
    setIsLoadingHandle(true);
    try {
      const result = await publicClient.readContract({
        address: confTokenAddress,
        abi: CONF_TOKEN_ABI,
        functionName: 'confidentialBalanceOf',
        args: [balanceOwner],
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
  }, [balanceOwner, publicClient, confTokenAddress]);

  useEffect(() => {
    if (balanceOwner && publicClient) void fetchHandle();
    else {
      setHandle(null);
      setDecryptedBalance(null);
    }
  }, [balanceOwner, publicClient, fetchHandle]);

  const decrypt = useCallback(async () => {
    if (!handle || !fheReady) return null;
    const value = await decryptHandle(handle, confTokenAddress);
    if (value !== null) setDecryptedBalance(value);
    return value;
  }, [handle, fheReady, decryptHandle, confTokenAddress]);

  return {
    handle,
    hasBalance: !!handle,
    decryptedBalance,
    isDecrypted: decryptedBalance !== null,
    isLoadingHandle,
    isDecrypting,
    fheReady: fheReady && isConnected && !!address,
    decrypt,
    refetch: fetchHandle,
    walletConnected: isConnected && !!address,
  };
}
