import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { cn } from '../../utils/formatters';

interface ThemeSwitcherProps {
  variant?: 'compact' | 'labeled';
  className?: string;
}

export function ThemeSwitcher({ variant = 'compact', className }: ThemeSwitcherProps) {
  const { theme, toggleTheme, setTheme } = useTheme();
  const isDark = theme === 'dark';

  if (variant === 'labeled') {
    return (
      <div
        role="group"
        aria-label="Color theme"
        className={cn(
          'grid grid-cols-2 border border-kb-border bg-kb-bg rounded-sm p-0.5 gap-0.5',
          className,
        )}
      >
        <button
          type="button"
          onClick={() => setTheme('light')}
          aria-pressed={!isDark}
          className={cn(
            'min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-sm text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent',
            !isDark
              ? 'bg-kb-surface text-kb-text shadow-xs border border-kb-border'
              : 'text-kb-muted hover:text-kb-text',
          )}
        >
          <Sun className="w-3.5 h-3.5" aria-hidden="true" />
          Light
        </button>
        <button
          type="button"
          onClick={() => setTheme('dark')}
          aria-pressed={isDark}
          className={cn(
            'min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-sm text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent',
            isDark
              ? 'bg-kb-surface text-kb-text border border-kb-border'
              : 'text-kb-muted hover:text-kb-text',
          )}
        >
          <Moon className="w-3.5 h-3.5" aria-hidden="true" />
          Dark
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={cn(
        'h-9 w-9 inline-flex items-center justify-center rounded-sm border border-kb-border bg-kb-secondary text-kb-muted hover:text-kb-text hover:border-kb-accent/50 transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kb-accent',
        className,
      )}
    >
      {isDark ? (
        <Sun className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4" strokeWidth={1.85} aria-hidden="true" />
      )}
    </button>
  );
}
