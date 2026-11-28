import React from 'react';
import { AlertCircle } from 'lucide-react';

export interface ErrorStateProps {
  message: string;
  badge?: string;
  retryAction?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  message,
  badge = 'SERVICE NOTICE',
  retryAction,
  className = '',
}) => {
  return (
    <div
      className={`p-4 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 rounded-[4px] text-xs flex items-start gap-3 ${className}`}
    >
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
      <div className="flex-1">
        <div className="micro-label font-bold tracking-[0.08em] mb-1">{badge}</div>
        <p className="leading-relaxed">{message}</p>
        {retryAction && (
          <button
            type="button"
            onClick={retryAction}
            className="mt-2 text-[11px] font-semibold underline hover:no-underline cursor-pointer"
          >
            Retry Connection
          </button>
        )}
      </div>
    </div>
  );
};
