import React from 'react';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
}

export const Select: React.FC<SelectProps> = ({ error, className = '', children, ...props }) => {
  return (
    <select
      className={`bg-[var(--canvas)] text-[var(--text-primary)] border ${
        error ? 'border-red-500 ring-1 ring-red-500/20' : 'border-[var(--border)]'
      } rounded-md px-3.5 py-2 text-xs sm:text-sm min-h-[38px] focus:outline-none focus:border-[var(--primary-accent)] focus:ring-2 focus:ring-[var(--primary-accent)]/20 transition-all cursor-pointer shadow-xs ${className}`}
      {...props}
    >
      {children}
    </select>
  );
};
