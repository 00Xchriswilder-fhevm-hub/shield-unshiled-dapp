import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAccount } from 'wagmi';
import { ArrowRight, ClipboardList, ExternalLink } from 'lucide-react';
import { getAddress, isAddress } from 'viem';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { CHAIN } from '../lib/contracts';
import { saveLastMultisigSafe, useLastMultisigSafeAddress } from '../lib/lastMultisigSafe';
import { hasSafeApiKey, safeAppTransactionUrl } from '../lib/safeMultisig';
import { useSafePendingSignaturesQuery } from '../hooks/useSafePendingSignatures';

function truncateMiddle(s: string, left = 10, right = 8): string {
  if (s.length <= left + right + 3) return s;
  return `${s.slice(0, left)}…${s.slice(-right)}`;
}

function confidentialTxReviewUrl(safe: `0x${string}`, safeTxHash: string): string {
  const q = new URLSearchParams({
    safe,
    safeTxHash,
    cosigner: '1',
  });
  return `/transactions?${q.toString()}`;
}

export function SafeQueuePage() {
  const navigate = useNavigate();
  const { address, isConnected } = useAccount();
  const persistedSafe = useLastMultisigSafeAddress();
  const [safeInput, setSafeInput] = React.useState('');

  React.useEffect(() => {
    if (persistedSafe) setSafeInput(persistedSafe);
  }, [persistedSafe]);

  const trimmed = safeInput.trim();
  const parsedSafe: `0x${string}` | null =
    trimmed && isAddress(trimmed)
      ? (getAddress(trimmed as `0x${string}`) as `0x${string}`)
      : null;

  const pendingQuery = useSafePendingSignaturesQuery(parsedSafe);

  React.useEffect(() => {
    if (parsedSafe) saveLastMultisigSafe(parsedSafe);
  }, [parsedSafe]);

  const apiConfigured = hasSafeApiKey();
  const list = pendingQuery.data ?? [];

  return (
    <main className="mx-auto max-w-4xl px-3 py-6 sm:px-6 sm:py-8 lg:py-10">
      <div className="premium-panel px-4 py-6 sm:px-8 sm:py-9">
        <p className="premium-chip inline-flex items-center gap-2 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider">
          <ClipboardList className="h-3.5 w-3.5" aria-hidden />
          Transactions
        </p>
        <h1 className="section-title mt-3 text-2xl sm:text-3xl">Awaiting your signature</h1>
        <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-[var(--color-text-secondary)]">
          Pending multisig proposals from the Safe Transaction Service.{' '}
          <span className="font-semibold text-[var(--color-text-primary)]">Review each transaction</span> in{' '}
          <Link to="/transactions" className="font-bold text-[var(--color-text-primary)] underline underline-offset-2">
            Confidential Tx
          </Link>{' '}
          before signing — there you&apos;ll see calldata, decoding when possible, and decrypt hooks. Instant signing stays
          available in{' '}
          <span className="font-semibold text-[var(--color-text-primary)]">app.safe.global</span>{' '}
          if you prefer their UI.
        </p>
        <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-[var(--color-text-tertiary)]">
          To <span className="font-semibold text-[var(--color-text-secondary)]">reject</span> a nonce, use Safe web&apos;s rejection flow (competing cancellation tx). This app does not submit rejections.
        </p>

        <div className="mt-8 grid gap-6">
          <Card variant="bordered" padding="lg" className="premium-panel-soft space-y-4">
            <Input
              label="Safe address"
              hint="When this field matches a valid Safe, we sync it automatically across Assets, Confidential Tx, and this queue."
              placeholder="0x…"
              value={safeInput}
              onChange={(e) => setSafeInput(e.target.value)}
              spellCheck={false}
              autoComplete="off"
            />
          </Card>

          {!apiConfigured && (
            <div className="rounded-none border border-[var(--color-warning)] bg-[var(--color-warning-bg)] px-4 py-3 text-sm text-[var(--color-text-primary)]">
              Add <code className="font-mono text-xs">VITE_SAFE_API_KEY</code> to{' '}
              <code className="font-mono text-xs">frontend/.env</code> (free key from{' '}
              <a
                href="https://developer.safe.global/"
                target="_blank"
                rel="noreferrer"
                className="font-bold underline underline-offset-2"
              >
                developer.safe.global
              </a>
              ) and restart the dev server.
            </div>
          )}

          {!isConnected && (
            <p className="text-sm text-[var(--color-text-secondary)]">Connect a wallet that is an owner of this Safe.</p>
          )}

          {isConnected && apiConfigured && parsedSafe && pendingQuery.isLoading && (
            <p className="text-sm text-[var(--color-text-secondary)]">Loading queue…</p>
          )}

          {isConnected && apiConfigured && parsedSafe && pendingQuery.isError && (
            <p className="text-sm text-[var(--color-error)]">
              {(pendingQuery.error as Error)?.message ?? 'Could not load pending transactions.'}
            </p>
          )}

          {isConnected && apiConfigured && parsedSafe && pendingQuery.isSuccess && list.length === 0 && (
            <Card variant="bordered" padding="lg" className="text-sm text-[var(--color-text-secondary)]">
              No pending transactions need your signature for this Safe on{' '}
              <span className="font-semibold text-[var(--color-text-primary)]">chain {CHAIN.id}</span>.
            </Card>
          )}

          {list.length > 0 && (
            <ul className="space-y-3">
              {list.map((tx) => (
                <li key={tx.safeTxHash}>
                  <Card variant="bordered" padding="lg" className="premium-panel-soft">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--color-text-tertiary)]">
                          Safe tx hash
                        </div>
                        <div className="font-mono text-xs text-[var(--color-text-primary)] break-all">{tx.safeTxHash}</div>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 pt-2 text-[12px] text-[var(--color-text-secondary)]">
                          {typeof tx.nonce === 'number' && (
                            <span>
                              Nonce{' '}
                              <span className="font-semibold text-[var(--color-text-primary)]">{tx.nonce}</span>
                            </span>
                          )}
                          <span>
                            Confirmations{' '}
                            <span className="font-semibold text-[var(--color-text-primary)]">
                              {tx.confirmationCount}/{tx.confirmationsRequired}
                            </span>
                          </span>
                          <span className="font-mono text-[11px]" title={tx.to}>
                            To {truncateMiddle(tx.to, 8, 6)}
                          </span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                        <Button
                          type="button"
                          size="sm"
                          className="gap-1.5"
                          disabled={!address || !parsedSafe}
                          onClick={() => parsedSafe && navigate(confidentialTxReviewUrl(parsedSafe, tx.safeTxHash))}
                        >
                          Review &amp; sign <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="gap-1.5"
                          onClick={() =>
                            window.open(
                              safeAppTransactionUrl(CHAIN.id, parsedSafe!, tx.safeTxHash),
                              '_blank',
                              'noopener,noreferrer'
                            )
                          }
                        >
                          Open in Safe web <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                        </Button>
                      </div>
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}
