import React from 'react';
import {
  X, Calendar, Clock, MapPin, Trophy, Gamepad2, Sparkles, AlertTriangle
} from 'lucide-react';
import type { UnifiedCalendarEntry } from '../../lib/public-portal-service';

interface CalendarEntryDetailModalProps {
  isOpen: boolean;
  entry: UnifiedCalendarEntry | null;
  onClose: () => void;
  onOpenTournamentDetails?: (tournamentId: string) => void;
  onOpenEventDetails?: (eventId: string) => void;
}

export const CalendarEntryDetailModal: React.FC<CalendarEntryDetailModalProps> = ({
  isOpen,
  entry,
  onClose,
  onOpenTournamentDetails,
  onOpenEventDetails,
}) => {
  if (!isOpen || !entry) return null;

  const isTournament = entry.sourceType === 'sports_tournament' || entry.sourceType === 'esports_tournament';
  const isMatch = entry.sourceType === 'match';
  const isEvent = entry.sourceType === 'event';

  const startDateFormatted = entry.startTime.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const timeFormatted = entry.isAllDay
    ? 'All Day Schedule'
    : `${entry.startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${entry.endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-lg rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cal-entry-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className={`p-2 rounded border ${
              entry.category === 'esports'
                ? 'bg-[var(--accent-esports)]/10 text-[var(--accent-esports)] border-[var(--accent-esports)]/30'
                : entry.category === 'sports'
                ? 'bg-[var(--accent-sports)]/10 text-[var(--accent-sports)] border-[var(--accent-sports)]/30'
                : 'bg-[var(--accent-event)]/10 text-[var(--accent-event)] border-[var(--accent-event)]/30'
            }`}>
              {entry.category === 'esports' ? (
                <Gamepad2 className="w-5 h-5" />
              ) : entry.category === 'sports' ? (
                <Trophy className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)]">
                  {entry.categoryLabel}
                </span>

                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${
                  entry.status === 'ongoing' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30' :
                  entry.status === 'completed' ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30' :
                  entry.status === 'postponed' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30' :
                  entry.status === 'cancelled' ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30' :
                  'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                }`}>
                  {entry.status}
                </span>
              </div>

              <h2 id="cal-entry-title" className="text-base font-bold text-[var(--text-primary)] tracking-tight mt-1 font-heading">
                {entry.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-xs font-mono">
          {/* Postponed Warning if applicable */}
          {entry.status === 'postponed' && (
            <div className="p-3 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <strong>Notice of Postponement:</strong> This fixture has been postponed. The rescheduled date will appear once officially finalized.
              </div>
            </div>
          )}

          {/* Timing & Location Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded border border-[var(--border)] bg-[var(--surface-elevated)]">
            <div className="flex items-start gap-2">
              <Calendar className="w-4 h-4 text-[var(--primary-accent)] shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Date</div>
                <div className="font-semibold text-[var(--text-primary)] text-xs mt-0.5">
                  {startDateFormatted}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Clock className="w-4 h-4 text-[var(--primary-accent)] shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Time Window</div>
                <div className="font-semibold text-[var(--text-primary)] text-xs mt-0.5">
                  {timeFormatted}
                </div>
              </div>
            </div>

            <div className="sm:col-span-2 flex items-start gap-2 pt-2 border-t border-[var(--border)]">
              <MapPin className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <div>
                <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Venue</div>
                <div className="font-bold text-[var(--text-primary)] text-xs mt-0.5">
                  {entry.venueName}
                </div>
                {entry.venueAddress && (
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {entry.venueAddress}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Match Specific Details */}
          {isMatch && entry.details && (
            <div className="p-3.5 rounded border border-[var(--border)] bg-[var(--surface)] space-y-2">
              <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-bold">
                Match Fixture Breakdown
              </div>
              <div className="text-sm font-bold text-[var(--text-primary)] flex items-center justify-between">
                <span>{entry.details.teams}</span>
                {entry.details.score && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs">
                    {entry.details.score}
                  </span>
                )}
              </div>
              {entry.tournamentTitle && (
                <div className="text-[11px] text-[var(--text-muted)]">
                  Part of: <strong className="text-[var(--text-primary)]">{entry.tournamentTitle}</strong>
                </div>
              )}
            </div>
          )}

          {/* Tournament Champion info if completed */}
          {isTournament && entry.details?.champion && (
            <div className="p-3.5 rounded border border-amber-500/30 bg-amber-500/5 flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-amber-500 shrink-0" />
              <div>
                <div className="text-[10px] uppercase font-bold text-amber-600 dark:text-amber-400">
                  Tournament Completed
                </div>
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  Champion: {entry.details.champion}
                </div>
                {entry.details.runnerUp && (
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Runner-Up: {entry.details.runnerUp}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Description */}
          {entry.description && (
            <div className="p-3.5 rounded border border-[var(--border)] bg-[var(--surface)] space-y-1">
              <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-bold">
                Official Guidelines / Overview
              </div>
              <p className="text-xs text-[var(--text-primary)] font-sans whitespace-pre-line leading-relaxed">
                {entry.description}
              </p>
            </div>
          )}
        </div>

        {/* Footer Navigation */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[var(--border)] bg-[var(--surface-elevated)] shrink-0">
          {(isMatch || isTournament) && entry.tournamentId && onOpenTournamentDetails ? (
            <button
              type="button"
              onClick={() => {
                onOpenTournamentDetails(entry.tournamentId!);
                onClose();
              }}
              className="px-3 py-1.5 rounded text-xs font-semibold border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--primary-accent)] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Trophy className="w-3.5 h-3.5 text-[var(--primary-accent)]" />
              <span>View Tournament Schedule & Bracket</span>
            </button>
          ) : isEvent && onOpenEventDetails ? (
            <button
              type="button"
              onClick={() => {
                onOpenEventDetails(entry.sourceId);
                onClose();
              }}
              className="px-3 py-1.5 rounded text-xs font-semibold border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--primary-accent)] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-event)]" />
              <span>View Full Event Details</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
