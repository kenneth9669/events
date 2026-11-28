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
    'inline-flex items-center justify-center font-semibold transition-all cursor-pointer rounded-md border focus:outline-none focus:ring-2 focus:ring-[var(--primary-accent)]/30 disabled:opacity-50 disabled:pointer-events-none select-none shadow-xs';

  const sizeClasses = {
    sm: 'text-xs min-h-[34px] px-3 py-1.5 gap-1.5',
    md: 'text-xs sm:text-sm min-h-[40px] px-4 py-2 gap-2',
    lg: 'text-sm sm:text-base min-h-[44px] px-5 py-2.5 gap-2.5',
  }[size];

  const variantClasses = {
    primary:
      'bg-[var(--primary-accent)] text-white border-transparent hover:brightness-105 active:scale-[0.98]',
    secondary:
      'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border)] hover:bg-[var(--canvas)] hover:border-[var(--text-muted)]/30 active:scale-[0.98]',
    outline:
      'bg-transparent text-[var(--text-primary)] border-[var(--border)] hover:bg-[var(--surface)] hover:border-[var(--primary-accent)]/50 active:scale-[0.98]',
    ghost:
      'bg-transparent text-[var(--text-muted)] border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--surface)] active:scale-[0.98]',
    danger:
      'bg-red-600 text-white border-transparent hover:bg-red-700 active:bg-red-800 shadow-xs',
  }[variant];

  return (
    <button className={`${baseClasses} ${sizeClasses} ${variantClasses} ${className}`} {...props}>
      {children}
    </button>
  );
};
