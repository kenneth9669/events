import React, { useState, useMemo } from 'react';
import type { CalendarEntry, CalendarCategory, CalendarStatus } from '../lib/calendar-mapper';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Filter,
  X,
  Trophy,
  Gamepad2,
  Users,
} from 'lucide-react';

export type CalendarViewMode = 'month' | 'week' | 'day';

interface PublicCalendarProps {
  entries: CalendarEntry[];
  isLoading?: boolean;
}

export const PublicCalendar: React.FC<PublicCalendarProps> = ({ entries, isLoading = false }) => {
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [selectedCategory, setSelectedCategory] = useState<'all' | CalendarCategory>('all');
  const [selectedEntry, setSelectedEntry] = useState<CalendarEntry | null>(null);

  // Navigation handlers
  const handlePrev = () => {
    const d = new Date(currentDate);
    if (viewMode === 'month') {
      d.setMonth(d.getMonth() - 1);
    } else if (viewMode === 'week') {
      d.setDate(d.getDate() - 7);
    } else {
      d.setDate(d.getDate() - 1);
    }
    setCurrentDate(d);
  };

  const handleNext = () => {
    const d = new Date(currentDate);
    if (viewMode === 'month') {
      d.setMonth(d.getMonth() + 1);
    } else if (viewMode === 'week') {
      d.setDate(d.getDate() + 7);
    } else {
      d.setDate(d.getDate() + 1);
    }
    setCurrentDate(d);
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Filter entries
  const filteredEntries = useMemo(() => {
    if (selectedCategory === 'all') return entries;
    return entries.filter((e) => e.category === selectedCategory);
  }, [entries, selectedCategory]);

  // Status badge styling helper (Swiss Grid & Scorecard)
  const getStatusBadge = (status: CalendarStatus, label: string) => {
    switch (status) {
      case 'ongoing':
        return (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[4px] text-[11px] font-semibold border bg-[var(--status-ongoing-bg)] text-[var(--status-ongoing-text)] border-[var(--status-ongoing-border)] tracking-tight">
            <span
              className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0"
              style={{ backgroundColor: 'var(--status-ongoing-dot)' }}
            />
            <span>{label}</span>
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-medium border bg-[var(--status-completed-bg)] text-[var(--status-completed-text)] border-[var(--status-completed-border)] tracking-tight">
            {label}
          </span>
        );
      case 'scheduled':
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] text-[11px] font-medium border bg-[var(--status-scheduled-bg)] text-[var(--status-scheduled-text)] border-[var(--status-scheduled-border)] tracking-tight">
            {label}
          </span>
        );
    }
  };

  // Category pill helper (Swiss Grid & Scorecard)
  const getCategoryIcon = (category: CalendarCategory) => {
    switch (category) {
      case 'sports':
        return <Trophy className="w-3.5 h-3.5 text-[var(--accent-sports)]" />;
      case 'esports':
        return <Gamepad2 className="w-3.5 h-3.5 text-[var(--accent-esports)]" />;
      case 'event':
      default:
        return <Users className="w-3.5 h-3.5 text-[var(--accent-event)]" />;
    }
  };

  // Month grid computation
  const monthData = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const startDayIndex = firstDay.getDay(); // 0 is Sunday
    const daysInMonth = lastDay.getDate();

    const days: Array<{ date: Date; isCurrentMonth: boolean; entries: CalendarEntry[] }> = [];

    // Prev month padding
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayIndex - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      days.push({ date: d, isCurrentMonth: false, entries: [] });
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      const dayEntries = filteredEntries.filter((e) => {
        const eStart = new Date(e.startTime);
        return (
          eStart.getFullYear() === year &&
          eStart.getMonth() === month &&
          eStart.getDate() === day
        );
      });
      days.push({ date: d, isCurrentMonth: true, entries: dayEntries });
    }

    // Next month padding to fill 35 or 42 cells
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(year, month + 1, i);
      days.push({ date: d, isCurrentMonth: false, entries: [] });
    }

    return days;
  }, [currentDate, filteredEntries]);

  // Week view computation
  const weekData = useMemo(() => {
    const d = new Date(currentDate);
    const day = d.getDay();
    const startOfWeek = new Date(d);
    startOfWeek.setDate(d.getDate() - day);

    const weekDays: Array<{ date: Date; entries: CalendarEntry[] }> = [];
    for (let i = 0; i < 7; i++) {
      const current = new Date(startOfWeek);
      current.setDate(startOfWeek.getDate() + i);

      const dayEntries = filteredEntries.filter((e) => {
        const eStart = new Date(e.startTime);
        return (
          eStart.getFullYear() === current.getFullYear() &&
          eStart.getMonth() === current.getMonth() &&
          eStart.getDate() === current.getDate()
        );
      });
      weekDays.push({ date: current, entries: dayEntries });
    }
    return weekDays;
  }, [currentDate, filteredEntries]);

  // Day view computation
  const dayEntries = useMemo(() => {
    return filteredEntries.filter((e) => {
      const eStart = new Date(e.startTime);
      return (
        eStart.getFullYear() === currentDate.getFullYear() &&
        eStart.getMonth() === currentDate.getMonth() &&
        eStart.getDate() === currentDate.getDate()
      );
    });
  }, [currentDate, filteredEntries]);

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Header & Controls Card */}
      <div className="bg-[var(--surface)] rounded-[4px] border border-[var(--border)] p-4 sm:p-5 mb-6 transition-colors shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[var(--text-primary)] font-heading font-bold text-xl sm:text-2xl tracking-tight">
              <CalendarIcon className="w-5 h-5 text-[var(--primary-accent)]" />
              <span>Public Events & Tournaments Calendar</span>
            </div>
            <p className="text-[var(--text-muted)] text-xs sm:text-sm mt-1">
              Official schedule of Magsaysay City community events, sports, and esports matches.
            </p>
          </div>

          {/* View Mode Buttons */}
          <div className="flex items-center bg-[var(--canvas)] p-1 rounded-[4px] border border-[var(--border)] self-start md:self-auto">
            <button
              onClick={() => setViewMode('month')}
              className={`px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors cursor-pointer border ${
                viewMode === 'month'
                  ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border)] font-semibold shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-transparent'
              }`}
            >
              Month
            </button>
            <button
              onClick={() => setViewMode('week')}
              className={`px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors cursor-pointer border ${
                viewMode === 'week'
                  ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border)] font-semibold shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-transparent'
              }`}
            >
              Week
            </button>
            <button
              onClick={() => setViewMode('day')}
              className={`px-3 py-1.5 rounded-[4px] text-xs font-medium transition-colors cursor-pointer border ${
                viewMode === 'day'
                  ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border-[var(--border)] font-semibold shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] border-transparent'
              }`}
            >
              Day
            </button>
          </div>
        </div>

        {/* Date Navigator & Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-5 pt-4 border-t border-[var(--border)]">
          <div className="flex items-center gap-2">
            <button
              onClick={handlePrev}
              aria-label="Previous Period"
              className="p-1.5 rounded-[4px] border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={handleToday}
              className="px-3 py-1 text-xs font-medium text-[var(--text-primary)] border border-[var(--border)] rounded-[4px] bg-[var(--surface-elevated)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
            >
              Today
            </button>
            <button
              onClick={handleNext}
              aria-label="Next Period"
              className="p-1.5 rounded-[4px] border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="font-heading font-bold text-sm sm:text-base text-[var(--text-primary)] ml-2">
              {currentDate.toLocaleDateString('en-US', {
                month: 'long',
                year: 'numeric',
                ...(viewMode === 'day' ? { day: 'numeric' } : {}),
              })}
            </span>
          </div>

          {/* Category Filters */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <Filter className="w-3.5 h-3.5 text-[var(--text-muted)] mr-1" />
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-2.5 py-1 rounded-[4px] text-xs font-medium transition-colors cursor-pointer border ${
                selectedCategory === 'all'
                  ? 'bg-[var(--text-primary)] text-[var(--canvas)] border-[var(--text-primary)] font-semibold'
                  : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)]'
              }`}
            >
              All Categories
            </button>
            <button
              onClick={() => setSelectedCategory('event')}
              className={`px-2.5 py-1 rounded-[4px] text-xs font-medium transition-colors cursor-pointer border ${
                selectedCategory === 'event'
                  ? 'bg-[var(--accent-event)] text-white border-[var(--accent-event)] font-semibold'
                  : 'bg-[var(--accent-event-bg)] text-[var(--accent-event)] border-[var(--accent-event-border)]'
              }`}
            >
              Events
            </button>
            <button
              onClick={() => setSelectedCategory('sports')}
              className={`px-2.5 py-1 rounded-[4px] text-xs font-medium transition-colors cursor-pointer border ${
                selectedCategory === 'sports'
                  ? 'bg-[var(--accent-sports)] text-white border-[var(--accent-sports)] font-semibold'
                  : 'bg-[var(--accent-sports-bg)] text-[var(--accent-sports)] border-[var(--accent-sports-border)]'
              }`}
            >
              Sports
            </button>
            <button
              onClick={() => setSelectedCategory('esports')}
              className={`px-2.5 py-1 rounded-[4px] text-xs font-medium transition-colors cursor-pointer border ${
                selectedCategory === 'esports'
                  ? 'bg-[var(--accent-esports)] text-white border-[var(--accent-esports)] font-semibold'
                  : 'bg-[var(--accent-esports-bg)] text-[var(--accent-esports)] border-[var(--accent-esports-border)]'
              }`}
            >
              Esports
            </button>
          </div>
        </div>
      </div>

      {/* Main View Grid Area */}
      {isLoading ? (
        <div className="bg-[var(--surface)] rounded-[4px] border border-[var(--border)] p-12 text-center text-[var(--text-muted)]">
          <div
            className="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin mx-auto mb-3"
            style={{
              borderColor: 'var(--border)',
              borderTopColor: 'var(--primary-accent)',
            }}
          />
          <div className="micro-label">Loading calendar schedules...</div>
        </div>
      ) : (
        <div className="bg-[var(--surface-elevated)] rounded-[4px] border border-[var(--border)] overflow-hidden shadow-xs transition-colors">
          {/* MONTH VIEW - Horizontal scroll container for mobile responsiveness */}
          {viewMode === 'month' && (
            <div className="overflow-x-auto">
              <div className="min-w-[640px]">
                <div className="grid grid-cols-7 bg-[var(--surface)] border-b border-[var(--border)] text-center py-2 text-[var(--text-muted)] micro-label">
                  <span>Sun</span>
                  <span>Mon</span>
                  <span>Tue</span>
                  <span>Wed</span>
                  <span>Thu</span>
                  <span>Fri</span>
                  <span>Sat</span>
                </div>
                <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-[var(--border)]">
                  {monthData.map((dayObj, idx) => {
                    const isToday =
                      new Date().toDateString() === dayObj.date.toDateString();
                    return (
                      <div
                        key={idx}
                        className={`min-h-[105px] sm:min-h-[120px] p-1.5 sm:p-2 transition-colors ${
                          !dayObj.isCurrentMonth
                            ? 'bg-[var(--surface)]/40 text-[var(--text-muted)]/50'
                            : 'bg-[var(--canvas)] text-[var(--text-primary)]'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span
                            className={`text-xs font-semibold font-mono tabular-nums inline-flex items-center justify-center w-6 h-6 rounded-[4px] ${
                              isToday
                                ? 'bg-[var(--primary-accent)] text-white'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {dayObj.date.getDate()}
                          </span>
                          {dayObj.entries.length > 0 && (
                            <span className="micro-label text-[9px] text-[var(--text-muted)] font-mono tabular-nums">
                              {dayObj.entries.length} items
                            </span>
                          )}
                        </div>

                        {/* Entries preview */}
                        <div className="space-y-1 overflow-y-auto max-h-[80px]">
                          {dayObj.entries.slice(0, 3).map((entry) => (
                            <button
                              key={entry.id}
                              onClick={() => setSelectedEntry(entry)}
                              className="w-full text-left p-1 rounded-[4px] text-[11px] font-medium truncate flex items-center gap-1 hover:border-[var(--primary-accent)] transition-all bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] cursor-pointer"
                            >
                              <span className="shrink-0">
                                {getCategoryIcon(entry.category)}
                              </span>
                              <span className="truncate">{entry.title}</span>
                            </button>
                          ))}
                          {dayObj.entries.length > 3 && (
                            <div className="micro-label text-[9px] text-[var(--primary-accent)] pl-1">
                              +{dayObj.entries.length - 3} more
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* WEEK VIEW - Horizontal scroll container for mobile responsiveness */}
          {viewMode === 'week' && (
            <div className="overflow-x-auto divide-y divide-[var(--border)]">
              <div className="min-w-[700px]">
                <div className="grid grid-cols-7 bg-[var(--surface)] border-b border-[var(--border)] text-center py-2 micro-label text-[var(--text-muted)]">
                  {weekData.map((d, i) => (
                    <div key={i}>
                      <span>
                        {d.date.toLocaleDateString('en-US', { weekday: 'short' })}
                      </span>{' '}
                      <span className="font-mono tabular-nums text-[var(--text-primary)]">
                        {d.date.getDate()}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 divide-x divide-[var(--border)] min-h-[400px]">
                  {weekData.map((col, idx) => (
                    <div key={idx} className="p-2 space-y-2 bg-[var(--canvas)]">
                      {col.entries.length === 0 ? (
                        <p className="micro-label text-[10px] text-[var(--text-muted)] text-center mt-6">
                          No entries
                        </p>
                      ) : (
                        col.entries.map((entry) => (
                          <div
                            key={entry.id}
                            onClick={() => setSelectedEntry(entry)}
                            className="cursor-pointer p-2 rounded-[4px] border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary-accent)] transition-all"
                          >
                            <div className="flex items-center justify-between gap-1 mb-1">
                              {getStatusBadge(entry.status, entry.statusLabel)}
                              {getCategoryIcon(entry.category)}
                            </div>
                            <h4 className="text-xs font-semibold text-[var(--text-primary)] line-clamp-2">
                              {entry.title}
                            </h4>
                            <div className="text-[10px] text-[var(--text-muted)] mt-1 flex items-center gap-1 font-mono tabular-nums">
                              <Clock className="w-3 h-3 text-[var(--text-muted)]" />
                              <span>
                                {entry.startTime.toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* DAY VIEW */}
          {viewMode === 'day' && (
            <div className="p-4 sm:p-6 bg-[var(--canvas)]">
              <h3 className="text-sm sm:text-base font-heading font-bold text-[var(--text-primary)] mb-4 flex items-center gap-2">
                <span>
                  Schedules for{' '}
                  {currentDate.toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
                <span className="micro-label text-xs text-[var(--text-muted)]">
                  ({dayEntries.length} items)
                </span>
              </h3>

              {dayEntries.length === 0 ? (
                <div className="text-center py-12 text-[var(--text-muted)] text-xs font-medium">
                  No events, tournaments, or matches scheduled for this date.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {dayEntries.map((entry) => (
                    <div
                      key={entry.id}
                      onClick={() => setSelectedEntry(entry)}
                      className="py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer hover:bg-[var(--surface)]/80 px-3 rounded-[4px] transition-colors"
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-1 p-2 rounded-[4px] bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)]">
                          {getCategoryIcon(entry.category)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 mb-1 flex-wrap">
                            <span className="micro-label text-[10px] text-[var(--text-muted)]">
                              {entry.categoryLabel}
                            </span>
                            {getStatusBadge(entry.status, entry.statusLabel)}
                          </div>
                          <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                            {entry.title}
                          </h4>
                          <div className="flex items-center gap-4 text-xs text-[var(--text-muted)] mt-1.5 flex-wrap font-mono tabular-nums">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                              {entry.startTime.toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}{' '}
                              -{' '}
                              {entry.endTime.toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {entry.venueName && (
                              <span className="flex items-center gap-1 font-sans">
                                <MapPin className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                                {entry.venueName}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <button className="text-xs font-semibold text-[var(--primary-accent)] hover:underline self-end sm:self-center cursor-pointer">
                        View Details &rarr;
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* DETAIL MODAL (Swiss Grid Scorecard Modal) */}
      {selectedEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-100">
          <div className="bg-[var(--surface-elevated)] text-[var(--text-primary)] rounded-[4px] border border-[var(--border)] max-w-lg w-full p-5 sm:p-6 shadow-xs animate-in zoom-in-95 duration-100">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[var(--border)]">
              <div className="flex items-center gap-2 flex-wrap">
                {getCategoryIcon(selectedEntry.category)}
                <span className="micro-label text-[10px] text-[var(--text-muted)]">
                  {selectedEntry.categoryLabel}
                </span>
                {getStatusBadge(selectedEntry.status, selectedEntry.statusLabel)}
              </div>
              <button
                onClick={() => setSelectedEntry(null)}
                aria-label="Close dialog"
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] p-1 rounded-[4px] hover:bg-[var(--surface)] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <h3 className="text-base sm:text-lg font-heading font-bold text-[var(--text-primary)]">
                {selectedEntry.title}
              </h3>

              <div className="space-y-2 text-xs text-[var(--text-muted)]">
                <div className="flex items-center gap-2 font-mono tabular-nums">
                  <Clock className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  <span>
                    {selectedEntry.startTime.toLocaleDateString('en-US', {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                    {' | '}
                    {selectedEntry.startTime.toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}{' '}
                    -{' '}
                    {selectedEntry.endTime.toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                {selectedEntry.venueName && (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <span className="text-[var(--text-primary)]">
                      {selectedEntry.venueName}
                      {selectedEntry.details?.venueAddress
                        ? ` (${selectedEntry.details.venueAddress})`
                        : ''}
                    </span>
                  </div>
                )}
              </div>

              {/* Match / Tournament Specific Info (Scorecard Box) */}
              {selectedEntry.details && (
                <div className="bg-[var(--surface)] rounded-[4px] p-3 border border-[var(--border)] space-y-1.5 text-xs">
                  {selectedEntry.details.teams && (
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">Matchup: </span>
                      <span className="text-[var(--text-muted)]">{selectedEntry.details.teams}</span>
                    </div>
                  )}
                  {selectedEntry.details.score && (
                    <div className="font-mono tabular-nums">
                      <span className="font-semibold text-[var(--text-primary)]">Final Score: </span>
                      <span className="font-bold text-[var(--primary-accent)]">
                        {selectedEntry.details.score}
                      </span>
                    </div>
                  )}
                  {selectedEntry.details.format && (
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">Format: </span>
                      <span className="text-[var(--text-muted)]">{selectedEntry.details.format}</span>
                    </div>
                  )}
                  {selectedEntry.details.roundNumber && (
                    <div>
                      <span className="font-semibold text-[var(--text-primary)]">Round: </span>
                      <span className="text-[var(--text-muted)]">
                        Round {selectedEntry.details.roundNumber} (Match #{selectedEntry.details.matchNumber})
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Description */}
              {selectedEntry.description && (
                <div className="pt-2">
                  <h5 className="micro-label text-[10px] text-[var(--text-muted)] mb-1">
                    DESCRIPTION & GUIDELINES
                  </h5>
                  <p className="text-xs text-[var(--text-primary)] whitespace-pre-line leading-relaxed">
                    {selectedEntry.description}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-5 pt-3 border-t border-[var(--border)] flex justify-end">
              <button
                onClick={() => setSelectedEntry(null)}
                className="px-4 py-1.5 bg-[var(--text-primary)] text-[var(--canvas)] hover:opacity-90 text-xs font-semibold rounded-[4px] transition-opacity cursor-pointer"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
