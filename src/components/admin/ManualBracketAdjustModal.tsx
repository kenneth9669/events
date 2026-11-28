import React, { useState, useEffect } from 'react';
import {
  Sliders, X, AlertCircle, ShieldAlert
} from 'lucide-react';
import type { BracketNode } from '../../lib/bracket-service';
import type { TeamRow } from '../../lib/tournaments-service';
import {
  checkMatchAdjustmentEligibility,
  adjustBracketMatchPairing
} from '../../lib/bracket-adjustment-service';

export interface ManualBracketAdjustModalProps {
  isOpen: boolean;
  match: BracketNode | null;
  teams: TeamRow[];
  allMatches?: BracketNode[];
  onClose: () => void;
  onSuccess: () => void;
}

export const ManualBracketAdjustModal: React.FC<ManualBracketAdjustModalProps> = ({
  isOpen,
  match,
  teams,
  allMatches = [],
  onClose,
  onSuccess,
}) => {
  const [teamAId, setTeamAId] = useState<string | null>(null);
  const [teamBId, setTeamBId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    if (match) {
      setTeamAId(match.team_a_id);
      setTeamBId(match.team_b_id);
      setReason('');
      setFormError(null);
      setConfirmed(false);
    }
  }, [match, isOpen]);

  if (!isOpen || !match) return null;

  const eligibility = checkMatchAdjustmentEligibility(match, allMatches);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!eligibility.isEligible) {
      setFormError(eligibility.reasons.join(' '));
      return;
    }

    if (!reason.trim()) {
      setFormError('Please enter a justification reason for this manual adjustment.');
      return;
    }

    if (teamAId && teamBId && teamAId === teamBId) {
      setFormError('Team A and Team B cannot be the same team.');
      return;
    }

    if (!confirmed) {
      setFormError('Please check the confirmation box to verify this bracket adjustment.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await adjustBracketMatchPairing({
        matchId: match.id,
        newTeamAId: teamAId || null,
        newTeamBId: teamBId || null,
        reason: reason.trim(),
        adminName: 'Authorized Administrator',
      });

      if (!res.success) {
        setFormError(res.error || 'Failed to adjust bracket pairing.');
        return;
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unexpected error during adjustment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentTeamAName = match.team_a?.name || (match.team_a_id ? 'Team A' : 'TBD / BYE');
  const currentTeamBName = match.team_b?.name || (match.team_b_id ? 'Team B' : 'TBD / BYE');

  const selectedTeamA = teams.find((t) => t.id === teamAId);
  const selectedTeamB = teams.find((t) => t.id === teamBId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bracket-adjust-title"
    >
      <div
        className="w-full max-w-xl rounded-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden font-sans animate-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30">
              <Sliders className="w-5 h-5" />
            </div>
            <div>
              <h2 id="bracket-adjust-title" className="text-base font-bold text-zinc-900 dark:text-zinc-100 font-sans">
                Manual Bracket Adjustment
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                Node: <strong className="text-zinc-900 dark:text-zinc-100">{match.bracket_node_id}</strong> • Match #{match.match_number} • {match.series_format.replace('best_of_', 'BO')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleApply} className="p-5 space-y-4 text-xs bg-white dark:bg-zinc-900">
          {/* Eligibility Warning if locked */}
          {!eligibility.isEligible && (
            <div className="p-3.5 rounded bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 space-y-1.5">
              <div className="flex items-center gap-2 font-bold font-mono">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Adjustment Locked by Bracket Safeguards</span>
              </div>
              <ul className="list-disc list-inside space-y-0.5 text-[11px]">
                {eligibility.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {formError && (
            <div className="p-3 bg-red-500/10 border border-red-500/30 rounded text-red-500 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* Current vs New Comparison Card */}
          <div className="p-3.5 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/80 space-y-3">
            <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
              <span>Current Match Fixture</span>
              <span className="text-zinc-500 dark:text-zinc-400 font-normal">Status: {match.status.toUpperCase()}</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              <div className="p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700">
                <div className="text-[10px] text-zinc-500 dark:text-zinc-400">Team A (Top Slot)</div>
                <div className="font-bold text-zinc-900 dark:text-zinc-100 truncate">{currentTeamAName}</div>
              </div>
              <div className="p-2 rounded bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700">
                <div className="text-[10px] text-zinc-500 dark:text-zinc-400">Team B (Bottom Slot)</div>
                <div className="font-bold text-zinc-900 dark:text-zinc-100 truncate">{currentTeamBName}</div>
              </div>
            </div>
          </div>

          {/* Pairings Selector */}
          <div className="space-y-3">
            <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
              Adjust Assigned Teams
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
                  Team A (Top Bracket Slot)
                </label>
                <select
                  value={teamAId || ''}
                  onChange={(e) => setTeamAId(e.target.value || null)}
                  disabled={!eligibility.isEligible || isSubmitting}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-900 dark:text-zinc-100 font-sans focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- Unassigned / BYE / TBD --</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.organization ? `(${t.organization})` : ''}
                    </option>
                  ))}
                </select>
                {selectedTeamA && (
                  <p className="mt-1 text-[10px] text-indigo-600 dark:text-indigo-400 font-mono">
                    Selected: {selectedTeamA.name}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[var(--color-primary-text)] mb-1">
                  Team B (Bottom Bracket Slot)
                </label>
                <select
                  value={teamBId || ''}
                  onChange={(e) => setTeamBId(e.target.value || null)}
                  disabled={!eligibility.isEligible || isSubmitting}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-900 dark:text-zinc-100 font-sans focus:outline-none focus:ring-1 focus:ring-indigo-500"
                >
                  <option value="">-- Unassigned / BYE / TBD --</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.organization ? `(${t.organization})` : ''}
                    </option>
                  ))}
                </select>
                {selectedTeamB && (
                  <p className="mt-1 text-[10px] text-indigo-600 dark:text-indigo-400 font-mono">
                    Selected: {selectedTeamB.name}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Reason Input */}
          <div>
            <label className="block text-xs font-semibold text-zinc-900 dark:text-zinc-100 mb-1">
              Adjustment Justification / Audit Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={!eligibility.isEligible || isSubmitting}
              placeholder="e.g. Corrected bracket slot after administrative seeding review or team replacement..."
              className="w-full px-3 py-2 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 font-sans focus:outline-none focus:ring-1 focus:ring-indigo-500"
              required
            />
          </div>

          {/* Bracket Safeguard Notice */}
          <div className="p-3 rounded bg-zinc-100 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-[11px] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-zinc-900 dark:text-zinc-100">
              <ShieldAlert className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span>Bracket Integrity Guarantee</span>
            </div>
            <p>
              Node ID <strong className="font-mono text-zinc-900 dark:text-zinc-100">{match.bracket_node_id}</strong>, round sequencing, and downstream bracket advancement links remain preserved. This action does not regenerate the bracket or invalidate completed fixtures.
            </p>
          </div>

          {/* Confirmation Checkbox */}
          <label className="flex items-start gap-2 pt-1 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
              disabled={!eligibility.isEligible || isSubmitting}
              className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
            />
            <span className="text-[11px] text-zinc-900 dark:text-zinc-100 font-medium">
              I confirm this manual pairing adjustment for node {match.bracket_node_id} and certify the administrative reason above.
            </span>
          </label>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3.5 py-1.5 rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-mono transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={!eligibility.isEligible || !confirmed || !reason.trim() || isSubmitting}
              className="px-4 py-1.5 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-mono font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 shadow-xs"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Applying Adjustment...' : 'Confirm Bracket Adjustment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
