import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPublicClient, http, formatUnits, maxUint256 } from 'viem';
import { useAccount, useWriteContract } from 'wagmi';
import { mainnet, sepolia } from 'viem/chains';
import {
  ERC20_ABI,
  CONF_TOKEN_ABI,
  TOKEN_CONFIGS,
  getContractsForChainId,
  getRpcUrlForChainId,
  getUnderlyingAddress,
  getConfTokenAddress,
  CHAIN,
  CHAIN_RPC_URL,
  MAINNET_CHAIN_ID,
  SEPOLIA_CHAIN_ID,
  type TokenKey,
} from '../lib/contracts';
import { parseAmount } from '../lib/utils';

/** Fallback client when not connected (uses env chain) */
const fallbackClient = createPublicClient({
  chain: CHAIN,
  transport: http(CHAIN_RPC_URL, { retryCount: 3, timeout: 15_000 }),
});

export function useWrapToken(tokenKey: TokenKey) {
  const { address, isConnected, chainId } = useAccount();
  const { writeContractAsync, isPending } = useWriteContract();

  const contracts = useMemo(
    () => (chainId ? getContractsForChainId(chainId) : null),
    [chainId]
  );
  const underlying = contracts ? (tokenKey === 'usdc' ? contracts.USDC : contracts.USDT) : getUnderlyingAddress(tokenKey);
  const confToken = contracts ? (tokenKey === 'usdc' ? contracts.CONF_USDC : contracts.CONF_USDT) : getConfTokenAddress(tokenKey);
  const config = TOKEN_CONFIGS[tokenKey];

  const client = useMemo(() => {
    if (chainId === MAINNET_CHAIN_ID) {
      const rpc = getRpcUrlForChainId(MAINNET_CHAIN_ID);
      return createPublicClient({
        chain: mainnet,
        transport: http(rpc, { retryCount: 3, timeout: 15_000 }),
      });
    }
    if (chainId === SEPOLIA_CHAIN_ID) {
      const rpc = getRpcUrlForChainId(SEPOLIA_CHAIN_ID);
      return createPublicClient({
        chain: sepolia,
        transport: http(rpc, { retryCount: 3, timeout: 15_000 }),
      });
    }
    return fallbackClient;
  }, [chainId]);

  const [balance, setBalance] = useState<bigint>(0n);
  const [allowance, setAllowance] = useState<bigint>(0n);
  const [isLoading, setIsLoading] = useState(false);
  const [isWrappingFlow, setIsWrappingFlow] = useState(false);

  const fetchBalances = useCallback(async () => {
    if (!address) return;
    setIsLoading(true);
    try {
      const bal = await client
        .readContract({ address: underlying, abi: ERC20_ABI, functionName: 'balanceOf', args: [address] })
        .catch(() => 0n);
      const allow = await client
        .readContract({ address: underlying, abi: ERC20_ABI, functionName: 'allowance', args: [address, confToken] })
        .catch(() => 0n);
      setBalance(bal);
      setAllowance(allow);
    } catch {
      setBalance(0n);
      setAllowance(0n);
    } finally {
      setIsLoading(false);
    }
  }, [address, underlying, confToken, client]);

  useEffect(() => {
    if (isConnected && address) void fetchBalances();
  }, [isConnected, address, fetchBalances]);

  const approve = useCallback(async (amountHuman?: string) => {
    if (!address || !isConnected) return null;
    const spendAmount = amountHuman ? parseAmount(amountHuman, config.decimals) : maxUint256;
    const hash = await writeContractAsync({
      address: underlying,
      abi: ERC20_ABI,
      functionName: 'approve',
      args: [confToken, spendAmount],
    });
    await client.waitForTransactionReceipt({ hash });
    await fetchBalances();
    return hash;
  }, [address, isConnected, underlying, confToken, config.decimals, writeContractAsync, fetchBalances, client]);

  const wrap = useCallback(async (amountHuman: string) => {
    if (!address || !isConnected) return null;
    const amount = parseAmount(amountHuman, config.decimals);
    setIsWrappingFlow(true);
    try {
      if (allowance < amount) await approve();
      const hash = await writeContractAsync({
        address: confToken,
        abi: CONF_TOKEN_ABI,
        functionName: 'wrap',
        args: [address, amount],
      });
      await client.waitForTransactionReceipt({ hash });
      await fetchBalances();
      return hash;
    } finally {
      setIsWrappingFlow(false);
    }
  }, [address, isConnected, allowance, approve, confToken, config.decimals, writeContractAsync, fetchBalances, client]);

  return {
    balance,
    balanceFormatted: formatUnits(balance, config.decimals),
    allowance,
    needsApproval: (amount: string) => {
      try { return allowance < parseAmount(amount, config.decimals); } catch { return true; }
    },
    isLoading,
    isWriting: isPending || isWrappingFlow,
    approve,
    wrap,
    refetch: fetchBalances,
  };
}
