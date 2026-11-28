import React from 'react';

export interface LoadingStateProps {
  message?: string;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  message = 'Loading schedules and records...',
  className = '',
}) => {
  return (
    <div
      className={`p-8 sm:p-12 bg-[var(--surface)] border border-[var(--border)] rounded-[4px] text-center ${className}`}
    >
      <div
        className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin mx-auto mb-3"
        style={{
          borderColor: 'var(--border)',
          borderTopColor: 'var(--primary-accent)',
        }}
      />
      <div className="micro-label text-[var(--text-muted)] tracking-[0.08em]">{message}</div>
    </div>
  );
};
