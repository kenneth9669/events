import React, { useState, useEffect } from 'react';
import {
  AlertTriangle, CheckCircle2, AlertCircle, X, Shield, History
} from 'lucide-react';
import type { MatchScheduleItem } from '../../lib/scheduling-service';
import type { SeriesFormat } from '../../types/database';
import {
  correctMatchScore,
  checkDownstreamConflict,
  getRequiredSeriesWins
} from '../../lib/scorekeeping-service';
import { getLocalMatchesStore } from '../../lib/bracket-service';

interface ScoreCorrectionModalProps {
  isOpen: boolean;
  match: MatchScheduleItem | null;
  onClose: () => void;
  onSuccess: () => void;
  onOpenHistory?: () => void;
}

export const ScoreCorrectionModal: React.FC<ScoreCorrectionModalProps> = ({
  isOpen,
  match,
  onClose,
  onSuccess,
  onOpenHistory,
}) => {
  const [updatedTeamAWins, setUpdatedTeamAWins] = useState<number>(0);
  const [updatedTeamBWins, setUpdatedTeamBWins] = useState<number>(0);
  const [updatedWinnerId, setUpdatedWinnerId] = useState<string | null>(null);
  const [isDraw, setIsDraw] = useState<boolean>(false);
  const [reason, setReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [downstreamWarning, setDownstreamWarning] = useState<string | null>(null);

  useEffect(() => {
    if (match) {
      setUpdatedTeamAWins(match.team_a_wins || 0);
      setUpdatedTeamBWins(match.team_b_wins || 0);
      setUpdatedWinnerId(match.winner_team_id || null);
      setIsDraw((match as any).is_draw || false);
      setReason('');
      setErrorMessage(null);
      setDownstreamWarning(null);
    }
  }, [match]);

  if (!isOpen || !match) return null;

  const seriesFormat = (match.series_format as SeriesFormat) || 'best_of_1';
  const requiredWins = getRequiredSeriesWins(seriesFormat, match.custom_best_of_target);

  const handleWinnerChange = (newWinnerId: string | null) => {
    setUpdatedWinnerId(newWinnerId);
    setIsDraw(false);

    if (newWinnerId === match.team_a_id) {
      setUpdatedTeamAWins(requiredWins);
      if (updatedTeamBWins >= requiredWins) setUpdatedTeamBWins(requiredWins - 1);
    } else if (newWinnerId === match.team_b_id) {
      setUpdatedTeamBWins(requiredWins);
      if (updatedTeamAWins >= requiredWins) setUpdatedTeamAWins(requiredWins - 1);
    }

    // Check downstream conflict if changing winner
    if (match.winner_team_id && newWinnerId && match.winner_team_id !== newWinnerId) {
      const allMatches = getLocalMatchesStore();
      const conflictCheck = checkDownstreamConflict(match, allMatches);
      if (conflictCheck.hasConflict) {
        setDownstreamWarning(conflictCheck.message || 'Downstream conflict detected.');
      } else {
        setDownstreamWarning(null);
      }
    } else {
      setDownstreamWarning(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!reason || reason.trim() === '') {
      setErrorMessage('A non-empty administrative correction reason is strictly mandatory.');
      return;
    }

    const loserId = isDraw
      ? null
      : updatedWinnerId === match.team_a_id
        ? match.team_b_id
        : match.team_a_id;

    setIsSubmitting(true);
    try {
      const res = await correctMatchScore({
        match_id: match.id,
        updated_team_a_wins: updatedTeamAWins,
        updated_team_b_wins: updatedTeamBWins,
        updated_winner_team_id: updatedWinnerId,
        updated_loser_team_id: loserId,
        is_draw: isDraw,
        reason: reason.trim(),
        admin_name: 'Administrator',
      });

      if (res.success) {
        onSuccess();
        onClose();
      } else {
        setErrorMessage(res.error || 'Failed to submit score correction');
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Correction error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-xl rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="correction-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 id="correction-modal-title" className="text-base font-bold text-[var(--color-primary-text)] tracking-tight">
                Official Result Correction Workflow
              </h2>
              <p className="text-xs text-[var(--color-muted-text)] font-mono">
                {match.bracket_node_id || `Match ${match.match_number}`} • {match.tournament_title}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {onOpenHistory && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="p-1.5 rounded text-zinc-500 hover:text-blue-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                title="View Audit Log"
              >
                <History className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {errorMessage && (
            <div className="p-3 rounded bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-mono flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>{errorMessage}</div>
            </div>
          )}

          {downstreamWarning && (
            <div className="p-3 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 text-xs font-mono flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>{downstreamWarning}</div>
            </div>
          )}

          {/* Current vs Updated Card */}
          <div className="p-3 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 space-y-2">
            <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 uppercase font-semibold">
              Currently Recorded Result
            </div>
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="font-bold text-zinc-900 dark:text-zinc-100">
                {match.team_a_name}: {match.team_a_wins} Wins
              </span>
              <span className="text-zinc-400">vs</span>
              <span className="font-bold text-zinc-900 dark:text-zinc-100">
                {match.team_b_name}: {match.team_b_wins} Wins
              </span>
            </div>
            <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
              Recorded Winner:{' '}
              {match.winner_team_id === match.team_a_id
                ? match.team_a_name
                : match.winner_team_id === match.team_b_id
                  ? match.team_b_name
                  : (match as any).is_draw
                    ? 'Draw Match'
                    : 'None'}
            </div>
          </div>

          {/* Corrected Input Section */}
          <div className="space-y-3">
            <label className="block text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100 uppercase">
              Corrected Match Outcome
            </label>

            <div className="grid grid-cols-2 gap-3">
              {/* Team A */}
              <div
                onClick={() => handleWinnerChange(match.team_a_id)}
                className={`p-3 rounded border cursor-pointer transition-all ${updatedWinnerId === match.team_a_id
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/60'
                  }`}
              >
                <div className="text-[10px] font-mono text-zinc-400">TEAM A</div>
                <div className="font-bold text-xs truncate mt-0.5 text-zinc-900 dark:text-zinc-100">
                  {match.team_a_name}
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">Wins:</span>
                  <input
                    type="number"
                    min="0"
                    value={updatedTeamAWins}
                    onChange={(e) => setUpdatedTeamAWins(parseInt(e.target.value, 10) || 0)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-14 px-2 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-center text-xs font-bold text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>

              {/* Team B */}
              <div
                onClick={() => handleWinnerChange(match.team_b_id)}
                className={`p-3 rounded border cursor-pointer transition-all ${updatedWinnerId === match.team_b_id
                  ? 'border-emerald-500 bg-emerald-500/10'
                  : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/60'
                  }`}
              >
                <div className="text-[10px] font-mono text-zinc-400">TEAM B</div>
                <div className="font-bold text-xs truncate mt-0.5 text-zinc-900 dark:text-zinc-100">
                  {match.team_b_name}
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">Wins:</span>
                  <input
                    type="number"
                    min="0"
                    value={updatedTeamBWins}
                    onChange={(e) => setUpdatedTeamBWins(parseInt(e.target.value, 10) || 0)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-14 px-2 py-0.5 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-center text-xs font-bold text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Mandatory Reason Field */}
          <div className="space-y-1.5">
            <label className="block text-xs font-mono font-bold text-zinc-900 dark:text-zinc-100 uppercase">
              Mandatory Reason for Correction *
            </label>
            <textarea
              required
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Official table score transcription discrepancy in Game 2 rectified per Chief Referee report."
              className="w-full px-3 py-2 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-xs text-zinc-900 dark:text-zinc-100 focus:border-amber-500 outline-hidden font-mono"
            />
            <p className="text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
              This statement will be permanently recorded in the immutable score correction audit history.
            </p>
          </div>

          {/* Audit Notice */}
          <div className="p-3 rounded bg-zinc-500/5 border border-zinc-500/20 text-[11px] font-mono text-zinc-500 dark:text-zinc-400 flex items-start gap-2">
            <Shield className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
            <div>
              Score corrections are append-only. The database strictly prevents deleting or editing correction history.
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded bg-white dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-xs font-mono font-medium text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !reason.trim()}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded bg-amber-600 hover:bg-amber-700 text-white text-xs font-mono font-medium transition-colors cursor-pointer shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Submitting Correction...</span>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Commit Score Correction</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
