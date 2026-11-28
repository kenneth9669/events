import React from 'react';
import { useTheme } from '../../context/ThemeContext';
import { Sun, Moon } from 'lucide-react';

interface ThemeToggleProps {
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '' }) => {
  const { theme, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} visual theme`}
      title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
      className={`relative inline-flex items-center justify-center p-2 rounded-[4px] border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer focus:outline-none focus:ring-1 focus:ring-[var(--primary-accent)] ${className}`}
    >
      {theme === 'light' ? (
        <Moon className="w-4 h-4 text-[var(--text-muted)] hover:text-[var(--text-primary)]" />
      ) : (
        <Sun className="w-4 h-4 text-amber-400 hover:text-amber-300" />
      )}
      <span className="sr-only">Toggle theme</span>
    </button>
  );
};
