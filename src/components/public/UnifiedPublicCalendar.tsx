import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  X,
  Trophy,
  Gamepad2,
  Sparkles,
  Swords,
  Search,
  RotateCcw,
} from 'lucide-react';
import {
  fetchUnifiedCalendarEntries,
  type UnifiedCalendarEntry,
  type PublicCalendarFilterType,
  type PublicCalendarStatus
} from '../../lib/public-portal-service';
import { CalendarEntryDetailModal } from './CalendarEntryDetailModal';

export type CalendarViewMode = 'month' | 'week' | 'day';

interface UnifiedPublicCalendarProps {
  onOpenTournamentDetails?: (tournamentId: string) => void;
  onOpenEventDetails?: (eventId: string) => void;
}

export const UnifiedPublicCalendar: React.FC<UnifiedPublicCalendarProps> = ({
  onOpenTournamentDetails,
  onOpenEventDetails,
}) => {
  const [entries, setEntries] = useState<UnifiedCalendarEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');

  // Combined Category Filter state (Set of active filter types)
  const [selectedFilters, setSelectedFilters] = useState<Set<PublicCalendarFilterType>>(
    new Set(['event', 'sports_tournament', 'esports_tournament', 'match'])
  );

  const [statusFilter, setStatusFilter] = useState<'all' | PublicCalendarStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedEntry, setSelectedEntry] = useState<UnifiedCalendarEntry | null>(null);

  useEffect(() => {
    loadCalendarEntries();

    const handleDataChanged = () => {
      loadCalendarEntries();
    };

    window.addEventListener('magsaysay:events-updated', handleDataChanged);
    window.addEventListener('magsaysay:tournaments-updated', handleDataChanged);
    window.addEventListener('magsaysay:matches-updated', handleDataChanged);

    return () => {
      window.removeEventListener('magsaysay:events-updated', handleDataChanged);
      window.removeEventListener('magsaysay:tournaments-updated', handleDataChanged);
      window.removeEventListener('magsaysay:matches-updated', handleDataChanged);
    };
  }, []);

  const loadCalendarEntries = async () => {
    setIsLoading(true);
    try {
      const data = await fetchUnifiedCalendarEntries();
      setEntries(data);
    } catch (err) {
      console.error('Failed to load unified calendar:', err);
    } finally {
      setIsLoading(false);
    }
  };

  // Toggle individual filter types (allowing users to combine filters)
  const toggleFilter = (type: PublicCalendarFilterType) => {
    const next = new Set(selectedFilters);
    if (next.has(type)) {
      // Don't allow deselecting all
      if (next.size > 1) {
        next.delete(type);
      }
    } else {
      next.add(type);
    }
    setSelectedFilters(next);
  };

  const selectAllFilters = () => {
    setSelectedFilters(new Set(['event', 'sports_tournament', 'esports_tournament', 'match']));
    setStatusFilter('all');
    setSearchQuery('');
  };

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

  // Filter entries based on active combined categories, status, and search query
  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      // Category filter
      if (!selectedFilters.has(e.filterType)) return false;

      // Status filter
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchTitle = e.title.toLowerCase().includes(q);
        const matchCat = e.categoryLabel.toLowerCase().includes(q);
        const matchVenue = e.venueName.toLowerCase().includes(q);
        const matchTeams = e.details?.teams ? e.details.teams.toLowerCase().includes(q) : false;
        if (!matchTitle && !matchCat && !matchVenue && !matchTeams) return false;
      }

      return true;
    });
  }, [entries, selectedFilters, statusFilter, searchQuery]);

  // Checks if a given day intersects an entry's [startTime, endTime]
  const isEntryOnDay = (entry: UnifiedCalendarEntry, targetDate: Date) => {
    const dayStart = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 0, 0, 0);
    const dayEnd = new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate(), 23, 59, 59, 999);
    return entry.startTime <= dayEnd && entry.endTime >= dayStart;
  };

  // Month grid computation (supports multi-day spanning)
  const monthData = useMemo(() => {
    const year = currentDate.getFullYear();
    const month = currentDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const startDayIndex = firstDay.getDay(); // 0 is Sunday
    const daysInMonth = lastDay.getDate();

    const days: Array<{ date: Date; isCurrentMonth: boolean; entries: UnifiedCalendarEntry[] }> = [];

    // Prev month padding
    const prevMonthLastDay = new Date(year, month, 0).getDate();
    for (let i = startDayIndex - 1; i >= 0; i--) {
      const d = new Date(year, month - 1, prevMonthLastDay - i);
      days.push({ date: d, isCurrentMonth: false, entries: [] });
    }

    // Current month days
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      const dayEntries = filteredEntries.filter((e) => isEntryOnDay(e, d));
      days.push({ date: d, isCurrentMonth: true, entries: dayEntries });
    }

    // Next month padding to complete 35 or 42 cells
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

    const weekDays: Array<{ date: Date; entries: UnifiedCalendarEntry[] }> = [];
    for (let i = 0; i < 7; i++) {
      const current = new Date(startOfWeek);
      current.setDate(startOfWeek.getDate() + i);

      const dayEntries = filteredEntries.filter((e) => isEntryOnDay(e, current));
      weekDays.push({ date: current, entries: dayEntries });
    }
    return weekDays;
  }, [currentDate, filteredEntries]);

  // Day view computation
  const dayEntries = useMemo(() => {
    return filteredEntries.filter((e) => isEntryOnDay(e, currentDate));
  }, [currentDate, filteredEntries]);

  const monthYearTitle = currentDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const getCategoryColor = (filterType: PublicCalendarFilterType) => {
    switch (filterType) {
      case 'esports_tournament':
        return 'border-[var(--accent-esports)]/30 bg-[var(--accent-esports)]/10 text-[var(--accent-esports)]';
      case 'sports_tournament':
        return 'border-[var(--accent-sports)]/30 bg-[var(--accent-sports)]/10 text-[var(--accent-sports)]';
      case 'match':
        return 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400';
      case 'event':
      default:
        return 'border-[var(--accent-event)]/30 bg-[var(--accent-event)]/10 text-[var(--accent-event)]';
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 font-sans">
      {/* Calendar Header Card */}
      <div className="p-4 sm:p-5 rounded-lg bg-[var(--surface)] border border-[var(--border)] mb-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[var(--text-primary)] font-heading font-bold text-xl sm:text-2xl tracking-tight">
              <CalendarIcon className="w-5 h-5 text-[var(--primary-accent)]" />
              <span>Unified Events & Matches Calendar</span>
            </div>
            <p className="text-[var(--text-muted)] text-xs sm:text-sm mt-1 font-mono">
              Synchronized schedule of community events, sports, esports tournaments, and match fixtures.
            </p>
          </div>

          {/* View Mode Switcher */}
          <div className="flex items-center bg-[var(--canvas)] p-1 rounded border border-[var(--border)] self-start md:self-auto font-mono text-xs">
            {(['month', 'week', 'day'] as CalendarViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3 py-1.5 rounded font-semibold transition-colors cursor-pointer capitalize ${
                  viewMode === mode
                    ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] border border-[var(--border)] shadow-xs'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Multi-Select Category Filters & Status Filters */}
        <div className="mt-5 pt-4 border-t border-[var(--border)] space-y-3 font-mono text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Category Multi-select buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-bold mr-1">
                Categories:
              </span>

              <button
                type="button"
                onClick={() => toggleFilter('event')}
                className={`px-2.5 py-1 rounded text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selectedFilters.has('event')
                    ? 'bg-[var(--accent-event)] text-white border-[var(--accent-event)] shadow-xs'
                    : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:border-[var(--accent-event)]'
                }`}
              >
                <Sparkles className="w-3 h-3" />
                <span>Events</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFilter('sports_tournament')}
                className={`px-2.5 py-1 rounded text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selectedFilters.has('sports_tournament')
                    ? 'bg-[var(--accent-sports)] text-white border-[var(--accent-sports)] shadow-xs'
                    : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:border-[var(--accent-sports)]'
                }`}
              >
                <Trophy className="w-3 h-3" />
                <span>Sports Tournaments</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFilter('esports_tournament')}
                className={`px-2.5 py-1 rounded text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selectedFilters.has('esports_tournament')
                    ? 'bg-[var(--accent-esports)] text-white border-[var(--accent-esports)] shadow-xs'
                    : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:border-[var(--accent-esports)]'
                }`}
              >
                <Gamepad2 className="w-3 h-3" />
                <span>Esports Tournaments</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFilter('match')}
                className={`px-2.5 py-1 rounded text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  selectedFilters.has('match')
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:border-blue-500'
                }`}
              >
                <Swords className="w-3 h-3" />
                <span>Matches</span>
              </button>
            </div>

            {/* Status Dropdown & Clear */}
            <div className="flex items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-1 text-xs rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="scheduled">Scheduled</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
                <option value="postponed">Postponed</option>
              </select>

              <button
                type="button"
                onClick={selectAllFilters}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
                title="Reset Calendar Filters"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Quick Search in Calendar */}
          <div className="relative pt-1">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter calendar entries by keyword, team, or venue..."
              className="w-full pl-9 pr-4 py-1.5 text-xs rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary-accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* Date Navigator Bar */}
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-[var(--border)] font-mono text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrev}
              className="p-1.5 rounded border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--canvas)] text-[var(--text-primary)] transition-colors cursor-pointer"
              aria-label="Previous period"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleToday}
              className="px-3 py-1 rounded border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--canvas)] text-[var(--text-primary)] font-semibold transition-colors cursor-pointer"
            >
              Today
            </button>

            <button
              type="button"
              onClick={handleNext}
              className="p-1.5 rounded border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--canvas)] text-[var(--text-primary)] transition-colors cursor-pointer"
              aria-label="Next period"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="text-sm sm:text-base font-bold text-[var(--text-primary)] font-heading ml-2">
              {viewMode === 'day'
                ? currentDate.toLocaleDateString('en-US', { weekday: 'short', month: 'long', day: 'numeric', year: 'numeric' })
                : monthYearTitle}
            </div>
          </div>

          <div className="text-[11px] text-[var(--text-muted)]">
            Showing <strong>{filteredEntries.length}</strong> items
          </div>
        </div>
      </div>

      {/* Calendar Views */}
      {isLoading ? (
        <div className="p-12 text-center rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-mono text-[var(--text-muted)]">
          Loading calendar schedule...
        </div>
      ) : (
        <div>
          {/* VIEW 1: MONTH VIEW */}
          {viewMode === 'month' && (
            <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--surface)] shadow-xs">
              <div className="overflow-x-auto w-full">
                <div className="min-w-[620px]">
                  {/* Day Headers */}
                  <div className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface-elevated)] text-center text-[11px] font-mono font-bold text-[var(--text-muted)] uppercase tracking-wider py-2">
                    <div>Sun</div>
                    <div>Mon</div>
                    <div>Tue</div>
                    <div>Wed</div>
                    <div>Thu</div>
                    <div>Fri</div>
                    <div>Sat</div>
                  </div>

                  {/* Day Grid */}
                  <div className="grid grid-cols-7 divide-x divide-y divide-[var(--border)]">
                {monthData.map((dayObj, index) => {
                  const isToday =
                    dayObj.date.toDateString() === new Date().toDateString();

                  return (
                    <div
                      key={index}
                      className={`min-h-[105px] sm:min-h-[125px] p-1.5 flex flex-col justify-between transition-colors ${
                        dayObj.isCurrentMonth
                          ? 'bg-[var(--surface)]'
                          : 'bg-[var(--canvas)]/60 text-[var(--text-muted)] opacity-50'
                      } ${isToday ? 'ring-1 ring-[var(--primary-accent)]' : ''}`}
                    >
                      <div className="flex items-center justify-between text-[11px] font-mono mb-1">
                        <span
                          className={`w-5 h-5 rounded-full flex items-center justify-center font-bold ${
                            isToday
                              ? 'bg-[var(--primary-accent)] text-white shadow-xs'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {dayObj.date.getDate()}
                        </span>

                        {dayObj.entries.length > 0 && (
                          <span className="text-[10px] text-[var(--text-muted)] hidden sm:inline">
                            {dayObj.entries.length} {dayObj.entries.length === 1 ? 'item' : 'items'}
                          </span>
                        )}
                      </div>

                      {/* Entries Container */}
                      <div className="space-y-1 overflow-y-auto max-h-[85px] text-[10px] font-mono">
                        {dayObj.entries.slice(0, 3).map((entry) => (
                          <div
                            key={entry.id}
                            onClick={() => setSelectedEntry(entry)}
                            className={`p-1 rounded border truncate cursor-pointer transition-all hover:scale-[1.02] shadow-2xs ${getCategoryColor(
                              entry.filterType
                            )} ${entry.status === 'postponed' ? 'border-amber-500/50 bg-amber-500/20' : ''}`}
                            title={`${entry.title} (${entry.status})`}
                          >
                            <span className="font-bold mr-1">
                              {entry.status === 'postponed' ? '⚠️' : '•'}
                            </span>
                            <span>{entry.title}</span>
                          </div>
                        ))}

                        {dayObj.entries.length > 3 && (
                          <div
                            onClick={() => {
                              setCurrentDate(dayObj.date);
                              setViewMode('day');
                            }}
                            className="text-[10px] text-[var(--primary-accent)] hover:underline cursor-pointer font-bold pt-0.5 text-center"
                          >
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
        </div>
      )}

          {/* VIEW 2: WEEK VIEW */}
          {viewMode === 'week' && (
            <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--surface)] shadow-xs">
              <div className="overflow-x-auto w-full">
                <div className="min-w-[700px]">
                  <div className="grid grid-cols-7 divide-x divide-[var(--border)]">
                {weekData.map((dayObj, idx) => {
                  const isToday =
                    dayObj.date.toDateString() === new Date().toDateString();

                  return (
                    <div key={idx} className="min-h-[380px] flex flex-col">
                      <div
                        className={`p-2.5 text-center border-b border-[var(--border)] font-mono ${
                          isToday ? 'bg-[var(--primary-accent)]/10' : 'bg-[var(--surface-elevated)]'
                        }`}
                      >
                        <div className="text-[10px] uppercase font-bold text-[var(--text-muted)]">
                          {dayObj.date.toLocaleDateString('en-US', { weekday: 'short' })}
                        </div>
                        <div
                          className={`text-sm font-bold mt-0.5 ${
                            isToday ? 'text-[var(--primary-accent)]' : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {dayObj.date.getDate()}
                        </div>
                      </div>

                      <div className="p-2 space-y-1.5 flex-1 overflow-y-auto font-mono text-[11px]">
                        {dayObj.entries.length === 0 ? (
                          <div className="text-center text-[10px] text-[var(--text-muted)] pt-8">
                            No events
                          </div>
                        ) : (
                          dayObj.entries.map((entry) => (
                            <div
                              key={entry.id}
                              onClick={() => setSelectedEntry(entry)}
                              className={`p-2 rounded border cursor-pointer transition-all hover:scale-[1.02] space-y-1 shadow-2xs ${getCategoryColor(
                                entry.filterType
                              )}`}
                            >
                              <div className="text-[10px] font-bold uppercase truncate">
                                {entry.categoryLabel}
                              </div>
                              <div className="font-bold text-xs line-clamp-2">
                                {entry.title}
                              </div>
                              <div className="flex items-center gap-1 text-[10px] text-[var(--text-muted)]">
                                <Clock className="w-3 h-3" />
                                <span>
                                  {entry.isAllDay
                                    ? 'All Day'
                                    : entry.startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

          {/* VIEW 3: DAY VIEW */}
          {viewMode === 'day' && (
            <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--surface)] p-5 shadow-xs font-mono">
              <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
                <div>
                  <div className="text-xs text-[var(--text-muted)] uppercase tracking-wider font-bold">
                    Schedule for
                  </div>
                  <div className="text-lg font-bold text-[var(--text-primary)] font-heading">
                    {currentDate.toLocaleDateString('en-US', {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </div>
                </div>
                <div className="text-xs text-[var(--text-muted)]">
                  {dayEntries.length} {dayEntries.length === 1 ? 'activity scheduled' : 'activities scheduled'}
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {dayEntries.length === 0 ? (
                  <div className="p-12 text-center text-xs text-[var(--text-muted)]">
                    No community events, tournaments, or matches scheduled on this date.
                  </div>
                ) : (
                  dayEntries.map((entry) => (
                    <div
                      key={entry.id}
                      onClick={() => setSelectedEntry(entry)}
                      className={`p-4 rounded-lg border cursor-pointer hover:border-[var(--primary-accent)] transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs ${getCategoryColor(
                        entry.filterType
                      )}`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 text-[10px]">
                          <span className="font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--canvas)] border border-[var(--border)]">
                            {entry.categoryLabel}
                          </span>

                          <span className={`px-2 py-0.5 rounded font-bold uppercase ${
                            entry.status === 'completed' ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400' :
                            entry.status === 'ongoing' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400' :
                            entry.status === 'postponed' ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400' :
                            'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          }`}>
                            {entry.status}
                          </span>
                        </div>

                        <div className="font-bold text-sm text-[var(--text-primary)]">
                          {entry.title}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)] pt-1">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {entry.isAllDay
                              ? 'All Day'
                              : `${entry.startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${entry.endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                          </span>

                          <span className="flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                            <span>{entry.venueName}</span>
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="px-3 py-1.5 rounded text-xs font-semibold bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--text-primary)] hover:border-[var(--primary-accent)] transition-colors shrink-0 self-start sm:self-center"
                      >
                        View Full Details
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Selected Entry Detail Modal */}
      <CalendarEntryDetailModal
        isOpen={Boolean(selectedEntry)}
        entry={selectedEntry}
        onClose={() => setSelectedEntry(null)}
        onOpenTournamentDetails={onOpenTournamentDetails}
        onOpenEventDetails={onOpenEventDetails}
      />
    </div>
  );
};
