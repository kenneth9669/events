import React from 'react';
import { X, Calendar, Clock, MapPin, Sparkles, FileText } from 'lucide-react';
import type { EventRow } from '../../lib/events-service';

interface PublicEventDetailModalProps {
  isOpen: boolean;
  event: EventRow | null;
  onClose: () => void;
  onViewInCalendar?: (event: EventRow) => void;
}

export const PublicEventDetailModal: React.FC<PublicEventDetailModalProps> = ({
  isOpen,
  event,
  onClose,
  onViewInCalendar,
}) => {
  if (!isOpen || !event) return null;

  const startDate = new Date(event.start_time);
  const endDate = new Date(event.end_time);

  const formattedDate = startDate.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const formattedTime = `${startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${endDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  const isMultiDay = startDate.toDateString() !== endDate.toDateString();
  const formattedEndDate = isMultiDay
    ? endDate.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-xl rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="public-event-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-[var(--accent-event)]/10 text-[var(--accent-event)] border border-[var(--accent-event)]/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-[var(--canvas)] border border-[var(--border)] text-[var(--accent-event)]">
                  {event.category || 'City Event'}
                </span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${event.status === 'ongoing' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30' :
                  event.status === 'completed' ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30' :
                    event.status === 'cancelled' ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30' :
                      'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  }`}>
                  {event.status}
                </span>
              </div>
              <h2 id="public-event-title" className="text-base sm:text-lg font-bold text-[var(--text-primary)] tracking-tight mt-1 font-heading">
                {event.title}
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

        {/* Poster Image if available */}
        {event.poster_url && (
          <div className="w-full h-48 bg-zinc-950 overflow-hidden relative border-b border-[var(--border)]">
            <img
              src={event.poster_url}
              alt={event.title}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        {/* Modal Body */}
        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto text-xs font-mono">
          {/* Key Event Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded border border-[var(--border)] bg-[var(--surface-elevated)]">
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-[var(--primary-accent)] mt-0.5 shrink-0" />
              <div>
                <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Date</div>
                <div className="font-semibold text-[var(--text-primary)] text-xs mt-0.5">
                  {formattedDate}
                </div>
                {isMultiDay && (
                  <div className="text-[10px] text-[var(--text-muted)] mt-0.5">
                    Through {formattedEndDate}
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-[var(--primary-accent)] mt-0.5 shrink-0" />
              <div>
                <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Time</div>
                <div className="font-semibold text-[var(--text-primary)] text-xs mt-0.5">
                  {formattedTime}
                </div>
              </div>
            </div>

            <div className="sm:col-span-2 flex items-start gap-2.5 pt-2 border-t border-[var(--border)]">
              <MapPin className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
              <div>
                <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Location / Venue</div>
                <div className="font-bold text-[var(--text-primary)] text-xs mt-0.5">
                  {event.venue_name}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  Magsaysay
                </div>
              </div>
            </div>
          </div>

          {/* Description */}
          {event.description && (
            <div className="space-y-1.5 p-3.5 rounded border border-[var(--border)] bg-[var(--surface)]">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--text-primary)] font-heading uppercase tracking-wider">
                <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>Event Information & Guidelines</span>
              </div>
              <p className="text-xs text-[var(--text-primary)] font-sans leading-relaxed whitespace-pre-line">
                {event.description}
              </p>
            </div>
          )}

          {/* Community Notice */}
          <div className="p-3 rounded bg-[var(--primary-accent)]/5 border border-[var(--primary-accent)]/20 text-[11px] text-[var(--text-muted)] flex items-center justify-between">
            <span>Community Announcement • Magsaysay Events</span>
            <span className="font-bold text-[var(--primary-accent)]">FREE ADMISSION</span>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[var(--border)] bg-[var(--surface-elevated)] shrink-0">
          {onViewInCalendar ? (
            <button
              type="button"
              onClick={() => {
                onViewInCalendar(event);
                onClose();
              }}
              className="px-3 py-1.5 rounded text-xs font-medium border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--primary-accent)] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Calendar className="w-3.5 h-3.5 text-[var(--primary-accent)]" />
              <span>Show in Calendar</span>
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
