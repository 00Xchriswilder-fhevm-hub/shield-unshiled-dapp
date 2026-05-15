import { useQuery } from '@tanstack/react-query';
import { useAccount } from 'wagmi';
import { CHAIN } from '../lib/contracts';
import { getPendingTransactionsNeedingSignature, hasSafeApiKey } from '../lib/safeMultisig';
import { useLastMultisigSafeAddress } from '../lib/lastMultisigSafe';

export function safePendingSignaturesQueryKey(
  chainId: number,
  safe: string | null | undefined,
  signer: string | null | undefined
) {
  return ['safePendingSignatures', chainId, safe?.toLowerCase() ?? '', signer?.toLowerCase() ?? ''] as const;
}

/** Pending Safe Transaction Service txs where the connected wallet still owes a signature. */
export function useSafePendingSignaturesQuery(safe: `0x${string}` | null) {
  const { address, isConnected } = useAccount();
  const enabled = Boolean(isConnected && address && safe && hasSafeApiKey());

  return useQuery({
    queryKey: safePendingSignaturesQueryKey(CHAIN.id, safe ?? undefined, address),
    queryFn: () =>
      getPendingTransactionsNeedingSignature({
        chainId: CHAIN.id,
        safeAddress: safe!,
        signerAddress: address!,
      }),
    enabled,
    staleTime: 15_000,
    refetchInterval: enabled ? 45_000 : false,
    refetchOnWindowFocus: true,
  });
}

/** Sidebar / mobile nav badge: uses the persisted “last Safe” (same key as Confidential Tx). */
export function usePersistedSafePendingCount(): { count: number } {
  const safe = useLastMultisigSafeAddress();
  const q = useSafePendingSignaturesQuery(safe);
  return { count: q.data?.length ?? 0 };
}
