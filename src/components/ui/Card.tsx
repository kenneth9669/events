import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated' | 'canvas';
}

export const Card: React.FC<CardProps> = ({
  variant = 'default',
  className = '',
  children,
  ...props
}) => {
  const bgClass = {
    default: 'bg-[var(--surface)]',
    elevated: 'bg-[var(--surface-elevated)]',
    canvas: 'bg-[var(--canvas)]',
  }[variant];

  return (
    <div
      className={`${bgClass} border border-[var(--border)] rounded-lg p-4 sm:p-5 lg:p-6 transition-all shadow-xs ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className = '',
  children,
  ...props
}) => {
  return (
    <div className={`pb-3.5 mb-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${className}`} {...props}>
      {children}
    </div>
  );
};

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  className = '',
  children,
  ...props
}) => {
  return (
    <h3
      className={`text-base sm:text-lg font-bold text-[var(--text-primary)] font-heading tracking-tight ${className}`}
      {...props}
    >
      {children}
    </h3>
  );
};
