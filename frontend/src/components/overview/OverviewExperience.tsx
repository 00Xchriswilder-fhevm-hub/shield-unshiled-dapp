import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Coins, EyeOff, Shield, Users } from 'lucide-react';
import { cn } from '../../lib/utils';

const FLOWS = [
  {
    id: 'lifecycle',
    label: 'Public → confidential',
    icon: Coins,
    title: 'Same UI: plain balances and ERC-7984',
    body: 'Wrap underlying stablecoins into confidential (“c”) tokens, move them into your Safe, then spend through multisig — balances live on-chain as ciphertext handles outsiders cannot read.',
  },
  {
    id: 'shield',
    label: 'Shield & privacy',
    icon: EyeOff,
    title: 'Observers see transactions — not amounts',
    body: 'Transfers reference encrypted handles. RPC watchers and explorers confirm your Safe acted, without learning denomination or counterparty economics.',
  },
  {
    id: 'threshold',
    label: 'Threshold signing',
    icon: Users,
    title: 'Governance unchanged',
    body: 'Every confidential spend still rides your Safe queue: propose off-chain, collect M-of-N confirmations, execute once — decryption stays bound to approved owners.',
  },
] as const;

function SvgLifecycle({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 440 200"
      className={cn('w-full max-h-[220px] transition-opacity duration-300', active ? 'opacity-100' : 'opacity-40')}
      aria-hidden
    >
      <defs>
        <linearGradient id="ov-yellow" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#ffd208" stopOpacity={0.35} />
          <stop offset="100%" stopColor="#ffd208" stopOpacity={0.08} />
        </linearGradient>
        <marker id="ov-arr-a" markerWidth={8} markerHeight={8} refX={7} refY={4} orient="auto">
          <polygon points="0 0, 8 4, 0 8" fill="#ffd208" />
        </marker>
        <marker id="ov-arr-b" markerWidth={8} markerHeight={8} refX={7} refY={4} orient="auto">
          <polygon points="0 0, 8 4, 0 8" fill="#ffd208" />
        </marker>
      </defs>
      <rect x={12} y={72} width={416} height={56} fill="url(#ov-yellow)" stroke="currentColor" strokeWidth={1} className="text-[var(--color-border-light)]" />
      <rect x={28} y={88} width={88} height={28} fill="var(--color-bg-white)" stroke="currentColor" strokeWidth={1.5} className="text-[var(--color-text-secondary)]" />
      <text x={72} y={106} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-primary)]" style={{ fontSize: 11, fontWeight: 700 }}>
        USDC
      </text>
      <text x={72} y={62} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-tertiary)]" style={{ fontSize: 9, fontWeight: 700 }}>
        PUBLIC LEDGER
      </text>
      <path d="M 130 102 L 178 102" strokeWidth={2} stroke="#ffd208" markerEnd="url(#ov-arr-a)" />
      <rect x={186} y={82} width={72} height={40} fill="var(--color-warning-bg)" stroke="#ffd208" strokeWidth={2} />
      <text x={222} y={107} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-primary)]" style={{ fontSize: 10, fontWeight: 700 }}>
        Wrap
      </text>
      <path d="M 266 102 L 314 102" strokeWidth={2} stroke="#ffd208" markerEnd="url(#ov-arr-b)" />
      <rect x={322} y={88} width={88} height={28} fill="var(--color-bg-white)" stroke="#ffd208" strokeWidth={2} />
      <text x={366} y={106} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-primary)]" style={{ fontSize: 11, fontWeight: 700 }}>
        cUSDC
      </text>
      <text x={366} y={62} textAnchor="middle" fill="#ffd208" style={{ fontSize: 9, fontWeight: 700 }}>
        ERC-7984
      </text>
      <rect x={172} y={138} width={96} height={44} fill="var(--color-bg-white)" stroke="currentColor" strokeWidth={1.5} className="text-[var(--color-text-secondary)]" />
      <text x={220} y={164} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-primary)]" style={{ fontSize: 10, fontWeight: 700 }}>
        Safe custody
      </text>
      <path
        d="M 366 116 L 366 138 Q 366 148 356 148 L 268 148"
        fill="none"
        strokeWidth={1.5}
        strokeDasharray="4 3"
        className="stroke-[var(--color-text-tertiary)]"
      />
    </svg>
  );
}

function SvgShieldEye({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 440 200"
      className={cn('w-full max-h-[220px] transition-opacity duration-300', active ? 'opacity-100' : 'opacity-40')}
      aria-hidden
    >
      <defs>
        <marker id="arr-sh" markerWidth={8} markerHeight={8} refX={7} refY={4} orient="auto">
          <polygon points="0 0, 8 4, 0 8" fill="#ffd208" />
        </marker>
      </defs>
      <rect x={24} y={40} width={160} height={120} fill="var(--color-bg-white)" stroke="var(--color-border-light)" strokeWidth={1} />
      <text x={104} y={68} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-tertiary)]" style={{ fontSize: 10, fontWeight: 700 }}>
        PUBLIC VIEW
      </text>
      <text x={104} y={102} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-secondary)]" style={{ fontSize: 22, fontWeight: 700 }}>
        ???
      </text>
      <text x={104} y={128} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-tertiary)]" style={{ fontSize: 9 }}>
        Amount hidden
      </text>

      <path d="M 200 100 L 248 100" strokeWidth={3} stroke="#ffd208" markerEnd="url(#arr-sh)" />

      <rect x={260} y={40} width={156} height={120} fill="var(--color-warning-bg)" stroke="#ffd208" strokeWidth={2} />
      <text x={338} y={72} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-primary)]" style={{ fontSize: 10, fontWeight: 700 }}>
        OWNERS SEE TRUTH
      </text>
      <rect x={286} y={86} width={104} height={36} fill="var(--color-bg-white)" stroke="var(--color-border-light)" strokeWidth={1} />
      <text x={338} y={108} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-primary)]" style={{ fontSize: 11, fontWeight: 700 }}>
        decrypt
      </text>
      <text x={338} y={142} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-secondary)]" style={{ fontSize: 9 }}>
        EIP-712 · ACL-bound
      </text>

      <circle cx={114} cy={158} r={14} fill="none" stroke="#ef4444" strokeWidth={2} />
      <path d="M 104 148 L 124 168" stroke="#ef4444" strokeWidth={2} />
    </svg>
  );
}

function SvgThreshold({ active }: { active: boolean }) {
  const signerXs = [112, 220, 328];
  const signerCy = 72;

  return (
    <svg
      viewBox="0 0 440 200"
      className={cn('w-full max-h-[220px] transition-opacity duration-300', active ? 'opacity-100' : 'opacity-40')}
      aria-hidden
    >
      <text x={220} y={14} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-secondary)]" style={{ fontSize: 10, fontWeight: 700 }}>
        CO-SIGNERS
      </text>

      {signerXs.map((cx, i) => (
        <g key={cx}>
          <circle cx={cx} cy={signerCy} r={26} fill="var(--color-bg-white)" stroke="#ffd208" strokeWidth={2} />
          <text
            x={cx}
            y={signerCy + 4}
            textAnchor="middle"
            fill="currentColor"
            className="text-[var(--color-text-primary)]"
            style={{ fontSize: 11, fontWeight: 700 }}
          >
            {`0${i + 1}`}
          </text>
        </g>
      ))}

      <path d="M 220 98 L 220 118" strokeWidth={2} className="stroke-[var(--color-text-tertiary)]" />
      <rect x={156} y={124} width={128} height={40} fill="var(--color-warning-bg)" stroke="#ffd208" strokeWidth={2} />
      <text x={220} y={148} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-primary)]" style={{ fontSize: 11, fontWeight: 700 }}>
        Safe queue · M-of-N
      </text>

      <path d="M 220 164 L 220 178" strokeWidth={2} className="stroke-[var(--color-text-tertiary)]" />
      <rect x={140} y={182} width={160} height={14} fill="var(--color-bg-white)" stroke="var(--color-border-light)" strokeWidth={1} />
      <text x={220} y={193} textAnchor="middle" fill="currentColor" className="text-[var(--color-text-primary)]" style={{ fontSize: 9, fontWeight: 700 }}>
        Execute confidentialTransfer
      </text>
    </svg>
  );
}

export function OverviewExperience({ embedded }: { embedded?: boolean }) {
  const [tab, setTab] = useState(0);

  return (
    <section className={embedded ? 'mt-0 space-y-6' : 'mt-10 space-y-6'} id={embedded ? 'shield-unshield-test-drive' : undefined}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="premium-chip inline-flex items-center gap-2 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider">
            <Shield className="h-3.5 w-3.5" aria-hidden />
            {embedded ? 'Test drive' : 'Interactive overview'}
          </p>
          <h2 className="section-title mt-3 text-2xl sm:text-3xl">
            {embedded ? 'Explore the lifecycle interactively' : 'How confidentiality sits inside your treasury UI'}
          </h2>
          {!embedded ? (
            <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-[var(--color-text-secondary)]">
              Pick a lens — same product surface covers wrapping into ERC-7984, hiding amounts from observers, and
              preserving Safe threshold workflows before anything reaches chain execution.
            </p>
          ) : (
            <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-[var(--color-text-secondary)]">
              Step through wrapping, privacy, and Safe signing — scroll down when you&apos;re ready to shield or unwrap
              for real.
            </p>
          )}
        </div>
        {!embedded ? (
          <div className="flex flex-wrap gap-2">
            <Link
              to="/tokens"
              className="rounded-none border border-[var(--color-border-light)] bg-[var(--color-bg-white)] px-3 py-2 text-xs font-bold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-light)]"
            >
              Tokens · Shield / Unshield
            </Link>
            <Link
              to="/transactions"
              className="rounded-none border border-[var(--color-primary)] bg-[var(--color-primary)] px-3 py-2 text-xs font-bold text-[var(--primary-foreground)]"
            >
              Confidential Tx
            </Link>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2 sm:justify-end">
            <Link
              to="/transactions"
              className="rounded-none border border-[var(--color-primary)] bg-[var(--color-primary)] px-3 py-2 text-xs font-bold text-[var(--primary-foreground)]"
            >
              Continue to Confidential Tx
            </Link>
          </div>
        )}
      </div>

      <div className="premium-panel overflow-hidden">
        <div
          role="tablist"
          aria-label="Overview lenses"
          className="flex flex-nowrap gap-0 overflow-x-auto overscroll-x-contain border-b border-[var(--color-border-light)] bg-[var(--color-bg-light)]/80 [-ms-overflow-style:none] [scrollbar-width:none] sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden"
        >
          {FLOWS.map((f, i) => {
            const Icon = f.icon;
            const selected = tab === i;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(i)}
                className={cn(
                  'flex min-w-[10.75rem] shrink-0 items-center justify-center gap-2 px-3 py-3 text-left text-[11px] font-bold uppercase tracking-wide transition-colors outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)] focus-visible:ring-inset sm:min-w-0 sm:flex-1 sm:px-4',
                  selected
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-white)]'
                )}
              >
                <Icon className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
                <span className="truncate">{f.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid gap-6 p-4 sm:p-6 lg:grid-cols-[1fr_1.05fr] lg:items-center">
          <div className="space-y-3 border border-[var(--color-border-light)] bg-[var(--color-bg-white)] p-4 shadow-[var(--shadow-sm)] sm:p-5">
            <h3 className="text-lg font-bold text-[var(--color-text-primary)]">{FLOWS[tab].title}</h3>
            <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">{FLOWS[tab].body}</p>
            <ul className="space-y-2 border-t border-[var(--color-border-light)] pt-4 text-[12px] text-[var(--color-text-secondary)]">
              <li className="flex gap-2">
                <span className="font-bold text-[var(--color-primary)]">•</span>
                Assets page surfaces ciphertext balances per token once your Safe holds confidential ERC-7984.
              </li>
              <li className="flex gap-2">
                <span className="font-bold text-[var(--color-primary)]">•</span>
                Transactions lists multisig signatures owed to you — deep-links into Confidential Tx for review before signing.
              </li>
            </ul>
          </div>

          <div
            role="tabpanel"
            className="flex min-h-[200px] items-center justify-center border border-[var(--color-border-light)] bg-[var(--color-bg-light)]/60 p-4"
          >
            {tab === 0 && <SvgLifecycle active />}
            {tab === 1 && <SvgShieldEye active />}
            {tab === 2 && <SvgThreshold active />}
          </div>
        </div>
      </div>
    </section>
  );
}
