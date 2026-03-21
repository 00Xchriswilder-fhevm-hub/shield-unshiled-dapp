import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAccount, useChainId, useWaitForTransactionReceipt } from 'wagmi';
import { getAddress, isAddress } from 'viem';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Send,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import {
  MAINNET_CHAIN_ID,
  SEPOLIA_CHAIN_ID,
  TOKEN_CONFIGS,
  getConfTokenAddress,
  type TokenKey,
} from '../lib/contracts';
import { encodeConfidentialTransferMultisigCalldata } from '../lib/multisig';
import { cn, formatAmount, getUserFriendlyErrorMessage, parseAmount } from '../lib/utils';
import { useFhevmEncrypt } from '../hooks/useFhevmEncrypt';
import { useFhevmDecrypt } from '../hooks/useFhevmDecrypt';
import { useMultisigTransferFlow } from '../hooks/useMultisigTransferFlow';

function safeTxBuilderUrl(chainId: number, safeAddress: `0x${string}`): string {
  if (chainId === SEPOLIA_CHAIN_ID) {
    return `https://app.safe.global/transactions/tx-builder?safe=eth:${SEPOLIA_CHAIN_ID}:${safeAddress}`;
  }
  if (chainId === MAINNET_CHAIN_ID) {
    return `https://app.safe.global/transactions/tx-builder?safe=eth:${MAINNET_CHAIN_ID}:${safeAddress}`;
  }
  return 'https://app.safe.global/transactions/tx-builder';
}

function parseOwnerList(raw: string): `0x${string}`[] {
  const parts = raw
    .split(/[,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out: `0x${string}`[] = [];
  for (const p of parts) {
    if (!isAddress(p)) throw new Error(`Invalid owner address: ${p}`);
    out.push(getAddress(p) as `0x${string}`);
  }
  return out;
}

const STEP_LABELS = [
  'Encrypt',
  'Helper',
  'ACL',
  'Safe tx',
  'Verify',
] as const;

function StepRail({
  activeStep,
  encrypted,
}: {
  activeStep: number;
  encrypted: boolean;
}) {
  return (
    <div className="mb-6 overflow-x-auto pb-1">
      <div className="flex items-center justify-between min-w-[min(100%,520px)] gap-1 sm:gap-2 mx-auto">
        {STEP_LABELS.map((label, i) => {
          const stepNum = i + 1;
          const isPast = stepNum < activeStep;
          const isCurrent = stepNum === activeStep;
          const isLocked = !encrypted && stepNum > 1;
          return (
            <React.Fragment key={label}>
              {i > 0 && (
                <div
                  className={cn(
                    'h-0.5 flex-1 min-w-[12px] rounded-full transition-colors',
                    stepNum <= activeStep ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border-light)]'
                  )}
                />
              )}
              <div className="flex flex-col items-center gap-1 min-w-[52px]">
                <div
                  className={cn(
                    'flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-full text-xs font-bold transition-all border-2',
                    isLocked && 'border-[var(--color-border-light)] bg-[var(--color-bg-light)] text-[var(--color-text-tertiary)]',
                    !isLocked && isPast && 'border-emerald-500 bg-emerald-50 text-emerald-700',
                    !isLocked && isCurrent && 'border-[var(--color-primary)] bg-white text-[var(--color-primary)] shadow-[var(--shadow-md)] ring-2 ring-[var(--color-primary)]/25 scale-105',
                    !isLocked && !isPast && !isCurrent && 'border-[var(--color-border-light)] bg-white text-[var(--color-text-secondary)]'
                  )}
                  title={STEP_LABELS[i]}
                >
                  {isPast ? <Check className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} /> : <span>{stepNum}</span>}
                </div>
                <span
                  className={cn(
                    'text-[9px] sm:text-[10px] font-semibold uppercase tracking-wide text-center max-w-[64px] leading-tight',
                    isCurrent ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-tertiary)]'
                  )}
                >
                  {label}
                </span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}

const HOW_IT_WORKS_STEPS = [
  {
    title: 'Fund the Safe first',
    body: 'On Home, wrap USDC/USDT to cUSDC/cUSDT, then send confidential tokens to your Safe address so the Safe has a balance to spend.',
  },
  {
    title: 'Encrypt & fill the form',
    body: 'Choose token, paste your Safe address, recipient, and amount. Click Encrypt.',
  },
  {
    title: 'Helper transaction',
    body: 'Submit the helper tx and wait until it shows Confirmed. Step 3 stays locked until then.',
  },
  {
    title: 'ACL transaction',
    body: 'Submit the ACL tx and wait for Confirmed. This lets the token contract use your encrypted amount.',
  },
  {
    title: 'Safe transaction',
    body: 'Open Transaction Builder. Set the contract to your cUSDC/cUSDT address. Paste calldata only in Data (hex)—not in the ABI field. Value = 0. Collect signatures and execute.',
  },
  {
    title: 'Optional: verify amount',
    body: 'Use Decrypt handle so owners can see the cleartext amount before signing.',
  },
] as const;

function HowItWorksPanel() {
  const [open, setOpen] = useState(true);
  return (
    <div
      className={cn(
        'fixed z-40 overflow-hidden rounded-2xl border border-[var(--color-border-light)] bg-white shadow-[var(--shadow-lg)]',
        'bottom-3 right-3 sm:bottom-5 sm:right-5',
        'w-[calc(100vw-1.5rem)] max-w-[20rem] sm:max-w-[22rem]'
      )}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-[var(--color-bg-light)]/80',
          open && 'border-b border-[var(--color-border-light)]'
        )}
        aria-expanded={open}
      >
        <span className="flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
          <BookOpen className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
          How it works
        </span>
        <span className="text-xs font-semibold text-[var(--color-text-secondary)]">{open ? 'Hide' : 'Show'}</span>
      </button>
      {open && (
        <div className="max-h-[min(58vh,400px)] overflow-y-auto px-4 py-3">
          <ol className="space-y-3 text-xs text-[var(--color-text-secondary)] leading-relaxed">
            {HOW_IT_WORKS_STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--color-primary)]/12 text-[11px] font-bold text-[var(--color-primary)]">
                  {i + 1}
                </span>
                <div>
                  <div className="font-semibold text-[var(--color-text-primary)]">{step.title}</div>
                  <p className="mt-0.5">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function MultisigPage() {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const [tokenKeyState, setTokenKeyState] = useState<TokenKey>('usdc');
  const config = TOKEN_CONFIGS[tokenKeyState];
  const confToken = getConfTokenAddress(tokenKeyState);

  const [mode, setMode] = useState<'safe' | 'custom'>('safe');
  const [safeOrMultisig, setSafeOrMultisig] = useState('');
  const [customOwners, setCustomOwners] = useState('');
  const [recipient, setRecipient] = useState('');
  const [amountHuman, setAmountHuman] = useState('');

  const [encrypted, setEncrypted] = useState<{ handle: `0x${string}`; inputProof: `0x${string}` } | null>(null);
  const [step2Hash, setStep2Hash] = useState<`0x${string}` | null>(null);
  const [step3Hash, setStep3Hash] = useState<`0x${string}` | null>(null);
  const [pendingHelperTx, setPendingHelperTx] = useState(false);
  const [pendingAclTx, setPendingAclTx] = useState(false);

  const { data: receipt2, isLoading: step2Confirming } = useWaitForTransactionReceipt({
    hash: step2Hash ?? undefined,
    query: { enabled: !!step2Hash },
  });
  const { data: receipt3, isLoading: step3Confirming } = useWaitForTransactionReceipt({
    hash: step3Hash ?? undefined,
    query: { enabled: !!step3Hash },
  });

  const helperOnChainDone = !!receipt2?.status && receipt2.status === 'success';
  const aclOnChainDone = !!receipt3?.status && receipt3.status === 'success';

  const activeStep = useMemo(() => {
    if (!encrypted) return 1;
    if (!step2Hash || !helperOnChainDone) return 2;
    if (!step3Hash || !aclOnChainDone) return 3;
    return 4;
  }, [encrypted, step2Hash, step3Hash, helperOnChainDone, aclOnChainDone]);

  useEffect(() => {
    if (step2Hash && helperOnChainDone && !receipt3) {
      toast.success('Helper transaction confirmed. Continue with ACL allow.', { id: 'ms-step2' });
    }
  }, [step2Hash, helperOnChainDone, receipt3]);

  useEffect(() => {
    if (step3Hash && aclOnChainDone) {
      toast.success('ACL confirmed. Create the Safe transaction next.', { id: 'ms-step3' });
    }
  }, [step3Hash, aclOnChainDone]);

  const { encryptAmount, isEncrypting, isReady: fheReady } = useFhevmEncrypt();
  const { decryptHandle, isDecrypting, isReady: decryptReady } = useFhevmDecrypt();
  const {
    allowForSafeMultiSig,
    allowForCustomMultiSigOwners,
    aclAllowHandleForToken,
    helperAddress,
    aclAddress,
  } = useMultisigTransferFlow();

  const multisigSupported = Boolean(helperAddress && aclAddress);
  const calldata = useMemo(() => {
    if (!encrypted?.handle || !recipient.trim()) return null;
    try {
      const to = getAddress(recipient.trim()) as `0x${string}`;
      return encodeConfidentialTransferMultisigCalldata(to, encrypted.handle);
    } catch {
      return null;
    }
  }, [encrypted?.handle, recipient]);

  const verifiedAmount = async () => {
    if (!encrypted?.handle) return;
    const v = await decryptHandle(encrypted.handle, confToken);
    return v;
  };

  const onEncrypt = async () => {
    if (!helperAddress) {
      toast.error('FHEVM multisig helper is not available on this chain.');
      return;
    }
    let amount: bigint;
    try {
      amount = parseAmount(amountHuman, config.decimals);
    } catch {
      toast.error('Invalid amount');
      return;
    }
    if (amount <= 0n) {
      toast.error('Amount must be greater than zero');
      return;
    }
    const enc = await encryptAmount(amount, helperAddress);
    if (!enc?.handles[0]) {
      toast.error('Encryption failed');
      return;
    }
    setEncrypted({ handle: enc.handles[0], inputProof: enc.inputProof });
    setStep2Hash(null);
    setStep3Hash(null);
    toast.success('Encrypted. Approve the helper transaction next.');
  };

  const onAllowHelper = async () => {
    if (!encrypted) return;
    let ms: `0x${string}`;
    try {
      ms = getAddress(safeOrMultisig.trim()) as `0x${string}`;
    } catch {
      toast.error('Invalid Safe / multisig address');
      return;
    }
    if (mode === 'custom' && !customOwners.trim()) {
      toast.error('Enter owner addresses for custom multisig');
      return;
    }
    setPendingHelperTx(true);
    try {
      if (mode === 'safe') {
        const hash = await allowForSafeMultiSig({
          safeAddress: ms,
          handle: encrypted.handle,
          inputProof: encrypted.inputProof,
        });
        setStep2Hash(hash);
        toast.success('Helper transaction submitted. Waiting for confirmation…');
      } else {
        const owners = parseOwnerList(customOwners);
        const hash = await allowForCustomMultiSigOwners({
          multisigAddress: ms,
          owners,
          handle: encrypted.handle,
          inputProof: encrypted.inputProof,
        });
        setStep2Hash(hash);
        toast.success('Helper transaction submitted. Waiting for confirmation…');
      }
    } catch (e) {
      toast.error(getUserFriendlyErrorMessage(e, 'Helper transaction failed'));
    } finally {
      setPendingHelperTx(false);
    }
  };

  const onAclAllow = async () => {
    if (!encrypted) return;
    if (!helperOnChainDone) {
      toast.error('Wait for the helper transaction to confirm first.');
      return;
    }
    setPendingAclTx(true);
    try {
      const hash = await aclAllowHandleForToken({
        handle: encrypted.handle,
        confidentialToken: confToken,
      });
      setStep3Hash(hash);
      toast.success('ACL transaction submitted. Waiting for confirmation…');
    } catch (e) {
      toast.error(getUserFriendlyErrorMessage(e, 'ACL transaction failed'));
    } finally {
      setPendingAclTx(false);
    }
  };

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} copied`);
    } catch {
      toast.error('Copy failed');
    }
  };

  let safeAddrForLink: `0x${string}` | null = null;
  try {
    if (safeOrMultisig.trim()) safeAddrForLink = getAddress(safeOrMultisig.trim()) as `0x${string}`;
  } catch {
    safeAddrForLink = null;
  }

  const canClickAcl = encrypted && helperOnChainDone && !pendingHelperTx;
  const step2Busy = pendingHelperTx || (!!step2Hash && step2Confirming && !helperOnChainDone);
  const step3Busy = pendingAclTx || (!!step3Hash && step3Confirming && !aclOnChainDone);

  return (
    <main className="max-w-4xl mx-auto px-4 py-8 pb-32 sm:pb-10 space-y-8 relative">
      <HowItWorksPanel />
      <div className="rounded-2xl bg-gradient-to-r from-amber-50/80 via-orange-50/50 to-amber-50/80 border border-amber-100/60 px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-primary)]/15 text-[var(--color-primary)]">
            <Shield className="h-6 w-6" strokeWidth={2} />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[var(--color-text-primary)]">Confidential multisig transfer</h2>
          </div>
        </div>
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-primary)] hover:underline shrink-0"
        >
          <ArrowRight className="h-4 w-4 rotate-180" /> Home
        </Link>
      </div>

      {!isConnected ? (
        <div className="relative overflow-hidden rounded-3xl bg-white border border-[var(--color-border-light)] shadow-[var(--shadow-md)] p-10 text-center">
          <Lock className="h-10 w-10 mx-auto text-[var(--color-primary)]/50 mb-3" />
          <p className="text-[var(--color-text-secondary)] font-medium">Connect a wallet that is a multisig owner to encrypt and submit helper / ACL transactions.</p>
        </div>
      ) : (
        <>
          {chainId !== SEPOLIA_CHAIN_ID && chainId !== MAINNET_CHAIN_ID && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
              Switch to Sepolia or Ethereum mainnet to use deployed helper and ACL contracts.
            </div>
          )}
          {chainId === MAINNET_CHAIN_ID && !aclAddress && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
              ACL is not configured for mainnet. Set <code className="text-xs">VITE_MAINNET_ACL_PROXY</code> in <code className="text-xs">.env</code> or use Sepolia.
            </div>
          )}

          <StepRail activeStep={activeStep} encrypted={!!encrypted} />

          {/* Prepare */}
          <div className="relative overflow-hidden rounded-3xl bg-white border border-[var(--color-border-light)] shadow-[var(--shadow-md)] hover:shadow-[var(--shadow-lg)] transition-shadow duration-200">
            <div className="gradient-card-header relative overflow-hidden px-6 py-4">
              <div className="absolute -top-1/2 -right-1/4 w-64 h-64 bg-white/10 rounded-full" />
              <div className="relative flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
                  <KeyRound className="w-6 h-6 text-white" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">1 · Encrypt amount</h3>
                  <p className="text-white/80 text-xs mt-0.5">FHE input bound to the Zama multisig helper contract</p>
                </div>
              </div>
            </div>
            <div
              className={cn(
                'border-l-4 p-6 flex flex-col gap-5',
                activeStep === 1 ? 'border-l-[var(--color-primary)] bg-orange-50/30' : 'border-l-[var(--color-border-light)]'
              )}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[10px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide mb-1.5">Token</label>
                  <select
                    className="w-full rounded-xl border border-[var(--color-border-light)] bg-white px-3 py-2.5 text-sm font-medium"
                    value={tokenKeyState}
                    onChange={(e) => setTokenKeyState(e.target.value as TokenKey)}
                  >
                    <option value="usdc">cUSDC</option>
                    <option value="usdt">cUSDT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide mb-1.5">Multisig type</label>
                  <div className="flex gap-2 flex-wrap">
                    <Button type="button" size="sm" variant={mode === 'safe' ? 'primary' : 'secondary'} onClick={() => setMode('safe')}>
                      Gnosis Safe
                    </Button>
                    <Button type="button" size="sm" variant={mode === 'custom' ? 'primary' : 'secondary'} onClick={() => setMode('custom')}>
                      Custom owners
                    </Button>
                  </div>
                </div>
              </div>
              <Input
                label={mode === 'safe' ? 'Safe address' : 'Multisig contract address'}
                placeholder="0x..."
                value={safeOrMultisig}
                onChange={(e) => setSafeOrMultisig(e.target.value)}
              />
              {mode === 'custom' && (
                <div>
                  <label className="block text-[10px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide mb-1.5">Owner addresses (comma-separated)</label>
                  <textarea
                    className="w-full min-h-[88px] rounded-xl border border-[var(--color-border-light)] bg-white px-3 py-2 text-sm font-mono"
                    placeholder="0x..., 0x..."
                    value={customOwners}
                    onChange={(e) => setCustomOwners(e.target.value)}
                  />
                </div>
              )}
              <Input label="Recipient (public address)" placeholder="0x..." value={recipient} onChange={(e) => setRecipient(e.target.value)} />
              <div className="flex gap-2 flex-wrap items-end">
                <div className="relative flex-1 min-w-[140px]">
                  <Input
                    label={`Amount (${config.symbol}, ${config.decimals} decimals)`}
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={amountHuman}
                    onChange={(e) => setAmountHuman(e.target.value)}
                  />
                </div>
                <Button
                  type="button"
                  onClick={() => onEncrypt()}
                  disabled={!fheReady || isEncrypting || !multisigSupported}
                  loading={isEncrypting}
                >
                  <KeyRound className="h-4 w-4" /> Encrypt
                </Button>
              </div>
              {encrypted && (
                <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50/80 border border-amber-100/80 p-4">
                  <div className="text-[10px] font-semibold text-amber-800 uppercase tracking-wide">Encrypted handle</div>
                  <p className="text-xs font-mono text-[var(--color-text-primary)] break-all mt-1">{encrypted.handle}</p>
                </div>
              )}
            </div>
          </div>

          {/* Steps 2 & 3 */}
          {encrypted && (
            <div className="relative overflow-hidden rounded-3xl bg-white border border-[var(--color-border-light)] shadow-[var(--shadow-md)]">
              <div className="gradient-card-header relative overflow-hidden px-6 py-4">
                <div className="relative flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
                    <Layers className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">On-chain · Helper &amp; ACL</h3>
                    <p className="text-white/80 text-xs mt-0.5">Sign as an owner. Step 3 unlocks after step 2 confirms.</p>
                  </div>
                </div>
              </div>
              <div className="border-l-4 border-l-[var(--color-primary)] p-6 space-y-6">
                <div
                  className={cn(
                    'rounded-2xl border p-4 transition-all',
                    activeStep === 2 ? 'border-[var(--color-primary)] bg-orange-50/40 ring-2 ring-[var(--color-primary)]/20' : 'border-[var(--color-border-light)] bg-[var(--color-bg-light)]/50'
                  )}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-primary)]/15 text-[var(--color-primary)] text-xs">2</span>
                      Allow on helper
                    </span>
                    {step2Busy && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Confirming…
                      </span>
                    )}
                    {helperOnChainDone && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="h-3.5 w-3.5" /> Confirmed
                      </span>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onAllowHelper()}
                    disabled={step2Busy || pendingAclTx || !multisigSupported || helperOnChainDone}
                    loading={pendingHelperTx}
                  >
                    Submit helper tx
                  </Button>
                  {step2Hash && (
                    <p className="text-[11px] text-[var(--color-text-secondary)] mt-2 font-mono break-all">Tx: {step2Hash}</p>
                  )}
                </div>

                <div
                  className={cn(
                    'rounded-2xl border p-4 transition-all',
                    activeStep === 3 ? 'border-[var(--color-primary)] bg-orange-50/40 ring-2 ring-[var(--color-primary)]/20' : 'border-[var(--color-border-light)] bg-[var(--color-bg-light)]/50',
                    !canClickAcl && !step3Busy && 'opacity-70'
                  )}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                    <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-primary)]/15 text-[var(--color-primary)] text-xs">3</span>
                      ACL allow (confidential token)
                    </span>
                    {step3Busy && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Confirming…
                      </span>
                    )}
                    {aclOnChainDone && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <Check className="h-3.5 w-3.5" /> Confirmed
                      </span>
                    )}
                  </div>
                  {!helperOnChainDone && (
                    <p className="text-xs text-[var(--color-text-secondary)] mb-2">Complete step 2 and wait for on-chain confirmation first.</p>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => onAclAllow()}
                    disabled={!canClickAcl || step3Busy || !multisigSupported || aclOnChainDone}
                    loading={pendingAclTx}
                  >
                    Submit ACL tx
                  </Button>
                  {step3Hash && (
                    <p className="text-[11px] text-[var(--color-text-secondary)] mt-2 font-mono break-all">Tx: {step3Hash}</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Step 4 Safe */}
          {encrypted && (
            <div
              className={cn(
                'relative overflow-hidden rounded-3xl bg-white border border-[var(--color-border-light)] shadow-[var(--shadow-md)] transition-shadow',
                activeStep === 4 && 'ring-2 ring-[var(--color-primary)]/25 shadow-[var(--shadow-lg)]'
              )}
            >
              <div className="gradient-card-header relative overflow-hidden px-6 py-4">
                <div className="absolute -bottom-1/2 -left-1/4 w-48 h-48 bg-white/10 rounded-full" />
                <div className="relative flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur-sm flex items-center justify-center">
                    <Send className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">4 · Safe transaction</h3>
                    <p className="text-white/80 text-xs mt-0.5">Calldata to confidential token · empty proof</p>
                  </div>
                </div>
              </div>
              <div className="border-l-4 border-l-emerald-500/80 p-6 space-y-3 bg-gradient-to-br from-emerald-50/50 to-white">
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Contract: <span className="font-mono text-[var(--color-text-primary)]">{confToken}</span>
                </p>
                {calldata ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="secondary" onClick={() => copy(calldata, 'Calldata')}>
                        <Copy className="h-3.5 w-3.5" /> Copy calldata
                      </Button>
                      {safeAddrForLink && (
                        <a
                          href={safeTxBuilderUrl(chainId, safeAddrForLink)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl border-2 border-emerald-200 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800 hover:bg-emerald-50"
                        >
                          Safe Transaction Builder <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                    <pre className="text-[11px] bg-white border border-emerald-100 rounded-xl p-3 overflow-x-auto whitespace-pre-wrap break-all font-mono">{calldata}</pre>
                  </div>
                ) : (
                  <p className="text-xs text-amber-800">Enter a valid recipient to generate calldata.</p>
                )}
              </div>
            </div>
          )}

          {/* Step 5 verify */}
          {encrypted && (
            <div className="relative overflow-hidden rounded-3xl bg-white border border-[var(--color-border-light)] shadow-[var(--shadow-md)]">
              <div className="border-l-4 border-l-[var(--color-primary)] p-6 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[var(--color-primary)]" />
                  <span className="font-bold text-[var(--color-text-primary)]">5 · Verify amount (decrypt)</span>
                </div>
                <p className="text-xs text-[var(--color-text-secondary)]">Confirm the cleartext amount before owners sign the Safe tx.</p>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="self-start shadow-md border border-[var(--color-border-light)] bg-white hover:bg-gray-50"
                  onClick={async () => {
                    try {
                      const v = await verifiedAmount();
                      if (v !== null && v !== undefined) {
                        toast.success(`Decrypted amount: ${formatAmount(v, config.decimals)} ${config.symbol}`);
                      }
                    } catch (e) {
                      toast.error(getUserFriendlyErrorMessage(e, 'Decrypt failed'));
                    }
                  }}
                  disabled={!decryptReady || isDecrypting}
                  loading={isDecrypting}
                >
                  Decrypt handle
                </Button>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[var(--color-border-light)] bg-white/80 px-4 py-3 text-[11px] text-[var(--color-text-tertiary)] space-y-1.5 font-mono">
            <p>
              <span className="font-sans font-semibold text-[var(--color-text-secondary)]">Helper </span>
              {helperAddress ?? '—'}
            </p>
            <p>
              <span className="font-sans font-semibold text-[var(--color-text-secondary)]">ACL </span>
              {aclAddress ?? '—'}
            </p>
          </div>
        </>
      )}
    </main>
  );
}
