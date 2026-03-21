import React from 'react';
import { cn } from '../../lib/utils';

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'error';
  size?: 'sm' | 'md';
}

export function Badge({ className, variant = 'default', size = 'sm', children, ...props }: BadgeProps) {
  const base = 'inline-flex items-center font-bold rounded-full';
  const sizes: Record<string, string> = {
    sm: 'px-2.5 py-0.5 text-[11px]',
    md: 'px-3 py-1 text-xs',
  };
  const variants: Record<string, string> = {
    default: 'bg-[#f4eee6] text-[var(--color-text-primary)]',
    primary: 'bg-[var(--color-primary)]/10 text-[var(--color-primary)]',
    success: 'bg-[var(--color-success-bg)] text-emerald-700',
    warning: 'bg-[var(--color-warning-bg)] text-amber-700',
    error: 'bg-[var(--color-error-bg)] text-red-700',
  };
  return <span className={cn(base, sizes[size], variants[variant], className)} {...props}>{children}</span>;
}
