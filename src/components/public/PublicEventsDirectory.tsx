import React, { useState, useEffect } from 'react';
import {
  Search, Calendar, MapPin, Sparkles, X, ChevronRight, AlertCircle, RefreshCw
} from 'lucide-react';
import { fetchPublicEvents } from '../../lib/public-portal-service';
import type { EventRow } from '../../lib/events-service';
import { PublicEventDetailModal } from './PublicEventDetailModal';

interface PublicEventsDirectoryProps {
  initialSearchQuery?: string;
  onNavigateToCalendar?: (event?: EventRow) => void;
}

export const PublicEventsDirectory: React.FC<PublicEventsDirectoryProps> = ({
  initialSearchQuery = '',
  onNavigateToCalendar,
}) => {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>(initialSearchQuery);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [dateRange, setDateRange] = useState<'all' | 'today' | 'this_week' | 'this_month' | 'upcoming' | 'completed'>('all');
  const [selectedEvent, setSelectedEvent] = useState<EventRow | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState<boolean>(false);

  useEffect(() => {
    loadEvents();
  }, [selectedCategory, dateRange]);

  const loadEvents = async () => {
    setIsLoading(true);
    try {
      const data = await fetchPublicEvents({
        category: selectedCategory,
        dateRange,
        searchQuery,
      });
      setEvents(data);
    } catch (err) {
      console.error('Failed to load public events:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadEvents();
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setDateRange('all');
  };

  const hasActiveFilters = searchQuery.trim() !== '' || selectedCategory !== 'all' || dateRange !== 'all';

  // Categories extracted from events
  const categories = ['all', 'Cultural', 'Civic', 'Sports', 'Environmental', 'Youth', 'Health'];

  return (
    <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 font-sans">
      {/* Page Header */}
      <div className="mb-8 space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--accent-event)]">
          <Sparkles className="w-4 h-4" />
          <span>Magsaysay Events Directory</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-heading tracking-tight">
          Community Events
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-2xl">
          Explore published cultural celebrations, forums, festivals, and community programs across Magsaysay.
        </p>
      </div>

      {/* Search & Filters Bar */}
      <div className="p-5 sm:p-6 rounded-xl bg-[var(--surface)] border border-[var(--border)] mb-8 space-y-4 shadow-xs">
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search event title, venue, category, or keywords..."
              className="w-full pl-10 pr-9 py-2.5 text-xs sm:text-sm rounded-md border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary-accent)] shadow-xs transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as any)}
              className="px-3.5 py-2.5 text-xs sm:text-sm rounded-md border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] focus:outline-hidden focus:border-[var(--primary-accent)] cursor-pointer shadow-xs min-h-[40px]"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="this_week">This Week</option>
              <option value="this_month">This Month</option>
              <option value="upcoming">Upcoming & Ongoing</option>
              <option value="completed">Past Events</option>
            </select>

            <button
              type="submit"
              className="px-4 py-2 rounded text-xs font-semibold bg-[var(--primary-accent)] text-white hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5 font-mono shadow-xs"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Filter</span>
            </button>
          </div>
        </form>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs font-mono">
          <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider mr-1 shrink-0">
            Category:
          </span>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer shrink-0 border ${selectedCategory.toLowerCase() === cat.toLowerCase()
                ? 'bg-[var(--accent-event)] text-white border-[var(--accent-event)] font-semibold shadow-xs'
                : 'bg-[var(--surface-elevated)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text-primary)] hover:border-[var(--accent-event)]'
                }`}
            >
              {cat === 'all' ? 'All Categories' : cat}
            </button>
          ))}
        </div>

        {/* Active Filter Indicators */}
        {hasActiveFilters && (
          <div className="flex items-center justify-between pt-2 border-t border-[var(--border)] text-xs font-mono">
            <div className="flex items-center gap-2 text-[var(--text-muted)]">
              <span>Active Filters:</span>
              {searchQuery && (
                <span className="px-2 py-0.5 rounded bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)]">
                  "{searchQuery}"
                </span>
              )}
              {selectedCategory !== 'all' && (
                <span className="px-2 py-0.5 rounded bg-[var(--canvas)] border border-[var(--border)] text-[var(--accent-event)]">
                  {selectedCategory}
                </span>
              )}
              {dateRange !== 'all' && (
                <span className="px-2 py-0.5 rounded bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)]">
                  {dateRange.replace('_', ' ')}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleClearFilters}
              className="text-xs text-[var(--primary-accent)] hover:underline cursor-pointer flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Reset Filters</span>
            </button>
          </div>
        )}
      </div>

      {/* Events Grid */}
      {isLoading ? (
        <div className="p-12 text-center rounded border border-[var(--border)] bg-[var(--surface)] text-xs font-mono text-[var(--text-muted)]">
          Loading published events directory...
        </div>
      ) : events.length === 0 ? (
        <div className="p-12 text-center rounded-lg border border-[var(--border)] bg-[var(--surface)] space-y-3 font-mono">
          <AlertCircle className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
          <div className="text-base font-bold text-[var(--text-primary)] font-heading">
            No Published Events Found
          </div>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
            {hasActiveFilters
              ? 'No published events match your selected filters. Try clearing your search query or selecting a different category.'
              : 'There are currently no active or upcoming published community events.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-4 py-1.5 rounded text-xs font-semibold border border-[var(--border)] bg-[var(--surface-elevated)] hover:bg-[var(--surface)] text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Clear All Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {events.map((e) => {
            const startDate = new Date(e.start_time);
            const dateStr = startDate.toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });
            const timeStr = startDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            return (
              <div
                key={e.id}
                onClick={() => {
                  setSelectedEvent(e);
                  setIsDetailOpen(true);
                }}
                className="group rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--primary-accent)] transition-all flex flex-col justify-between overflow-hidden shadow-xs cursor-pointer hover:shadow-md"
              >
                <div>
                  {/* Poster thumbnail if present */}
                  {e.poster_url && (
                    <div className="w-full h-36 bg-zinc-900 overflow-hidden relative border-b border-[var(--border)]">
                      <img
                        src={e.poster_url}
                        alt={e.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  )}

                  <div className="p-4 space-y-2.5">
                    {/* Top Badges */}
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="px-2 py-0.5 rounded font-bold uppercase tracking-wider bg-[var(--accent-event)]/10 text-[var(--accent-event)] border border-[var(--accent-event)]/30">
                        {e.category}
                      </span>

                      <span className={`px-2 py-0.5 rounded font-bold uppercase ${e.status === 'ongoing' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30' :
                        e.status === 'completed' ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30' :
                          e.status === 'cancelled' ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/30' :
                            'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                        }`}>
                        {e.status}
                      </span>
                    </div>

                    {/* Title */}
                    <h3 className="font-bold text-sm sm:text-base text-[var(--text-primary)] font-heading group-hover:text-[var(--primary-accent)] transition-colors line-clamp-2">
                      {e.title}
                    </h3>

                    {/* Metadata */}
                    <div className="space-y-1 text-xs font-mono text-[var(--text-muted)] pt-1">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[var(--primary-accent)] shrink-0" />
                        <span>{dateStr} • {timeStr}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        <span className="truncate">{e.venue_name}</span>
                      </div>
                    </div>

                    {/* Description Excerpt */}
                    {e.description && (
                      <p className="text-xs text-[var(--text-muted)] line-clamp-2 font-sans pt-1">
                        {e.description}
                      </p>
                    )}
                  </div>
                </div>

                {/* Footer Action */}
                <div className="px-4 py-2.5 border-t border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-between text-xs font-mono">
                  <span className="text-[11px] text-[var(--text-muted)]">Official Public Event</span>
                  <div className="flex items-center gap-1 text-[var(--primary-accent)] font-semibold group-hover:translate-x-0.5 transition-transform">
                    <span>View Details</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Event Details Modal */}
      <PublicEventDetailModal
        isOpen={isDetailOpen}
        event={selectedEvent}
        onClose={() => setIsDetailOpen(false)}
        onViewInCalendar={onNavigateToCalendar}
      />
    </div>
  );
};
