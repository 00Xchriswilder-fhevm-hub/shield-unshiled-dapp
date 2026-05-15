import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { Button } from './ui/Button';
import { useTheme } from '../theme/ThemeProvider';

export function ThemeModeToggle() {
  const { mode, toggleMode } = useTheme();

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={toggleMode}
      className="gap-1.5 shrink-0 font-bold"
      title={mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
      aria-label={mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
    >
      {mode === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
      {mode === 'light' ? 'Dark' : 'Light'}
    </Button>
  );
}
