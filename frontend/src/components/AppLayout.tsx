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
        'text-sm font-semibold px-3 py-1.5 rounded-lg transition-colors',
        active
          ? 'bg-[var(--color-primary)]/15 text-[var(--color-primary)]'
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
      <header className="border-b border-[var(--color-border-light)] bg-white/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 sm:gap-4 flex-wrap">
            <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Shield / Unshield</h1>
            <nav className="flex items-center gap-1">
              <NavLink to="/">Home</NavLink>
              <NavLink to="/multisig">Multisig</NavLink>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-medium border bg-[var(--color-bg-light)] border-[var(--color-border-light)] text-[var(--color-text-secondary)]"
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
