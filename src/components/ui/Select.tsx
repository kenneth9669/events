import React from 'react';

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  error?: boolean;
}

export const Select: React.FC<SelectProps> = ({ error, className = '', children, ...props }) => {
  return (
    <select
      className={`bg-[var(--canvas)] text-[var(--text-primary)] border ${
        error ? 'border-red-500' : 'border-[var(--border)]'
      } rounded-[4px] px-3 py-1.5 text-xs focus:outline-none focus:border-[var(--primary-accent)] transition-colors cursor-pointer ${className}`}
      {...props}
    >
      {children}
    </select>
  );
};
