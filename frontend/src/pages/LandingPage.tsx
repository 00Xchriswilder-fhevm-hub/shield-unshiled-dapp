import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { WalletConnectControl } from '../components/WalletConnectControl';
import { ArrowRight, Building2, CheckCircle2, Layers, Lock, Shield, Users } from 'lucide-react';
import { useAccount } from 'wagmi';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { OverviewExperience } from '../components/overview/OverviewExperience';

export function LandingPage() {
  const { isConnected } = useAccount();
  const navigate = useNavigate();

  return (
    <main className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-8 lg:py-12">
      <section className="premium-panel px-4 py-6 sm:px-8 sm:py-9">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-5">
            <p className="premium-chip inline-flex items-center gap-2 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider">
              <Shield className="h-3.5 w-3.5" aria-hidden />
              ERC-7984 · Safe Transaction Service
            </p>
            <h1 className="section-title text-3xl sm:text-4xl lg:text-[2.6rem] leading-tight">
              Institutional privacy on top of Safe multisig controls
            </h1>
            <p className="max-w-2xl text-[15px] leading-relaxed text-[var(--color-text-secondary)]">
              One workspace connects{' '}
              <Link to="/tokens" className="font-bold text-[var(--color-text-primary)] underline underline-offset-2">
                public balances → confidential tokens
              </Link>
              , surfaces{' '}
              <Link to="/assets" className="font-bold text-[var(--color-text-primary)] underline underline-offset-2">
                Safe-held ciphertext
              </Link>
              , routes signatures through{' '}
              <Link to="/pending-transactions" className="font-bold text-[var(--color-text-primary)] underline underline-offset-2">
                Transactions
              </Link>
              , and flows spends via{' '}
              <Link to="/transactions" className="font-bold text-[var(--color-text-primary)] underline underline-offset-2">
                Confidential Tx
              </Link>
              — without replacing your governance model.
            </p>

            <div className="grid gap-2 text-[13px] text-[var(--color-text-secondary)] sm:grid-cols-2">
              {[
                'Transparent signer workflow via Safe queue',
                'Confidential amounts with ERC-7984',
                'Owner verification before signing',
                'Supports treasury segregation',
              ].map((item) => (
                <div
                  key={item}
                  className="flex items-center gap-2 rounded-none bg-[var(--color-bg-light)]/90 px-3 py-2 border border-[var(--color-border-light)]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--color-primary)]" />
                  <span>{item}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-col items-center gap-3 pt-1 sm:flex-row sm:justify-start">
              {!isConnected ? (
                <WalletConnectControl size="md" />
              ) : (
                <Button type="button" className="gap-2" onClick={() => navigate('/transactions')}>
                  Open confidential Safe flow <ArrowRight className="h-4 w-4" />
                </Button>
              )}
              <Button type="button" variant="secondary" onClick={() => navigate('/tokens')}>
                Shield · Unshield · wrap &amp; unwrap
              </Button>
            </div>
          </div>

          <Card variant="bordered" padding="lg" className="premium-panel-soft">
            <p className="section-kicker">Decision flow</p>
            <h2 className="mt-1 text-lg font-bold text-[var(--color-text-primary)]">How teams use this</h2>
            <ol className="mt-4 space-y-3 text-sm text-[var(--color-text-secondary)]">
              <li className="flex gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-none bg-[var(--color-primary)] text-[11px] font-bold text-[var(--color-text-on-primary)]">
                  1
                </span>
                Move liquidity into confidential ERC-7984 from the Tokens page, then fund your Safe.
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-none bg-[var(--color-primary)] text-[11px] font-bold text-[var(--color-text-on-primary)]">
                  2
                </span>
                Initiator encrypts amount, runs helper + ACL, proposes calldata — observers never see the scalar on-chain.
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-none bg-[var(--color-primary)] text-[11px] font-bold text-[var(--color-text-on-primary)]">
                  3
                </span>
                Co-signers review in Confidential Tx or Transactions; Safe threshold executes like any other treasury vote.
              </li>
            </ol>
          </Card>
        </div>
      </section>

      <OverviewExperience />

      <section className="mt-10 grid gap-4 sm:grid-cols-3">
        <Card variant="elevated" padding="md">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-none bg-[var(--color-primary)]/12 text-[var(--color-primary)]">
            <Building2 className="h-5 w-5" aria-hidden />
          </div>
          <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Safe-native operations</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Same Safe queue, signatures, and execution path your team already uses.
          </p>
        </Card>
        <Card variant="elevated" padding="md">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-none bg-[var(--color-primary)]/12 text-[var(--color-primary)]">
            <Lock className="h-5 w-5" aria-hidden />
          </div>
          <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Privacy with auditability</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Amounts remain encrypted while signer actions remain explicit and accountable.
          </p>
        </Card>
        <Card variant="elevated" padding="md">
          <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-none bg-[var(--color-primary)]/12 text-[var(--color-primary)]">
            <Users className="h-5 w-5" aria-hidden />
          </div>
          <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Threshold policy preserved</h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Confidentiality does not bypass your owner threshold or governance model.
          </p>
        </Card>
      </section>

      <section className="mt-10 rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-4 py-6 shadow-[var(--shadow-sm)] sm:px-6 sm:py-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-none bg-[var(--color-primary)]/15 text-[var(--color-primary)]">
              <Layers className="h-6 w-6" aria-hidden />
            </div>
            <div>
              <h3 className="text-lg font-bold text-[var(--color-text-primary)]">Explore every lane</h3>
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--color-text-secondary)]">
                Use the sidebar like an operator console — hop between wrapping, balances, signing queues, history, and the confidential composer without losing wallet context.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2 lg:justify-end">
            <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/assets')}>
              Assets
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/pending-transactions')}>
              Transactions
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/safe-history')}>
              Safe history
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
