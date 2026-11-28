import React from 'react';

export type StatusType = 'scheduled' | 'ongoing' | 'completed' | string;
export type CategoryType = 'event' | 'sports' | 'esports' | string;

export interface StatusBadgeProps {
  status: StatusType;
  label?: string;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, className = '' }) => {
  const norm = status.toLowerCase();
  const displayLabel = label || status;

  if (norm === 'ongoing' || norm === 'in_progress') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-[var(--status-ongoing-bg)] text-[var(--status-ongoing-text)] border-[var(--status-ongoing-border)] tracking-tight shadow-xs ${className}`}
      >
        <span
          className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0"
          style={{ backgroundColor: 'var(--status-ongoing-dot)' }}
        />
        <span>{displayLabel}</span>
      </span>
    );
  }

  if (norm === 'completed') {
    return (
      <span
        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border bg-[var(--status-completed-bg)] text-[var(--status-completed-text)] border-[var(--status-completed-border)] tracking-tight ${className}`}
      >
        {displayLabel}
      </span>
    );
  }

  // Default: Scheduled (Neutral gray)
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border bg-[var(--status-scheduled-bg)] text-[var(--status-scheduled-text)] border-[var(--status-scheduled-border)] tracking-tight ${className}`}
    >
      {displayLabel}
    </span>
  );
};

export interface CategoryBadgeProps {
  category: CategoryType;
  label?: string;
  icon?: React.ReactNode;
  className?: string;
}

export const CategoryBadge: React.FC<CategoryBadgeProps> = ({
  category,
  label,
  icon,
  className = '',
}) => {
  const norm = category.toLowerCase();
  const displayLabel = label || category;

  let bg = 'var(--accent-event-bg)';
  let text = 'var(--accent-event)';
  let border = 'var(--accent-event-border)';

  if (norm === 'sports') {
    bg = 'var(--accent-sports-bg)';
    text = 'var(--accent-sports)';
    border = 'var(--accent-sports-border)';
  } else if (norm === 'esports') {
    bg = 'var(--accent-esports-bg)';
    text = 'var(--accent-esports)';
    border = 'var(--accent-esports-border)';
  }

  return (
    <span
      style={{ backgroundColor: bg, color: text, borderColor: border }}
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border tracking-tight shadow-2xs ${className}`}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{displayLabel}</span>
    </span>
  );
};
