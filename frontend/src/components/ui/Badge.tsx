import React from 'react';
import { cn } from '../../lib/utils';

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'error';
  size?: 'sm' | 'md';
}

export function Badge({ className, variant = 'default', size = 'sm', children, ...props }: BadgeProps) {
  const base = 'inline-flex items-center font-bold rounded-none';
  const sizes: Record<string, string> = {
    sm: 'px-2.5 py-0.5 text-[11px]',
    md: 'px-3 py-1 text-xs',
  };
  const variants: Record<string, string> = {
    default: 'bg-[var(--color-bg-light)] text-[var(--color-text-primary)] border border-[var(--color-border-light)]',
    primary: 'bg-[var(--color-primary)]/10 text-[var(--color-primary)] border border-[var(--color-primary)]/25',
    success: 'bg-[var(--color-success-bg)] text-[var(--success-paychain)] border border-[var(--color-border-light)]',
    warning: 'bg-[var(--color-warning-bg)] text-[var(--color-text-primary)] border border-[var(--color-border-light)]',
    error: 'bg-[var(--color-error-bg)] text-[var(--destructive)] border border-[var(--color-border-light)]',
  };
  return <span className={cn(base, sizes[size], variants[variant], className)} {...props}>{children}</span>;
}
