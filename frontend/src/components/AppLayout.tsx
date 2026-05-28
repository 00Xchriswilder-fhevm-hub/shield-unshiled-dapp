import React, { useEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
import { WalletConnectControl } from './WalletConnectControl';
import { Boxes, ClipboardList, FileSignature, History, Home, Menu, Shield, Sparkles, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { usePersistedSafePendingCount } from '../hooks/useSafePendingSignatures';
import { ThemeModeToggle } from './ThemeModeToggle';
import { PoweredBySafeZama } from './PoweredBySafeZama';

type NavItem =
  | { to: string; label: string; icon: LucideIcon }
  | { to: string; label: string; iconImgSrc: string };

const NAV: NavItem[] = [
  { to: '/', label: 'Overview', icon: Home },
  { to: '/assets', label: 'Assets', icon: Boxes },
  { to: '/pending-transactions', label: 'Transactions', icon: ClipboardList },
  { to: '/transactions', label: 'Confidential Tx', icon: FileSignature },
  { to: '/safe-history', label: 'Safe History', icon: History },
  { to: '/tokens', label: 'Shield · Unshield', icon: Shield },
  {
    to: '/delegated-decrypt',
    label: 'Delegate decryption',
    iconImgSrc: '/approval-delegation-off-outline.svg',
  },
];

function SidebarNavLink({
  item,
  badgeCount,
  onNavigate,
}: {
  item: NavItem;
  badgeCount?: number;
  /** Close mobile drawer after navigation */
  onNavigate?: () => void;
}) {
  const { to, label } = item;
  const location = useLocation();
  const active =
    to === '/' ? location.pathname === '/' : location.pathname === to || location.pathname.startsWith(`${to}/`);

  const showBadge = typeof badgeCount === 'number' && badgeCount > 0;
  const badgeLabel = badgeCount! > 99 ? '99+' : String(badgeCount);

  return (
    <Link
      to={to}
      onClick={() => onNavigate?.()}
      aria-label={showBadge ? `${label}, ${badgeCount} pending signature${badgeCount === 1 ? '' : 's'}` : undefined}
      className={cn(
        'group/nav flex w-full items-center gap-3 rounded-none px-3 py-3 text-sm font-bold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg-sidebar)]',
        active
          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
          : 'text-[var(--muted-foreground)] hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)]'
      )}
    >
      {'iconImgSrc' in item ? (
        <img
          src={item.iconImgSrc}
          alt=""
          width={20}
          height={20}
          className={cn(
            'h-5 w-5 shrink-0 object-contain',
            !active && 'opacity-[0.92] group-hover/nav:opacity-100'
          )}
          aria-hidden
        />
      ) : (
        <item.icon
          className={cn(
            'h-5 w-5 shrink-0 text-current',
            !active && 'opacity-[0.92] group-hover/nav:opacity-100'
          )}
          aria-hidden
        />
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {showBadge && (
        <span className="inline-flex min-h-[1.25rem] min-w-[1.25rem] shrink-0 items-center justify-center rounded-none bg-[var(--destructive)] px-1.5 text-[10px] font-bold tabular-nums text-white">
          {badgeLabel}
        </span>
      )}
    </Link>
  );
}

function SidebarInterior({
  onNavigate,
  showClose,
  onClose,
  pendingSafeSigCount,
}: {
  onNavigate?: () => void;
  showClose?: boolean;
  onClose?: () => void;
  pendingSafeSigCount: number;
}) {
  return (
    <>
      <div className="flex flex-col gap-1 border-b border-[var(--color-border-light)] px-5 py-5">
        <div className={cn('flex items-start gap-3', showClose ? 'justify-between' : '')}>
          <Link to="/" className="group min-w-0" onClick={() => onNavigate?.()}>
            <div className="text-[16px] font-bold tracking-tight text-[var(--color-text-primary)]">Confidential Safe</div>
            <div className="text-[11px] font-medium text-[var(--color-text-secondary)]">Treasury privacy · ERC-7984</div>
          </Link>
          {showClose && (
            <button
              type="button"
              onClick={() => onClose?.()}
              className="shrink-0 rounded-none border border-transparent p-2 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-light)] hover:text-[var(--color-text-primary)] outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" aria-hidden />
            </button>
          )}
        </div>
        <div className="mt-3 rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)]/90 px-3 py-2.5">
          <div className="flex items-center gap-2 text-[11px] font-bold text-[var(--color-text-primary)]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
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
            item={item}
            badgeCount={item.to === '/pending-transactions' ? pendingSafeSigCount : undefined}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
      <div className="mt-auto border-t border-[var(--color-border-light)] p-4">
        <p className="text-[10px] leading-snug text-[var(--color-text-tertiary)]">
          Uses Safe Transaction Service for multisig queue and signing — compatible with{' '}
          <span className="font-semibold text-[var(--color-text-secondary)]">app.safe.global</span>.
        </p>
      </div>
    </>
  );
}

export function AppLayout() {
  const { count: pendingSafeSigCount } = usePersistedSafePendingCount();
  const location = useLocation();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const closeDrawer = () => setMobileDrawerOpen(false);

  useEffect(() => {
    closeDrawer();
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileDrawerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeDrawer();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileDrawerOpen]);

  const headerToolbar = (
    <>
      <ThemeModeToggle />
      <WalletConnectControl size="sm" />
    </>
  );

  return (
    <div className="flex min-h-[100dvh] min-w-0 flex-col bg-[var(--color-bg-light)] lg:h-[100dvh] lg:max-h-[100dvh] lg:flex-row lg:overflow-hidden">
      <aside className="hidden h-full max-h-[100dvh] w-[270px] shrink-0 flex-col overflow-y-auto border-r border-[var(--color-border-light)] bg-[var(--color-bg-sidebar)] lg:flex lg:flex-col">
        <SidebarInterior pendingSafeSigCount={pendingSafeSigCount} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:min-h-0 lg:overflow-hidden">
        <header className="app-shell-header sticky top-0 z-30 shrink-0 border-b border-[var(--color-border-light)] bg-[color-mix(in_srgb,var(--color-bg-white)_92%,transparent)] backdrop-blur-md supports-[padding:max(0px)]:pt-[env(safe-area-inset-top)]">
          <div className="flex w-full min-w-0 items-center justify-between gap-2 px-3 py-3 sm:px-4 lg:justify-end lg:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2 lg:hidden">
              <button
                type="button"
                className="shrink-0 rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-2 text-[var(--color-text-primary)] shadow-sm outline-none hover:bg-[var(--color-bg-light)] focus-visible:ring-2 focus-visible:ring-[var(--primary)]"
                aria-label={mobileDrawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileDrawerOpen}
                aria-controls="app-mobile-drawer"
                onClick={() => setMobileDrawerOpen((o) => !o)}
              >
                {mobileDrawerOpen ? <X className="h-5 w-5" aria-hidden /> : <Menu className="h-5 w-5" aria-hidden />}
              </button>
              <Link to="/" className="min-w-0 flex-1 pr-1" onClick={closeDrawer}>
                <div className="truncate text-base font-bold text-[var(--color-text-primary)]">Confidential Safe</div>
              </Link>
            </div>
            <div className="header-toolbar flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
              {headerToolbar}
            </div>
          </div>
        </header>

        {/* Mobile slide-in nav (same items as desktop sidebar) */}
        <div className="lg:hidden" aria-hidden={!mobileDrawerOpen}>
          <div
            role="presentation"
            className={cn(
              'fixed inset-0 z-40 bg-[var(--color-text-primary)]/40 transition-opacity duration-200',
              mobileDrawerOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
            )}
            onClick={closeDrawer}
          />
          <aside
            id="app-mobile-drawer"
            className={cn(
              'fixed left-0 top-0 z-50 flex h-[100dvh] w-[min(88vw,270px)] max-w-full flex-col overflow-y-auto border-r border-[var(--color-border-light)] bg-[var(--color-bg-sidebar)] shadow-[var(--shadow-lg)] transition-transform duration-200 ease-out supports-[padding:max(0px)]:pt-[env(safe-area-inset-top)] supports-[padding:max(0px)]:pb-[env(safe-area-inset-bottom)]',
              mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
            )}
            aria-hidden={!mobileDrawerOpen}
          >
            <SidebarInterior
              pendingSafeSigCount={pendingSafeSigCount}
              onNavigate={closeDrawer}
              showClose
              onClose={closeDrawer}
            />
          </aside>
        </div>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-clip px-0 lg:overflow-y-auto lg:px-1">
          <div className="min-w-0 flex-1">
            <Outlet />
          </div>
          <PoweredBySafeZama dense className="mt-auto shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))]" />
        </div>
      </div>
    </div>
  );
}
