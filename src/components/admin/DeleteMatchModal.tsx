import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Trash2,
  X,
  Calendar,
  MapPin,
  ShieldAlert,
  Loader2
} from 'lucide-react';
import type { MatchScheduleItem } from '../../lib/scheduling-service';
import {
  validateMatchDeletionEligibility,
  deleteMatchMistake,
  type MatchDeletionEligibility
} from '../../lib/retention';

interface DeleteMatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  match: MatchScheduleItem | null;
  onSuccess: () => void;
}

export const DeleteMatchModal: React.FC<DeleteMatchModalProps> = ({
  isOpen,
  onClose,
  match,
  onSuccess,
}) => {
  const [reason, setReason] = useState('Created by mistake');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [eligibility, setEligibility] = useState<MatchDeletionEligibility>({ canDelete: false });

  useEffect(() => {
    if (match && isOpen) {
      const check = validateMatchDeletionEligibility(match.id);
      setEligibility(check);
      setReason('Created by mistake');
      setErrorMessage(null);
    }
  }, [match, isOpen]);

  if (!isOpen || !match) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setErrorMessage('A mandatory administrative reason is required to delete this match.');
      return;
    }

    if (!eligibility.canDelete) {
      setErrorMessage(eligibility.reason || 'This match cannot be deleted.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const result = await deleteMatchMistake({
        matchId: match.id,
        reason: reason.trim(),
        adminName: 'Municipal Administrator',
      });

      if (!result.success) {
        setErrorMessage(result.error || 'Failed to delete match fixture.');
        setIsSubmitting(false);
        return;
      }

      setIsSubmitting(false);
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setIsSubmitting(false);
      setErrorMessage(err instanceof Error ? err.message : 'Unexpected deletion error.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      data-testid="delete-match-modal"
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        role="dialog"
        aria-labelledby="delete-match-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-red-500/10">
          <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
            <Trash2 className="w-4 h-4" />
            <h2 id="delete-match-title" className="text-sm font-bold font-mono uppercase tracking-wider">
              Delete Match Fixture (Mistake Correction)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          {/* Ineligible Warning */}
          {!eligibility.canDelete && (
            <div
              className="p-3.5 rounded border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs space-y-1.5"
              data-testid="deletion-ineligible-banner"
            >
              <div className="flex items-center gap-2 font-bold font-mono">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Deletion Blocked by Retention & Integrity Safeguards</span>
              </div>
              <p className="text-[11px] leading-relaxed pl-6">
                {eligibility.reason}
              </p>
            </div>
          )}

          {/* Fixture Summary Card */}
          <div className="p-3 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400">
                {match.bracket_node_id || `Match #${match.match_number}`}
              </span>
              <span className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400 uppercase">
                {match.series_format.replace('best_of_', 'BO')} • {match.status}
              </span>
            </div>

            <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
              {match.tournament_title}
            </div>

            <div className="flex items-center gap-2 font-mono text-xs text-zinc-900 dark:text-zinc-100 font-semibold pt-1">
              <span className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700">{match.team_a_name}</span>
              <span className="text-[10px] text-zinc-500 dark:text-zinc-400">VS</span>
              <span className="px-2 py-0.5 rounded bg-zinc-200 dark:bg-zinc-700">{match.team_b_name}</span>
            </div>

            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-700 grid grid-cols-2 gap-2 text-[11px] text-zinc-500 dark:text-zinc-400 font-mono">
              <div className="flex items-center gap-1.5 truncate">
                <MapPin className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                <span className="truncate">{match.venue_name || 'Unassigned Venue'}</span>
              </div>
              <div className="flex items-center gap-1.5 truncate">
                <Calendar className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                <span className="truncate">
                  {match.scheduled_time
                    ? new Date(match.scheduled_time).toLocaleDateString([], { month: 'short', day: 'numeric' })
                    : 'Unscheduled'}
                </span>
              </div>
            </div>
          </div>

          {/* Form */}
          {eligibility.canDelete ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Audit Warning */}
              <div className="p-3 rounded border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-mono space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                  <span>Permanent Municipal Audit Trail Notice</span>
                </div>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed pl-5 font-sans">
                  This action is strictly intended for matches created by mistake. Deletion is permanent, removes associated schedule records, and logs the administrator identity and reason into the municipal activity log.
                </p>
              </div>

              {/* Administrative Reason Input */}
              <div className="space-y-1.5">
                <label
                  htmlFor="delete-reason"
                  className="block text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100 uppercase"
                >
                  Administrative Reason <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="delete-reason"
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g., Created fixture by mistake; duplicate bracket entry"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-900 dark:text-zinc-100 font-sans focus:outline-none focus:ring-1 focus:ring-red-500"
                  data-testid="delete-reason-input"
                  required
                />
              </div>

              {errorMessage && (
                <div className="p-2.5 rounded border border-red-500/30 bg-red-500/10 text-red-500 text-xs font-mono">
                  {errorMessage}
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={isSubmitting}
                  className="px-3 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 text-xs font-mono transition-colors cursor-pointer"
                  data-testid="cancel-delete-button"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !reason.trim()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-red-600 hover:bg-red-700 text-white text-xs font-mono font-bold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  data-testid="confirm-delete-button"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Confirm Deletion</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex justify-end pt-2 border-t border-zinc-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-mono transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
