import React, { useState, useEffect, useMemo, useRef } from 'react';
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
  CalendarCheck2,
} from 'lucide-react';
import {
  fetchUnifiedCalendarEntries,
  type UnifiedCalendarEntry,
  type PublicCalendarFilterType,
  type PublicCalendarStatus,
} from '../../lib/public-portal-service';
import { CalendarEntryDetailModal } from './CalendarEntryDetailModal';
import { CalendarItemLogo } from '../ui/CalendarItemLogo';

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
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');

  // Combined Category Filter state (Set of active filter types)
  const [selectedFilters, setSelectedFilters] = useState<Set<PublicCalendarFilterType>>(
    new Set(['event', 'sports_tournament', 'esports_tournament', 'match'])
  );

  const [statusFilter, setStatusFilter] = useState<'all' | PublicCalendarStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedEntry, setSelectedEntry] = useState<UnifiedCalendarEntry | null>(null);

  const selectedDateSectionRef = useRef<HTMLDivElement>(null);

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
    const now = new Date();
    setCurrentDate(now);
    setSelectedDate(now);
  };

  // Filter entries based on active combined categories, status, and search query
  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (!selectedFilters.has(e.filterType)) return false;
      if (statusFilter !== 'all' && e.status !== statusFilter) return false;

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

  // Entries for the currently selected date
  const selectedDateEntries = useMemo(() => {
    return filteredEntries.filter((e) => isEntryOnDay(e, selectedDate));
  }, [selectedDate, filteredEntries]);

  const monthYearTitle = currentDate.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  const formattedSelectedDate = selectedDate.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const handleDateCellClick = (date: Date) => {
    setSelectedDate(date);
    // On small screens, smoothly scroll to the date schedule section
    if (window.innerWidth < 768 && selectedDateSectionRef.current) {
      selectedDateSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleOpenItem = (entry: UnifiedCalendarEntry) => {
    if (entry.sourceType === 'event' && onOpenEventDetails) {
      onOpenEventDetails(entry.sourceId);
    } else if (
      (entry.sourceType === 'sports_tournament' || entry.sourceType === 'esports_tournament') &&
      onOpenTournamentDetails
    ) {
      onOpenTournamentDetails(entry.sourceId);
    } else {
      setSelectedEntry(entry);
    }
  };

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 font-sans">
      {/* Calendar Header Card */}
      <div className="p-4 sm:p-6 rounded-lg bg-[var(--surface)] border border-[var(--border)] mb-6 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 text-[var(--text-primary)] font-heading font-bold text-xl sm:text-2xl tracking-tight">
              <CalendarIcon className="w-6 h-6 text-[var(--primary-accent)] shrink-0" />
              <span>Unified Events & Matches Calendar</span>
            </div>
            <p className="text-[var(--text-muted)] text-xs sm:text-sm mt-1">
              Interactive civic calendar of community events, sports, esports tournaments, and match fixtures.
            </p>
          </div>

          {/* View Mode Switcher */}
          <div className="flex items-center bg-[var(--canvas)] p-1 rounded-md border border-[var(--border)] self-start md:self-auto text-xs font-semibold">
            {(['month', 'week', 'day'] as CalendarViewMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-3.5 py-1.5 rounded transition-all cursor-pointer capitalize ${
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

        {/* Category Filters & Search Controls */}
        <div className="mt-5 pt-4 border-t border-[var(--border)] space-y-3.5 text-xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Category Multi-select buttons */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-bold mr-1">
                Filter:
              </span>

              <button
                type="button"
                onClick={() => toggleFilter('event')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
                  selectedFilters.has('event')
                    ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                    : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:border-blue-400'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Events</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFilter('sports_tournament')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
                  selectedFilters.has('sports_tournament')
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:border-emerald-400'
                }`}
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>Sports Tournaments</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFilter('esports_tournament')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
                  selectedFilters.has('esports_tournament')
                    ? 'bg-purple-600 text-white border-purple-600 shadow-xs'
                    : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:border-purple-400'
                }`}
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span>Esports Tournaments</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFilter('match')}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition-all cursor-pointer ${
                  selectedFilters.has('match')
                    ? 'bg-sky-600 text-white border-sky-600 shadow-xs'
                    : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:border-sky-400'
                }`}
              >
                <Swords className="w-3.5 h-3.5" />
                <span>Matches</span>
              </button>
            </div>

            {/* Status Dropdown & Reset */}
            <div className="flex items-center gap-2 self-start lg:self-auto">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                aria-label="Filter by activity status"
                className="px-3 py-1.5 text-xs rounded-md border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer focus:outline-none focus:border-[var(--primary-accent)]"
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
                className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
                title="Reset Calendar Filters"
                aria-label="Reset all calendar filters"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Search Field */}
          <div className="relative pt-1">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search calendar entries by title, sport, venue, or team..."
              className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm rounded-md border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--primary-accent)] transition-all shadow-xs"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5"
                aria-label="Clear search query"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Date Navigator Bar */}
        <div className="flex items-center justify-between mt-4 pt-3.5 border-t border-[var(--border)] text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrev}
              className="p-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--canvas)] text-[var(--text-primary)] transition-colors cursor-pointer shadow-xs"
              aria-label="Previous period"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleToday}
              className="px-3 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--canvas)] text-[var(--text-primary)] font-semibold transition-colors cursor-pointer shadow-xs"
            >
              Today
            </button>

            <button
              type="button"
              onClick={handleNext}
              className="p-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--canvas)] text-[var(--text-primary)] transition-colors cursor-pointer shadow-xs"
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

          <div className="text-[11px] text-[var(--text-muted)] hidden sm:block">
            Showing <strong>{filteredEntries.length}</strong> items
          </div>
        </div>
      </div>

      {/* Calendar Views */}
      {isLoading ? (
        <div className="p-12 text-center rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--text-muted)]">
          Loading calendar schedule...
        </div>
      ) : (
        <div className="space-y-6">
          {/* VIEW 1: MONTH VIEW */}
          {viewMode === 'month' && (
            <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--surface)] shadow-xs">
              <div className="overflow-x-auto w-full">
                <div className="min-w-[640px]">
                  {/* Day Headers */}
                  <div className="grid grid-cols-7 border-b border-[var(--border)] bg-[var(--surface-elevated)] text-center text-[11px] font-bold text-[var(--text-muted)] uppercase tracking-wider py-2.5">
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
                      const isSelected =
                        dayObj.date.toDateString() === selectedDate.toDateString();

                      return (
                        <div
                          key={index}
                          onClick={() => handleDateCellClick(dayObj.date)}
                          className={`min-h-[105px] sm:min-h-[120px] p-2 flex flex-col justify-between transition-all cursor-pointer ${
                            dayObj.isCurrentMonth
                              ? isSelected
                                ? 'bg-blue-50/60 dark:bg-blue-950/30 ring-2 ring-inset ring-[var(--primary-accent)]'
                                : 'bg-[var(--surface)] hover:bg-[var(--canvas)]/80'
                              : 'bg-[var(--canvas)]/50 text-[var(--text-muted)] opacity-50'
                          } ${isToday && !isSelected ? 'ring-1 ring-inset ring-[var(--primary-accent)]/50' : ''}`}
                        >
                          <div className="flex items-center justify-between text-xs mb-1.5">
                            <span
                              className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs ${
                                isToday
                                  ? 'bg-[var(--primary-accent)] text-white shadow-xs'
                                  : isSelected
                                  ? 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-200'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {dayObj.date.getDate()}
                            </span>

                            {dayObj.entries.length > 0 && (
                              <span className="text-[10px] text-[var(--text-muted)] font-medium">
                                {dayObj.entries.length}
                              </span>
                            )}
                          </div>

                          {/* Logos Container — Visual Scan Layout */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {dayObj.entries.slice(0, 3).map((entry) => (
                              <div
                                key={entry.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedDate(dayObj.date);
                                  setSelectedEntry(entry);
                                }}
                                className="cursor-pointer transition-transform hover:scale-110 focus:outline-none"
                              >
                                <CalendarItemLogo item={entry} size="sm" showCategoryBadge />
                              </div>
                            ))}

                            {dayObj.entries.length > 3 && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDateCellClick(dayObj.date);
                                }}
                                className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--primary-accent)] hover:border-[var(--primary-accent)] transition-all"
                                title={`+${dayObj.entries.length - 3} more activities`}
                              >
                                +{dayObj.entries.length - 3}
                              </button>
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
                      const isSelected =
                        dayObj.date.toDateString() === selectedDate.toDateString();

                      return (
                        <div
                          key={idx}
                          onClick={() => handleDateCellClick(dayObj.date)}
                          className={`min-h-[380px] flex flex-col cursor-pointer transition-colors ${
                            isSelected ? 'bg-blue-50/30 dark:bg-blue-950/20' : ''
                          }`}
                        >
                          <div
                            className={`p-3 text-center border-b border-[var(--border)] ${
                              isToday
                                ? 'bg-[var(--primary-accent)]/10'
                                : isSelected
                                ? 'bg-blue-100/50 dark:bg-blue-900/30'
                                : 'bg-[var(--surface-elevated)]'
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

                          <div className="p-2 space-y-2 flex-1 overflow-y-auto text-xs">
                            {dayObj.entries.length === 0 ? (
                              <div className="text-center text-[11px] text-[var(--text-muted)] pt-8">
                                No events
                              </div>
                            ) : (
                              dayObj.entries.map((entry) => (
                                <div
                                  key={entry.id}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenItem(entry);
                                  }}
                                  className="p-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary-accent)] hover:shadow-xs transition-all cursor-pointer flex items-start gap-2"
                                >
                                  <CalendarItemLogo item={entry} size="sm" showCategoryBadge />
                                  <div className="min-w-0 flex-1">
                                    <div className="font-semibold text-xs text-[var(--text-primary)] line-clamp-2">
                                      {entry.title}
                                    </div>
                                    <div className="flex items-center gap-1 text-[10px] text-[var(--text-muted)] mt-1">
                                      <Clock className="w-3 h-3 shrink-0" />
                                      <span>
                                        {entry.isAllDay
                                          ? 'All Day'
                                          : entry.startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                      </span>
                                    </div>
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
            <div className="border border-[var(--border)] rounded-lg overflow-hidden bg-[var(--surface)] p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between pb-4 border-b border-[var(--border)]">
                <div>
                  <div className="text-xs text-[var(--text-muted)] uppercase tracking-wider font-bold">
                    Schedule for
                  </div>
                  <div className="text-lg sm:text-xl font-bold text-[var(--text-primary)] font-heading mt-0.5">
                    {currentDate.toLocaleDateString('en-US', {
                      weekday: 'long',
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </div>
                </div>
                <div className="text-xs text-[var(--text-muted)] font-medium">
                  {dayEntries.length} {dayEntries.length === 1 ? 'activity' : 'activities'}
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {dayEntries.length === 0 ? (
                  <div className="p-12 text-center text-xs text-[var(--text-muted)]">
                    No community events, tournaments, or matches scheduled on this date.
                  </div>
                ) : (
                  dayEntries.map((entry) => (
                    <div
                      key={entry.id}
                      onClick={() => handleOpenItem(entry)}
                      className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--primary-accent)] hover:shadow-xs transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <CalendarItemLogo item={entry} size="md" showCategoryBadge />
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-[10px]">
                            <span className="font-semibold px-2 py-0.5 rounded-full bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)]">
                              {entry.categoryLabel}
                            </span>
                            <span className="px-2 py-0.5 rounded-full font-semibold uppercase bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-muted)]">
                              {entry.status}
                            </span>
                          </div>

                          <div className="font-bold text-sm sm:text-base text-[var(--text-primary)]">
                            {entry.title}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)] pt-0.5">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-[var(--primary-accent)]" />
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
                      </div>

                      <button
                        type="button"
                        className="px-4 py-2 rounded-md text-xs font-semibold bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)] hover:border-[var(--primary-accent)] transition-colors shrink-0 self-start sm:self-center cursor-pointer shadow-xs"
                      >
                        View Full Details
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* SELECTED DATE DETAILS SECTION (Month & Week Views) */}
          {viewMode !== 'day' && (
            <div
              ref={selectedDateSectionRef}
              className="p-5 sm:p-6 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs transition-all"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-[var(--border)]">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                    <CalendarCheck2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Scheduled for
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] font-heading">
                      {formattedSelectedDate}
                    </h3>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-muted)]">
                    {selectedDateEntries.length} {selectedDateEntries.length === 1 ? 'item' : 'items'} scheduled
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setCurrentDate(selectedDate);
                      setViewMode('day');
                    }}
                    className="px-3 py-1 text-xs font-semibold rounded-md bg-[var(--surface-elevated)] border border-[var(--border)] text-[var(--primary-accent)] hover:border-[var(--primary-accent)] transition-all cursor-pointer shadow-xs"
                  >
                    Open in Day View
                  </button>
                </div>
              </div>

              {selectedDateEntries.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <div className="w-12 h-12 mx-auto rounded-full bg-[var(--canvas)] border border-[var(--border)] flex items-center justify-center text-[var(--text-muted)]">
                    <CalendarIcon className="w-6 h-6 opacity-60" />
                  </div>
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    No activities scheduled for this date
                  </h4>
                  <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
                    There are no community events, tournaments, or matches scheduled on this day. Click another date on the calendar or explore upcoming listings.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {selectedDateEntries.map((entry) => (
                    <div
                      key={entry.id}
                      onClick={() => handleOpenItem(entry)}
                      className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--primary-accent)] hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <CalendarItemLogo item={entry} size="md" showCategoryBadge />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-[10px] mb-1">
                            <span className="font-semibold px-2 py-0.5 rounded-full bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)]">
                              {entry.categoryLabel}
                            </span>
                            <span className="px-2 py-0.5 rounded-full font-semibold uppercase bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-muted)]">
                              {entry.status}
                            </span>
                          </div>

                          <h4 className="font-bold text-sm text-[var(--text-primary)] line-clamp-2">
                            {entry.title}
                          </h4>

                          <div className="space-y-0.5 text-xs text-[var(--text-muted)] mt-1.5">
                            <div className="flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[var(--primary-accent)] shrink-0" />
                              <span>
                                {entry.isAllDay
                                  ? 'All Day Schedule'
                                  : `${entry.startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} - ${entry.endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
                              </span>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              <span className="truncate">{entry.venueName}</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-xs">
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {entry.details?.format || 'Scheduled Activity'}
                        </span>
                        <span className="font-semibold text-[var(--primary-accent)] hover:underline flex items-center gap-1">
                          View Details &rarr;
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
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
