import React from 'react';

export interface EmptyStateProps {
  title: string;
  description?: string;
  badge?: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  badge = 'STATUS: NO DATA',
  action,
  className = '',
}) => {
  return (
    <div
      className={`p-6 sm:p-8 bg-[var(--surface)] border border-[var(--border)] rounded-[4px] text-center ${className}`}
    >
      <span className="inline-block px-2 py-0.5 mb-2 rounded-[4px] micro-label bg-[var(--canvas)] text-[var(--text-muted)] border border-[var(--border)]">
        {badge}
      </span>
      <h4 className="text-sm font-bold text-[var(--text-primary)] font-heading mt-1">{title}</h4>
      {description && (
        <p className="text-xs text-[var(--text-muted)] mt-1.5 max-w-md mx-auto leading-relaxed">
          {description}
        </p>
      )}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
};
