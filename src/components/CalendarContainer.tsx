import React, { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import {
  mapEventToCalendarEntry,
  mapTournamentToCalendarEntry,
  mapMatchToCalendarEntry,
  type CalendarEntry,
  type EventRow,
  type TournamentRow,
  type MatchRow,
} from '../lib/calendar-mapper';
import { SAMPLE_CALENDAR_ENTRIES } from '../lib/calendar-fixtures';
import { fetchPublishedEvents } from '../lib/events-service';
import { fetchPublishedTournaments } from '../lib/tournaments-service';
import { PublicCalendar } from './PublicCalendar';
import { AlertCircle, Database, EyeOff } from 'lucide-react';

export const CalendarContainer: React.FC = () => {
  const [entries, setEntries] = useState<CalendarEntry[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isUsingFixtures, setIsUsingFixtures] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [forceEmptyInDev, setForceEmptyInDev] = useState<boolean>(false);

  const fetchCalendarData = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
      const isPlaceholder = !supabaseUrl || supabaseUrl.includes('placeholder');

      if (isPlaceholder) {
        if (import.meta.env.DEV) {
          // In development placeholder mode, query local published events and tournaments (strictly excludes drafts)
          const [{ data: publishedEvents }, { data: publishedTournaments }] = await Promise.all([
            fetchPublishedEvents(),
            fetchPublishedTournaments(),
          ]);
          const liveEventEntries: CalendarEntry[] = (publishedEvents || []).map(mapEventToCalendarEntry);
          const liveTourneyEntries: CalendarEntry[] = (publishedTournaments || []).map((t) =>
            mapTournamentToCalendarEntry(t)
          );
          const matchFixtures = SAMPLE_CALENDAR_ENTRIES.filter((e) => e.sourceType === 'match');
          setEntries([...liveEventEntries, ...liveTourneyEntries, ...matchFixtures]);
          setIsUsingFixtures(true);
        } else {
          setEntries([]);
          setIsUsingFixtures(false);
          setErrorMessage('Official calendar service is currently unconfigured in this environment.');
        }
        setIsLoading(false);
        return;
      }

      // Query published events from live Supabase
      const { data: eventsData, error: eventsError } = await supabase
        .from('events')
        .select('*')
        .eq('publication_status', 'published');

      if (eventsError) throw eventsError;

      // Query published tournaments
      const { data: tourneysData, error: tourneysError } = await supabase
        .from('tournaments')
        .select('*, venues(name)')
        .eq('publication_status', 'published');

      if (tourneysError) throw tourneysError;

      // Query published matches with joined tournament and team details
      const { data: matchesData, error: matchesError } = await supabase
        .from('matches')
        .select(`
          *,
          tournaments!inner(title, sport_type, publication_status),
          team_a:teams!matches_team_a_id_fkey(name),
          team_b:teams!matches_team_b_id_fkey(name),
          venues(name, address)
        `)
        .eq('publication_status', 'published')
        .eq('tournaments.publication_status', 'published');

      if (matchesError) throw matchesError;

      const eventEntries: CalendarEntry[] = (eventsData || []).map((e: EventRow) =>
        mapEventToCalendarEntry(e)
      );

      const tourneyEntries: CalendarEntry[] = (tourneysData || []).map(
        (t: TournamentRow & { venues?: { name: string } | null }) =>
          mapTournamentToCalendarEntry(t, t.venues?.name)
      );

      const matchEntries: CalendarEntry[] = (matchesData || []).map((m: unknown) =>
        mapMatchToCalendarEntry(m as MatchRow)
      );

      const liveEntries = [...eventEntries, ...tourneyEntries, ...matchEntries];

      if (liveEntries.length > 0) {
        setEntries(liveEntries);
        setIsUsingFixtures(false);
      } else {
        // Zero records returned from live database
        if (import.meta.env.DEV) {
          const [{ data: publishedEvents }, { data: publishedTournaments }] = await Promise.all([
            fetchPublishedEvents(),
            fetchPublishedTournaments(),
          ]);
          const liveEventEntries = (publishedEvents || []).map(mapEventToCalendarEntry);
          const liveTourneyEntries = (publishedTournaments || []).map((t) =>
            mapTournamentToCalendarEntry(t)
          );
          const matchFixtures = SAMPLE_CALENDAR_ENTRIES.filter((e) => e.sourceType === 'match');
          setEntries([...liveEventEntries, ...liveTourneyEntries, ...matchFixtures]);
          setIsUsingFixtures(true);
        } else {
          // In production, NEVER substitute fixtures for empty city records
          setEntries([]);
          setIsUsingFixtures(false);
        }
      }
    } catch (err: unknown) {
      console.warn('Live calendar database query error:', err);

      if (import.meta.env.DEV) {
        // In development mode, provide fallback fixtures with clear notice
        const [{ data: publishedEvents }, { data: publishedTournaments }] = await Promise.all([
          fetchPublishedEvents().catch(() => ({ data: [] })),
          fetchPublishedTournaments().catch(() => ({ data: [] })),
        ]);
        const liveEventEntries = (publishedEvents || []).map(mapEventToCalendarEntry);
        const liveTourneyEntries = (publishedTournaments || []).map((t) =>
          mapTournamentToCalendarEntry(t)
        );
        const matchFixtures = SAMPLE_CALENDAR_ENTRIES.filter((e) => e.sourceType === 'match');
        const combined = [...liveEventEntries, ...liveTourneyEntries, ...matchFixtures];
        setEntries(combined.length > 0 ? combined : SAMPLE_CALENDAR_ENTRIES);
        setIsUsingFixtures(true);
      } else {
        // In production, display an error message and NEVER mask database failures with demo fixtures
        setEntries([]);
        setIsUsingFixtures(false);
        setErrorMessage('Unable to load official calendar records from database at this time.');
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCalendarData();

    const handleEventsUpdated = () => {
      fetchCalendarData();
    };

    const handleTournamentsUpdated = () => {
      fetchCalendarData();
    };

    window.addEventListener('magsaysay:events-updated', handleEventsUpdated);
    window.addEventListener('magsaysay:tournaments-updated', handleTournamentsUpdated);
    return () => {
      window.removeEventListener('magsaysay:events-updated', handleEventsUpdated);
      window.removeEventListener('magsaysay:tournaments-updated', handleTournamentsUpdated);
    };
  }, [fetchCalendarData]);

  const activeEntries = (import.meta.env.DEV && forceEmptyInDev) ? [] : entries;

  return (
    <div>
      {/* Dev-only notice banner */}
      {isUsingFixtures && import.meta.env.DEV && (
        <div className="max-w-7xl mx-auto px-4 mb-4">
          <div className="p-3 bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] text-xs rounded-[4px] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[var(--primary-accent)] shrink-0" />
              <span>
                <strong>Development Fixture Mode:</strong> Displaying representative local events and schedules for UI inspection (zero published records in local DB or offline).
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setForceEmptyInDev(!forceEmptyInDev)}
                className="px-2.5 py-1 text-[11px] font-medium rounded-[4px] border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-primary)] hover:border-[var(--primary-accent)] flex items-center gap-1 cursor-pointer transition-colors"
              >
                <EyeOff className="w-3 h-3" />
                {forceEmptyInDev ? 'Restore Demo Fixtures' : 'Test Production Empty View'}
              </button>
              <span className="micro-label text-[10px] text-[var(--primary-accent)] bg-[var(--surface-elevated)] px-2 py-0.5 rounded-[4px] border border-[var(--border)]">
                DEV ONLY
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Production error alert banner */}
      {errorMessage && (
        <div className="max-w-7xl mx-auto px-4 mb-4">
          <div className="p-3.5 bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs rounded-[4px] flex items-center gap-2.5 shadow-xs">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {/* Empty State Banner when 0 records exist and not loading */}
      {!isLoading && !errorMessage && activeEntries.length === 0 && (
        <div className="max-w-7xl mx-auto px-4 mb-4">
          <div className="p-6 bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] text-xs rounded-[4px] text-center">
            <span className="inline-block px-2 py-0.5 mb-2 rounded-[4px] micro-label bg-[var(--canvas)] text-[var(--text-muted)] border border-[var(--border)]">
              NO PUBLISHED RECORDS
            </span>
            <p className="font-bold text-sm text-[var(--text-primary)] font-heading mb-1">
              No Published Records Available
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              There are currently no active or upcoming published events, tournaments, or matches scheduled.
            </p>
          </div>
        </div>
      )}

      <PublicCalendar entries={activeEntries} isLoading={isLoading} />
    </div>
  );
};
