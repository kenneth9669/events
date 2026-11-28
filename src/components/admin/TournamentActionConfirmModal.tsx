import React from 'react';
import { AlertTriangle, Trash2, Globe, EyeOff, X } from 'lucide-react';
import type { Tournament } from '../../lib/tournaments-service';

export type TournamentActionType = 'delete' | 'publish' | 'unpublish';

interface TournamentActionConfirmModalProps {
  isOpen: boolean;
  actionType: TournamentActionType | null;
  tournament: Tournament | null;
  isLoading: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

export const TournamentActionConfirmModal: React.FC<TournamentActionConfirmModalProps> = ({
  isOpen,
  actionType,
  tournament,
  isLoading,
  onConfirm,
  onClose,
}) => {
  if (!isOpen || !actionType || !tournament) return null;

  const config = {
    delete: {
      title: 'Delete Tournament',
      description: `Are you sure you want to delete "${tournament.title}"? This will permanently remove the tournament and its registered teams. Completed permanent tournaments cannot be deleted.`,
      confirmText: 'Delete Tournament',
      confirmVariant: 'bg-red-600 hover:bg-red-700 text-white',
      icon: <Trash2 className="w-5 h-5 text-red-600" />,
      warningBanner: tournament.status === 'completed'
        ? 'Warning: Completed tournaments cannot be deleted under city retention safeguards.'
        : null,
    },
    publish: {
      title: 'Publish Tournament',
      description: `Publish "${tournament.title}" to the public calendar and schedule boards? Citizens and participants will be able to discover this tournament.`,
      confirmText: 'Publish Now',
      confirmVariant: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      icon: <Globe className="w-5 h-5 text-emerald-600" />,
      warningBanner: null,
    },
    unpublish: {
      title: 'Unpublish Tournament (Move to Draft)',
      description: `Are you sure you want to unpublish "${tournament.title}"? It will be moved to draft status and immediately hidden from public views.`,
      confirmText: 'Unpublish to Draft',
      confirmVariant: 'bg-amber-600 hover:bg-amber-700 text-white',
      icon: <EyeOff className="w-5 h-5 text-amber-600" />,
      warningBanner: null,
    },
  }[actionType];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div
        className="w-full max-w-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
      >
        <div className="p-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)]">
                {config.icon}
              </div>
              <div>
                <h3 id="confirm-modal-title" className="text-base font-bold text-[var(--color-primary-text)] font-sans">
                  {config.title}
                </h3>
                <span className="text-xs uppercase tracking-wider font-mono text-[var(--color-muted-text)]">
                  Action Confirmation
                </span>
              </div>
            </div>
            <button
              onClick={onClose}
              disabled={isLoading}
              className="text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] p-1 rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-sm text-[var(--color-muted-text)] leading-relaxed mb-4">
            {config.description}
          </p>

          {config.warningBanner && (
            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded flex items-center gap-2.5 text-xs text-red-500">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{config.warningBanner}</span>
            </div>
          )}

          <div className="p-3 bg-[var(--color-surface)] border border-[var(--color-border)] rounded mb-5 space-y-1">
            <div className="text-xs font-semibold text-[var(--color-primary-text)]">
              {tournament.title}
            </div>
            <div className="text-xs text-[var(--color-muted-text)] font-mono">
              Sport: {tournament.sport_type} • Format: {tournament.format.replace('_', ' ')} • Status: {tournament.status}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-4 py-2 border border-[var(--color-border)] rounded text-xs font-semibold text-[var(--color-primary-text)] hover:bg-[var(--color-surface)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isLoading || (actionType === 'delete' && tournament.status === 'completed')}
              className={`px-4 py-2 rounded text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${config.confirmVariant}`}
            >
              {isLoading ? 'Processing...' : config.confirmText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
