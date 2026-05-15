import React from 'react';
import { cn } from '../lib/utils';

type PoweredBySafeZamaProps = {
  className?: string;
  /** Extra line under the logos (optional). */
  footnote?: string;
  /** Less vertical padding */
  dense?: boolean;
};

/**
 * Safe SDK + Zama branding using `/safe.png` and `/zama.png` from `public/`.
 */
export function PoweredBySafeZama({ className, footnote, dense }: PoweredBySafeZamaProps) {
  return (
    <div className={cn('border-t border-[var(--color-border-light)]/80 bg-[var(--color-bg-white)]', className)}>
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-4 sm:flex-row sm:flex-wrap sm:gap-6',
          dense ? 'px-3 py-4 sm:px-4 sm:py-5' : 'px-3 py-6 sm:px-4 sm:py-8'
        )}
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--color-text-tertiary)]">
          Powered by
        </span>
        <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-8">
          <a
            href="https://docs.safe.global/sdk/overview"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2.5 opacity-90 transition-opacity hover:opacity-100"
          >
            <img src="/safe.png" alt="" className="h-8 w-auto max-w-[160px] object-contain" />
            <span className="whitespace-nowrap text-xs font-bold text-[var(--color-text-secondary)]">Safe SDK</span>
          </a>
          <span className="hidden h-7 w-px shrink-0 bg-[var(--color-border-light)] sm:block" aria-hidden />
          <a
            href="https://www.zama.org"
            target="_blank"
            rel="noreferrer"
            className="flex items-center opacity-90 transition-opacity hover:opacity-100"
          >
            <img src="/zama.png" alt="Zama" className="h-7 w-auto max-w-[130px] object-contain" />
          </a>
        </div>
      </div>
      {footnote ? (
        <p className="mx-auto max-w-2xl px-4 pb-6 text-center text-[11px] leading-relaxed text-[var(--color-text-tertiary)]">
          {footnote}
        </p>
      ) : null}
    </div>
  );
}
