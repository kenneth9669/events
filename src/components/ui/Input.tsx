import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

export const Input: React.FC<InputProps> = ({ error, className = '', ...props }) => {
  return (
    <input
      className={`w-full bg-[var(--canvas)] text-[var(--text-primary)] border ${
        error ? 'border-red-500 ring-1 ring-red-500/20' : 'border-[var(--border)]'
      } rounded-md px-3.5 py-2 text-xs sm:text-sm min-h-[38px] focus:outline-none focus:border-[var(--primary-accent)] focus:ring-2 focus:ring-[var(--primary-accent)]/20 placeholder:text-[var(--text-muted)] transition-all shadow-xs ${className}`}
      {...props}
    />
  );
};
