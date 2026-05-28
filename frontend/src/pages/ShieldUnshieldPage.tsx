import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { erc20Abi, formatUnits, isAddress, parseUnits, zeroAddress } from 'viem';
import { useAccount, useChainId, usePublicClient, useReadContract, useSwitchChain } from 'wagmi';
import { mainnet, sepolia } from 'wagmi/chains';
import {
  useAllow,
  useApproveUnderlying,
  useConfidentialBalance,
  useConfidentialTransfer,
  useIsAllowed,
  useResumeUnshield,
  useShield,
  useUnderlyingAllowance,
  useUnshield,
  useWrapperDiscovery,
  useZamaSDK,
} from '@zama-fhe/react-sdk';
import { clearPendingUnshield, loadPendingUnshield } from '@zama-fhe/sdk';
import toast from 'react-hot-toast';
import { Shield, Send, ShieldOff } from 'lucide-react';

import { WalletConnectControl } from '../components/WalletConnectControl';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import {
  TOKEN_CONFIGS,
  getContractsForChainId,
  MAINNET_CHAIN_ID,
  SEPOLIA_CHAIN_ID,
  type TokenKey,
} from '../lib/contracts';
import { formatAmount } from '../lib/utils';
import { zamaHumanizeError } from '../lib/zamaHumanizeError';

function ShieldTokenPanelInner({
  tokenKey,
  title,
  confAddr,
  underlyingAddr,
}: {
  tokenKey: TokenKey;
  title: string;
  confAddr: `0x${string}`;
  underlyingAddr: `0x${string}`;
}) {
  const chainId = useChainId();
  const { address, isConnected } = useAccount();
  const publicClient = usePublicClient({ chainId });
  const sdk = useZamaSDK();
  const config = TOKEN_CONFIGS[tokenKey];
  const decimals = config.decimals;

  const { data: wrapperFromRegistry, isPending: wrapperDiscoveryPending } = useWrapperDiscovery({
    tokenAddress: confAddr,
    erc20Address: underlyingAddr,
  });

  const zamaShieldConfig = useMemo(() => {
    const w = wrapperFromRegistry;
    if (w != null && w !== zeroAddress && w !== confAddr) {
      return { tokenAddress: confAddr, wrapperAddress: w };
    }
    return { tokenAddress: confAddr };
  }, [confAddr, wrapperFromRegistry]);

  const wrapperForAllowance =
    wrapperFromRegistry != null && wrapperFromRegistry !== zeroAddress ? wrapperFromRegistry : confAddr;

  const { data: underlyingAllowance, refetch: refetchUnderlyingAllowance } = useUnderlyingAllowance(
    { tokenAddress: confAddr, wrapperAddress: wrapperForAllowance },
    { enabled: Boolean(isConnected && address) }
  );

  const { data: allowed, isLoading: isAllowCheckLoading } = useIsAllowed({
    contractAddresses: [confAddr],
  });
  const { mutateAsync: allow, isPending: isAllowing } = useAllow();

  const {
    data: publicBal,
    isPending: pubPending,
    error: pubError,
  } = useReadContract({
    address: underlyingAddr,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: address ? [address] : undefined,
    chainId,
    query: { enabled: Boolean(isConnected && address), retry: 2 },
  });

  const [confBalanceRequested, setConfBalanceRequested] = useState(false);
  const {
    data: confBal,
    isFetching: confLoading,
    error: confBalError,
    refetch: refetchConfBal,
  } = useConfidentialBalance({ tokenAddress: confAddr }, { enabled: confBalanceRequested && isConnected });

  const { mutateAsync: approveUnderlying, isPending: approvingUnderlying } =
    useApproveUnderlying(zamaShieldConfig);
  const { mutateAsync: shield, isPending: shielding } = useShield(zamaShieldConfig);
  const { mutateAsync: unshield, isPending: unshielding } = useUnshield(zamaShieldConfig);
  const { mutateAsync: resumeUnshield } = useResumeUnshield(zamaShieldConfig);
  const resumeRef = useRef(resumeUnshield);
  resumeRef.current = resumeUnshield;

  const [wrapAmount, setWrapAmount] = useState('');
  const [unwrapAmount, setUnwrapAmount] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setConfBalanceRequested(false);
    setWrapAmount('');
    setUnwrapAmount('');
    setErr(null);
  }, [confAddr, chainId]);

  useEffect(() => {
    if (!isConnected || !address) return;
    let cancelled = false;
    void (async () => {
      try {
        const pending = await loadPendingUnshield(sdk.storage, confAddr);
        if (!pending || cancelled) return;
        toast.loading('Resuming interrupted unshield…', { id: 'resume-unsh' });
        await resumeRef.current({ unwrapTxHash: pending });
        await clearPendingUnshield(sdk.storage, confAddr);
        if (!cancelled) {
          toast.success('Unshield finished.', { id: 'resume-unsh' });
          void refetchConfBal();
        }
      } catch (e) {
        if (!cancelled) toast.error(zamaHumanizeError(e), { id: 'resume-unsh' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [confAddr, isConnected, address, sdk.storage, refetchConfBal]);

  const onRevealConfBal = async () => {
    if (isAllowCheckLoading) return;
    setErr(null);
    try {
      if (allowed !== true) {
        await allow([confAddr]);
      }
      setConfBalanceRequested(true);
    } catch (e) {
      setErr(zamaHumanizeError(e));
    }
  };

  const onShield = async () => {
    if (!wrapAmount || !publicClient) return;
    setErr(null);
    try {
      const amount = parseUnits(wrapAmount, decimals);
      const allowanceNow = underlyingAllowance ?? 0n;
      if (allowanceNow < amount) {
        toast.loading('Approving…', { id: 'shield-flow' });
        const approveResult = await approveUnderlying({ amount });
        const txHash = (approveResult as { txHash?: `0x${string}` }).txHash;
        if (txHash) await publicClient.waitForTransactionReceipt({ hash: txHash });
        toast.loading('Confirming allowance…', { id: 'shield-flow' });
        let sufficient = false;
        for (let i = 0; i < 30; i++) {
          const { data: nextAllow } = await refetchUnderlyingAllowance();
          if ((nextAllow ?? 0n) >= amount) {
            sufficient = true;
            break;
          }
          await new Promise((r) => setTimeout(r, 250));
        }
        if (!sufficient) {
          throw new Error('Allowance still below shield amount after approve. Retry or check explorer.');
        }
      }
      toast.loading('Confirm shield…', { id: 'shield-flow' });
      await shield({ amount, approvalStrategy: 'skip' });
      toast.success(`Shielded · ${config.symbol}`, { id: 'shield-flow' });
      setWrapAmount('');
      void refetchConfBal();
    } catch (e) {
      toast.dismiss('shield-flow');
      setErr(zamaHumanizeError(e));
    }
  };

  const onUnshield = async () => {
    if (!unwrapAmount.trim()) return;
    setErr(null);
    try {
      const amount = parseUnits(unwrapAmount.trim(), decimals);
      toast.loading('Unshielding…', { id: 'unsh' });
      await unshield({
        amount,
        onUnwrapSubmitted: () =>
          toast.loading('Unwrap mined — finalizing via relayer…', { id: 'unsh' }),
        onFinalizing: () => toast.loading('Finalizing…', { id: 'unsh' }),
        onFinalizeSubmitted: () =>
          toast.success(`Unwrapped · ${config.underlyingSymbol}`, { id: 'unsh' }),
      });
      setUnwrapAmount('');
      void refetchConfBal();
    } catch (e) {
      toast.dismiss('unsh');
      setErr(zamaHumanizeError(e));
    }
  };

  const publicBalDisplay =
    pubError instanceof Error ? zamaHumanizeError(pubError) :
    pubPending && publicBal === undefined ? '…' :
    publicBal !== undefined ? `${formatUnits(publicBal, decimals)} ${config.underlyingSymbol}` : '—';

  const decrypted =
    confBal !== undefined && confBalanceRequested && !confLoading && !confBalError
      ? formatAmount(confBal as bigint, decimals)
      : confBalanceRequested && confLoading ? 'Decrypting…' :
      confBalanceRequested && confBalError ? zamaHumanizeError(confBalError) :
      '—';

  return (
    <div className="premium-panel relative overflow-hidden transition-shadow duration-200">
      <div className="gradient-card-header relative overflow-hidden px-4 py-3 sm:px-6 sm:py-4">
        <div className="absolute -top-1/2 -right-1/4 w-64 h-64 bg-white/10 rounded-none" />
        <div className="absolute -bottom-1/2 -left-1/4 w-48 h-48 bg-white/10 rounded-none" />
        <div className="relative flex items-center gap-3">
          <img src={tokenKey === 'usdc' ? '/usdc.svg' : '/usdt.svg'} alt="" className="w-14 h-14 object-contain shrink-0" />
          <div>
            <h2 className="text-lg font-bold text-[var(--color-text-on-primary)]">{title}</h2>
          </div>
        </div>
      </div>
      <div className="border-l-4 border-l-[var(--color-primary)] p-4 sm:p-6 flex flex-col gap-6">
        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
          <div className="p-4 rounded-none bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100/80">
            <div className="text-[10px] font-semibold text-emerald-700 uppercase tracking-wide">{config.underlyingSymbol}</div>
            <div className="text-xl font-bold text-emerald-900 mt-0.5">{publicBalDisplay}</div>
          </div>
          <div className="p-4 rounded-none bg-[var(--color-bg-light)] border border-[var(--color-border-light)]">
            <div className="text-[10px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">{config.symbol}</div>
            <div className="text-xl font-bold text-[var(--color-text-primary)] mt-0.5">{decrypted}</div>
            {!confBalanceRequested ? (
              <Button
                size="sm"
                variant="ghost"
                className="mt-2 shadow-md border border-[var(--color-border-light)] bg-[var(--color-bg-white)] hover:bg-[var(--color-bg-light)]"
                onClick={() => void onRevealConfBal()}
                loading={isAllowing}
                disabled={!isConnected || isAllowCheckLoading || isAllowing}
              >
                Decrypt balance
              </Button>
            ) : null}
          </div>
        </div>

        <div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-100 mb-2">
            Wrap {config.underlyingSymbol} → {config.symbol}
          </span>
          <div className="flex gap-2 flex-wrap items-center">
            <div className="relative flex-1 min-w-[120px]">
              <Input type="text" inputMode="decimal" placeholder="0.00" value={wrapAmount} onChange={(e) => setWrapAmount(e.target.value)} />
              {publicBal !== undefined && (
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--color-primary)] hover:underline"
                  onClick={() => setWrapAmount(formatUnits(publicBal, decimals))}
                >
                  MAX
                </button>
              )}
            </div>
            <Button
              size="sm"
              onClick={() => void onShield()}
              disabled={
                shielding ||
                approvingUnderlying ||
                wrapperDiscoveryPending ||
                !wrapAmount ||
                !publicClient ||
                !isConnected
              }
              loading={shielding || approvingUnderlying}
            >
              <Shield className="h-4 w-4" />{' '}
              {underlyingAllowance !== undefined &&
              wrapAmount &&
              (() => {
                try {
                  return parseUnits(wrapAmount, decimals) > (underlyingAllowance ?? 0n);
                } catch {
                  return true;
                }
              })()
                ? 'Approve & Shield'
                : 'Shield'}
            </Button>
          </div>
        </div>

        <div className="pt-2 border-t border-[var(--color-border-light)]">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-100 mb-2">
            Unshield {config.symbol} → {config.underlyingSymbol}
          </span>
          <div className="flex gap-2 flex-wrap items-center">
            <div className="relative flex-1 min-w-[120px]">
              <Input
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={unwrapAmount}
                onChange={(e) => setUnwrapAmount(e.target.value)}
              />
              {typeof confBal === 'bigint' && confBal > 0n && confBalanceRequested ? (
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--color-primary)] hover:underline"
                  onClick={() => setUnwrapAmount(formatAmount(confBal as bigint, decimals))}
                >
                  MAX
                </button>
              ) : null}
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void onUnshield()}
              disabled={unshielding || !unwrapAmount.trim() || !isConnected || !confBalanceRequested}
              loading={unshielding}
            >
              <ShieldOff className="h-4 w-4" /> Unshield
            </Button>
          </div>
        </div>

        {err ? <p className="text-xs text-[var(--color-error)]">{err}</p> : null}
      </div>
    </div>
  );
}

function ShieldTokenSection(props: { tokenKey: TokenKey; title: string }) {
  const chainId = useChainId();
  const contracts =
    chainId === MAINNET_CHAIN_ID || chainId === SEPOLIA_CHAIN_ID ? getContractsForChainId(chainId) : null;
  const underlyingAddr =
    contracts && props.tokenKey === 'usdc' ? contracts.USDC : contracts ? contracts.USDT : zeroAddress;
  const confAddr =
    contracts && props.tokenKey === 'usdc' ? contracts.CONF_USDC : contracts ? contracts.CONF_USDT : zeroAddress;

  if (
    contracts === null ||
    (chainId !== MAINNET_CHAIN_ID && chainId !== SEPOLIA_CHAIN_ID)
  ) {
    return null;
  }
  if (underlyingAddr === zeroAddress) {
    return (
      <div className="premium-panel p-5 text-sm text-[var(--color-text-secondary)]">
        Underlying token is not configured for this network.
      </div>
    );
  }
  if (confAddr === zeroAddress) {
    return (
      <div className="premium-panel p-5 text-sm text-[var(--color-text-secondary)]">
        Confidential token is not configured for this network.
      </div>
    );
  }

  return <ShieldTokenPanelInner {...props} confAddr={confAddr} underlyingAddr={underlyingAddr} />;
}

function ConfidentialTransferPanelInner({
  tokenKey,
  confAddr,
  underlyingAddr,
}: {
  tokenKey: TokenKey;
  confAddr: `0x${string}`;
  underlyingAddr: `0x${string}`;
}) {
  const { isConnected } = useAccount();
  const chainId = useChainId();

  const config = TOKEN_CONFIGS[tokenKey];
  const decimals = config.decimals;

  const { data: wrapperFromRegistry } = useWrapperDiscovery({
    tokenAddress: confAddr,
    erc20Address: underlyingAddr !== zeroAddress ? underlyingAddr : undefined,
  });

  const zamaShieldConfig = useMemo(() => {
    const w = wrapperFromRegistry;
    if (w != null && w !== zeroAddress && w !== confAddr) {
      return { tokenAddress: confAddr, wrapperAddress: w };
    }
    return { tokenAddress: confAddr };
  }, [confAddr, wrapperFromRegistry]);

  const { mutateAsync: confTransfer, isPending: transferring } = useConfidentialTransfer(zamaShieldConfig);

  const { data: allowed } = useIsAllowed({
    contractAddresses: [confAddr],
  });
  const { mutateAsync: allow, isPending: isAllowPending } = useAllow();

  const canReadConfBal = allowed === true;
  const { data: confBal, refetch: refetchConfBal } = useConfidentialBalance(
    { tokenAddress: confAddr },
    { enabled: canReadConfBal && isConnected }
  );

  const [toAddress, setToAddress] = useState('');
  const [amount, setAmount] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setToAddress('');
    setAmount('');
    setErr(null);
  }, [confAddr, chainId]);

  return (
    <div className="premium-panel relative overflow-hidden transition-shadow duration-200">
      <div className="gradient-card-header relative overflow-hidden px-4 py-3 sm:px-6 sm:py-4">
        <div className="relative flex items-center gap-3">
          <div className="w-11 h-11 rounded-none bg-black/10 backdrop-blur-sm flex items-center justify-center">
            <Send className="w-6 h-6 text-[var(--color-text-on-primary)]" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[var(--color-text-on-primary)]">Send {config.symbol}</h2>
          </div>
        </div>
      </div>
      <div className="border-l-4 border-l-[var(--color-primary)] p-4 sm:p-6 flex flex-col gap-4">
        <Input
          label="Recipient address"
          placeholder="0x..."
          value={toAddress}
          onChange={(e) => setToAddress(e.target.value)}
        />
        <div className="flex gap-2 items-center flex-wrap">
          <div className="relative flex-1 min-w-[100px]">
            <Input type="text" inputMode="decimal" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
            {typeof confBal === 'bigint' && confBal > 0n && canReadConfBal ? (
              <button
                type="button"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--color-primary)] hover:underline"
                onClick={() => setAmount(formatAmount(confBal as bigint, decimals))}
              >
                MAX
              </button>
            ) : null}
          </div>
          <Button
            size="sm"
            disabled={
              transferring ||
              isAllowPending ||
              !toAddress.trim() ||
              !isAddress(toAddress.trim()) ||
              !amount.trim() ||
              !isConnected
            }
            loading={transferring || isAllowPending}
            onClick={async () => {
              setErr(null);
              try {
                if (allowed !== true) {
                  await allow([confAddr]);
                }
                await confTransfer({
                  to: toAddress.trim() as `0x${string}`,
                  amount: parseUnits(amount.trim(), decimals),
                });
                toast.success('Transfer submitted.');
                setAmount('');
                setToAddress('');
                void refetchConfBal();
              } catch (e) {
                setErr(zamaHumanizeError(e));
              }
            }}
          >
            <Send className="h-4 w-4" /> Transfer
          </Button>
        </div>
        {err ? <p className="text-xs text-[var(--color-error)]">{err}</p> : null}
      </div>
    </div>
  );
}

function ConfidentialTransferSection({ tokenKey }: { tokenKey: TokenKey }) {
  const chainId = useChainId();
  const contracts =
    chainId === MAINNET_CHAIN_ID || chainId === SEPOLIA_CHAIN_ID ? getContractsForChainId(chainId) : null;
  const underlyingAddr =
    contracts && tokenKey === 'usdc' ? contracts.USDC : contracts ? contracts.USDT : zeroAddress;
  const confAddr =
    contracts && tokenKey === 'usdc' ? contracts.CONF_USDC : contracts ? contracts.CONF_USDT : zeroAddress;

  if (
    contracts === null ||
    (chainId !== MAINNET_CHAIN_ID && chainId !== SEPOLIA_CHAIN_ID) ||
    confAddr === zeroAddress ||
    underlyingAddr === zeroAddress
  ) {
    return null;
  }

  return <ConfidentialTransferPanelInner tokenKey={tokenKey} confAddr={confAddr} underlyingAddr={underlyingAddr} />;
}

export function ShieldUnshieldPage() {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChain } = useSwitchChain();

  const wrongChain =
    isConnected && chainId !== MAINNET_CHAIN_ID && chainId !== SEPOLIA_CHAIN_ID;

  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8 lg:py-10">
      {!isConnected ? (
        <div className="flex flex-col items-center">
          <Card variant="elevated" padding="lg" className="w-full max-w-3xl text-center overflow-hidden relative">
            <div className="absolute inset-0 bg-gradient-to-br from-[var(--color-primary)]/5 via-transparent to-[var(--color-primary)]/10 pointer-events-none rounded-none" />
            <div className="relative">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-none bg-[var(--color-primary)]/15 text-[var(--color-primary)] mb-6">
                <Shield className="w-8 h-8" strokeWidth={2} />
              </div>
              <h2 className="text-2xl md:text-3xl font-bold text-[var(--color-text-primary)] tracking-tight mb-2">
                Shield tokens. Spend from your Safe privately.
              </h2>
              <div className="flex flex-col items-center gap-3 mb-8">
                <WalletConnectControl size="md" />
              </div>
            </div>
          </Card>
        </div>
      ) : wrongChain ? (
        <Card className="mx-auto max-w-lg p-6 text-center space-y-4">
          <p className="text-sm text-[var(--color-text-secondary)]">
            Switch to <strong>Sepolia</strong> or <strong>Ethereum mainnet</strong>.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => switchChain?.({ chainId: sepolia.id })}>
              Sepolia
            </Button>
            <Button variant="secondary" size="sm" onClick={() => switchChain?.({ chainId: mainnet.id })}>
              Mainnet
            </Button>
          </div>
        </Card>
      ) : (
        <div className="space-y-8">
          <div className="premium-banner px-4 py-4 sm:px-5">
            <p className="section-kicker">Shield · Unshield</p>
            <p className="mt-3 max-w-3xl text-[14px] sm:text-[15px] leading-relaxed text-[var(--color-text-secondary)]">
              Wrap USDC or USDT into confidential tokens (cUSDC, cUSDT), unwrap back to plain tokens, send privately, or fund
              your Safe then continue on{' '}
              <Link
                to="/transactions"
                className="font-bold text-[var(--color-primary)] underline underline-offset-2 hover:no-underline"
              >
                Confidential Tx
              </Link>
              .
            </p>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <ShieldTokenSection tokenKey="usdc" title="USDC / cUSDC" />
            <ShieldTokenSection tokenKey="usdt" title="USDT / cUSDT" />
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <ConfidentialTransferSection tokenKey="usdc" />
            <ConfidentialTransferSection tokenKey="usdt" />
          </div>
        </div>
      )}
    </main>
  );
}
