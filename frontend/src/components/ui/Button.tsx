import React from 'react';
import { cn } from '../../lib/utils';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const base =
    'relative inline-flex items-center justify-center rounded-none font-bold tracking-[0.015em] transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-55 disabled:cursor-not-allowed';
  const sizes: Record<string, string> = {
    sm: 'px-3 py-1.5 text-xs gap-1.5 h-8',
    md: 'px-4 py-2 text-sm gap-2 h-10',
    lg: 'px-6 py-3 text-base gap-2.5 h-12',
  };
  const variants: Record<string, string> = {
    primary:
      'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:brightness-[1.06] active:scale-[0.98] focus-visible:ring-[var(--color-primary)] border border-transparent',
    secondary:
      'border border-[var(--color-border-light)] text-[var(--color-text-primary)] bg-[var(--color-bg-white)] hover:bg-[var(--color-bg-light)] active:scale-[0.98] focus-visible:ring-[var(--color-primary)]',
    ghost: 'text-[var(--color-text-primary)] hover:bg-[var(--color-bg-light)]',
    danger: 'bg-[var(--color-error)] text-white hover:bg-red-600 active:scale-[0.98]',
    success: 'bg-[var(--color-success)] text-white hover:bg-emerald-600 active:scale-[0.98]',
  };

  return (
    <button className={cn(base, sizes[size], variants[variant], className)} disabled={disabled || loading} {...props}>
      {loading && (
        <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      )}
      {children}
    </button>
  );
}
