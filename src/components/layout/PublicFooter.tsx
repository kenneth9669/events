import React from 'react';

interface PublicFooterProps {
  onAdminClick?: () => void;
}

export const PublicFooter: React.FC<PublicFooterProps> = ({ onAdminClick }) => {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)] pt-8 pb-[max(2.5rem,calc(1.5rem+env(safe-area-inset-bottom)))] sm:py-10 text-xs text-[var(--text-muted)] transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 sm:gap-6">
        <div className="text-center sm:text-left">
          <div className="font-bold text-sm text-[var(--text-primary)]">
            Magsaysay City Events & Tournaments
          </div>
          <div className="text-xs text-[var(--text-muted)] mt-1">
            Official Civic Information Portal &bull; Sports Championships &bull; Community Celebrations
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-2 text-xs text-[var(--text-muted)] text-center sm:text-right pb-[env(safe-area-inset-bottom,0px)]">
          <span>Public Information Portal</span>
          <span>&bull;</span>
          <span>Accountless Citizen Access</span>
          {onAdminClick && (
            <>
              <span>&bull;</span>
              <button
                type="button"
                onClick={onAdminClick}
                className="font-medium text-[var(--primary-accent)] hover:underline cursor-pointer"
              >
                Admin Gateway
              </button>
            </>
          )}
        </div>
      </div>
    </footer>
  );
};
