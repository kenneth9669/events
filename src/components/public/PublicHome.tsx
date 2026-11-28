import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles, Trophy, Gamepad2, Calendar, Swords, ArrowRight, MapPin, Clock, Search, ChevronRight, Award, X, Filter
} from 'lucide-react';
import {
  fetchPublicPortalOverview,
  searchPublicPortal,
  type PublicPortalOverview,
  type UnifiedSearchResult
} from '../../lib/public-portal-service';
import type { EventRow } from '../../lib/events-service';
import { PublicEventDetailModal } from './PublicEventDetailModal';
import { PublicTournamentDetailModal } from './PublicTournamentDetailModal';

interface PublicHomeProps {
  onNavigateTab: (tab: 'events' | 'tournaments' | 'calendar', searchParam?: string) => void;
}

export const PublicHome: React.FC<PublicHomeProps> = ({ onNavigateTab }) => {
  const [overview, setOverview] = useState<PublicPortalOverview | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<UnifiedSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [activeSearchCategory, setActiveSearchCategory] = useState<'all' | 'events' | 'sports' | 'esports'>('all');
  const [selectedEvent, setSelectedEvent] = useState<EventRow | null>(null);
  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(null);

  useEffect(() => {
    loadOverview();
  }, []);

  // Reactive unified search execution across events and tournaments
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    let isMounted = true;
    setIsSearching(true);

    const timer = setTimeout(async () => {
      try {
        const results = await searchPublicPortal(trimmed, 'all');
        if (isMounted) {
          setSearchResults(results);
          setIsSearching(false);
        }
      } catch (err) {
        console.error('Failed to execute public portal search:', err);
        if (isMounted) setIsSearching(false);
      }
    }, 120);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [searchQuery]);

  const loadOverview = async () => {
    try {
      const data = await fetchPublicPortalOverview();
      setOverview(data);
    } catch (err) {
      console.error('Failed to load portal overview:', err);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Search is handled reactively on the homepage; scroll results into view if submitted
    const el = document.getElementById('search-results-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setActiveSearchCategory('all');
    setSearchResults([]);
  };

  // Category counts and filtered results
  const allCount = searchResults.length;
  const eventsCount = useMemo(() => searchResults.filter((r) => r.type === 'event').length, [searchResults]);
  const sportsCount = useMemo(() => searchResults.filter((r) => r.type === 'tournament' && r.category === 'sports').length, [searchResults]);
  const esportsCount = useMemo(() => searchResults.filter((r) => r.type === 'tournament' && r.category === 'esports').length, [searchResults]);

  const filteredResults = useMemo(() => {
    if (activeSearchCategory === 'events') {
      return searchResults.filter((r) => r.type === 'event');
    }
    if (activeSearchCategory === 'sports') {
      return searchResults.filter((r) => r.type === 'tournament' && r.category === 'sports');
    }
    if (activeSearchCategory === 'esports') {
      return searchResults.filter((r) => r.type === 'tournament' && r.category === 'esports');
    }
    return searchResults;
  }, [searchResults, activeSearchCategory]);

  const isSearchActive = searchQuery.trim().length > 0;

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8 font-sans">
      {/* 1. Civic Hero Banner */}
      <section className="p-6 sm:p-8 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs relative overflow-hidden">
        <div className="max-w-3xl space-y-3 relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded text-xs font-mono font-bold tracking-wider uppercase bg-[var(--primary-accent)]/10 text-[var(--primary-accent)] border border-[var(--primary-accent)]/30">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Events, Sports & Esports Hub</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-[var(--text-primary)] font-heading tracking-tight leading-tight">
            Magsaysay Events & Tournament Portal
          </h1>

          <p className="text-xs sm:text-sm text-[var(--text-muted)] font-mono leading-relaxed">
            Welcome to the community portal for Magsaysay. Discover published community events, cheer for teams in traditional sports championships, track esports tournament brackets, and view match schedules in real-time.
          </p>

          {/* Quick Search Bar */}
          <form onSubmit={handleSearchSubmit} className="pt-2 flex flex-col sm:flex-row gap-2.5 max-w-xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search events, tournaments, teams, or sports..."
                className="w-full pl-10 pr-9 py-2.5 text-xs rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary-accent)] font-mono shadow-2xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Clear search"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded text-xs font-semibold bg-[var(--primary-accent)] text-white hover:opacity-90 transition-opacity font-mono cursor-pointer shrink-0 shadow-xs flex items-center justify-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Search Portal</span>
            </button>
          </form>
        </div>
      </section>

      {/* 1.5. Interactive Unified Search Results Section (Visible when searching) */}
      {isSearchActive && (
        <section
          id="search-results-section"
          className="p-5 sm:p-6 rounded-xl bg-[var(--surface)] border border-[var(--border)] shadow-xs space-y-4 animate-in fade-in duration-150"
        >
          {/* Search Results Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-[var(--primary-accent)]" />
              <h2 className="font-heading font-bold text-base sm:text-lg text-[var(--text-primary)] tracking-tight">
                Search Results
              </h2>
              <span className="text-xs font-mono text-[var(--text-muted)]">
                ({allCount} {allCount === 1 ? 'match' : 'matches'} for "<strong>{searchQuery}</strong>")
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClearSearch}
                className="text-xs font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)] px-2.5 py-1 rounded border border-[var(--border)] bg-[var(--canvas)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                <span>Clear Search</span>
              </button>
            </div>
          </div>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-bold mr-1 flex items-center gap-1">
              <Filter className="w-3 h-3" />
              <span>Filter:</span>
            </span>

            <button
              type="button"
              onClick={() => setActiveSearchCategory('all')}
              className={`px-3 py-1.5 rounded font-semibold transition-colors cursor-pointer border ${
                activeSearchCategory === 'all'
                  ? 'bg-[var(--primary-accent)] text-white border-[var(--primary-accent)] shadow-xs'
                  : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)]'
              }`}
            >
              All Results ({allCount})
            </button>

            <button
              type="button"
              onClick={() => setActiveSearchCategory('events')}
              className={`px-3 py-1.5 rounded font-semibold transition-colors cursor-pointer border flex items-center gap-1.5 ${
                activeSearchCategory === 'events'
                  ? 'bg-[var(--accent-event)] text-white border-[var(--accent-event)] shadow-xs'
                  : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sparkles className="w-3 h-3" />
              <span>Events ({eventsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSearchCategory('sports')}
              className={`px-3 py-1.5 rounded font-semibold transition-colors cursor-pointer border flex items-center gap-1.5 ${
                activeSearchCategory === 'sports'
                  ? 'bg-[var(--accent-sports)] text-white border-[var(--accent-sports)] shadow-xs'
                  : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Trophy className="w-3 h-3" />
              <span>Traditional Sports ({sportsCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSearchCategory('esports')}
              className={`px-3 py-1.5 rounded font-semibold transition-colors cursor-pointer border flex items-center gap-1.5 ${
                activeSearchCategory === 'esports'
                  ? 'bg-[var(--accent-esports)] text-white border-[var(--accent-esports)] shadow-xs'
                  : 'bg-[var(--canvas)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Gamepad2 className="w-3 h-3" />
              <span>Esports ({esportsCount})</span>
            </button>
          </div>

          {/* Results Grid or Empty State */}
          {isSearching ? (
            <div className="p-8 text-center rounded border border-[var(--border)] bg-[var(--canvas)] text-xs font-mono text-[var(--text-muted)]">
              Searching events and tournaments...
            </div>
          ) : filteredResults.length === 0 ? (
            <div className="p-8 sm:p-10 text-center rounded-lg border border-[var(--border)] bg-[var(--canvas)] space-y-3">
              <div className="w-12 h-12 rounded-full bg-[var(--surface-elevated)] border border-[var(--border)] flex items-center justify-center mx-auto text-[var(--text-muted)]">
                <Search className="w-6 h-6 opacity-60" />
              </div>
              <div className="space-y-1">
                <h3 className="font-heading font-bold text-base text-[var(--text-primary)]">
                  No activities found for "{searchQuery}"
                </h3>
                <p className="text-xs text-[var(--text-muted)] font-mono max-w-md mx-auto">
                  {activeSearchCategory !== 'all'
                    ? `No ${activeSearchCategory === 'events' ? 'events' : activeSearchCategory === 'sports' ? 'traditional sports tournaments' : 'esports tournaments'} matched your search. Try switching categories or clearing search.`
                    : 'We could not find any events or tournaments matching your search. Check for typos or try searching by sport (e.g. "Basketball", "Mobile Legends"), venue, or category.'}
                </p>
              </div>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2 font-mono text-xs">
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="px-4 py-2 rounded font-semibold bg-[var(--primary-accent)] text-white hover:opacity-90 transition-opacity cursor-pointer shadow-xs"
                >
                  Clear Search & View All
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('tournaments', searchQuery.trim())}
                  className="px-4 py-2 rounded font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Browse Tournaments Directory
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('events', searchQuery.trim())}
                  className="px-4 py-2 rounded font-medium border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-elevated)] text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Browse Events Directory
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredResults.map((item) => {
                const isTourn = item.type === 'tournament';
                const isEsports = item.category === 'esports';

                return (
                  <div
                    key={`${item.type}-${item.id}`}
                    onClick={() => {
                      if (isTourn) {
                        setSelectedTournamentId(item.id);
                      } else if (item.eventData) {
                        setSelectedEvent(item.eventData);
                      }
                    }}
                    className="group rounded-lg border border-[var(--border)] bg-[var(--canvas)] hover:border-[var(--primary-accent)] transition-all flex flex-col justify-between overflow-hidden shadow-xs cursor-pointer"
                  >
                    <div className="p-4 space-y-2.5">
                      {/* Result Type Badge & Status */}
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                        {isTourn ? (
                          <span
                            className={`px-2 py-0.5 rounded font-bold uppercase border flex items-center gap-1 ${
                              isEsports
                                ? 'bg-[var(--accent-esports)]/10 text-[var(--accent-esports)] border-[var(--accent-esports)]/30'
                                : 'bg-[var(--accent-sports)]/10 text-[var(--accent-sports)] border-[var(--accent-sports)]/30'
                            }`}
                          >
                            {isEsports ? <Gamepad2 className="w-3 h-3" /> : <Trophy className="w-3 h-3" />}
                            <span>{isEsports ? 'Esports Tournament' : 'Sports Tournament'}</span>
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded font-bold uppercase bg-[var(--accent-event)]/10 text-[var(--accent-event)] border border-[var(--accent-event)]/30 flex items-center gap-1">
                            <Sparkles className="w-3 h-3" />
                            <span>Community Event</span>
                          </span>
                        )}

                        <span
                          className={`px-2 py-0.5 rounded font-bold uppercase border ${
                            item.status === 'completed'
                              ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/30'
                              : item.status === 'ongoing'
                              ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/30'
                              : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>

                      {/* Title */}
                      <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)] font-heading group-hover:text-[var(--primary-accent)] transition-colors line-clamp-2">
                        {item.title}
                      </h3>

                      {/* Category / Sport Details */}
                      <div className="space-y-1 text-xs font-mono text-[var(--text-muted)]">
                        {isTourn ? (
                          <div className="text-[11px] font-semibold text-[var(--text-primary)] flex items-center gap-2">
                            <span>{item.sportType}</span>
                            <span>•</span>
                            <span className="capitalize">{item.format?.replace('_', ' ')}</span>
                            {item.teamsCount !== undefined && (
                              <>
                                <span>•</span>
                                <span>{item.teamsCount} Teams</span>
                              </>
                            )}
                          </div>
                        ) : (
                          <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                            {item.categoryLabel}
                          </div>
                        )}

                        <div className="flex items-center gap-1.5 text-[11px]">
                          <Calendar className="w-3.5 h-3.5 text-[var(--primary-accent)] shrink-0" />
                          <span>
                            {new Date(item.startDate).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                            {item.endDate &&
                              ` — ${new Date(item.endDate).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                              })}`}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-[11px]">
                          <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <span className="truncate">{item.venueName}</span>
                        </div>

                        {item.description && (
                          <p className="text-[11px] text-[var(--text-muted)] line-clamp-2 pt-1 border-t border-[var(--border)]">
                            {item.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Bottom Action Bar */}
                    <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-between text-xs font-mono">
                      <span className="text-[10px] text-[var(--text-muted)]">
                        {isTourn ? 'Championship Tournament' : 'Municipal Event'}
                      </span>
                      <span className="text-[var(--primary-accent)] font-semibold flex items-center gap-1">
                        View Details <ChevronRight className="w-3 h-3" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2. Key Municipal Statistics (KPIs) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-mono">
        <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="flex items-center justify-between text-[var(--text-muted)] mb-2">
            <span className="text-[11px] uppercase tracking-wider font-bold">Community Events</span>
            <Sparkles className="w-4 h-4 text-[var(--accent-event)]" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-heading">
            {overview?.kpis.publishedEventsCount ?? 0}
          </div>
          <div className="text-[10px] text-[var(--text-muted)] mt-1">Officially Published</div>
        </div>

        <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="flex items-center justify-between text-[var(--text-muted)] mb-2">
            <span className="text-[11px] uppercase tracking-wider font-bold">Tournaments</span>
            <Trophy className="w-4 h-4 text-[var(--accent-sports)]" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-heading">
            {(overview?.kpis.upcomingTournamentsCount ?? 0) + (overview?.kpis.ongoingTournamentsCount ?? 0)}
          </div>
          <div className="text-[10px] text-[var(--text-muted)] mt-1">Active & Upcoming</div>
        </div>

        <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="flex items-center justify-between text-[var(--text-muted)] mb-2">
            <span className="text-[11px] uppercase tracking-wider font-bold">Scheduled Matches</span>
            <Swords className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-heading">
            {overview?.kpis.scheduledMatchesCount ?? 0}
          </div>
          <div className="text-[10px] text-[var(--text-muted)] mt-1">Fixtures on Schedule</div>
        </div>

        <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs">
          <div className="flex items-center justify-between text-[var(--text-muted)] mb-2">
            <span className="text-[11px] uppercase tracking-wider font-bold">Completed</span>
            <Award className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-heading">
            {overview?.kpis.completedTournamentsCount ?? 0}
          </div>
          <div className="text-[10px] text-[var(--text-muted)] mt-1">Concluded Championships</div>
        </div>
      </section>

      {/* 3. Fast Access Banner to Unified Calendar */}
      <section className="p-4 sm:p-5 rounded-lg bg-[var(--primary-accent)]/10 border border-[var(--primary-accent)]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4 font-mono shadow-xs">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded bg-[var(--primary-accent)] text-white shadow-xs">
            <Calendar className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)] font-heading">
              Unified Events & Matches Calendar
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              View synchronized monthly, weekly, and daily agendas combining community events and sports/esports matches.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('calendar')}
          className="px-4 py-2 rounded text-xs font-semibold bg-[var(--primary-accent)] text-white hover:opacity-90 transition-opacity cursor-pointer shrink-0 flex items-center gap-1.5 shadow-xs"
        >
          <span>Open Calendar</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </section>

      {/* 4. Upcoming & Featured Community Events */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[var(--accent-event)]" />
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] font-heading">
              Published Community Events
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('events')}
            className="text-xs font-mono font-semibold text-[var(--primary-accent)] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View All Events</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {overview?.featuredEvents.length === 0 ? (
          <div className="p-8 text-center rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-mono text-[var(--text-muted)]">
            No published community events currently scheduled.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {overview?.featuredEvents.slice(0, 3).map((ev) => {
              const startDate = new Date(ev.start_time);
              const dateStr = startDate.toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });

              return (
                <div
                  key={ev.id}
                  onClick={() => setSelectedEvent(ev)}
                  className="group rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary-accent)] transition-all flex flex-col justify-between overflow-hidden shadow-xs cursor-pointer"
                >
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded font-bold uppercase bg-[var(--accent-event)]/10 text-[var(--accent-event)] border border-[var(--accent-event)]/30">
                        {ev.category}
                      </span>
                      <span className="px-2 py-0.5 rounded font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                        {ev.status}
                      </span>
                    </div>

                    <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)] font-heading group-hover:text-[var(--primary-accent)] transition-colors line-clamp-2">
                      {ev.title}
                    </h3>

                    <div className="space-y-1 text-xs font-mono text-[var(--text-muted)]">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[var(--primary-accent)] shrink-0" />
                        <span>{dateStr}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">{ev.venue_name}</span>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-between text-xs font-mono">
                    <span className="text-[10px] text-[var(--text-muted)]">Community Event</span>
                    <span className="text-[var(--primary-accent)] font-semibold flex items-center gap-1">
                      Details <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Ongoing & Upcoming Tournaments (Sports & Esports) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-[var(--accent-sports)]" />
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] font-heading">
              Championship Tournaments
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('tournaments')}
            className="text-xs font-mono font-semibold text-[var(--primary-accent)] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>View All Tournaments</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Sports Column */}
          <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border)] font-mono">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent-sports)] uppercase">
                <Trophy className="w-4 h-4" />
                <span>Traditional Sports</span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                {overview?.upcomingSportsTournaments.length} Active
              </span>
            </div>

            {overview?.upcomingSportsTournaments.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-[var(--text-muted)]">
                No active traditional sports tournaments.
              </div>
            ) : (
              <div className="space-y-2">
                {overview?.upcomingSportsTournaments.slice(0, 3).map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTournamentId(t.id)}
                    className="p-3 rounded border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent-sports)] transition-colors cursor-pointer flex items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs text-[var(--text-primary)] truncate">
                        {t.title}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] font-mono flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1">
                        <span>{t.sport_type}</span>
                        <span>•</span>
                        <span>{t.format.replace('_', ' ')}</span>
                        <span>•</span>
                        <span>{t.teams_count} Teams</span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 shrink-0">
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Esports Column */}
          <div className="p-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border)] font-mono">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--accent-esports)] uppercase">
                <Gamepad2 className="w-4 h-4" />
                <span>Esports Competitions</span>
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                {overview?.upcomingEsportsTournaments.length} Active
              </span>
            </div>

            {overview?.upcomingEsportsTournaments.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-[var(--text-muted)]">
                No active esports tournaments.
              </div>
            ) : (
              <div className="space-y-2">
                {overview?.upcomingEsportsTournaments.slice(0, 3).map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setSelectedTournamentId(t.id)}
                    className="p-3 rounded border border-[var(--border)] bg-[var(--surface-elevated)] hover:border-[var(--accent-esports)] transition-colors cursor-pointer flex items-center justify-between gap-3 shadow-2xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-xs text-[var(--text-primary)] truncate">
                        {t.title}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] font-mono flex flex-wrap items-center gap-x-1.5 gap-y-0.5 mt-1">
                        <span>{t.sport_type}</span>
                        <span>•</span>
                        <span>{t.format.replace('_', ' ')}</span>
                        <span>•</span>
                        <span>{t.teams_count} Teams</span>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/30 shrink-0">
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 6. Upcoming Match Fixtures */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Swords className="w-4 h-4 text-blue-500" />
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] font-heading">
              Upcoming Match Schedule
            </h2>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('calendar')}
            className="text-xs font-mono font-semibold text-[var(--primary-accent)] hover:underline flex items-center gap-1 cursor-pointer"
          >
            <span>Full Schedule in Calendar</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {overview?.upcomingMatches.length === 0 ? (
          <div className="p-8 text-center rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-mono text-[var(--text-muted)]">
            No upcoming matches scheduled currently.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {overview?.upcomingMatches.slice(0, 6).map((m) => {
              const timeStr = m.scheduled_time
                ? new Date(m.scheduled_time).toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Time TBD';

              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedTournamentId(m.tournament_id)}
                  className="p-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary-accent)] transition-colors cursor-pointer space-y-2 shadow-2xs font-mono"
                >
                  <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                    <span className="font-bold text-[var(--primary-accent)] truncate">
                      {m.tournament_title}
                    </span>
                    <span>{m.bracket_node_id || `Round ${m.round_number}`}</span>
                  </div>

                  <div className="text-xs font-bold text-[var(--text-primary)] flex items-center justify-between gap-2">
                    <span className="truncate">{m.team_a_name}</span>
                    <span className="text-[10px] text-[var(--text-muted)] font-normal">vs</span>
                    <span className="truncate text-right">{m.team_b_name}</span>
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)] pt-1 border-t border-[var(--border)]">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-[var(--primary-accent)]" />
                      <span>{timeStr}</span>
                    </div>
                    <div className="flex items-center gap-1 truncate max-w-[130px]">
                      <MapPin className="w-3 h-3 text-emerald-500 shrink-0" />
                      <span className="truncate">{m.venue_name}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Modals */}
      <PublicEventDetailModal
        isOpen={Boolean(selectedEvent)}
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onViewInCalendar={() => onNavigateTab('calendar')}
      />

      <PublicTournamentDetailModal
        isOpen={Boolean(selectedTournamentId)}
        tournamentId={selectedTournamentId}
        onClose={() => setSelectedTournamentId(null)}
      />
    </div>
  );
};
