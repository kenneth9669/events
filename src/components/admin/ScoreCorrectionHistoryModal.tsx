import React, { useState, useEffect } from 'react';
import { History, Shield, X, Clock, User, AlertCircle, FileText } from 'lucide-react';
import { fetchScoreCorrectionHistory, type ScoreCorrectionRow } from '../../lib/scorekeeping-service';
import type { MatchScheduleItem } from '../../lib/scheduling-service';

interface ScoreCorrectionHistoryModalProps {
  isOpen: boolean;
  match?: MatchScheduleItem | null;
  onClose: () => void;
}

export const ScoreCorrectionHistoryModal: React.FC<ScoreCorrectionHistoryModalProps> = ({
  isOpen,
  match,
  onClose,
}) => {
  const [history, setHistory] = useState<ScoreCorrectionRow[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadHistory();
    }
  }, [isOpen, match]);

  const loadHistory = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchScoreCorrectionHistory(match?.id);
      if (res.error) {
        setError(res.error);
      } else {
        setHistory(res.data);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load audit history');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-2xl rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="audit-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/30">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 id="audit-modal-title" className="text-base font-bold text-[var(--color-primary-text)] tracking-tight">
                Score Correction Audit Trail
              </h2>
              <p className="text-xs text-[var(--color-muted-text)] font-mono">
                {match ? `${match.bracket_node_id || 'Match'} • ${match.tournament_title}` : 'All Score Corrections'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Security Banner */}
          <div className="p-3 rounded bg-purple-500/5 border border-purple-500/20 text-xs font-mono text-[var(--color-muted-text)] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
              <span>Immutable Audit Trail • Database-Enforced Append-Only</span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400">
              STAGE 08
            </span>
          </div>

          {isLoading ? (
            <div className="p-8 text-center text-xs font-mono text-[var(--color-muted-text)]">
              Loading immutable score history...
            </div>
          ) : error ? (
            <div className="p-3 rounded bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-mono flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : history.length === 0 ? (
            <div className="p-8 text-center rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-xs font-mono text-[var(--color-muted-text)]">
              No score corrections recorded for this match. Original finalized score remains verified.
            </div>
          ) : (
            <div className="space-y-3">
              {history.map((record) => {
                const dateFormatted = new Date(record.corrected_at).toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                });

                return (
                  <div
                    key={record.id}
                    className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)] space-y-2 text-xs font-mono shadow-xs"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2 text-[11px] text-[var(--color-muted-text)]">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-zinc-400" />
                        <span>{dateFormatted}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-zinc-400" />
                        <span className="font-bold text-[var(--color-primary-text)]">{record.admin_name}</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 py-1">
                      <div className="p-2 rounded bg-[var(--color-surface)] border border-[var(--color-border)]">
                        <span className="text-[10px] text-zinc-400 block mb-0.5">PREVIOUS RESULT:</span>
                        <div className="font-bold text-[var(--color-primary-text)]">
                          {record.previous_team_a_score} - {record.previous_team_b_score}
                        </div>
                      </div>

                      <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30">
                        <span className="text-[10px] text-amber-600 dark:text-amber-400 font-bold block mb-0.5">CORRECTED RESULT:</span>
                        <div className="font-bold text-amber-700 dark:text-amber-300">
                          {record.updated_team_a_score} - {record.updated_team_b_score}
                        </div>
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[11px]">
                      <div className="flex items-center gap-1 font-bold text-[var(--color-muted-text)] mb-1">
                        <FileText className="w-3 h-3" />
                        <span>MANDATORY REASON:</span>
                      </div>
                      <div className="text-[var(--color-primary-text)] italic">
                        "{record.reason}"
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-5 py-3 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-xs font-mono font-medium text-[var(--color-primary-text)] hover:bg-[var(--color-surface-elevated)] transition-colors cursor-pointer"
          >
            Close Audit Trail
          </button>
        </div>
      </div>
    </div>
  );
};
