import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { WalletConnectControl } from '../components/WalletConnectControl';
import { useAccount } from 'wagmi';
import toast from 'react-hot-toast';
import { Shield, ShieldOff, Send, Wallet, Lock, Coins } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { TOKEN_CONFIGS, getConfTokenAddress, isMainnet, type TokenKey } from '../lib/contracts';
import { formatAmount, getUserFriendlyErrorMessage } from '../lib/utils';
import { useWrapToken } from '../hooks/useWrapToken';
import { useUnwrapToken } from '../hooks/useUnwrapToken';
import { useConfidentialBalance } from '../hooks/useConfidentialBalance';
import { useConfidentialTransfer } from '../hooks/useConfidentialTransfer';

function TokenSection({
  tokenKey,
  title,
  description,
}: {
  tokenKey: TokenKey;
  title: string;
  description: string;
}) {
  const config = TOKEN_CONFIGS[tokenKey];
  const { balance, balanceFormatted, wrap, isWriting: isWrapping, needsApproval, refetch: refetchUnderlying } = useWrapToken(tokenKey);
  const { unwrap: doUnwrap, unwrapByHandle: doUnwrapByHandle, isUnwrapping, unwrapStepLabel, fheReady: fheReadyUnwrap } = useUnwrapToken(tokenKey);
  const confBalance = useConfidentialBalance(getConfTokenAddress(tokenKey));
  const [wrapAmount, setWrapAmount] = useState('');
  const [unwrapAmount, setUnwrapAmount] = useState('');

  const truncatedHandle = confBalance.handle
    ? `${confBalance.handle.slice(0, 10)}...${confBalance.handle.slice(-6)}`
    : '';
  const isHandleInInput = !!confBalance.handle && (unwrapAmount === truncatedHandle || unwrapAmount === confBalance.handle);
  const hasUnwrapValue = isHandleInInput || (!!unwrapAmount && Number(unwrapAmount) > 0);

  useEffect(() => {
    if (confBalance.handle && !unwrapAmount) {
      setUnwrapAmount(`${confBalance.handle.slice(0, 10)}...${confBalance.handle.slice(-6)}`);
    }
  }, [confBalance.handle]);

  return (
    <div className="premium-panel relative overflow-hidden transition-shadow duration-200">
      {/* Accent gradient header strip */}
      <div className="gradient-card-header relative overflow-hidden px-4 py-3 sm:px-6 sm:py-4">
        <div className="absolute -top-1/2 -right-1/4 w-64 h-64 bg-white/10 rounded-none" />
        <div className="absolute -bottom-1/2 -left-1/4 w-48 h-48 bg-white/10 rounded-none" />
        <div className="relative flex items-center gap-3">
          <img src={tokenKey === 'usdc' ? '/usdc.svg' : '/usdt.svg'} alt="" className="w-14 h-14 object-contain shrink-0" />
          <div>
            <h2 className="text-lg font-bold text-[var(--color-text-on-primary)]">{title}</h2>
            <p className="text-[var(--color-text-on-primary)]/80 text-xs mt-0.5">{description}</p>
          </div>
        </div>
      </div>
      {/* Content with primary left accent */}
      <div className="border-l-4 border-l-[var(--color-primary)] p-4 sm:p-6 flex flex-col gap-6">
        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-3">
          <div className="p-4 rounded-none bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-100/80">
            <div className="text-[10px] font-semibold text-emerald-700 uppercase tracking-wide">{config.underlyingSymbol}</div>
            <div className="text-xl font-bold text-emerald-900 mt-0.5">{balanceFormatted}</div>
          </div>
          <div className="p-4 rounded-none bg-[var(--color-bg-light)] border border-[var(--color-border-light)]">
            <div className="text-[10px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">{config.symbol}</div>
            <div className="text-xl font-bold text-[var(--color-text-primary)] mt-0.5">
              {confBalance.decryptedBalance !== null
                ? formatAmount(confBalance.decryptedBalance, config.decimals)
                : confBalance.hasBalance
                  ? 'Encrypted'
                  : '0.00'}
            </div>
            {confBalance.hasBalance && !confBalance.isDecrypted && confBalance.fheReady && (
              <Button size="sm" variant="ghost" className="mt-2 shadow-md border border-[var(--color-border-light)] bg-[var(--color-bg-white)] hover:bg-[var(--color-bg-light)]" onClick={() => confBalance.decrypt()} loading={confBalance.isDecrypting}>
                Decrypt
              </Button>
            )}
          </div>
        </div>
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-100">
              Wrap {config.underlyingSymbol} → {config.symbol}
            </span>
          </div>
          <div className="flex gap-2 flex-wrap items-center">
            <div className="relative flex-1 min-w-[120px]">
              <Input
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={wrapAmount}
                onChange={(e) => setWrapAmount(e.target.value)}
              />
              <button
                type="button"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--color-primary)] hover:underline"
                onClick={() => setWrapAmount(balanceFormatted)}
              >
                MAX
              </button>
            </div>
            <Button
              size="sm"
              onClick={async () => {
                if (!wrapAmount || Number(wrapAmount) <= 0) return;
                try {
                  const hash = await wrap(wrapAmount);
                  if (hash) {
                    setWrapAmount('');
                    await Promise.all([refetchUnderlying(), confBalance.refetch()]);
                    toast.success(`Wrapped! ${config.symbol} received.`);
                  }
                } catch (err) {
                  toast.error(getUserFriendlyErrorMessage(err, 'Wrap failed'));
                }
              }}
              disabled={isWrapping || !wrapAmount || Number(wrapAmount) <= 0 || balance === 0n}
              loading={isWrapping}
            >
              <Shield className="h-4 w-4" /> {wrapAmount && needsApproval(wrapAmount) ? 'Approve & Wrap/Shield' : 'Wrap/Shield'}
            </Button>
          </div>
        </div>
        <div className="pt-2 border-t border-[var(--color-border-light)]">
          <div className="flex items-center gap-2 mb-2">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-none bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-100">
              Unwrap {config.symbol} → {config.underlyingSymbol}
            </span>
          </div>
          <div className="flex gap-2 flex-wrap items-center">
            <div className="relative flex-1 min-w-[120px]">
              <Input
                type="text"
                inputMode="decimal"
                placeholder="0.00"
                value={unwrapAmount}
                onChange={(e) => setUnwrapAmount(e.target.value)}
                className="font-mono text-sm truncate"
              />
              {confBalance.decryptedBalance !== null && confBalance.decryptedBalance > 0n && (
                <button
                  type="button"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--color-primary)] hover:underline"
                  onClick={() => setUnwrapAmount(formatAmount(confBalance.decryptedBalance!, config.decimals))}
                >
                  MAX
                </button>
              )}
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                try {
                  if (isHandleInInput && confBalance.handle) {
                    const result = await doUnwrapByHandle(confBalance.handle as `0x${string}`);
                    if (result) {
                      setUnwrapAmount(confBalance.handle ? truncatedHandle : '');
                      await Promise.all([refetchUnderlying(), confBalance.refetch()]);
                      if (typeof result === 'object' && result.needsFinalize) {
                        toast.success('Unwrap transaction sent!');
                        toast('To receive your tokens, complete the finalize step when the relayer is set up (mainnet needs an API key). You can retry unwrap then.', { icon: 'ℹ️', duration: 6000 });
                      } else {
                        toast.success(`Unwrapped! ${config.underlyingSymbol} received.`);
                      }
                    } else {
                      toast.error('Unwrap did not start. Please try again.');
                    }
                  } else {
                    const amountToUnwrap = unwrapAmount;
                    if (!amountToUnwrap || Number(amountToUnwrap) <= 0) {
                      toast.error('Enter an amount to unwrap.');
                      return;
                    }
                    const hash = await doUnwrap(amountToUnwrap);
                    if (hash) {
                      setUnwrapAmount(confBalance.handle ? truncatedHandle : '');
                      await Promise.all([refetchUnderlying(), confBalance.refetch()]);
                      toast.success(`Unwrapped! ${config.underlyingSymbol} received.`);
                    } else {
                      toast.error('Unwrap did not start. Connect wallet and ensure the app is ready.');
                    }
                  }
                } catch (err) {
                  toast.error(getUserFriendlyErrorMessage(err, 'Unwrap failed'));
                }
              }}
              disabled={
                isUnwrapping ||
                !hasUnwrapValue ||
                (isHandleInInput ? false : (!isMainnet && !fheReadyUnwrap))
              }
              loading={isUnwrapping}
            >
              <ShieldOff className="h-4 w-4" /> {unwrapStepLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function TransferSection({ tokenKey }: { tokenKey: TokenKey }) {
  const config = TOKEN_CONFIGS[tokenKey];
  const { transfer, isTransferring, fheReady } = useConfidentialTransfer(tokenKey);
  const confBalance = useConfidentialBalance(getConfTokenAddress(tokenKey));
  const [toAddress, setToAddress] = useState('');
  const [amount, setAmount] = useState('');

  return (
    <div className="premium-panel relative overflow-hidden transition-shadow duration-200">
      <div className="gradient-card-header relative overflow-hidden px-4 py-3 sm:px-6 sm:py-4">
        <div className="absolute -top-1/2 -right-1/4 w-64 h-64 bg-white/10 rounded-none" />
        <div className="absolute -bottom-1/2 -left-1/4 w-48 h-48 bg-white/10 rounded-none" />
        <div className="relative flex items-center gap-3">
          <div className="w-11 h-11 rounded-none bg-black/10 backdrop-blur-sm flex items-center justify-center">
            <Send className="w-6 h-6 text-[var(--color-text-on-primary)]" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[var(--color-text-on-primary)]">Send {config.symbol}</h2>
            <p className="text-[var(--color-text-on-primary)]/80 text-xs mt-0.5">
              Transfer confidential {config.symbol}. Amount is encrypted on-chain.
            </p>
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
            <Input
              type="text"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            {confBalance.decryptedBalance !== null && confBalance.decryptedBalance > 0n && (
              <button
                type="button"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-[var(--color-primary)] hover:underline"
                onClick={() => setAmount(formatAmount(confBalance.decryptedBalance!, config.decimals))}
              >
                MAX
              </button>
            )}
          </div>
          <Button
            size="sm"
            onClick={async () => {
              if (!toAddress.trim() || !amount || Number(amount) <= 0) return;
              const addr = toAddress.trim() as `0x${string}`;
              if (!addr.startsWith('0x') || addr.length !== 42) {
                toast.error('Invalid recipient address');
                return;
              }
              try {
                const hash = await transfer(addr, amount);
                if (hash) {
                  toast.success('Transfer sent.');
                  setAmount('');
                  setToAddress('');
                  confBalance.refetch();
                }
              } catch (err) {
                toast.error(getUserFriendlyErrorMessage(err, 'Transfer failed'));
              }
            }}
            disabled={(!isMainnet && !fheReady) || isTransferring || !toAddress.trim() || !amount || Number(amount) <= 0}
            loading={isTransferring}
          >
            <Send className="h-4 w-4" /> Transfer
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ShieldUnshieldPage() {
  const { isConnected } = useAccount();

  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8 lg:py-10">
        {!isConnected ? (
          <div className="flex flex-col items-center">
            {/* Hero card */}
            <Card variant="elevated" padding="lg" className="w-full max-w-3xl text-center overflow-hidden relative">
              <div className="absolute inset-0 bg-gradient-to-br from-[var(--color-primary)]/5 via-transparent to-[var(--color-primary)]/10 pointer-events-none rounded-none" />
              <div className="relative">
                <div className="inline-flex items-center justify-center w-16 h-16 rounded-none bg-[var(--color-primary)]/15 text-[var(--color-primary)] mb-6">
                  <Shield className="w-8 h-8" strokeWidth={2} />
                </div>
                <h2 className="text-2xl md:text-3xl font-bold text-[var(--color-text-primary)] tracking-tight mb-2">
                  Shield tokens. Spend from your Safe privately.
                </h2>
                <p className="text-[var(--color-text-secondary)] text-base mb-8 max-w-md mx-auto">
                  Wrap USDC or USDT into ERC-7984 confidential balances, transfer privately, then use{' '}
                  <span className="font-semibold text-[var(--color-text-primary)]">Confidential Tx</span> to propose multisig spends through Safe with encrypted amounts.
                </p>
                <div className="flex flex-wrap justify-center gap-3 mb-8">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-none bg-emerald-50 text-emerald-800 text-xs font-medium border border-emerald-100">
                    <Coins className="w-3.5 h-3.5" /> Wrap & unwrap
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-none bg-[var(--color-info-bg)] text-[var(--color-info)] text-xs font-medium border border-blue-100">
                    <Lock className="w-3.5 h-3.5" /> Private transfers
                  </span>
                  <Link
                    to="/transactions"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-none bg-[var(--color-primary)]/10 text-[var(--color-primary)] text-xs font-semibold border border-[var(--color-primary)]/25 hover:bg-[var(--color-primary)]/15 transition-colors"
                  >
                    Confidential Safe tx →
                  </Link>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-none bg-[var(--color-bg-light)] text-[var(--color-text-secondary)] text-xs font-medium border border-[var(--color-border-light)]">
                    Sepolia / Mainnet
                  </span>
                </div>
                <div className="flex flex-col items-center gap-3">
                  <WalletConnectControl size="md" />
                  <p className="text-xs text-[var(--color-text-tertiary)]">
                    You’ll need a Sepolia wallet and some test USDC/USDT.
                  </p>
                </div>
              </div>
            </Card>
            {/* Steps */}
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4 w-full max-w-4xl">
              <div className="premium-panel-soft flex items-start gap-3 p-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-none bg-[var(--color-primary)]/10 flex items-center justify-center">
                  <Wallet className="w-5 h-5 text-[var(--color-primary)]" />
                </div>
                <div>
                  <div className="font-semibold text-sm text-[var(--color-text-primary)]">1. Connect</div>
                  <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">Connect your wallet on Sepolia.</div>
                </div>
              </div>
              <div className="premium-panel-soft flex items-start gap-3 p-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-none bg-emerald-100 flex items-center justify-center">
                  <Shield className="w-5 h-5 text-emerald-700" />
                </div>
                <div>
                  <div className="font-semibold text-sm text-[var(--color-text-primary)]">2. Wrap or unwrap</div>
                  <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">Convert between public and confidential tokens.</div>
                </div>
              </div>
              <div className="premium-panel-soft flex items-start gap-3 p-4">
                <div className="flex-shrink-0 w-10 h-10 rounded-none bg-[var(--color-info-bg)] flex items-center justify-center">
                  <Send className="w-5 h-5 text-[var(--color-info)]" />
                </div>
                <div>
                  <div className="font-semibold text-sm text-[var(--color-text-primary)]">3. Transfer</div>
                  <div className="text-xs text-[var(--color-text-secondary)] mt-0.5">Send confidential tokens to any address.</div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-8">
            <div className="premium-banner px-4 py-4 sm:px-5">
              <p className="section-kicker">Shield · Unshield</p>
              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                Wrap USDC or USDT into confidential tokens (cUSDC, cUSDT), unwrap back to plain tokens, send privately,
                or fund your Safe then continue on{' '}
                <Link to="/transactions" className="font-semibold text-[var(--color-primary)] underline underline-offset-2">
                  Confidential Tx
                </Link>
                .
              </p>
            </div>
            {isMainnet && (
              <div className="rounded-none bg-amber-50 border border-amber-200 px-4 py-3">
                <p className="text-sm font-medium text-amber-800">
                  Mainnet: Decrypt, unwrap, and transfer require the Zama relayer (for encryption). You can still wrap. Contact Zama for mainnet relayer API access.
                </p>
              </div>
            )}
            <div className="grid gap-6 md:grid-cols-2">
              <TokenSection
                tokenKey="usdc"
                title="USDC / cUSDC"
                description="Wrap USDC to cUSDC or unwrap cUSDC back to USDC. Unwrap uses Zama gateway (two-step)."
              />
              <TokenSection
                tokenKey="usdt"
                title="USDT / cUSDT"
                description="Wrap USDT to cUSDT or unwrap cUSDT back to USDT. Unwrap uses Zama gateway (two-step)."
              />
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <TransferSection tokenKey="usdc" />
              <TransferSection tokenKey="usdt" />
            </div>
          </div>
        )}
    </main>
  );
}
