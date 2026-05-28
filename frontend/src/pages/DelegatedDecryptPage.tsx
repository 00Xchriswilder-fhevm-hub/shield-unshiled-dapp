import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAccount, useChainId } from 'wagmi';
import { formatUnits, getAddress, isAddress, zeroAddress } from 'viem';
import { useAllow, useDecryptBalanceAs, useDelegationStatus, useIsAllowed } from '@zama-fhe/react-sdk';
import toast from 'react-hot-toast';

import { WalletConnectControl } from '../components/WalletConnectControl';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import {
  getAclProxyForChainId,
  TOKEN_CONFIGS,
  getContractsForChainId,
  MAINNET_CHAIN_ID,
  SEPOLIA_CHAIN_ID,
  type TokenKey,
} from '../lib/contracts';
import { cn } from '../lib/utils';
import {
  ACL_PERMANENT_DELEGATION_EXPIRY_UINT64,
  hasSafeApiKey,
  proposeDelegationGrantSafeTransaction,
  proposeDelegationRevokeSafeTransaction,
} from '../lib/safeMultisig';
import { saveLastMultisigSafe, useLastMultisigSafeAddress } from '../lib/lastMultisigSafe';

const TOKEN_LOGO: Record<TokenKey, string> = { usdc: '/usdc.svg', usdt: '/usdt.svg' };

function expiryLabel(expiry: bigint): string {
  if (expiry === 0n) return 'No delegation on-chain for this pair.';
  if (expiry === ACL_PERMANENT_DELEGATION_EXPIRY_UINT64) return 'Permanent';
  return `Expires ${new Date(Number(expiry) * 1000).toLocaleString()}`;
}

type ContractsRow = NonNullable<ReturnType<typeof getContractsForChainId>>;

function DelegatedDecryptFlow({ contracts }: { contracts: ContractsRow }) {
  const chainId = useChainId();
  const { address } = useAccount();
  const persistedSafe = useLastMultisigSafeAddress();
  const [tokenKey, setTokenKey] = useState<TokenKey>('usdc');
  const [treasurySafe, setTreasurySafe] = useState('');
  const [grantTo, setGrantTo] = useState('');
  const [statusLine, setStatusLine] = useState<string | null>(null);
  const [proposingGrant, setProposingGrant] = useState(false);
  const [proposingRevoke, setProposingRevoke] = useState(false);

  useEffect(() => {
    if (persistedSafe) setTreasurySafe(persistedSafe);
  }, [persistedSafe]);

  const confAddr = tokenKey === 'usdc' ? contracts.CONF_USDC : contracts.CONF_USDT;

  const decimals = TOKEN_CONFIGS[tokenKey].decimals;
  const confidentialSymbol = TOKEN_CONFIGS[tokenKey].symbol;

  const normalizedTreasury =
    treasurySafe.trim() && isAddress(treasurySafe.trim())
      ? (getAddress(treasurySafe.trim()) as `0x${string}`)
      : undefined;
  const normalizedGrantTo =
    grantTo.trim() && isAddress(grantTo.trim())
      ? (getAddress(grantTo.trim()) as `0x${string}`)
      : undefined;

  const aclOk = Boolean(getAclProxyForChainId(chainId));
  const apiOk = hasSafeApiKey();

  const { data: allowed, isLoading: isAllowCheckLoading } = useIsAllowed({
    contractAddresses: [confAddr],
  });
  const { mutateAsync: allow, isPending: isAllowing } = useAllow();
  const { mutateAsync: decryptBalanceAsMut, isPending: decryptAsPending } = useDecryptBalanceAs(confAddr);

  const { data: delegationGrantStatus, isFetching: delegationGrantLoading } = useDelegationStatus(
    {
      tokenAddress: confAddr,
      delegatorAddress: normalizedTreasury,
      delegateAddress: normalizedGrantTo,
    },
    {
      enabled: Boolean(
        normalizedTreasury &&
          normalizedGrantTo &&
          normalizedGrantTo.toLowerCase() !== normalizedTreasury.toLowerCase()
      ),
    }
  );

  useEffect(() => {
    setGrantTo('');
    setStatusLine(null);
  }, [tokenKey, confAddr]);

  const invalidDelegateVsTreasury =
    normalizedTreasury &&
    normalizedGrantTo &&
    normalizedTreasury.toLowerCase() === normalizedGrantTo.toLowerCase();

  const delegationPairReady = Boolean(
    normalizedTreasury && normalizedGrantTo && !invalidDelegateVsTreasury
  );

  const delegationActive =
    delegationPairReady && !delegationGrantLoading && delegationGrantStatus?.isDelegated === true;

  const connectedIsDelegate = Boolean(
    address && normalizedGrantTo && address.toLowerCase() === normalizedGrantTo.toLowerCase()
  );

  const walletDecryptAuthorized = allowed === true;

  const decryptAsDelegateDisabled =
    decryptAsPending ||
    isAllowCheckLoading ||
    delegationGrantLoading ||
    !delegationPairReady ||
    !delegationActive ||
    !address ||
    !connectedIsDelegate ||
    !walletDecryptAuthorized ||
    (normalizedTreasury && address.toLowerCase() === normalizedTreasury.toLowerCase());

  const authorizeDecryptDisabled =
    isAllowing ||
    isAllowCheckLoading ||
    !address ||
    !connectedIsDelegate ||
    !delegationActive ||
    walletDecryptAuthorized;

  const proposeDisabledBase =
    !address ||
    !normalizedTreasury ||
    !normalizedGrantTo ||
    invalidDelegateVsTreasury ||
    !apiOk ||
    !aclOk ||
    proposingGrant ||
    proposingRevoke;

  const onProposeGrant = async () => {
    if (proposeDisabledBase || !normalizedTreasury || !normalizedGrantTo || !address) return;
    setProposingGrant(true);
    setStatusLine(null);
    try {
      const { safeTxHash } = await proposeDelegationGrantSafeTransaction({
        chainId,
        safeAddress: normalizedTreasury,
        delegateAddress: normalizedGrantTo,
        confidentialToken: confAddr as `0x${string}`,
        senderAddress: getAddress(address) as `0x${string}`,
      });
      saveLastMultisigSafe(normalizedTreasury);
      toast.success('Delegation proposal submitted to Safe Transaction Service.');
      setStatusLine(
        `Pending multisig (${safeTxHash.slice(0, 10)}…). Co‑sign under Transactions → Confidential Tx, or Safe web. Allow ~1–2 min ACL sync after execution before decrypt as delegate.`
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Proposal failed.');
      setStatusLine(null);
    } finally {
      setProposingGrant(false);
    }
  };

  const onProposeRevoke = async () => {
    if (!address || !normalizedTreasury || !normalizedGrantTo || !apiOk || !aclOk) return;
    if (!delegationGrantStatus?.isDelegated) return;
    setProposingRevoke(true);
    setStatusLine(null);
    try {
      const { safeTxHash } = await proposeDelegationRevokeSafeTransaction({
        chainId,
        safeAddress: normalizedTreasury,
        delegateAddress: normalizedGrantTo,
        confidentialToken: confAddr as `0x${string}`,
        senderAddress: getAddress(address) as `0x${string}`,
      });
      saveLastMultisigSafe(normalizedTreasury);
      toast.success('Revoke proposal submitted to Safe Transaction Service.');
      setStatusLine(`Revoke queued (${safeTxHash.slice(0, 10)}…). Needs multisig confirmations like any treasury tx.`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Revoke proposal failed.');
      setStatusLine(null);
    } finally {
      setProposingRevoke(false);
    }
  };

  const onAuthorizeDecryptWallet = async () => {
    if (authorizeDecryptDisabled || !connectedIsDelegate) return;
    try {
      setStatusLine(null);
      await allow([confAddr]);
      toast.success(`Wallet authorized for ${confidentialSymbol} decrypt (cached for this session).`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Authorization failed.');
    }
  };

  const onDecryptAsDelegate = async () => {
    if (decryptAsDelegateDisabled) return;
    if (!normalizedTreasury || !address || !normalizedGrantTo) return;
    if (!delegationActive) {
      toast.error('Delegation is not active for this token and treasury → delegate pair.');
      return;
    }
    if (!connectedIsDelegate) {
      toast.error('Connect the delegate wallet to decrypt the treasury balance.');
      return;
    }
    if (!walletDecryptAuthorized) {
      toast.error('Authorize wallet first, then decrypt.');
      return;
    }
    try {
      setStatusLine('Decrypting…');
      const bal = await decryptBalanceAsMut({ delegatorAddress: normalizedTreasury });
      const msg = `Delegated balance: ${formatUnits(bal, decimals)} ${confidentialSymbol}`;
      toast.success(msg);
      setStatusLine(msg);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Decrypt failed.');
      setStatusLine(null);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8 lg:py-10">
      <div className="premium-banner px-4 py-4 sm:px-5">
        <p className="section-kicker">Delegated decryption</p>
        <p className="mt-2 max-w-2xl text-sm text-[var(--color-text-secondary)]">
          If the treasury is a Safe, delegation must be signed by whoever can act for that Safe on-chain (possibly via a
          multisig flow).
        </p>
        <p className="mt-2 text-xs text-[var(--color-text-tertiary)]">
          Grants and revokes are proposed through the Safe Transaction Service. Pending items show for co‑signers in{' '}
          <Link className="font-semibold text-[var(--color-primary)] underline underline-offset-2" to="/pending-transactions">
            Transactions
          </Link>{' '}
          and can be inspected in{' '}
          <Link className="font-semibold text-[var(--color-primary)] underline underline-offset-2" to="/transactions">
            Confidential Tx
          </Link>
          .
        </p>
      </div>

      <Card className="mt-6 space-y-5 p-5 sm:p-6">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
            Token
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {(['usdc', 'usdt'] as TokenKey[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setTokenKey(key)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-none border px-4 py-2 text-xs font-bold transition-colors',
                  tokenKey === key
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'border-[var(--color-border-light)] bg-[var(--color-bg-white)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-light)]'
                )}
              >
                <img src={TOKEN_LOGO[key]} alt="" className="h-6 w-6 object-contain shrink-0" />
                {TOKEN_CONFIGS[key].underlyingSymbol}
              </button>
            ))}
          </div>
        </div>

        {!apiOk ? (
          <p className="text-xs text-[var(--color-warning-foreground,#92400e)] bg-[var(--color-warning-bg,#fffbeb)] border border-[var(--color-warning-border,#fde68a)] px-3 py-2 rounded-none">
            Add{' '}
            <code className="text-[10px] font-mono bg-black/5 px-1 py-px">VITE_SAFE_API_KEY</code> so this app can
            propose multisig transactions.
          </p>
        ) : null}
        {!aclOk ? (
          <p className="text-xs text-[var(--color-error)] border border-[var(--color-error)]/30 px-3 py-2 rounded-none">
            ACL proxy not configured on this chain—cannot propose delegation transactions.
          </p>
        ) : null}

        <div className="space-y-3 border-t border-[var(--color-border-light)] pt-5">
          <h2 className="text-sm font-bold text-[var(--color-text-primary)]">Propose delegation (Safe)</h2>
          <Input
            label="Treasury Safe address"
            placeholder="0x…"
            hint="Delegator identity on-chain. Same address decrypt-as delegate uses."
            value={treasurySafe}
            onChange={(e) => setTreasurySafe(e.target.value)}
            autoComplete="off"
          />
          <Input
            label="Delegate address"
            hint="Wallet that may decrypt the Safe’s confidential balance once the proposal executes."
            placeholder="0x…"
            value={grantTo}
            onChange={(e) => setGrantTo(e.target.value)}
            autoComplete="off"
          />
          <p className="text-xs text-[var(--color-text-secondary)]">
            {!normalizedTreasury
              ? 'Enter the treasury Safe.'
              : !normalizedGrantTo
                ? 'Enter the delegate address.'
                : invalidDelegateVsTreasury
                  ? 'Delegate must differ from the treasury Safe.'
                  : delegationGrantLoading
                    ? 'Checking delegation status…'
                    : delegationGrantStatus?.isDelegated
                      ? `Active — ${expiryLabel(delegationGrantStatus.expiryTimestamp)}`
                      : 'Not delegated for this treasury → delegate pair yet.'}
          </p>
          <p className="text-xs text-[var(--color-text-tertiary)]">Delegated decryption lasts 2 months by default. You can revoke anytime.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              loading={proposingGrant}
              disabled={proposeDisabledBase}
              onClick={() => void onProposeGrant()}
              size="sm"
            >
              Propose delegation grant
            </Button>
            <Button
              variant="secondary"
              loading={proposingRevoke}
              disabled={
                proposingRevoke ||
                proposingGrant ||
                !address ||
                !normalizedTreasury ||
                !normalizedGrantTo ||
                invalidDelegateVsTreasury ||
                !apiOk ||
                !aclOk ||
                !delegationGrantStatus?.isDelegated
              }
              onClick={() => void onProposeRevoke()}
              size="sm"
            >
              Propose revocation
            </Button>
          </div>
        </div>

        <div className="space-y-3 border-t border-[var(--color-border-light)] pt-5">
          <h2 className="text-sm font-bold text-[var(--color-text-primary)]">Decrypt as delegate</h2>
          {delegationPairReady && !delegationGrantLoading && !delegationActive ? (
            <p className="text-xs text-[var(--color-text-tertiary)]">
              Decrypt is available only after delegation is active on-chain for this confidential token (grant proposal
              executed).
            </p>
          ) : null}
          {delegationActive && normalizedGrantTo && address && !connectedIsDelegate ? (
            <p className="text-xs text-[var(--color-text-tertiary)]">
              Connect wallet{' '}
              <span className="font-mono text-[var(--color-text-secondary)]">
                {normalizedGrantTo.slice(0, 6)}…{normalizedGrantTo.slice(-4)}
              </span>{' '}
              (delegate), not another signer.
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              loading={isAllowing}
              disabled={authorizeDecryptDisabled}
              size="sm"
              onClick={() => void onAuthorizeDecryptWallet()}
            >
              Authorize wallet
            </Button>
            <Button
              loading={decryptAsPending}
              disabled={decryptAsDelegateDisabled}
              size="sm"
              onClick={() => void onDecryptAsDelegate()}
            >
              Decrypt as delegate
            </Button>
          </div>
        </div>

        {statusLine ? <p className="text-sm text-[var(--color-text-secondary)]">{statusLine}</p> : null}
      </Card>
    </main>
  );
}

export function DelegatedDecryptPage() {
  const { isConnected } = useAccount();
  const chainId = useChainId();

  const contracts = getContractsForChainId(chainId);
  const chainOk = !!contracts && (chainId === MAINNET_CHAIN_ID || chainId === SEPOLIA_CHAIN_ID);

  const confAddrsConfigured =
    chainOk &&
    contracts &&
    contracts.CONF_USDC !== zeroAddress &&
    contracts.CONF_USDT !== zeroAddress;

  if (!isConnected) {
    return (
      <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8 lg:py-10">
        <Card variant="elevated" padding="lg" className="mx-auto max-w-xl text-center">
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Delegated decryption</h1>
          <p className="mt-3 max-w-md mx-auto text-sm text-[var(--color-text-secondary)]">
            If the treasury is a Safe, delegation must be signed by whoever can act for that Safe on-chain (possibly via a
            multisig flow).
          </p>
          <div className="mt-6 flex justify-center">
            <WalletConnectControl size="md" />
          </div>
        </Card>
      </main>
    );
  }

  if (!chainOk || !contracts) {
    return (
      <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8">
        <Card className="p-6">
          <p className="text-sm text-[var(--color-text-secondary)]">
            Switch your wallet to <strong>Sepolia</strong> or <strong>Ethereum mainnet</strong> to use delegation.
          </p>
        </Card>
      </main>
    );
  }

  if (!confAddrsConfigured) {
    return (
      <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8">
        <Card className="p-6">
          <p className="text-sm text-[var(--color-text-secondary)]">
            Confidential token addresses are not configured for this network. Set{' '}
            <code className="text-xs font-mono bg-[var(--color-bg-light)] px-1">VITE_*_CONF_*</code> in{' '}
            <code className="text-xs font-mono">.env</code>.
          </p>
        </Card>
      </main>
    );
  }

  return <DelegatedDecryptFlow contracts={contracts} />;
}
