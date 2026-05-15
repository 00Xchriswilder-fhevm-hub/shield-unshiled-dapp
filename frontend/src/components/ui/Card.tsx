import React from 'react';
import { cn } from '../../lib/utils';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'bordered';
  padding?: 'sm' | 'md' | 'lg';
}

export function Card({ className, variant = 'default', padding = 'md', ...props }: CardProps) {
  const base = 'rounded-none transition-all duration-200';
  const variants: Record<string, string> = {
    default: 'bg-[var(--color-bg-white)] border border-[var(--color-border-light)] shadow-[var(--shadow-md)]',
    elevated:
      'bg-[var(--color-bg-white)] border border-[var(--color-border-light)] shadow-[var(--shadow-md)] hover:shadow-[var(--shadow-lg)]',
    bordered: 'bg-[var(--color-bg-white)] border border-[var(--color-border-light)] shadow-[var(--shadow-sm)]',
  };
  const paddings: Record<string, string> = {
    sm: 'p-4',
    md: 'p-5',
    lg: 'p-7',
  };
  return <div className={cn(base, variants[variant], paddings[padding], className)} {...props} />;
}
