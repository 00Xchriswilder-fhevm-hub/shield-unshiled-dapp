import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAccount, useChainId, useWaitForTransactionReceipt } from 'wagmi';
import { getAddress, isAddress } from 'viem';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  History,
  Inbox,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  Send,
  Shield,
  ShieldCheck,
  Users,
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
import {
  encodeConfidentialTransferMultisigCalldata,
  parseConfidentialTransferHandleFromCalldata,
  tryDecodeConfidentialTransferCalldata,
} from '../lib/multisig';
import { loadLastMultisigSafe, saveLastMultisigSafe } from '../lib/lastMultisigSafe';
import {
  addressHasConfirmed,
  confirmSafeTransaction,
  executeSafeTransaction,
  fetchBestPendingSafeTxHashForWallet,
  fetchSafeAddressesForOwner,
  fetchSafeMultisigTransactionHistory,
  fetchSafeInfo,
  fetchSafeTransactionDetails,
  findPendingSafeTxHashByCalldata,
  findConfidentialTransferHandleInDetails,
  detailsTargetsConfidentialToken,
  getPendingTransactionsNeedingSignature,
  getSafeTransactionStatus,
  hasSafeApiKey,
  clearStoredSafeTxHash,
  loadStoredSafeTxHash,
  proposeSafeTransaction,
  blockExplorerSafeMultisigHistoryUrl,
  saveStoredSafeTxHash,
} from '../lib/safeMultisig';
import { SafeTransactionInspector } from '../components/safe/SafeTransactionInspector';
import { cn, formatAmount, getUserFriendlyErrorMessage, parseAmount } from '../lib/utils';
import { encryptResultToSolidityHex } from '../lib/zamaEncryptHex';
import { useEncrypt, useZamaSDK } from '@zama-fhe/react-sdk';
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

const STEP_LABELS = ['Encrypt', 'Helper', 'ACL', 'Safe tx'] as const;

function formatSafeHistoryDate(row: { executionDate: string | null; submissionDate: string }) {
  const raw = row.executionDate ?? row.submissionDate;
  try {
    return new Date(raw).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return '—';
  }
}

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
                    'h-0.5 flex-1 min-w-[12px] rounded-none transition-colors',
                    stepNum <= activeStep ? 'bg-[var(--color-primary)]' : 'bg-[var(--color-border-light)]'
                  )}
                />
              )}
              <div className="flex flex-col items-center gap-1 min-w-[52px]">
                <div
                  className={cn(
                    'flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-none text-xs font-bold transition-all border-2',
                    isLocked && 'border-[var(--color-border-light)] bg-[var(--color-bg-light)] text-[var(--color-text-tertiary)]',
                    !isLocked && isPast && 'border-emerald-500 bg-emerald-50 text-emerald-700',
                    !isLocked && isCurrent && 'border-[var(--color-primary)] bg-[var(--color-bg-white)] text-[var(--color-primary)] shadow-[var(--shadow-md)] ring-2 ring-[var(--color-primary)]/25 scale-105',
                    !isLocked && !isPast && !isCurrent && 'border-[var(--color-border-light)] bg-[var(--color-bg-white)] text-[var(--color-text-secondary)]'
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

/** Default confidential token for multisig flow (matches TOKEN_CONFIGS). */
const DEFAULT_MULTISIG_TOKEN_KEY: TokenKey = 'usdc';

const TOKEN_LOGO_SRC: Record<TokenKey, string> = {
  usdc: '/usdc.svg',
  usdt: '/usdt.svg',
};

const HOW_IT_WORKS_STEPS: { title: string; body: React.ReactNode }[] = [
  {
    title: 'Multisig wallet first',
    body: (
      <>
        You need a multisig smart contract and addresses you control—create one on{' '}
        <a
          href="https://app.safe.global"
          target="_blank"
          rel="noreferrer"
          className="font-semibold text-[var(--color-primary)] underline underline-offset-2"
        >
          Safe
        </a>{' '}
        or use another compatible multisig. If you don&apos;t have a Safe yet, you can still try the UI using{' '}
        <span className="font-semibold text-[var(--color-text-primary)]">Custom owners</span> with a test contract to learn the flow.
      </>
    ),
  },
  {
    title: 'Fund the Safe first',
    body: 'On Shield · Unshield, wrap USDC/USDT to cUSDC/cUSDT, transfer to your Safe, then verify handles on Assets before spending.',
  },
  {
    title: 'Encrypt & fill the form',
    body: 'Choose token, paste your Safe address, recipient, and amount. Encrypt uses useEncrypt (RelayerWeb) for the multisig helper contract.',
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
    body: 'In-app: add VITE_SAFE_API_KEY, then Propose → other owners Sign → Execute when the threshold is met. Or use Open Safe Transaction Builder and paste calldata in Data (hex) only, value 0.',
  },
  {
    title: 'Optional: verify amount',
    body: 'On the Safe tx step, use Decrypt handle (Zama SDK userDecrypt) so owners can see the cleartext amount before signing.',
  },
];

function HowItWorksPanel() {
  const [open, setOpen] = useState(false);
  return (
    <div
      className={cn(
        'fixed z-40 overflow-hidden rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] shadow-[var(--shadow-lg)]',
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
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-none bg-[var(--color-primary)]/12 text-[11px] font-bold text-[var(--color-primary)]">
                  {i + 1}
                </span>
                <div>
                  <div className="font-semibold text-[var(--color-text-primary)]">{step.title}</div>
                  <div className="mt-0.5">{step.body}</div>
                </div>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}

export function MultisigPage({ view = 'transfer' }: { view?: 'transfer' | 'history' }) {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isConnected, address } = useAccount();
  const chainId = useChainId();
  const [tokenKeyState, setTokenKeyState] = useState<TokenKey>(DEFAULT_MULTISIG_TOKEN_KEY);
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
  const [pendingSafePropose, setPendingSafePropose] = useState(false);
  const [pendingSafeConfirm, setPendingSafeConfirm] = useState(false);
  const [pendingSafeExecute, setPendingSafeExecute] = useState(false);
  const [safeTxHashInput, setSafeTxHashInput] = useState('');
  /** Skip encrypt/helper/ACL in this session — co-signer only signs/executes via Safe Transaction Service. */
  const [cosignerOnlyMode, setCosignerOnlyMode] = useState(false);
  const prevSafeAddrRef = useRef<string | null>(null);
  const hydratedSafeFromStorage = useRef(false);
  const didAutoFillSafeFromOwner = useRef(false);
  /** User cleared the hash field — do not immediately re-apply the same auto-filled Safe tx hash. */
  const skippedAutoFillHashesRef = useRef<Set<string>>(new Set());
  const prevSafeTxHashForSkipRef = useRef('');
  const [decryptedAmountPreview, setDecryptedAmountPreview] = useState<bigint | null>(null);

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

  const wizardScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const s = searchParams.get('safe');
    const c = searchParams.get('cosigner');
    const txHashRaw = searchParams.get('safeTxHash');
    const txHash = txHashRaw?.trim() ?? '';

    if (s && isAddress(s)) {
      setSafeOrMultisig(getAddress(s));
    }

    const explicitCosigner = c === '1' || c === 'true' || c === 'yes';
    const validHash = /^0x[0-9a-f]{64}$/i.test(txHash);

    if (validHash) {
      setSafeTxHashInput(txHash);
      setCosignerOnlyMode(true);
    } else if (explicitCosigner) {
      setCosignerOnlyMode(true);
    }
  }, [searchParams]);

  useEffect(() => {
    if (hydratedSafeFromStorage.current) return;
    hydratedSafeFromStorage.current = true;
    try {
      const s = loadLastMultisigSafe();
      if (s) {
        setSafeOrMultisig((prev) => (prev.trim() ? prev : s));
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    didAutoFillSafeFromOwner.current = false;
  }, [address]);

  useEffect(() => {
    if (!safeOrMultisig.trim()) {
      didAutoFillSafeFromOwner.current = false;
    }
  }, [safeOrMultisig]);

  useEffect(() => {
    if (mode !== 'safe') return;
    if (!safeOrMultisig.trim()) return;
    try {
      saveLastMultisigSafe(safeOrMultisig.trim());
    } catch {
      /* ignore */
    }
  }, [safeOrMultisig, mode]);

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

  const sdk = useZamaSDK();
  const { mutateAsync: encryptAmountRelayer, isPending: isEncrypting } = useEncrypt();
  const [sdkDecrypting, setSdkDecrypting] = useState(false);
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

  const onEncrypt = async () => {
    if (!helperAddress || !address) {
      toast.error('Multisig helper is not available or wallet not connected.');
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
    try {
      const raw = await encryptAmountRelayer({
        values: [{ value: amount, type: 'euint64' }],
        contractAddress: helperAddress as `0x${string}`,
        userAddress: address as `0x${string}`,
      });
      const { handles, inputProof } = encryptResultToSolidityHex(raw);
      if (!handles[0]) {
        toast.error('Encryption failed');
        return;
      }
      setEncrypted({ handle: handles[0], inputProof });
      setStep2Hash(null);
      setStep3Hash(null);
      setSafeTxHashInput('');
      try {
        if (safeOrMultisig.trim() && isAddress(safeOrMultisig.trim())) {
          clearStoredSafeTxHash(chainId, getAddress(safeOrMultisig.trim()));
        }
      } catch {
        /* ignore */
      }
      skippedAutoFillHashesRef.current.clear();
      void queryClient.invalidateQueries({ queryKey: ['safeTxStatus'] });
      void queryClient.invalidateQueries({ queryKey: ['bestPendingSafeTxHash'] });
      toast.success('Encrypted. Approve the helper transaction next.');
    } catch (e) {
      toast.error(getUserFriendlyErrorMessage(e, 'Encryption failed'));
    }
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

  /** Persist hash when opened from Transactions list (`?safeTxHash=`). */
  useEffect(() => {
    const txHash = searchParams.get('safeTxHash')?.trim() ?? '';
    if (!/^0x[0-9a-f]{64}$/i.test(txHash)) return;
    if (!safeAddrForLink) return;
    saveStoredSafeTxHash(chainId, safeAddrForLink, txHash);
  }, [searchParams, chainId, safeAddrForLink]);

  const canClickAcl = encrypted && helperOnChainDone && !pendingHelperTx;
  const step2Busy = pendingHelperTx || (!!step2Hash && step2Confirming && !helperOnChainDone);
  const step3Busy = pendingAclTx || (!!step3Hash && step3Confirming && !aclOnChainDone);

  /** Full wizard: propose needs encrypted calldata + ACL done. */
  const canUseSafeSdk =
    mode === 'safe' &&
    aclOnChainDone &&
    !!calldata &&
    !!address &&
    !!safeAddrForLink &&
    (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID);

  /** Sign / execute only need Safe + wallet + API — uses Safe Transaction Service (off-chain queue), not re-reading encrypt/ACL in this session. */
  const canSignOrExecuteSafe =
    mode === 'safe' &&
    !!address &&
    !!safeAddrForLink &&
    (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID) &&
    hasSafeApiKey();

  const safeTxHashTrimmed = safeTxHashInput.trim();
  const hashValid = /^0x[0-9a-f]{64}$/i.test(safeTxHashTrimmed);

  const { data: safeInfo } = useQuery({
    queryKey: ['safeInfo', chainId, safeAddrForLink],
    queryFn: () => fetchSafeInfo(chainId, safeAddrForLink!),
    enabled: Boolean(
      mode === 'safe' &&
        safeAddrForLink &&
        hasSafeApiKey() &&
        isConnected &&
        (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID)
    ),
    staleTime: 60_000,
  });

  const connectedWalletIsSafeOwner = useMemo(() => {
    if (!address || !safeInfo?.owners?.length) return false;
    try {
      const a = getAddress(address);
      return safeInfo.owners.some((o) => getAddress(o) === a);
    } catch {
      return false;
    }
  }, [address, safeInfo?.owners]);

  const {
    data: pendingForSigner,
    isPending: pendingCheckPending,
  } = useQuery({
    queryKey: ['pendingSafeForSigner', chainId, safeAddrForLink, address],
    queryFn: () =>
      getPendingTransactionsNeedingSignature({
        chainId,
        safeAddress: safeAddrForLink!,
        signerAddress: address!,
      }),
    enabled: Boolean(
      hasSafeApiKey() &&
        safeAddrForLink &&
        address &&
        mode === 'safe' &&
        isConnected &&
        (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID)
    ),
    refetchInterval: 25_000,
  });

  const {
    data: safeMultisigHistory,
    isPending: safeHistoryPending,
  } = useQuery({
    queryKey: ['safeMultisigHistory', chainId, safeAddrForLink],
    queryFn: () => fetchSafeMultisigTransactionHistory(chainId, safeAddrForLink!),
    enabled: Boolean(
      hasSafeApiKey() &&
        safeAddrForLink &&
        mode === 'safe' &&
        isConnected &&
        (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID)
    ),
    staleTime: 45_000,
    refetchInterval: 60_000,
  });

  const showSafeHistoryMethodColumn = useMemo(
    () =>
      Boolean(
        safeMultisigHistory?.some((r) => r.methodLabel != null && String(r.methodLabel).trim() !== '')
      ),
    [safeMultisigHistory]
  );

  const { data: suggestedPendingSafeHash } = useQuery({
    queryKey: ['bestPendingSafeTxHash', chainId, safeAddrForLink, address],
    queryFn: () =>
      fetchBestPendingSafeTxHashForWallet({
        chainId,
        safeAddress: safeAddrForLink!,
        signerAddress: address!,
      }),
    enabled: Boolean(
      hasSafeApiKey() &&
        safeAddrForLink &&
        address &&
        mode === 'safe' &&
        isConnected &&
        !safeTxHashInput.trim() &&
        !encrypted &&
        !recipient.trim() &&
        !amountHuman.trim() &&
        (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID)
    ),
    staleTime: 15_000,
    refetchInterval: 25_000,
  });

  useEffect(() => {
    skippedAutoFillHashesRef.current.clear();
  }, [chainId, safeAddrForLink, address]);

  useEffect(() => {
    const h = safeTxHashInput.trim();
    if (prevSafeTxHashForSkipRef.current && !h) {
      skippedAutoFillHashesRef.current.add(prevSafeTxHashForSkipRef.current.toLowerCase());
    }
    prevSafeTxHashForSkipRef.current = h;
  }, [safeTxHashInput]);

  useEffect(() => {
    if (!suggestedPendingSafeHash) return;
    if (safeTxHashInput.trim()) return;
    const low = suggestedPendingSafeHash.toLowerCase();
    if (skippedAutoFillHashesRef.current.has(low)) return;
    setSafeTxHashInput(suggestedPendingSafeHash);
    if (safeAddrForLink) {
      saveStoredSafeTxHash(chainId, safeAddrForLink, suggestedPendingSafeHash);
    }
  }, [suggestedPendingSafeHash, safeTxHashInput, chainId, safeAddrForLink]);

  const {
    data: safesForOwner,
    isPending: safesByOwnerPending,
    isError: safesByOwnerError,
  } = useQuery({
    queryKey: ['safesByOwner', chainId, address],
    queryFn: () => fetchSafeAddressesForOwner(chainId, address!),
    enabled: Boolean(
      hasSafeApiKey() &&
        address &&
        mode === 'safe' &&
        isConnected &&
        !safeOrMultisig.trim() &&
        (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID)
    ),
    staleTime: 60_000,
  });

  const normalizedSafesForOwner = useMemo(() => {
    if (!safesForOwner?.length) return [];
    const out: `0x${string}`[] = [];
    for (const a of safesForOwner) {
      try {
        out.push(getAddress(a) as `0x${string}`);
      } catch {
        /* skip */
      }
    }
    return out;
  }, [safesForOwner]);

  useLayoutEffect(() => {
    if (mode !== 'safe') return;
    if (didAutoFillSafeFromOwner.current) return;
    if (normalizedSafesForOwner.length !== 1) return;
    if (safeOrMultisig.trim()) return;
    try {
      didAutoFillSafeFromOwner.current = true;
      setSafeOrMultisig(normalizedSafesForOwner[0]);
    } catch {
      /* ignore */
    }
  }, [mode, normalizedSafesForOwner, safeOrMultisig]);

  const showCosignerSafeHint =
    isConnected &&
    address &&
    mode === 'safe' &&
    !safeAddrForLink &&
    (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID);

  const { data: txStatus, isFetching: txStatusFetching } = useQuery({
    queryKey: ['safeTxStatus', chainId, safeTxHashTrimmed.toLowerCase()],
    queryFn: () => getSafeTransactionStatus(chainId, safeTxHashTrimmed),
    enabled: Boolean(hasSafeApiKey() && safeAddrForLink && hashValid),
    refetchInterval: 8000,
  });

  const { data: txDetails, isFetching: txDetailsFetching } = useQuery({
    queryKey: ['safeTxDetails', chainId, safeTxHashTrimmed.toLowerCase()],
    queryFn: () => fetchSafeTransactionDetails(chainId, safeTxHashTrimmed),
    enabled: Boolean(hasSafeApiKey() && hashValid),
    staleTime: 15_000,
  });

  const handleForDecrypt = useMemo(() => {
    if (encrypted?.handle) return encrypted.handle as `0x${string}`;
    const fromDetails = findConfidentialTransferHandleInDetails(txDetails);
    if (fromDetails) return fromDetails;
    if (!txStatus?.calldata) return null;
    return parseConfidentialTransferHandleFromCalldata(txStatus.calldata);
  }, [encrypted?.handle, txDetails, txStatus?.calldata]);

  const txCalldataTargetsToken = useMemo(() => {
    if (detailsTargetsConfidentialToken(txDetails, confToken)) return true;
    if (!txStatus?.to) return true;
    try {
      return getAddress(txStatus.to) === getAddress(confToken);
    } catch {
      return false;
    }
  }, [txDetails, txStatus?.to, confToken]);

  /** Local encrypt flow skips token check; co-signer path compares Safe tx `to` with selected token. */
  const canDecryptAmount = useMemo(() => {
    if (encrypted?.handle) return true;
    if (!txStatus?.to) return true;
    return txCalldataTargetsToken;
  }, [encrypted?.handle, txStatus?.to, txCalldataTargetsToken]);

  const calldataForDisplay = useMemo(
    () => calldata ?? txStatus?.calldata ?? null,
    [calldata, txStatus?.calldata]
  );

  const confidentialTransferDecoded = useMemo(() => {
    const fromDisplay = tryDecodeConfidentialTransferCalldata(calldataForDisplay);
    if (fromDisplay) return fromDisplay;
    const handle = findConfidentialTransferHandleInDetails(txDetails);
    if (!handle) return null;
    for (const action of txDetails?.actions ?? []) {
      const decoded = tryDecodeConfidentialTransferCalldata(action.calldata);
      if (decoded) return decoded;
    }
    return null;
  }, [calldataForDisplay, txDetails]);

  /**
   * Hash field + sessionStorage can still reference the last executed tx. When this session has new
   * transfer calldata (encrypt path) that does not match that tx, clear so Propose/Sign/Execute reset.
   */
  useEffect(() => {
    if (!hashValid || !safeAddrForLink || !txStatus?.isExecuted || !txStatus.calldata) return;
    if (!calldata) return;
    if (txStatus.calldata.toLowerCase() === calldata.toLowerCase()) return;
    setSafeTxHashInput('');
    clearStoredSafeTxHash(chainId, safeAddrForLink);
    skippedAutoFillHashesRef.current.clear();
    void queryClient.invalidateQueries({ queryKey: ['safeTxStatus'] });
    void queryClient.invalidateQueries({ queryKey: ['bestPendingSafeTxHash'] });
  }, [
    hashValid,
    safeAddrForLink,
    txStatus?.isExecuted,
    txStatus?.calldata,
    calldata,
    chainId,
    queryClient,
  ]);

  useEffect(() => {
    setDecryptedAmountPreview(null);
  }, [handleForDecrypt, confToken]);

  useEffect(() => {
    const key = safeAddrForLink?.toLowerCase() ?? '';
    if (prevSafeAddrRef.current !== null && prevSafeAddrRef.current !== key) {
      setSafeTxHashInput('');
    }
    prevSafeAddrRef.current = key || null;
  }, [safeAddrForLink]);

  useEffect(() => {
    if (
      cosignerOnlyMode ||
      !hasSafeApiKey() ||
      mode !== 'safe' ||
      !safeAddrForLink ||
      !calldata ||
      safeTxHashInput.trim()
    )
      return;
    let cancelled = false;
    (async () => {
      const stored = loadStoredSafeTxHash(chainId, safeAddrForLink);
      if (cancelled) return;
      if (stored) {
        setSafeTxHashInput(stored);
        return;
      }
      try {
        const found = await findPendingSafeTxHashByCalldata({
          chainId,
          safeAddress: safeAddrForLink,
          data: calldata,
        });
        if (found && !cancelled) {
          setSafeTxHashInput(found);
          saveStoredSafeTxHash(chainId, safeAddrForLink, found);
        }
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [chainId, safeAddrForLink, calldata, mode, safeTxHashInput, cosignerOnlyMode]);

  const hasActivePendingTx = Boolean(txStatus && !txStatus.isExecuted);
  const thresholdMet =
    !!txStatus && txStatus.confirmationCount >= txStatus.confirmationsRequired;
  const userAlreadySigned = addressHasConfirmed(txStatus?.confirmations ?? [], address);

  /**
   * After a refresh or crash, local encrypt/helper/ACL state is gone but the Safe tx hash may still be in
   * session storage. If the Transaction Service still has a non-executed tx for that hash, land on step 4
   * so owners can sign or execute instead of starting over at Encrypt.
   */
  const resumeSafeStepUi =
    mode === 'safe' &&
    !!safeAddrForLink &&
    hashValid &&
    !!txStatus &&
    !txStatus.isExecuted &&
    !!address &&
    !encrypted;

  const activeStep = useMemo(() => {
    if (cosignerOnlyMode || resumeSafeStepUi) return 4;
    if (!encrypted) return 1;
    if (!step2Hash || !helperOnChainDone) return 2;
    if (!step3Hash || !aclOnChainDone) return 3;
    return 4;
  }, [cosignerOnlyMode, resumeSafeStepUi, encrypted, step2Hash, step3Hash, helperOnChainDone, aclOnChainDone]);

  useEffect(() => {
    wizardScrollRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [activeStep]);

  /** Proposing usually submits the first confirmation — this wallet then cannot Sign again until threshold is met. */
  const waitingForOtherOwners =
    !!txStatus && !txStatus.isExecuted && !thresholdMet && userAlreadySigned;
  const thisWalletCanSign =
    !!txStatus &&
    !txStatus.isExecuted &&
    !thresholdMet &&
    !userAlreadySigned &&
    hashValid &&
    canSignOrExecuteSafe;
  const thisWalletCanExecute =
    !!txStatus &&
    !txStatus.isExecuted &&
    thresholdMet &&
    hashValid &&
    canSignOrExecuteSafe;
  const proposalExistsOnService = Boolean(txStatus);

  const safeStep1Done = Boolean(txStatus);
  const safeStep2Done = !!txStatus && (thresholdMet || txStatus.isExecuted);
  const safeStep2Active = !!txStatus && !txStatus.isExecuted && !thresholdMet;
  const safeStep3Done = Boolean(txStatus?.isExecuted);
  const safeStep3Active = !!txStatus && thresholdMet && !txStatus.isExecuted;

  const step1ActiveUi = !safeStep1Done && canUseSafeSdk && hasSafeApiKey();
  const step2ActiveUi = safeStep2Active;
  const step3ActiveUi = safeStep3Active;

  const safeStepCardClass = (done: boolean, active: boolean) =>
    cn(
      'rounded-none border px-3 py-2.5 flex flex-col justify-center gap-1.5 transition-colors min-h-[5.25rem] w-full sm:min-h-[4.5rem]',
      done &&
        'border-[color-mix(in_srgb,var(--color-primary)_42%,var(--color-border-light))] bg-[color-mix(in_srgb,var(--color-primary)_16%,var(--color-bg-white))]',
      active &&
        !done &&
        'border-[var(--color-primary)] bg-[var(--color-bg-white)] ring-2 ring-[var(--color-primary)]/30 shadow-sm',
      !done && !active && 'border-[var(--color-border-light)] bg-[var(--color-bg-light)]/90'
    );

  const onProposeToSafe = async () => {
    if (!canUseSafeSdk || !calldata || !safeAddrForLink || !address) return;
    setPendingSafePropose(true);
    try {
      const { safeTxHash } = await proposeSafeTransaction({
        chainId,
        safeAddress: safeAddrForLink,
        to: confToken,
        data: calldata,
        senderAddress: address as `0x${string}`,
      });
      setSafeTxHashInput(safeTxHash);
      saveStoredSafeTxHash(chainId, safeAddrForLink, safeTxHash);
      await queryClient.invalidateQueries({ queryKey: ['safeTxStatus'] });
      await queryClient.invalidateQueries({ queryKey: ['safeMultisigHistory'] });
      toast.success('Transaction proposed to Safe. Co-owners can open this app on the same chain — the hash loads automatically when possible.');
    } catch (e) {
      toast.error(getUserFriendlyErrorMessage(e, 'Propose to Safe failed'));
    } finally {
      setPendingSafePropose(false);
    }
  };

  const onConfirmSafe = async () => {
    if (!canSignOrExecuteSafe || !safeAddrForLink || !safeTxHashInput.trim() || !address) return;
    setPendingSafeConfirm(true);
    try {
      await confirmSafeTransaction({
        chainId,
        safeAddress: safeAddrForLink,
        safeTxHash: safeTxHashInput.trim(),
        signerAddress: address as `0x${string}`,
      });
      await queryClient.invalidateQueries({ queryKey: ['safeTxStatus'] });
      await queryClient.invalidateQueries({ queryKey: ['safeMultisigHistory'] });
      toast.success('Your signature was added to the Safe transaction.');
    } catch (e) {
      toast.error(getUserFriendlyErrorMessage(e, 'Sign failed'));
    } finally {
      setPendingSafeConfirm(false);
    }
  };

  const onExecuteSafe = async () => {
    if (!canSignOrExecuteSafe || !safeAddrForLink || !safeTxHashInput.trim() || !address) return;
    setPendingSafeExecute(true);
    try {
      const { hash } = await executeSafeTransaction({
        chainId,
        safeAddress: safeAddrForLink,
        safeTxHash: safeTxHashInput.trim(),
        signerAddress: address as `0x${string}`,
      });
      setSafeTxHashInput('');
      if (safeAddrForLink) {
        clearStoredSafeTxHash(chainId, safeAddrForLink);
      }
      await queryClient.invalidateQueries({ queryKey: ['safeTxStatus'] });
      await queryClient.invalidateQueries({ queryKey: ['bestPendingSafeTxHash'] });
      await queryClient.invalidateQueries({ queryKey: ['safeMultisigHistory'] });
      toast.success(`Executed. Tx: ${hash.slice(0, 10)}…`);
    } catch (e) {
      toast.error(getUserFriendlyErrorMessage(e, 'Execute failed'));
    } finally {
      setPendingSafeExecute(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-3 py-6 sm:px-6 sm:pb-10 sm:py-8 lg:py-10 relative">
      <HowItWorksPanel />
      <div className="premium-banner flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-none bg-[var(--color-primary)]/15 text-[var(--color-primary)]">
            <Shield className="h-6 w-6" strokeWidth={2} />
          </div>
          <div>
            <p className="section-kicker">Confidential tx workspace</p>
            <h2 className="text-lg font-bold text-[var(--color-text-primary)]">Confidential multisig transfer</h2>
          </div>
        </div>
        <Link
          to="/tokens"
          className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-primary)] hover:underline shrink-0"
        >
          <ArrowRight className="h-4 w-4 rotate-180" /> Tokens
        </Link>
      </div>

      {!isConnected ? (
        <div className="premium-panel relative overflow-hidden p-6 text-center sm:p-10">
          <Lock className="h-10 w-10 mx-auto text-[var(--color-primary)]/50 mb-3" />
          <p className="text-[var(--color-text-secondary)] font-medium">Connect a wallet that is a multisig owner to encrypt and submit helper / ACL transactions.</p>
        </div>
      ) : (
        <>
          {chainId !== SEPOLIA_CHAIN_ID && chainId !== MAINNET_CHAIN_ID && (
            <div className="rounded-none bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
              Switch to Sepolia or Ethereum mainnet to use deployed helper and ACL contracts.
            </div>
          )}
          {chainId === MAINNET_CHAIN_ID && !aclAddress && (
            <div className="rounded-none bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
              ACL is not configured for mainnet. Set <code className="text-xs">VITE_MAINNET_ACL_PROXY</code> in <code className="text-xs">.env</code> or use Sepolia.
            </div>
          )}

          {view === 'transfer' && (
            <>
          {showCosignerSafeHint && !hasSafeApiKey() && (
            <div className="rounded-none border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <span className="font-semibold">Co-signer lookup needs the Safe API key.</span> Add{' '}
              <code className="font-mono">VITE_SAFE_API_KEY</code> in <code className="font-mono">frontend/.env</code> (same as for Propose/Sign), then restart the dev server — otherwise we cannot see pending transactions from the Safe Transaction Service.
            </div>
          )}

          {showCosignerSafeHint && hasSafeApiKey() && (
            <div className="rounded-none border-2 border-dashed border-[var(--color-primary)]/40 bg-emerald-50/95 px-4 py-3 shadow-sm">
              <div className="flex items-start gap-3">
                <Inbox className="h-6 w-6 shrink-0 text-[var(--color-primary)] mt-0.5" />
                <div className="min-w-0 space-y-2">
                  <p className="text-sm font-bold text-[var(--color-text-primary)]">Second wallet / co-signer?</p>
                  {safesByOwnerPending && (
                    <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--color-primary)]" />
                      <span>Looking up Safes where your address is an owner…</span>
                    </div>
                  )}
                  {!safesByOwnerPending && safesByOwnerError && (
                    <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                      Could not load Safes from the Safe Transaction Service. Paste the Safe address in step 1 below (same as in the Safe app).
                    </p>
                  )}
                  {!safesByOwnerPending && !safesByOwnerError && normalizedSafesForOwner.length === 0 && (
                    <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                      No Safe was returned for this wallet from the indexer (getSafesByOwner). New or rarely used Safes may be missing — enter the Safe address manually in step 1. After it is filled, we ask the Safe Transaction Service whether your address has a pending signature.
                    </p>
                  )}
                  {!safesByOwnerPending && !safesByOwnerError && normalizedSafesForOwner.length > 1 && (
                    <>
                      <p className="text-xs text-[var(--color-text-secondary)] leading-relaxed">
                        Several Safes list your wallet as an owner. Pick one — we will then check the Safe Transaction Service for transactions you can sign.
                      </p>
                      <label className="block text-[10px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">
                        Safe address
                      </label>
                      <select
                        className={cn(
                          'w-full max-w-xl rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2.5 text-sm font-mono text-[var(--color-text-primary)]',
                          'focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)]'
                        )}
                        value=""
                        onChange={(e) => {
                          const v = e.target.value;
                          if (!v) return;
                          setSafeOrMultisig(v);
                        }}
                      >
                        <option value="">Select a Safe…</option>
                        {normalizedSafesForOwner.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {safeAddrForLink &&
            address &&
            hasSafeApiKey() &&
            mode === 'safe' &&
            isConnected &&
            (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID) &&
            pendingCheckPending &&
            !cosignerOnlyMode && (
              <div className="flex items-center gap-3 rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-4 py-3 text-sm text-[var(--color-text-secondary)] shadow-sm">
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[var(--color-primary)]" />
                <span>Checking Safe Transaction Service for transactions your wallet can sign…</span>
              </div>
            )}

          {isConnected &&
            address &&
            safeAddrForLink &&
            hasSafeApiKey() &&
            pendingForSigner &&
            pendingForSigner.length > 0 &&
            !cosignerOnlyMode && (
              <div className="rounded-none border-2 border-[var(--color-primary)]/35 bg-gradient-to-r from-emerald-50 to-teal-50/90 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-[var(--shadow-md)]">
                <div className="flex items-start gap-3 min-w-0">
                  <Inbox className="h-6 w-6 text-[var(--color-primary)] shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-[var(--color-text-primary)]">Your wallet has a pending Safe signature</p>
                    <p className="text-xs text-[var(--color-text-secondary)] mt-1 leading-relaxed">
                      We check the Safe Transaction Service (off-chain queue), not the blockchain directly. Paste your Safe address above if empty, then open the Safe step to sign or execute. If you switch wallets, this list updates for the newly connected signer.
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="shrink-0"
                  onClick={() => {
                    const first = pendingForSigner?.[0];
                    if (!safeAddrForLink || !first) return;
                    setCosignerOnlyMode(true);
                    setSafeTxHashInput(first.safeTxHash);
                    saveStoredSafeTxHash(chainId, safeAddrForLink, first.safeTxHash);
                    setSearchParams({ safe: safeAddrForLink, cosigner: '1' }, { replace: true });
                    queryClient.invalidateQueries({ queryKey: ['safeTxStatus'] });
                    queryClient.invalidateQueries({ queryKey: ['pendingSafeForSigner'] });
                    setTimeout(() => wizardScrollRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0);
                  }}
                >
                  Go to Safe step
                </Button>
              </div>
            )}

          <div ref={wizardScrollRef} className="scroll-mt-6 space-y-6">
            <StepRail activeStep={activeStep} encrypted={!!encrypted || cosignerOnlyMode || resumeSafeStepUi} />
            {resumeSafeStepUi && !cosignerOnlyMode && (
              <div className="rounded-none border border-emerald-200 bg-emerald-50/80 px-3 py-2.5 text-[11px] text-[var(--color-text-secondary)]">
                <span className="font-semibold text-[var(--color-text-primary)]">Pending Safe transaction.</span> We loaded
                the Safe tx hash from the Transaction Service (same queue as app.safe.global). You can sign or execute here
                — no need to redo encrypt / helper / ACL. Clear the hash field if you intend to start a brand-new transfer
                (recipient and amount must be empty for auto-load).
              </div>
            )}
            {cosignerOnlyMode && (
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-none border border-emerald-200 bg-emerald-50/60 px-3 py-2.5 text-[11px] text-[var(--color-text-secondary)]">
                <span className="font-semibold text-[var(--color-text-primary)]">Co-signer mode</span>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="shrink-0 self-start border border-[var(--color-border-light)] bg-[var(--color-bg-white)]"
                  onClick={() => {
                    setCosignerOnlyMode(false);
                    setSearchParams((prev) => {
                      const next = new URLSearchParams(prev);
                      next.delete('cosigner');
                      return next;
                    });
                  }}
                >
                  Exit co-signer mode
                </Button>
              </div>
            )}
            {handleForDecrypt && activeStep > 1 && (
              <p className="rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)]/90 px-3 py-2 text-center text-[11px] text-[var(--color-text-secondary)]">
                Encrypted handle{' '}
                <span className="font-mono text-[var(--color-text-primary)]">
                  {handleForDecrypt.slice(0, 10)}…{handleForDecrypt.slice(-10)}
                </span>
              </p>
            )}

            {activeStep === 1 && (
              <div className="premium-panel relative overflow-hidden transition-shadow duration-200">
                <div className="gradient-card-header relative overflow-hidden px-4 py-3 sm:px-6 sm:py-4">
                  <div className="absolute -top-1/2 -right-1/4 w-64 h-64 bg-black/10 rounded-none" />
                  <div className="relative flex items-center gap-3">
                    <div className="w-11 h-11 rounded-none bg-black/10 backdrop-blur-sm flex items-center justify-center">
                      <KeyRound className="w-6 h-6 text-[var(--color-text-on-primary)]" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-[var(--color-text-on-primary)]">1 · Encrypt amount</h3>
                      <p className="text-[var(--color-text-on-primary)]/80 text-xs mt-0.5">useEncrypt → multisig helper (RelayerWeb)</p>
                    </div>
                  </div>
                </div>
                <div className="border-l-4 border-l-[var(--color-primary)] p-4 sm:p-6 flex flex-col gap-5 bg-[var(--color-surface-accent)]/50">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:gap-6">
                <div className="w-full max-w-[12rem] shrink-0">
                  <label className="block text-[10px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide mb-1.5">Token</label>
                  <div className="flex items-center gap-2 rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] pl-2 pr-1 shadow-[var(--shadow-sm)]">
                    <img
                      src={TOKEN_LOGO_SRC[tokenKeyState]}
                      alt=""
                      width={28}
                      height={28}
                      className="h-7 w-7 shrink-0 rounded-none object-contain"
                    />
                    <select
                      className="min-w-0 flex-1 cursor-pointer rounded-none border-0 bg-transparent py-2 pr-2 text-sm font-semibold text-[var(--color-text-primary)] focus:outline-none focus:ring-0"
                      value={tokenKeyState}
                      onChange={(e) => setTokenKeyState(e.target.value as TokenKey)}
                      aria-label="Confidential token"
                    >
                      <option value="usdc">cUSDC</option>
                      <option value="usdt">cUSDT</option>
                    </select>
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <label className="block text-[10px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide mb-1.5">Multisig type</label>
                  <div className="flex gap-2 flex-wrap">
                    <Button
                      type="button"
                      size="sm"
                      variant={mode === 'safe' ? 'primary' : 'secondary'}
                      onClick={() => {
                        setMode('safe');
                        try {
                          const s = loadLastMultisigSafe();
                          if (s && !safeOrMultisig.trim()) {
                            setSafeOrMultisig(s);
                          }
                        } catch {
                          /* ignore */
                        }
                      }}
                    >
                      Gnosis Safe
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={mode === 'custom' ? 'primary' : 'secondary'}
                      onClick={() => {
                        setMode('custom');
                        setSafeOrMultisig('');
                        didAutoFillSafeFromOwner.current = false;
                      }}
                    >
                      Custom owners
                    </Button>
                  </div>
                  <p className="mt-2 text-[10px] leading-snug text-[var(--color-text-tertiary)]">
                    <span className="font-semibold text-[var(--color-text-secondary)]">Gnosis Safe</span> is the only path that uses the Safe SDK and Transaction Service (propose/sign/execute in-app).{' '}
                    <span className="font-semibold text-[var(--color-text-secondary)]">Custom owners</span> is{' '}
                    <span className="font-semibold">not</span> a Gnosis Safe flow: you enter a multisig contract + owner list for the helper, then submit calldata with your own signing workflow—whether that contract is behind Aragon, a custom multisig, or something else is up to you; we don&apos;t integrate those UIs.
                  </p>
                </div>
              </div>
              <Input
                label={mode === 'safe' ? 'Safe address' : 'Multisig contract address'}
                placeholder="0x..."
                value={safeOrMultisig}
                onChange={(e) => setSafeOrMultisig(e.target.value)}
              />
              {mode === 'safe' && safeAddrForLink && safeInfo && (
                <div className="rounded-none border border-emerald-100 bg-[var(--color-surface-accent)] px-3 py-2.5 text-[11px] text-[var(--color-text-secondary)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      {safeInfo.threshold}-of-{safeInfo.ownerCount} Safe
                    </span>
                    {connectedWalletIsSafeOwner ? (
                      <span className="inline-flex items-center rounded-none bg-emerald-600/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                        Connected wallet is a signer
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-none bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-900">
                        Connected wallet not listed as owner
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[10px] leading-snug">
                    Switching wallet refreshes pending signatures from the Safe Transaction Service for the newly
                    connected address.
                  </p>
                </div>
              )}
              {mode === 'custom' && (
                <div>
                  <label className="block text-[10px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide mb-1.5">Owner addresses (comma-separated)</label>
                  <textarea
                    className="w-full min-h-[88px] rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2 text-sm font-mono"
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
                  disabled={!address || isEncrypting || !multisigSupported}
                  loading={isEncrypting}
                >
                  <KeyRound className="h-4 w-4" /> Encrypt
                </Button>
              </div>
              {encrypted && (
                <div className="rounded-none bg-gradient-to-br from-emerald-50 to-teal-50/80 border border-emerald-100/80 p-4">
                  <div className="text-[10px] font-semibold text-emerald-800 uppercase tracking-wide">Encrypted handle</div>
                  <p className="text-xs font-mono text-[var(--color-text-primary)] break-all mt-1">{encrypted.handle}</p>
                </div>
              )}
                </div>
              </div>
            )}

            {activeStep === 2 && encrypted && (
              <div className="premium-panel relative overflow-hidden">
                <div className="gradient-card-header relative overflow-hidden px-4 py-3 sm:px-6 sm:py-4">
                  <div className="relative flex items-center gap-3">
                    <div className="w-11 h-11 rounded-none bg-black/10 backdrop-blur-sm flex items-center justify-center">
                      <Layers className="w-6 h-6 text-[var(--color-text-on-primary)]" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-[var(--color-text-on-primary)]">2 · Allow on helper</h3>
                      <p className="text-[var(--color-text-on-primary)]/80 text-xs mt-0.5">Submit the helper transaction and wait for on-chain confirmation.</p>
                    </div>
                  </div>
                </div>
                <div className="border-l-4 border-l-[var(--color-primary)] p-4 sm:p-6 space-y-6">
                  <div className="rounded-none border border-[var(--color-primary)] bg-emerald-50/50 ring-2 ring-[var(--color-primary)]/20 p-4 transition-all">
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                        <span className="flex h-7 w-7 items-center justify-center rounded-none bg-[var(--color-primary)]/15 text-[var(--color-primary)] text-xs">
                          2
                        </span>
                        Allow on helper
                      </span>
                      {step2Busy && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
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
                </div>
              </div>
            )}

            {activeStep === 3 && encrypted && (
              <div className="premium-panel relative overflow-hidden">
                <div className="gradient-card-header relative overflow-hidden px-4 py-3 sm:px-6 sm:py-4">
                  <div className="relative flex items-center gap-3">
                    <div className="w-11 h-11 rounded-none bg-black/10 backdrop-blur-sm flex items-center justify-center">
                      <Layers className="w-6 h-6 text-[var(--color-text-on-primary)]" />
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-[var(--color-text-on-primary)]">3 · ACL allow</h3>
                      <p className="text-[var(--color-text-on-primary)]/80 text-xs mt-0.5">Let the token contract use your encrypted amount.</p>
                    </div>
                  </div>
                </div>
                <div className="border-l-4 border-l-[var(--color-primary)] p-4 sm:p-6 space-y-6">
                  <div
                    className={cn(
                      'rounded-none border p-4 transition-all',
                      'border-[var(--color-primary)] bg-emerald-50/50 ring-2 ring-[var(--color-primary)]/20',
                      !canClickAcl && !step3Busy && 'opacity-70'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                        <span className="flex h-7 w-7 items-center justify-center rounded-none bg-[var(--color-primary)]/15 text-[var(--color-primary)] text-xs">
                          3
                        </span>
                        ACL allow (confidential token)
                      </span>
                      {step3Busy && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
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

            {/* Step 4 Safe + optional verify */}
            {activeStep === 4 && (encrypted || cosignerOnlyMode || resumeSafeStepUi) && (
              <div className="premium-panel relative overflow-hidden transition-shadow ring-2 ring-[var(--color-primary)]/25">
              <div className="gradient-card-header relative overflow-hidden px-4 py-3 sm:px-6 sm:py-4">
                <div className="absolute -bottom-1/2 -left-1/4 w-48 h-48 bg-black/10 rounded-none" />
                <div className="relative flex items-center gap-3">
                  <div className="w-11 h-11 rounded-none bg-black/10 backdrop-blur-sm flex items-center justify-center">
                    <Send className="w-6 h-6 text-[var(--color-text-on-primary)]" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-[var(--color-text-on-primary)]">4 · Safe transaction</h3>
                    <p className="text-[var(--color-text-on-primary)]/80 text-xs mt-0.5">
                      {cosignerOnlyMode && !calldata
                        ? calldataForDisplay
                          ? 'Sign or execute — calldata from Safe Transaction Service (same as first owner)'
                          : 'Sign or execute the pending transaction (Safe Transaction Service)'
                        : 'Calldata to confidential token · empty proof'}
                    </p>
                  </div>
                </div>
              </div>
              <div className="border-l-4 border-l-[var(--color-primary)]/70 p-4 sm:p-6 space-y-4 bg-[var(--color-bg-light)]">
                <p className="text-xs font-medium text-[var(--color-text-secondary)]">
                  Contract: <span className="font-mono text-[var(--color-text-primary)]">{confToken}</span>
                  {txStatus?.to ? (
                    <>
                      {' '}
                      · Safe calls{' '}
                      <span className="font-mono text-[var(--color-text-primary)]">{txStatus.to}</span>
                    </>
                  ) : null}
                </p>
                {confidentialTransferDecoded && (
                  <div className="rounded-none border border-[var(--color-primary)]/45 bg-[var(--color-warning-bg)] px-3 py-3 text-xs space-y-2 shadow-[var(--shadow-sm)]">
                    <p className="font-bold text-[var(--color-text-primary)]">Decoded confidential transfer</p>
                    <p className="text-[var(--color-text-secondary)] leading-relaxed">
                      Recipient{' '}
                      <span className="font-mono text-[var(--color-text-primary)]">
                        {confidentialTransferDecoded.recipient}
                      </span>
                    </p>
                    <p className="text-[var(--color-text-secondary)] leading-relaxed">
                      Encrypted amount handle{' '}
                      <span className="font-mono text-[var(--color-text-primary)]">
                        {confidentialTransferDecoded.encryptedAmountHandle.slice(0, 14)}…
                        {confidentialTransferDecoded.encryptedAmountHandle.slice(-12)}
                      </span>
                    </p>
                  </div>
                )}
                {calldataForDisplay || cosignerOnlyMode || resumeSafeStepUi ? (
                  <div className="space-y-4">
                    {(hashValid || calldataForDisplay) && (
                      <>
                        <SafeTransactionInspector
                          details={txDetails}
                          chainId={chainId}
                          loading={Boolean(hashValid && txDetailsFetching && !txDetails)}
                        />
                        {safeAddrForLink ? (
                          <a
                            href={safeTxBuilderUrl(chainId, safeAddrForLink)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs font-bold text-[var(--color-primary)] hover:underline"
                          >
                            Open in Safe web <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : null}
                      </>
                    )}

                    {cosignerOnlyMode && !calldataForDisplay && !txDetails && (
                      <p className="text-xs text-[var(--color-text-secondary)] rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2 leading-relaxed">
                        Enter the Safe tx hash below (or use auto-fill when available). We load calldata from the Safe Transaction Service so you can verify the amount before signing.
                      </p>
                    )}

                    {mode === 'custom' && (
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        In-app Safe SDK actions apply to <span className="font-semibold">Gnosis Safe</span> only. For custom multisig, use calldata + your wallet workflow.
                      </p>
                    )}

                    {mode === 'safe' && (aclOnChainDone || cosignerOnlyMode || resumeSafeStepUi) && (
                      <div className="rounded-none border border-[var(--color-primary)]/35 bg-[var(--color-bg-white)] p-4 sm:p-5 space-y-4 shadow-[var(--shadow-sm)]">
                        <div className="text-xs font-bold text-[var(--color-text-primary)]">Propose → Sign → Execute</div>
                        <p className="text-[10px] text-[var(--color-text-secondary)] leading-relaxed">
                          Off-chain confirmations are collected first. <span className="font-semibold text-[var(--color-text-primary)]">Execute</span> is the final on-chain transaction that runs the transfer.
                        </p>
                        {!hasSafeApiKey() && (
                          <p className="text-[11px] text-[var(--color-text-primary)] bg-[var(--color-warning-bg)] border border-[var(--color-border-light)] rounded-none px-3 py-2">
                            Set <code className="font-mono">VITE_SAFE_API_KEY</code> in <code className="font-mono">frontend/.env</code> (free from{' '}
                            <a href="https://developer.safe.global/" target="_blank" rel="noreferrer" className="font-semibold text-[var(--color-primary)] underline">
                              developer.safe.global
                            </a>
                            ), then restart <code className="font-mono">npm run dev</code>.
                          </p>
                        )}
                        {safeInfo && (
                          <div className="flex items-center gap-2 rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)]/80 px-3 py-2 text-[11px] text-[var(--color-text-secondary)]">
                            <Users className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" />
                            <span>
                              <span className="font-semibold text-[var(--color-text-primary)]">{safeInfo.ownerCount}</span> owners · threshold{' '}
                              <span className="font-semibold text-[var(--color-text-primary)]">{safeInfo.threshold}</span>
                            </span>
                          </div>
                        )}

                        {hashValid && txStatusFetching && !txStatus && (
                          <p className="text-[11px] text-[var(--color-text-secondary)] flex items-center gap-2">
                            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                            Loading transaction status…
                          </p>
                        )}
                        {hashValid && txStatus === null && !txStatusFetching && (
                          <p className="text-[11px] text-[var(--color-text-primary)] bg-[var(--color-warning-bg)] border border-[var(--color-border-light)] rounded-none px-3 py-2">
                            No transaction found for this hash on the Transaction Service. Check the network or paste a hash from app.safe.global.
                          </p>
                        )}

                        {hashValid && txStatus && !txCalldataTargetsToken && !txDetails?.isBatch && (
                          <p className="text-[11px] text-[var(--color-text-primary)] bg-[var(--color-warning-bg)] border border-[var(--color-border-light)] rounded-none px-3 py-2">
                            This Safe transaction does not target <span className="font-mono">{confToken}</span>. Switch the token in step 1 if you need to decrypt a confidential transfer amount.
                          </p>
                        )}

                        {txStatus && (
                          <div className="rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-light)] px-3 py-2.5 text-[11px] text-[var(--color-text-secondary)]">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[var(--color-text-primary)]">Confirmations</span>
                              <span className="font-mono text-[var(--color-text-primary)]">
                                {txStatus.confirmationCount} / {txStatus.confirmationsRequired}
                                {txStatus.isExecuted ? (
                                  <span className="ml-2 font-sans font-semibold text-[var(--color-primary)]">Executed</span>
                                ) : (
                                  <span className="ml-2 font-sans text-[var(--color-text-primary)] font-medium">
                                    {txStatus.remainingSignatures > 0
                                      ? `${txStatus.remainingSignatures} more needed${
                                          userAlreadySigned ? ' from other owners' : thisWalletCanSign ? ' — you can sign' : ''
                                        }`
                                      : 'Threshold met — execute'}
                                  </span>
                                )}
                              </span>
                            </div>
                            {waitingForOtherOwners && (
                              <p className="mt-2 border-t border-[var(--color-border-light)] pt-2 text-[11px] leading-snug text-[var(--color-text-primary)]">
                                <span className="font-semibold">This wallet already signed</span> (propose counts as your confirmation).{' '}
                                Connect another Safe owner here or share the hash so they can sign in this app or app.safe.global.
                              </p>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-stretch">
                          <div className={safeStepCardClass(safeStep1Done, step1ActiveUi)}>
                            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
                              {safeStep1Done ? (
                                <Check className="h-3.5 w-3.5 text-[var(--color-primary)] shrink-0" strokeWidth={2.5} />
                              ) : (
                                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-none bg-[var(--color-primary)]/15 text-[10px] text-[var(--color-primary)]">
                                  1
                                </span>
                              )}
                              Propose
                            </div>
                            <p className="text-[10px] text-[var(--color-text-tertiary)] leading-snug">
                              Create the pending tx (first signer proposes).
                            </p>
                          </div>
                          <div
                            className={cn(
                              safeStepCardClass(safeStep2Done, step2ActiveUi),
                              thisWalletCanSign && 'ring-2 ring-[var(--color-primary)]/45'
                            )}
                          >
                            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
                              {safeStep2Done ? (
                                <Check className="h-3.5 w-3.5 text-[var(--color-primary)] shrink-0" strokeWidth={2.5} />
                              ) : (
                                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-none bg-[var(--color-primary)]/15 text-[10px] text-[var(--color-primary)]">
                                  2
                                </span>
                              )}
                              Sign
                            </div>
                            <p className="text-[10px] text-[var(--color-text-tertiary)] leading-snug">
                              {waitingForOtherOwners
                                ? 'Waiting for another owner — your wallet already confirmed.'
                                : thisWalletCanSign
                                  ? 'Your turn: add your signature to this transaction.'
                                  : 'Owners add confirmations until the threshold is met.'}
                            </p>
                          </div>
                          <div className={safeStepCardClass(safeStep3Done, step3ActiveUi)}>
                            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-secondary)]">
                              {safeStep3Done ? (
                                <Check className="h-3.5 w-3.5 text-[var(--color-primary)] shrink-0" strokeWidth={2.5} />
                              ) : (
                                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-none bg-[var(--color-primary)]/15 text-[10px] text-[var(--color-primary)]">
                                  3
                                </span>
                              )}
                              Execute
                            </div>
                            <p className="text-[10px] text-[var(--color-text-tertiary)] leading-snug">
                              Anyone can submit the final on-chain execution.
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                          <Button
                            type="button"
                            size="sm"
                            className="w-full min-w-0 shrink sm:w-auto"
                            variant={proposalExistsOnService ? 'secondary' : 'primary'}
                            onClick={() => onProposeToSafe()}
                            disabled={
                              !canUseSafeSdk ||
                              !hasSafeApiKey() ||
                              pendingSafePropose ||
                              pendingSafeConfirm ||
                              pendingSafeExecute ||
                              hasActivePendingTx
                            }
                            loading={pendingSafePropose}
                          >
                            Propose to Safe
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="w-full min-w-0 shrink sm:w-auto"
                            variant={thisWalletCanSign ? 'primary' : 'secondary'}
                            onClick={() => onConfirmSafe()}
                            disabled={
                              !canSignOrExecuteSafe ||
                              !hashValid ||
                              pendingSafeConfirm ||
                              pendingSafeExecute ||
                              !txStatus ||
                              txStatus.isExecuted ||
                              userAlreadySigned ||
                              thresholdMet
                            }
                            loading={pendingSafeConfirm}
                          >
                            Sign (add confirmation)
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            className="w-full min-w-0 shrink sm:w-auto"
                            variant={thisWalletCanExecute ? 'primary' : 'secondary'}
                            onClick={() => onExecuteSafe()}
                            disabled={
                              !canSignOrExecuteSafe ||
                              !hashValid ||
                              pendingSafeExecute ||
                              !txStatus ||
                              txStatus.isExecuted ||
                              txStatus.confirmationCount < txStatus.confirmationsRequired
                            }
                            loading={pendingSafeExecute}
                          >
                            Execute
                          </Button>
                        </div>
                        <Input
                          label="Safe tx hash (auto-filled when you Propose or when we detect a pending tx)"
                          placeholder="0x…"
                          value={safeTxHashInput}
                          onChange={(e) => setSafeTxHashInput(e.target.value)}
                          className="font-mono text-xs"
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--color-text-primary)] bg-[var(--color-warning-bg)] border border-[var(--color-border-light)] rounded-none px-3 py-2">
                    Enter a valid recipient to generate calldata.
                  </p>
                )}

                {hashValid && txDetails && !handleForDecrypt && txDetails.actions.length > 0 && (
                  <p className="text-[11px] text-[var(--color-text-secondary)] border border-[var(--color-border-light)] rounded-none px-3 py-2 bg-[var(--color-bg-white)]">
                    No <span className="font-mono">confidentialTransfer</span> in this transaction — expand actions above to review each call before signing.
                  </p>
                )}

                {handleForDecrypt && (
                  <div className="rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-4 sm:p-5 mt-6 space-y-3 shadow-[var(--shadow-sm)]">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-5 w-5 text-[var(--color-primary)]" />
                      <span className="font-bold text-[var(--color-text-primary)]">Verify amount before signing</span>
                    </div>
                    <p className="text-xs text-[var(--color-text-secondary)]">
                      The encrypted amount handle is taken from your session or from this Safe tx&apos;s calldata (
                      <span className="font-mono text-[11px]">confidentialTransfer</span>). Decrypt to confirm the cleartext amount matches what you expect.
                    </p>
                    {!canDecryptAmount && (
                      <p className="text-[11px] text-[var(--color-text-primary)] bg-[var(--color-warning-bg)] border border-[var(--color-border-light)] rounded-none px-3 py-2">
                        Select the same confidential token as this Safe transaction to decrypt.
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-3">
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="shadow-md border border-[var(--color-border-light)] bg-[var(--color-bg-white)] hover:bg-[var(--color-bg-light)]"
                        onClick={async () => {
                          if (!handleForDecrypt || !canDecryptAmount) return;
                          setSdkDecrypting(true);
                          try {
                            await sdk.allow([confToken]);
                            const out = await sdk.userDecrypt([
                              { handle: handleForDecrypt, contractAddress: confToken },
                            ]);
                            const valueMap = out as Record<string, bigint | number | string | boolean>;
                            let v = valueMap[handleForDecrypt];
                            if (v === undefined) {
                              const key = handleForDecrypt.toLowerCase();
                              const k = Object.keys(valueMap).find((h) => h.toLowerCase() === key);
                              if (k !== undefined) v = valueMap[k];
                            }
                            if (v !== undefined && v !== null) {
                              const bigintVal = typeof v === 'bigint' ? v : BigInt(String(v));
                              setDecryptedAmountPreview(bigintVal);
                              toast.success('Amount decrypted');
                            } else {
                              toast.error('Could not read decrypted amount from SDK response.');
                            }
                          } catch (e) {
                            toast.error(getUserFriendlyErrorMessage(e, 'Decrypt failed'));
                          } finally {
                            setSdkDecrypting(false);
                          }
                        }}
                        disabled={!address || sdkDecrypting || !canDecryptAmount}
                        loading={sdkDecrypting}
                      >
                        Decrypt handle
                      </Button>
                      {decryptedAmountPreview !== null && (
                        <span className="text-base font-bold tabular-nums text-[var(--color-text-primary)]">
                          {formatAmount(decryptedAmountPreview, config.decimals)} {config.symbol}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
              </div>
            )}

          </div>

            </>
          )}

          {view === 'history' && (
            <div className="rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] shadow-[var(--shadow-md)] overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3 border-b border-[var(--color-border-light)] bg-[var(--color-bg-light)]/80">
                <Layers className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[var(--color-text-primary)]">Safe multisig history</p>
                  <p className="text-[10px] text-[var(--color-text-tertiary)]">
                    Same data as app.safe.global (Transaction Service){' '}
                    {safeAddrForLink && (
                      <>
                        ·{' '}
                        <span className="font-mono text-[var(--color-text-secondary)]">
                          {safeAddrForLink.slice(0, 6)}…{safeAddrForLink.slice(-4)}
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>
              <div className="max-h-[min(85vh,840px)] overflow-y-auto overflow-x-auto">
                {(chainId !== SEPOLIA_CHAIN_ID && chainId !== MAINNET_CHAIN_ID) && (
                  <p className="px-4 py-10 text-center text-sm text-[var(--color-text-secondary)]">
                    Switch to Sepolia or Ethereum mainnet to load history.
                  </p>
                )}
                {(chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID) && !hasSafeApiKey() && (
                  <p className="px-4 py-10 text-center text-sm text-[var(--color-text-secondary)]">
                    Add <code className="font-mono text-xs">VITE_SAFE_API_KEY</code> in <code className="font-mono text-xs">frontend/.env</code> to load Safe transactions.
                  </p>
                )}
                {hasSafeApiKey() &&
                  (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID) &&
                  !safeAddrForLink && (
                    <p className="px-4 py-10 text-center text-sm text-[var(--color-text-secondary)]">
                      Enter your Safe address on the <span className="font-semibold">Confidential Tx</span> page first.
                    </p>
                  )}
                {hasSafeApiKey() &&
                  safeAddrForLink &&
                  (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID) &&
                  safeHistoryPending && (
                    <div className="flex items-center justify-center gap-2 px-4 py-10 text-sm text-[var(--color-text-secondary)]">
                      <Loader2 className="h-5 w-5 animate-spin text-[var(--color-primary)]" />
                      Loading history…
                    </div>
                  )}
                {hasSafeApiKey() &&
                  safeAddrForLink &&
                  (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID) &&
                  !safeHistoryPending &&
                  (!safeMultisigHistory || safeMultisigHistory.length === 0) && (
                    <p className="px-4 py-8 text-center text-xs text-[var(--color-text-secondary)]">
                      No multisig transactions found for this Safe yet (or still indexing).
                    </p>
                  )}
                {hasSafeApiKey() &&
                  safeAddrForLink &&
                  (chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID) &&
                  !safeHistoryPending &&
                  safeMultisigHistory &&
                  safeMultisigHistory.length > 0 && (
                    <table className="w-full min-w-[520px] text-left text-[11px]">
                      <thead className="sticky top-0 z-[1] bg-[var(--color-bg-white)] border-b border-[var(--color-border-light)] text-[var(--color-text-tertiary)]">
                        <tr>
                          <th className="px-3 py-2 font-semibold">When</th>
                          <th className="px-3 py-2 font-semibold">Status</th>
                          <th className="px-3 py-2 font-semibold">Nonce</th>
                          {showSafeHistoryMethodColumn && (
                            <th className="px-3 py-2 font-semibold">Method</th>
                          )}
                          <th className="px-3 py-2 font-semibold">To</th>
                          <th className="px-3 py-2 font-semibold w-16" />
                        </tr>
                      </thead>
                      <tbody>
                        {safeMultisigHistory.map((row) => (
                          <tr
                            key={row.safeTxHash}
                            className="border-b border-[var(--color-border-light)]/70 hover:bg-[var(--color-bg-light)]"
                          >
                            <td className="px-3 py-2 whitespace-nowrap text-[var(--color-text-secondary)]">
                              {formatSafeHistoryDate(row)}
                            </td>
                            <td className="px-3 py-2">
                              {row.isExecuted ? (
                                <span className="font-semibold text-emerald-700">Executed</span>
                              ) : (
                                <span className="font-semibold text-emerald-800">
                                  Pending {row.confirmationCount}/{row.confirmationsRequired}
                                </span>
                              )}
                            </td>
                            <td className="px-3 py-2 font-mono">{row.nonce}</td>
                            {showSafeHistoryMethodColumn && (
                              <td
                                className="px-3 py-2 font-mono max-w-[160px] truncate"
                                title={row.methodLabel ?? undefined}
                              >
                                {row.methodLabel ?? '—'}
                              </td>
                            )}
                            <td className="px-3 py-2 font-mono max-w-[140px] truncate" title={row.to}>
                              {row.to.slice(0, 6)}…{row.to.slice(-4)}
                            </td>
                            <td className="px-3 py-2">
                              <a
                                href={blockExplorerSafeMultisigHistoryUrl(chainId, safeAddrForLink, row)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-0.5 font-semibold text-[var(--color-primary)] hover:underline whitespace-nowrap"
                              >
                                Open <ExternalLink className="h-3 w-3" />
                              </a>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
              </div>
            </div>
          )}

          <div className="rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)]/80 px-4 py-3 text-[11px] text-[var(--color-text-tertiary)] space-y-1.5 font-mono">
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
