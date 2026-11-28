import React, { useState, useEffect } from 'react';
import {
  X, Calendar, Clock, MapPin, AlertTriangle, CheckCircle2,
  RefreshCw, AlertCircle
} from 'lucide-react';
import {
  type MatchScheduleItem,
  scheduleMatch,
  detectScheduleConflicts,
  combineDateTimeToIso,
  calculateEndTime,
  getOrCreateVenue,
  resolveVenueInfo,
  getLocalVenuesStore,
  type ScheduleConflictInfo
} from '../../lib/scheduling-service';

interface ScheduleMatchModalProps {
  isOpen: boolean;
  match: MatchScheduleItem | null;
  onClose: () => void;
  onScheduledSuccess: () => void;
}

export const ScheduleMatchModal: React.FC<ScheduleMatchModalProps> = ({
  isOpen,
  match,
  onClose,
  onScheduledSuccess,
}) => {
  const [venueInput, setVenueInput] = useState<string>('');
  const [venueId, setVenueId] = useState<string | null>(null);
  const [scheduledDate, setScheduledDate] = useState<string>('');
  const [scheduledTime, setScheduledTime] = useState<string>('09:00');
  const [durationMinutes, setDurationMinutes] = useState<number>(120);
  const [rescheduleReason, setRescheduleReason] = useState<string>('');

  const [conflicts, setConflicts] = useState<ScheduleConflictInfo[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Initialize venues and form data
  useEffect(() => {
    if (isOpen && match) {
      const vName = match.venue_name || (match.venue_id ? resolveVenueInfo(match.venue_id).name : '');
      setVenueInput(vName);
      setVenueId(match.venue_id || null);

      if (match.scheduled_time) {
        const d = new Date(match.scheduled_time);
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        setScheduledDate(`${yyyy}-${mm}-${dd}`);

        const hh = String(d.getHours()).padStart(2, '0');
        const min = String(d.getMinutes()).padStart(2, '0');
        setScheduledTime(`${hh}:${min}`);
      } else {
        // Default to tomorrow 09:00
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const yyyy = tomorrow.getFullYear();
        const mm = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const dd = String(tomorrow.getDate()).padStart(2, '0');
        setScheduledDate(`${yyyy}-${mm}-${dd}`);
        setScheduledTime('09:00');
      }

      setDurationMinutes(match.estimated_duration_minutes || 120);
      setRescheduleReason('');
      setErrorMessage(null);
    }
  }, [isOpen, match]);

  // Live Conflict Checking
  useEffect(() => {
    if (!match || !scheduledDate || !scheduledTime) {
      setConflicts([]);
      return;
    }

    try {
      const startIso = combineDateTimeToIso(scheduledDate, scheduledTime);
      const allVenues = getLocalVenuesStore();
      const matched = allVenues.find(
        (v) => v.name.trim().toLowerCase() === venueInput.trim().toLowerCase()
      );
      const targetVenueId = matched ? matched.id : venueId;
      const detected = detectScheduleConflicts(
        match.id,
        match.tournament_id,
        targetVenueId || null,
        match.team_a_id,
        match.team_b_id,
        startIso,
        durationMinutes
      );
      setConflicts(detected);
    } catch {
      setConflicts([]);
    }
  }, [match, venueInput, venueId, scheduledDate, scheduledTime, durationMinutes]);

  if (!isOpen || !match) return null;

  const isRescheduling = Boolean(match.scheduled_time && match.status !== 'postponed');
  const isPostponedReactivation = match.status === 'postponed';

  const computedEndTimeStr = (() => {
    try {
      if (!scheduledDate || !scheduledTime) return '--:--';
      const startIso = combineDateTimeToIso(scheduledDate, scheduledTime);
      const endD = calculateEndTime(startIso, durationMinutes);
      return endD.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '--:--';
    }
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduledDate || !scheduledTime) {
      setErrorMessage('Please specify both date and start time.');
      return;
    }

    if (conflicts.length > 0) {
      setErrorMessage(conflicts[0].message);
      return;
    }

    if (!venueInput.trim()) {
      setErrorMessage('Please type the host venue or location name.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      let targetVenueId: string | null = venueId;
      if (venueInput.trim()) {
        try {
          const created = await getOrCreateVenue(venueInput.trim());
          targetVenueId = created.id;
        } catch {
          targetVenueId = venueId;
        }
      }

      const res = await scheduleMatch({
        match_id: match.id,
        tournament_id: match.tournament_id,
        venue_id: targetVenueId,
        scheduled_date: scheduledDate,
        scheduled_start_time: scheduledTime,
        estimated_duration_minutes: durationMinutes,
        reason: rescheduleReason || (isRescheduling ? 'Administrative Reschedule' : undefined),
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Failed to schedule match');
      } else {
        onScheduledSuccess();
        onClose();
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error scheduling match');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-xl flex flex-col rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="schedule-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 id="schedule-modal-title" className="text-sm font-bold text-[var(--color-primary-text)] tracking-tight">
                {isRescheduling ? 'Reschedule Match Fixture' : isPostponedReactivation ? 'Reschedule Postponed Match' : 'Schedule Match Fixture'}
              </h2>
              <p className="text-[11px] text-[var(--color-muted-text)] font-mono">
                {match.tournament_title} • {match.bracket_node_id || `Match #${match.match_number}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] hover:bg-[var(--color-surface-elevated)] transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {/* Match summary banner */}
          <div className="p-3 rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)] font-mono space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--color-muted-text)]">FIXTURE:</span>
              <span className="font-bold text-[var(--color-primary-text)]">
                {match.team_a_name} vs {match.team_b_name}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--color-muted-text)]">FORMAT:</span>
              <span className="text-blue-500 uppercase font-semibold">
                {match.series_format.replace('best_of_', 'Best of ')}
              </span>
            </div>
            {match.status === 'postponed' && (
              <div className="flex items-start justify-between text-[11px] text-amber-500 pt-1 border-t border-[var(--color-border)]">
                <span>POSTPONED:</span>
                <span className="text-right italic">{match.cancellation_reason || 'Reason not recorded'}</span>
              </div>
            )}
          </div>

          {/* Conflict Alert Banner */}
          {conflicts.length > 0 && (
            <div className="p-3 rounded border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 space-y-1.5">
              <div className="flex items-center gap-1.5 font-bold font-mono text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Scheduling Conflict Detected!</span>
              </div>
              <ul className="list-disc list-inside space-y-1 text-[11px] font-mono">
                {conflicts.map((c, i) => (
                  <li key={i}>{c.message}</li>
                ))}
              </ul>
              <p className="text-[10px] text-red-500 dark:text-red-400/80 pt-1 border-t border-red-500/20">
                Please select another venue, date, or time to resolve this conflict before saving.
              </p>
            </div>
          )}

          {errorMessage && conflicts.length === 0 && (
            <div className="p-2.5 rounded border border-red-500/30 bg-red-500/10 text-red-500 text-xs font-mono flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Host Venue / Location (Manual Typed Free-Text Input, No Dropdown Options) */}
          <div className="space-y-1.5">
            <label htmlFor="venue-input" className="block font-semibold text-[var(--color-primary-text)] flex items-center justify-between">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[var(--color-muted-text)]" />
                <span>Host Venue / Location</span> <span className="text-red-500">*</span>
              </span>
              {venueInput && (
                <button
                  type="button"
                  onClick={() => {
                    setVenueInput('');
                    setVenueId(null);
                  }}
                  className="text-[10px] text-[var(--color-muted-text)] hover:text-red-500 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </label>
            <input
              type="text"
              id="venue-input"
              value={venueInput}
              onChange={(e) => {
                const val = e.target.value;
                setVenueInput(val);
                const allVenues = getLocalVenuesStore();
                const matched = allVenues.find(
                  (v) => v.name.trim().toLowerCase() === val.trim().toLowerCase()
                );
                setVenueId(matched ? matched.id : null);
              }}
              placeholder="Type host venue or location (e.g. Municipal Gymnasium)..."
              className="w-full px-3 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] font-mono text-xs focus:outline-none focus:ring-1 focus:ring-blue-500 placeholder:text-[var(--color-muted-text)]"
              required
            />
            <p className="text-[10px] text-[var(--color-muted-text)]">
              Enter any municipal venue or court. Automatically saved and scheduled without preset list restrictions.
            </p>
          </div>

          {/* Date and Start Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="match-date" className="block font-semibold text-[var(--color-primary-text)]">
                Match Date <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted-text)]" />
                <input
                  type="date"
                  id="match-date"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] font-mono text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="match-time" className="block font-semibold text-[var(--color-primary-text)]">
                Start Time <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted-text)]" />
                <input
                  type="time"
                  id="match-time"
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] font-mono text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                  required
                />
              </div>
            </div>
          </div>

          {/* Duration & End Time Preview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)]">
            <div className="space-y-1.5">
              <label htmlFor="match-duration" className="block text-[11px] font-semibold text-[var(--color-muted-text)]">
                Estimated Duration (Minutes)
              </label>
              <div className="flex items-center gap-1.5">
                {[60, 90, 120, 150].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDurationMinutes(mins)}
                    className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                      durationMinutes === mins
                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                        : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-muted-text)]'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col justify-center font-mono text-[11px]">
              <span className="text-[var(--color-muted-text)]">Calculated End Time:</span>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                {computedEndTimeStr}
              </span>
              <span className="text-[10px] text-[var(--color-muted-text)]">
                [start, end) interval
              </span>
            </div>
          </div>

          {/* Reschedule Reason if applicable */}
          {(isRescheduling || isPostponedReactivation) && (
            <div className="space-y-1.5">
              <label htmlFor="reschedule-reason" className="block font-semibold text-[var(--color-primary-text)]">
                Reschedule Audit Reason
              </label>
              <input
                type="text"
                id="reschedule-reason"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="e.g. Venue availability shift, referee request..."
                className="w-full px-3 py-2 bg-[var(--color-surface)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] font-sans text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          )}

          {/* Form Actions */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] text-xs font-medium cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSubmitting || conflicts.length > 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{isRescheduling ? 'Confirm Reschedule' : 'Save Match Schedule'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
