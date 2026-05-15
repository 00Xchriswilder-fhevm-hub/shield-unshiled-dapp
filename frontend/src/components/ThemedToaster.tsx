import React from 'react';
import { Toaster } from 'react-hot-toast';
import { useTheme } from '../theme/ThemeProvider';

export function ThemedToaster() {
  const { mode } = useTheme();
  const isDark = mode === 'dark';

  return (
    <Toaster
      position="top-right"
      toastOptions={{
        duration: 4000,
        style: isDark
          ? {
              background: 'var(--card)',
              color: 'var(--card-foreground)',
              borderRadius: '0px',
              border: '1px solid var(--color-border-light)',
              boxShadow: 'var(--shadow-md)',
              fontFamily: "'Telegraf', system-ui, sans-serif",
            }
          : {
              background: 'var(--zama-yellow)',
              color: 'var(--zama-black)',
              borderRadius: '0px',
              border: '1px solid #d6b200',
              boxShadow: 'var(--shadow-md)',
              fontFamily: "'Telegraf', system-ui, sans-serif",
            },
      }}
    />
  );
}
