import { useCallback } from 'react';
import { useChainId, useWriteContract } from 'wagmi';
import {
  ACL_ABI,
  FHEVM_MULTISIG_HELPER_ABI,
  getAclProxyForChainId,
  getFhevmMultisigHelperForChainId,
} from '../lib/contracts';

export function useMultisigTransferFlow() {
  const chainId = useChainId();
  const { writeContractAsync } = useWriteContract();

  const allowForSafeMultiSig = useCallback(
    async (params: {
      safeAddress: `0x${string}`;
      handle: `0x${string}`;
      inputProof: `0x${string}`;
    }) => {
      const helper = getFhevmMultisigHelperForChainId(chainId);
      if (!helper) throw new Error('FHEVM multisig helper is not configured for this network');
      return writeContractAsync({
        address: helper,
        abi: FHEVM_MULTISIG_HELPER_ABI,
        functionName: 'allowForSafeMultiSig',
        args: [params.safeAddress, [params.handle], params.inputProof],
        chainId,
      });
    },
    [chainId, writeContractAsync]
  );

  const allowForCustomMultiSigOwners = useCallback(
    async (params: {
      multisigAddress: `0x${string}`;
      owners: `0x${string}`[];
      handle: `0x${string}`;
      inputProof: `0x${string}`;
    }) => {
      const helper = getFhevmMultisigHelperForChainId(chainId);
      if (!helper) throw new Error('FHEVM multisig helper is not configured for this network');
      if (params.owners.length === 0) throw new Error('At least one owner is required');
      return writeContractAsync({
        address: helper,
        abi: FHEVM_MULTISIG_HELPER_ABI,
        functionName: 'allowForCustomMultiSigOwners',
        args: [params.multisigAddress, params.owners, [params.handle], params.inputProof],
        chainId,
      });
    },
    [chainId, writeContractAsync]
  );

  const aclAllowHandleForToken = useCallback(
    async (params: { handle: `0x${string}`; confidentialToken: `0x${string}` }) => {
      const acl = getAclProxyForChainId(chainId);
      if (!acl) throw new Error('ACL proxy is not configured for this network (set VITE_MAINNET_ACL_PROXY on mainnet)');
      return writeContractAsync({
        address: acl,
        abi: ACL_ABI,
        functionName: 'allow',
        args: [params.handle, params.confidentialToken],
        chainId,
      });
    },
    [chainId, writeContractAsync]
  );

  return {
    allowForSafeMultiSig,
    allowForCustomMultiSigOwners,
    aclAllowHandleForToken,
    helperAddress: getFhevmMultisigHelperForChainId(chainId),
    aclAddress: getAclProxyForChainId(chainId),
  };
}
