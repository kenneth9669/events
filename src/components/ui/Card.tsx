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
      className={`${bgClass} border border-[var(--border)] rounded-[4px] p-4 sm:p-5 transition-colors ${className}`}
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
    <div className={`pb-3 mb-3 border-b border-[var(--border)] ${className}`} {...props}>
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
      className={`text-sm sm:text-base font-bold text-[var(--text-primary)] font-heading tracking-tight ${className}`}
      {...props}
    >
      {children}
    </h3>
  );
};
