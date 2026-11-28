import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
}

export const Input: React.FC<InputProps> = ({ error, className = '', ...props }) => {
  return (
    <input
      className={`w-full bg-[var(--canvas)] text-[var(--text-primary)] border ${
        error ? 'border-red-500' : 'border-[var(--border)]'
      } rounded-[4px] px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--primary-accent)] placeholder:text-[var(--text-muted)] transition-colors ${className}`}
      {...props}
    />
  );
};
