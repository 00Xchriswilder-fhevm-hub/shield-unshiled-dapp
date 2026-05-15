import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { WalletConnectControl } from '../components/WalletConnectControl';
import { useAccount, useChainId } from 'wagmi';
import toast from 'react-hot-toast';
import { Boxes, ArrowRight, Copy, RefreshCw } from 'lucide-react';
import { getAddress, isAddress } from 'viem';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import {
  SEPOLIA_CHAIN_ID,
  MAINNET_CHAIN_ID,
  TOKEN_CONFIGS,
  getConfTokenAddress,
  getAclProxyForChainId,
  type TokenKey,
} from '../lib/contracts';
import { loadLastMultisigSafe, saveLastMultisigSafe, useLastMultisigSafeAddress } from '../lib/lastMultisigSafe';
import { USER_DECRYPT_DELEGATION_DAYS } from '../lib/fhevmUserDecrypt';
import { useConfidentialBalanceFor } from '../hooks/useConfidentialBalanceFor';
import { useAclAllowsBalanceDecrypt } from '../hooks/useAclAllowsBalanceDecrypt';
import { hasSafeApiKey, proposeBalanceAclAllowTransaction } from '../lib/safeMultisig';
import { formatAmount, getUserFriendlyErrorMessage } from '../lib/utils';

function SafeAssetCard({
  tokenKey,
  safeAddress,
}: {
  tokenKey: TokenKey;
  safeAddress: `0x${string}`;
}) {
  const queryClient = useQueryClient();
  const { address } = useAccount();
  const chainId = useChainId();
  const aclOnChain = getAclProxyForChainId(chainId);
  const config = TOKEN_CONFIGS[tokenKey];
  const confToken = getConfTokenAddress(tokenKey);
  const b = useConfidentialBalanceFor(safeAddress, confToken);
  const signer = address && /^0x[0-9a-fA-F]{40}$/i.test(address) ? (address as `0x${string}`) : undefined;
  const { data: aclAllowed, isPending, isFetching, refetch: refetchAcl } = useAclAllowsBalanceDecrypt(b.handle, signer);
  const aclChecking = !!b.handle && !!aclOnChain && !!signer && (isPending || isFetching);
  const balanceDecryptLocked = aclChecking || aclAllowed !== true;
  const [proposingAcl, setProposingAcl] = useState(false);

  const onProposeBalanceAcl = async () => {
    if (!signer || !b.handle || !aclOnChain) return;
    if (!hasSafeApiKey()) {
      toast.error('Set VITE_SAFE_API_KEY in .env (see Safe developer portal), then restart the dev server.');
      return;
    }
    setProposingAcl(true);
    const t = toast.loading('Proposing Safe tx: ACL.allow for each owner…');
    try {
      await proposeBalanceAclAllowTransaction({
        chainId,
        safeAddress,
        balanceHandle: b.handle as `0x${string}`,
        senderAddress: signer,
      });
      toast.success('Proposed on Safe Transaction Service — collect signatures and execute.', { id: t });
      await queryClient.invalidateQueries({ queryKey: ['aclAllowsBalanceDecrypt'] });
      void refetchAcl();
    } catch (e) {
      toast.error(getUserFriendlyErrorMessage(e, 'Proposal failed'), { id: t });
    } finally {
      setProposingAcl(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${config.symbol} handle copied`);
    } catch {
      toast.error('Copy failed');
    }
  };

  return (
    <Card variant="elevated" padding="md" className="premium-panel-soft">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img src={tokenKey === 'usdc' ? '/usdc.svg' : '/usdt.svg'} alt="" className="w-12 h-12 object-contain shrink-0" />
          <div className="min-w-0">
            <div className="text-sm font-bold text-[var(--color-text-primary)]">{config.symbol}</div>
            <div className="text-[11px] text-[var(--color-text-tertiary)] font-mono">
              Wrapper · {confToken.slice(0, 6)}…{confToken.slice(-4)}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {b.isLoadingHandle ? (
            <Badge variant="warning">Reading…</Badge>
          ) : b.hasBalance ? (
            !aclOnChain ? (
              <Badge variant="default">ACL unavailable</Badge>
            ) : aclChecking ? (
              <Badge variant="warning">ACL…</Badge>
            ) : aclAllowed ? (
              <Badge variant="success">ACL allowed</Badge>
            ) : (
              <Badge variant="error">ACL not allowed</Badge>
            )
          ) : (
            <Badge variant="default">No balance handle</Badge>
          )}
        </div>
      </div>

      {!b.handle ? (
        <p className="mt-4 text-xs text-[var(--color-text-secondary)]">
          No confidential balance on this Safe — wrap underlying on{' '}
          <Link className="font-semibold text-[var(--color-primary)] underline underline-offset-2" to="/tokens">
            Shield · Unshield
          </Link>{' '}
          and transfer {config.symbol} to the Safe.
        </p>
      ) : (
        <>
          <div className="mt-4 rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2">
            <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--color-text-tertiary)]">
              Encrypted handle (on-chain ciphertext id)
            </div>
            <p className="mt-1 break-all font-mono text-[11px] text-[var(--color-text-primary)]">{b.handle}</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={() => void b.refetch()} disabled={b.isLoadingHandle}>
              <RefreshCw className={`h-3.5 w-3.5 ${b.isLoadingHandle ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button type="button" variant="secondary" size="sm" className="gap-1.5" onClick={() => void copy(b.handle!)}>
              <Copy className="h-3.5 w-3.5" />
              Copy handle
            </Button>
            <Button type="button" variant="secondary" size="sm" disabled={aclChecking || !aclOnChain} className="gap-1.5" onClick={() => void refetchAcl()}>
              Recheck ACL
            </Button>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div>
              <div className="text-[10px] font-bold uppercase text-[var(--color-text-tertiary)]">Cleartext (self-decrypt)</div>
              <div className="text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                {!b.walletConnected ? (
                  <span className="text-sm text-[var(--color-text-secondary)]">Connect wallet</span>
                ) : b.decryptedBalance !== null ? (
                  `${formatAmount(b.decryptedBalance, config.decimals)} ${config.symbol}`
                ) : b.hasBalance ? (
                  <span className="text-[var(--color-text-secondary)]">Encrypted</span>
                ) : (
                  '—'
                )}
              </div>
            </div>
            {b.walletConnected && b.handle && !!aclOnChain && (
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={proposingAcl}
                disabled={
                  proposingAcl ||
                  aclAllowed === true ||
                  !signer ||
                  !hasSafeApiKey() ||
                  aclChecking
                }
                onClick={() => void onProposeBalanceAcl()}
              >
                Propose ACL for balance
              </Button>
            )}
            {b.walletConnected && b.handle && (
              <Button
                type="button"
                size="sm"
                onClick={() => void b.decrypt()}
                loading={b.isDecrypting}
                disabled={
                  !b.fheReady ||
                  !b.hasBalance ||
                  b.isDecrypting ||
                  !aclOnChain ||
                  balanceDecryptLocked
                }
                title={
                  balanceDecryptLocked && b.hasBalance
                    ? 'Approve and execute the balance-access proposal first, then try again.'
                    : undefined
                }
              >
                Decrypt balance
              </Button>
            )}
          </div>
          {!hasSafeApiKey() && b.handle && !!aclOnChain && (
            <p className="mt-3 text-xs text-amber-900/90 dark:text-amber-200/90">
              Add <span className="font-mono">VITE_SAFE_API_KEY</span> to propose balance ACL via the Safe Transaction Service (
              <a
                className="font-bold underline underline-offset-2"
                href="https://developer.safe.global/"
                target="_blank"
                rel="noreferrer"
              >
                developer.safe.global
              </a>
              ).
            </p>
          )}
          {aclAllowed !== true && b.handle && !!aclOnChain && (
            <p className="mt-3 text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <span className="font-semibold">Balance access</span> is separate from sending tokens (
              <Link to="/transactions" className="font-bold text-[var(--color-primary)] underline underline-offset-2">
                Confidential Tx
              </Link>
              ). Use <span className="font-semibold">Propose ACL for balance</span> to create a multisig transaction that lets each Safe owner decrypt this
              balance only after enough co-signers approve and the Safe executes it—so decryption follows the same approval bar as other Safe actions.
            </p>
          )}
        </>
      )}
    </Card>
  );
}

export function AssetsPage() {
  const { isConnected } = useAccount();
  const chainId = useChainId();
  const persisted = useLastMultisigSafeAddress();
  const [safeInput, setSafeInput] = useState(() => loadLastMultisigSafe() ?? '');

  useEffect(() => {
    if (persisted) setSafeInput(persisted);
  }, [persisted]);

  const validatedSafe = useMemo((): `0x${string}` | null => {
    const t = safeInput.trim();
    if (!t || !isAddress(t)) return null;
    try {
      return getAddress(t) as `0x${string}`;
    } catch {
      return null;
    }
  }, [safeInput]);

  useEffect(() => {
    if (validatedSafe) saveLastMultisigSafe(validatedSafe);
  }, [validatedSafe]);

  const chainOk = chainId === SEPOLIA_CHAIN_ID || chainId === MAINNET_CHAIN_ID;

  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8 lg:py-10">
      {!isConnected ? (
        <Card variant="elevated" padding="lg" className="max-w-xl mx-auto text-center">
          <div className="inline-flex rounded-none bg-[var(--color-primary)]/12 p-3 text-[var(--color-primary)] mb-4">
            <Boxes className="h-8 w-8" strokeWidth={2} />
          </div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Safe confidential assets</h1>
          <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
            Connect as a Safe owner to see ciphertext handles held by your Safe and self-decrypt with EIP-712.
          </p>
          <div className="mt-6 flex justify-center">
            <WalletConnectControl size="md" />
          </div>
        </Card>
      ) : (
        <div className="space-y-8">
          <div className="premium-banner px-4 py-4 sm:px-5">
            <p className="section-kicker">Assets workspace</p>
            <h1 className="mt-1 text-lg font-bold text-[var(--color-text-primary)]">Confidential holdings on your Safe</h1>
            <p className="mt-1 text-sm text-[var(--color-text-secondary)] max-w-3xl leading-relaxed">
              Each ERC-7984 asset on the Safe exposes an <span className="font-semibold">encrypted balance handle</span>. Like Safe Wallet, start with{' '}
              <span className="font-semibold">Propose ACL for balance</span>: that queues a multisig vote so every owner is cleared to decrypt this
              balance only after signatures meet the Safe threshold and the transaction runs. Then <span className="font-semibold">Decrypt balance</span>{' '}
              works from your wallet (time-bound EIP-712 step, currently a {USER_DECRYPT_DELEGATION_DAYS}-day window). Spending through the helper lives
              on{' '}
              <Link to="/transactions" className="font-bold text-[var(--color-primary)] underline underline-offset-2">
                Confidential Tx
              </Link>
              —a different workflow.
            </p>
          </div>

          {!chainOk && (
            <div className="rounded-none border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-950">
              Switch network to Ethereum or Sepolia to load balances from this deployment.
            </div>
          )}

          <Card variant="bordered" padding="md">
            <div className="text-sm font-bold text-[var(--color-text-primary)]">Safe multisig address</div>
            <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
              Paste or edit below — a valid address is picked up automatically for Assets, Confidential Tx, and Transactions.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Input
                className="sm:flex-1 font-mono text-sm"
                placeholder="0x…"
                value={safeInput}
                onChange={(e) => setSafeInput(e.target.value)}
              />
              <Link to="/transactions" className="inline-flex items-center gap-1 text-xs font-bold text-[var(--color-primary)] sm:ml-2">
                <ArrowRight className="h-3 w-3 rotate-180" />
                Confidential Tx
              </Link>
            </div>
            {validatedSafe && (
              <p className="mt-3 text-[11px] font-mono text-[var(--color-text-tertiary)]">
                Active: <span className="text-[var(--color-text-secondary)]">{validatedSafe}</span>
              </p>
            )}
          </Card>

          {validatedSafe && chainOk ? (
            <div className="grid gap-6 md:grid-cols-2">
              <SafeAssetCard tokenKey="usdc" safeAddress={validatedSafe} />
              <SafeAssetCard tokenKey="usdt" safeAddress={validatedSafe} />
            </div>
          ) : (
            isConnected &&
            chainOk && (
              <p className="text-center text-sm text-[var(--color-text-secondary)]">
                Enter a complete Safe address above to list confidential asset handles.
              </p>
            )
          )}
        </div>
      )}
    </main>
  );
}
