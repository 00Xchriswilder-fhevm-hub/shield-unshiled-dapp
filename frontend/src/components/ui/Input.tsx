import React from 'react';
import { cn } from '../../lib/utils';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, hint, error, ...props }, ref) => (
    <div className="space-y-1.5">
      {label && (
        <label className="block text-[11px] font-semibold text-[var(--color-text-secondary)] uppercase tracking-wide">
          {label}
        </label>
      )}
      <input
        ref={ref}
        className={cn(
          'w-full rounded-none border bg-[var(--color-bg-white)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)]',
          'border-[var(--color-border-input)] shadow-[var(--shadow-sm)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)]',
          error && 'border-[var(--color-error)]',
          className
        )}
        {...props}
      />
      {hint && !error && <p className="text-[11px] text-[var(--color-text-tertiary)]">{hint}</p>}
      {error && <p className="text-[11px] text-[var(--color-error)]">{error}</p>}
    </div>
  )
);
Input.displayName = 'Input';
