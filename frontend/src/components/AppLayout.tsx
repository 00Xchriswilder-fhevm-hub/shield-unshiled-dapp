import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { CHAIN, isMainnet } from '../lib/contracts';
import { cn } from '../lib/utils';

function NavLink({ to, children }: { to: string; children: React.ReactNode }) {
  const location = useLocation();
  const active = location.pathname === to;
  return (
    <Link
      to={to}
      className={cn(
        'text-sm font-semibold px-3.5 py-2 rounded-full transition-colors',
        active
          ? 'bg-[var(--color-primary)] text-[var(--color-text-on-primary)] shadow-sm'
          : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-light)] hover:text-[var(--color-text-primary)]'
      )}
    >
      {children}
    </Link>
  );
}

export function AppLayout() {
  return (
    <div className="min-h-screen bg-[var(--color-bg-light)]">
      <header className="sticky top-0 z-20 border-b border-[var(--color-border-light)] bg-[var(--color-bg-white)]/95 shadow-sm backdrop-blur-md border-t-[3px] border-t-emerald-900">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 sm:gap-5">
            <Link to="/" className="shrink-0">
              <h1 className="text-lg font-bold tracking-tight text-[var(--color-text-primary)] sm:text-xl">
                Shield / Unshield
              </h1>
            </Link>
            <nav className="flex items-center gap-1.5" aria-label="Main">
              <NavLink to="/">Home</NavLink>
              <NavLink to="/multisig">Multisig</NavLink>
            </nav>
          </div>

          <div className="flex w-full shrink-0 flex-wrap items-center justify-end gap-2 sm:w-auto sm:border-l sm:border-[var(--color-border-light)] sm:pl-5">
            <span
              className="inline-flex items-center rounded-full border border-[var(--color-border-light)] bg-[var(--color-bg-light)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)]"
              title={`Chain ID: ${CHAIN.id}. Restart dev server after changing VITE_MAINNET in .env`}
            >
              {isMainnet ? `Ethereum Mainnet (${CHAIN.id})` : `Sepolia (${CHAIN.id})`}
            </span>
            <ConnectButton />
          </div>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
