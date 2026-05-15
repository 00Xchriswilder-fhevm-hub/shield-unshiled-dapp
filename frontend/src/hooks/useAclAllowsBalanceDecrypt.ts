import { useQuery } from '@tanstack/react-query';
import { usePublicClient } from 'wagmi';
import { ACL_ABI, getAclProxyForChainId } from '../lib/contracts';

/**
 * `ACL.isAllowed(balanceHandle, walletAddress)` for **balance** user-decrypt — same as Safe Wallet
 * `useAclIsAllowedForBalanceHandle` (second arg is owner EOA, not the confidential token contract).
 */
export function useAclAllowsBalanceDecrypt(
  balanceHandle: string | null | undefined,
  walletAddress: `0x${string}` | undefined,
) {
  const publicClient = usePublicClient();
  const chainId = publicClient?.chain?.id;
  const aclProxy = typeof chainId === 'number' ? getAclProxyForChainId(chainId) : null;
  const h = balanceHandle && /^0x[0-9a-fA-F]{64}$/.test(balanceHandle) ? balanceHandle : null;
  const signer = walletAddress && /^0x[0-9a-fA-F]{40}$/i.test(walletAddress) ? walletAddress : null;

  return useQuery({
    queryKey: ['aclAllowsBalanceDecrypt', chainId, aclProxy, signer, h],
    enabled: !!publicClient && !!aclProxy && !!h && !!signer,
    queryFn: async () => {
      if (!publicClient || !aclProxy || !h || !signer) return false;
      return publicClient.readContract({
        address: aclProxy,
        abi: ACL_ABI,
        functionName: 'isAllowed',
        args: [h as `0x${string}`, signer as `0x${string}`],
      });
    },
    staleTime: 15_000,
  });
}
