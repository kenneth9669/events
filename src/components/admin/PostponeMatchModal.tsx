import React, { useState } from 'react';
import { X, PauseCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { type MatchScheduleItem, postponeMatch } from '../../lib/scheduling-service';

interface PostponeMatchModalProps {
  isOpen: boolean;
  match: MatchScheduleItem | null;
  onClose: () => void;
  onPostponedSuccess: () => void;
}

export const PostponeMatchModal: React.FC<PostponeMatchModalProps> = ({
  isOpen,
  match,
  onClose,
  onPostponedSuccess,
}) => {
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen || !match) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMessage('A reason for postponing the match is required.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await postponeMatch(match.id, reason.trim());
      if (!res.success) {
        setErrorMessage(res.error || 'Failed to postpone match');
      } else {
        setReason('');
        onPostponedSuccess();
        onClose();
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error postponing match');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-md flex flex-col rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="postpone-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
              <PauseCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 id="postpone-modal-title" className="text-sm font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                Postpone Match Fixture
              </h2>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
                {match.bracket_node_id || `Match #${match.match_number}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          <div className="p-3 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 font-mono text-[11px] space-y-1">
            <div className="text-zinc-500 dark:text-zinc-400">TOURNAMENT:</div>
            <div className="font-bold text-zinc-900 dark:text-zinc-100">{match.tournament_title}</div>
            <div className="text-zinc-500 dark:text-zinc-400 mt-1">FIXTURE:</div>
            <div className="font-bold text-blue-600 dark:text-blue-400">{match.team_a_name} vs {match.team_b_name}</div>
          </div>

          <div className="p-3 rounded border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold mb-1">Operational Notice</p>
              <p className="text-[11px] leading-relaxed">
                Postponing this fixture preserves all tournament bracket positions and competitor pairings. The match will be removed from active scheduled views and can be rescheduled at any time.
              </p>
            </div>
          </div>

          {errorMessage && (
            <div className="p-2.5 rounded border border-red-500/30 bg-red-500/10 text-red-500 text-xs font-mono">
              {errorMessage}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="postpone-reason" className="block font-semibold text-zinc-900 dark:text-zinc-100">
              Reason for Postponement <span className="text-red-500">*</span>
            </label>
            <textarea
              id="postpone-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Inclement weather conditions, facility maintenance delay, emergency curfew..."
              className="w-full px-3 py-2 bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-900 dark:text-zinc-100 text-xs focus:outline-none focus:ring-1 focus:ring-amber-500 resize-none font-sans"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-700 text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !reason.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <PauseCircle className="w-3.5 h-3.5" />}
              <span>Confirm Postponement</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
