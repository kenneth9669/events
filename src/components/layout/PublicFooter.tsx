import React from 'react';

interface PublicFooterProps {
  onAdminClick?: () => void;
}

export const PublicFooter: React.FC<PublicFooterProps> = ({ onAdminClick }) => {
  return (
    <footer className="border-t border-[var(--border)] bg-[var(--surface)] py-6 text-xs text-[var(--text-muted)] transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <div className="font-bold text-[var(--text-primary)]">
            Magsaysay Events & Tournaments
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Community Events & Sports Championships &bull; Public Information Portal
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-3 gap-y-1.5 micro-label text-[10px] text-[var(--text-muted)] text-center sm:text-right">
          <span>Swiss Grid & Scorecard v1.0</span>
          <span>&bull;</span>
          <span>Accountless Public Access</span>
          {onAdminClick && (
            <>
              <span>&bull;</span>
              <button
                type="button"
                onClick={onAdminClick}
                className="hover:text-[var(--text-primary)] underline cursor-pointer"
              >
                Admin Workspace
              </button>
            </>
          )}
        </div>
      </div>
    </footer>
  );
};
