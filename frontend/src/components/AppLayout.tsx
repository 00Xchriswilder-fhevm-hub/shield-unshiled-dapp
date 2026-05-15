import React from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { ConnectButton } from '@rainbow-me/rainbowkit';
import { Boxes, ClipboardList, Coins, History, Home, Shield, Sparkles } from 'lucide-react';
import { CHAIN, isMainnet } from '../lib/contracts';
import { cn } from '../lib/utils';
import { usePersistedSafePendingCount } from '../hooks/useSafePendingSignatures';
import { ThemeModeToggle } from './ThemeModeToggle';
import { PoweredBySafeZama } from './PoweredBySafeZama';

const NAV = [
  { to: '/', label: 'Overview', icon: Home },
  { to: '/assets', label: 'Assets', icon: Boxes },
  { to: '/pending-transactions', label: 'Transactions', icon: ClipboardList },
  { to: '/transactions', label: 'Confidential Tx', icon: Shield },
  { to: '/safe-history', label: 'Safe History', icon: History },
  { to: '/tokens', label: 'Shield · Unshield', icon: Coins },
] as const;

function SidebarNavLink({
  to,
  label,
  icon: Icon,
  mobile,
  badgeCount,
}: {
  to: string;
  label: string;
  icon: typeof Home;
  mobile?: boolean;
  badgeCount?: number;
}) {
  const location = useLocation();
  const active =
    to === '/' ? location.pathname === '/' : location.pathname === to || location.pathname.startsWith(`${to}/`);

  const showBadge = typeof badgeCount === 'number' && badgeCount > 0;
  const badgeLabel = badgeCount! > 99 ? '99+' : String(badgeCount);

  return (
    <Link
      to={to}
      aria-label={showBadge ? `${label}, ${badgeCount} pending signature${badgeCount === 1 ? '' : 's'}` : undefined}
      className={cn(
        'group/nav flex w-full items-center gap-3 rounded-none px-3 py-3 text-sm font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg-sidebar)]',
        mobile && 'shrink-0',
        active
          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
          : 'text-[var(--muted-foreground)] hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)]'
      )}
    >
      <Icon
        className={cn(
          'h-5 w-5 shrink-0 text-current',
          !active && 'opacity-[0.92] group-hover/nav:opacity-100'
        )}
        aria-hidden
      />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {showBadge && (
        <span className="inline-flex min-h-[1.25rem] min-w-[1.25rem] shrink-0 items-center justify-center rounded-none bg-[var(--destructive)] px-1.5 text-[10px] font-bold tabular-nums text-white">
          {badgeLabel}
        </span>
      )}
    </Link>
  );
}

export function AppLayout() {
  const { count: pendingSafeSigCount } = usePersistedSafePendingCount();

  const headerToolbar = (
    <>
      <span
        className="inline-flex shrink-0 items-center rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-light)] px-3 py-1.5 text-xs font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums"
        title={`Chain ID: ${CHAIN.id}. Restart dev server after changing VITE_MAINNET in .env`}
      >
        {isMainnet ? `Ethereum (${CHAIN.id})` : `Sepolia (${CHAIN.id})`}
      </span>
      <ThemeModeToggle />
      <ConnectButton />
    </>
  );

  return (
    <div className="flex min-h-screen flex-col bg-[var(--color-bg-light)] lg:h-[100dvh] lg:max-h-[100dvh] lg:flex-row lg:overflow-hidden">
      <aside className="hidden h-full max-h-[100dvh] w-[270px] shrink-0 flex-col overflow-y-auto border-r border-[var(--color-border-light)] bg-[var(--color-bg-sidebar)] lg:flex lg:flex-col">
        <div className="flex flex-col gap-1 border-b border-[var(--color-border-light)] px-5 py-5">
          <Link to="/" className="group">
            <div className="text-[16px] font-bold tracking-tight text-[var(--color-text-primary)]">Confidential Safe</div>
            <div className="text-[11px] font-medium text-[var(--color-text-secondary)]">Treasury privacy · ERC-7984</div>
          </Link>
          <div className="mt-3 rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)]/90 px-3 py-2.5">
            <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--color-text-primary)]">
              <Sparkles className="h-3.5 w-3.5" />
              Product focus
            </div>
            <p className="mt-1 text-[10px] leading-snug text-[var(--color-text-secondary)]">
              Keep Safe governance unchanged while amounts remain confidential.
            </p>
          </div>
        </div>
        <nav className="flex flex-col gap-0 p-3" aria-label="Main">
          {NAV.map((item) => (
            <SidebarNavLink
              key={item.to}
              to={item.to}
              label={item.label}
              icon={item.icon}
              badgeCount={item.to === '/pending-transactions' ? pendingSafeSigCount : undefined}
            />
          ))}
        </nav>
        <div className="mt-auto border-t border-[var(--color-border-light)] p-4">
          <p className="text-[10px] leading-snug text-[var(--color-text-tertiary)]">
            Uses Safe Transaction Service for multisig queue and signing — compatible with{' '}
            <span className="font-semibold text-[var(--color-text-secondary)]">app.safe.global</span>.
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-hidden">
        <header className="app-shell-header sticky top-0 z-30 shrink-0 border-b border-[var(--color-border-light)] bg-[color-mix(in_srgb,var(--color-bg-white)_92%,transparent)] backdrop-blur-md">
          <div className="flex w-full flex-col gap-3 px-4 py-3 lg:flex-row lg:items-center lg:justify-end lg:gap-4 lg:px-6">
            <div className="flex w-full items-start justify-between gap-3 lg:contents">
              <Link to="/" className="min-w-0 flex-1 pr-2 lg:hidden">
                <div className="truncate text-base font-bold text-[var(--color-text-primary)]">Confidential Safe</div>
              </Link>
              <div className="header-toolbar flex max-w-[min(100vw-8rem,22rem)] flex-wrap items-center justify-end gap-2 lg:max-w-none">
                {headerToolbar}
              </div>
            </div>
            <nav className="flex gap-1 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:hidden">
              {NAV.map((item) => (
                <SidebarNavLink
                  key={item.to}
                  to={item.to}
                  label={item.label}
                  icon={item.icon}
                  mobile
                  badgeCount={item.to === '/pending-transactions' ? pendingSafeSigCount : undefined}
                />
              ))}
            </nav>
          </div>
        </header>

        <div className="flex flex-1 flex-col px-0 lg:min-h-0 lg:overflow-y-auto lg:px-1">
          <div className="flex-1">
            <Outlet />
          </div>
          <PoweredBySafeZama dense className="mt-auto shrink-0" />
        </div>
      </div>
    </div>
  );
}
