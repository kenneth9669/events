import React from 'react';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  ...props
}) => {
  const baseClasses =
    'inline-flex items-center justify-center font-medium transition-colors cursor-pointer rounded-[4px] border focus:outline-none focus:ring-1 focus:ring-[var(--primary-accent)] disabled:opacity-50 disabled:pointer-events-none';

  const sizeClasses = {
    sm: 'text-xs px-2.5 py-1 gap-1.5',
    md: 'text-xs px-3.5 py-1.5 gap-2',
    lg: 'text-sm px-4 py-2 gap-2',
  }[size];

  const variantClasses = {
    primary:
      'bg-[var(--primary-accent)] text-white border-transparent hover:opacity-90 active:opacity-95',
    secondary:
      'bg-[var(--surface)] text-[var(--text-primary)] border-[var(--border)] hover:bg-[var(--surface-elevated)]',
    outline:
      'bg-transparent text-[var(--text-primary)] border-[var(--border)] hover:bg-[var(--surface)]',
    ghost:
      'bg-transparent text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--surface)]',
    danger:
      'bg-red-600 text-white border-transparent hover:bg-red-700 active:bg-red-800',
  }[variant];

  return (
    <button className={`${baseClasses} ${sizeClasses} ${variantClasses} ${className}`} {...props}>
      {children}
    </button>
  );
};
