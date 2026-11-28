import { supabase } from './supabase';
import type { Database } from '../types/database';
import {
  type MatchRow,
  getLocalMatchesStore,
  setLocalMatchesStore
} from './bracket-service';
import {
  getLocalTournamentsStore,
  getLocalTeamsStore,
  isLiveSupabaseAvailable
} from './tournaments-service';
import { SAMPLE_DASHBOARD_EVENTS } from './dashboard-fixtures';
import { intervalsOverlap, calculateEndTime } from './schedule-conflict';

export { calculateEndTime };
export {
  validateMatchDeletionEligibility,
  deleteMatchMistake,
  type MatchDeletionEligibility,
  type DeleteMatchMistakeInput
} from './retention';

export type VenueRow = Database['public']['Tables']['venues']['Row'];

export interface ScheduleFormData {
  match_id: string;
  tournament_id: string;
  venue_id: string | null;
  scheduled_date: string; // YYYY-MM-DD
  scheduled_start_time: string; // HH:MM
  estimated_duration_minutes: number;
  reason?: string;
}

export interface ScheduleConflictInfo {
  conflict_type: 'VENUE_OVERLAP' | 'VENUE_EVENT_OVERLAP' | 'TEAM_A_BUSY' | 'TEAM_B_BUSY' | 'INVALID_TIME';
  conflicting_id?: string;
  conflicting_title: string;
  venue_name?: string;
  team_name?: string;
  start_time: string;
  end_time: string;
  message: string;
}

export interface MatchScheduleItem extends MatchRow {
  tournament_title: string;
  sport_type: string;
  discipline_category: 'sports' | 'esports';
  team_a_name: string;
  team_b_name: string;
  venue_name: string;
  venue_address: string;
  is_unscheduled: boolean;
  has_conflict?: boolean;
  conflicts?: ScheduleConflictInfo[];
}

export interface MatchFilterOptions {
  tournament_id?: string;
  venue_id?: string;
  status?: 'all' | 'needs_scheduling' | 'scheduled' | 'postponed' | 'completed';
  date?: string; // YYYY-MM-DD
  searchQuery?: string;
}

// Canonical city venues
export const CANONICAL_VENUES: VenueRow[] = [
  {
    id: '11111111-1111-1111-1111-111111111001',
    name: 'Magsaysay City Gymnasium',
    address: 'Rizal St., Poblacion, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: '11111111-1111-1111-1111-111111111002',
    name: 'Youth Cyber Hub',
    address: 'Youth Development Center 2F, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: '11111111-1111-1111-1111-111111111003',
    name: 'Magsaysay Sports Complex Court B',
    address: 'Sports Complex, Barangay San Isidro, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: '11111111-1111-1111-1111-111111111004',
    name: 'Municipal Football Field',
    address: 'Poblacion East Athletic Grounds, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: '11111111-1111-1111-1111-111111111005',
    name: 'Magsaysay Municipal Plaza',
    address: 'Plaza Grounds, Poblacion, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: '11111111-1111-1111-1111-111111111006',
    name: 'Barangay Baywalk Park',
    address: 'Coastal Highway, Barangay Poblacion, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: '11111111-1111-1111-1111-111111111007',
    name: 'Civic Center Auditorium',
    address: 'City Hall Complex, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  // Legacy fixture aliases
  {
    id: 'v-1',
    name: 'Magsaysay Municipal Plaza',
    address: 'Plaza Grounds, Poblacion, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'v-4',
    name: 'Magsaysay City Gymnasium',
    address: 'Rizal St., Poblacion, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'v-5',
    name: 'Youth Cyber Hub',
    address: 'Youth Development Center 2F, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'v-6',
    name: 'Magsaysay Sports Complex Court B',
    address: 'Sports Complex, Barangay San Isidro, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
  {
    id: 'v-7',
    name: 'Municipal Football Field',
    address: 'Poblacion East Athletic Grounds, Magsaysay City',
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  },
];

let localVenuesStore: VenueRow[] = [...CANONICAL_VENUES];

export function getLocalVenuesStore(): VenueRow[] {
  return localVenuesStore;
}

export function resetLocalVenuesStore(custom?: VenueRow[]) {
  localVenuesStore = custom ? [...custom] : [...CANONICAL_VENUES];
}

/**
 * Fetch all available venues.
 */
export async function fetchVenues(): Promise<{ data: VenueRow[]; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      // Deduplicate by name for clean dropdown display
      const seen = new Set<string>();
      const unique = localVenuesStore.filter((v) => {
        if (seen.has(v.name)) return false;
        seen.add(v.name);
        return true;
      });
      return { data: unique, error: null };
    }

    const { data, error } = await supabase.from('venues').select('*').order('name');
    if (error || !data || data.length === 0) {
      return { data: localVenuesStore.slice(0, 7), error: null };
    }
    return { data, error: null };
  } catch (err: unknown) {
    return { data: localVenuesStore.slice(0, 7), error: err instanceof Error ? err.message : null };
  }
}

/**
 * Resolve venue name and address by venue_id.
 */
export function resolveVenueInfo(venueId: string | null | undefined): { name: string; address: string } {
  if (!venueId) {
    return { name: 'Unassigned Venue', address: 'Pending assignment' };
  }
  const venue = localVenuesStore.find((v) => v.id === venueId);
  if (venue) {
    return { name: venue.name, address: venue.address };
  }
  return { name: `Venue (${venueId.substring(0, 8)})`, address: 'Magsaysay' };
}

/**
 * Find or create a venue by name.
 * If a venue with a matching name exists (case-insensitive), returns it.
 * Otherwise creates a new venue entry and persists to DB / local store.
 */
export async function getOrCreateVenue(
  venueName: string,
  venueAddress?: string
): Promise<{ id: string; name: string; address: string }> {
  const trimmed = venueName.trim();
  if (!trimmed) {
    return { id: '', name: '', address: '' };
  }

  // Check in-memory store first
  const existingLocal = localVenuesStore.find(
    (v) => v.name.trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (existingLocal) {
    return { id: existingLocal.id, name: existingLocal.name, address: existingLocal.address };
  }

  if (isLiveSupabaseAvailable()) {
    try {
      const { data: matched } = await (supabase.from('venues') as any)
        .select('*')
        .ilike('name', trimmed)
        .limit(1)
        .maybeSingle();

      if (matched) {
        if (!localVenuesStore.some((v) => v.id === matched.id)) {
          localVenuesStore.push(matched);
        }
        return { id: matched.id, name: matched.name, address: matched.address };
      }

      const { data: created, error } = await (supabase.from('venues') as any)
        .insert({
          name: trimmed,
          address: venueAddress?.trim() || 'Magsaysay',
        })
        .select()
        .single();

      if (!error && created) {
        localVenuesStore.push(created);
        return { id: created.id, name: created.name, address: created.address };
      }
    } catch {
      // Fall through to local generation
    }
  }

  // Create local venue
  const nowIso = new Date().toISOString();
  const newVenue: VenueRow = {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `venue-${Date.now()}`,
    name: trimmed,
    address: venueAddress?.trim() || 'Magsaysay',
    created_at: nowIso,
    updated_at: nowIso,
  };
  localVenuesStore.push(newVenue);
  return { id: newVenue.id, name: newVenue.name, address: newVenue.address };
}

/**
 * Combines date (YYYY-MM-DD) and time (HH:MM) into an ISO string.
 */
export function combineDateTimeToIso(dateStr: string, timeStr: string): string {
  const [year, month, day] = dateStr.split('-').map(Number);
  const [hour, minute] = timeStr.split(':').map(Number);
  const d = new Date(year, month - 1, day, hour, minute, 0, 0);
  return d.toISOString();
}

/**
 * Client & Server Conflict Detection Engine
 * Strictly enforces half-open interval overlap [start, end)
 */
export function detectScheduleConflicts(
  targetMatchId: string,
  _targetTournamentId: string,
  venueId: string | null,
  teamAId: string | null,
  teamBId: string | null,
  startIso: string,
  durationMinutes: number,
  matchesPool?: MatchRow[]
): ScheduleConflictInfo[] {
  const conflicts: ScheduleConflictInfo[] = [];

  const startDate = new Date(startIso);
  if (isNaN(startDate.getTime())) {
    conflicts.push({
      conflict_type: 'INVALID_TIME',
      conflicting_title: 'Invalid Date',
      start_time: startIso,
      end_time: startIso,
      message: 'Specified start time is not a valid timestamp.',
    });
    return conflicts;
  }

  if (durationMinutes <= 0) {
    conflicts.push({
      conflict_type: 'INVALID_TIME',
      conflicting_title: 'Invalid Duration',
      start_time: startIso,
      end_time: startIso,
      message: 'Estimated duration must be strictly greater than 0 minutes.',
    });
    return conflicts;
  }

  const endDate = calculateEndTime(startDate, durationMinutes);
  if (endDate <= startDate) {
    conflicts.push({
      conflict_type: 'INVALID_TIME',
      conflicting_title: 'Invalid Time Interval',
      start_time: startIso,
      end_time: endDate.toISOString(),
      message: 'End time must be strictly after start time.',
    });
    return conflicts;
  }

  const targetInterval = { start: startDate, end: endDate };
  const allMatches = matchesPool || getLocalMatchesStore();
  const allTournaments = getLocalTournamentsStore();
  const allTeams = getLocalTeamsStore();

  const tournsMap = new Map(allTournaments.map((t) => [t.id, t.title]));
  const teamsMap = new Map(allTeams.map((tm) => [tm.id, tm.name]));

  // 1. Venue Conflicts against other active matches
  if (venueId) {
    const venueMatches = allMatches.filter((m) => {
      if (m.id === targetMatchId) return false;
      if (m.venue_id !== venueId) return false;
      if (!m.scheduled_time) return false;
      // Exclude completed, cancelled, and postponed matches
      if (m.status === 'completed' || m.status === 'cancelled' || m.status === 'postponed') {
        return false;
      }
      return true;
    });

    for (const m of venueMatches) {
      const mStart = new Date(m.scheduled_time!);
      const mEnd = m.scheduled_end_time
        ? new Date(m.scheduled_end_time)
        : calculateEndTime(mStart, m.estimated_duration_minutes || 120);

      // Half-open interval overlap [start, end)
      if (intervalsOverlap(targetInterval, { start: mStart, end: mEnd })) {
        const tournTitle = tournsMap.get(m.tournament_id) || 'Tournament';
        const nodeLabel = m.bracket_node_id || `#${m.match_number}`;
        const venueName = resolveVenueInfo(venueId).name;

        conflicts.push({
          conflict_type: 'VENUE_OVERLAP',
          conflicting_id: m.id,
          conflicting_title: `${tournTitle} (${nodeLabel})`,
          venue_name: venueName,
          start_time: mStart.toISOString(),
          end_time: mEnd.toISOString(),
          message: `Venue "${venueName}" is already booked for ${nodeLabel} in "${tournTitle}" from ${mStart.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} to ${mEnd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
        });
      }
    }

    // 2. Venue Conflicts against active Community Events
    const activeEvents = SAMPLE_DASHBOARD_EVENTS.filter((e) => {
      if (e.venue_id !== venueId) return false;
      if (e.status === 'completed' || e.status === 'cancelled') return false;
      return true;
    });

    for (const e of activeEvents) {
      const eStart = new Date(e.start_time);
      const eEnd = new Date(e.end_time);

      if (intervalsOverlap(targetInterval, { start: eStart, end: eEnd })) {
        const venueName = resolveVenueInfo(venueId).name;
        conflicts.push({
          conflict_type: 'VENUE_EVENT_OVERLAP',
          conflicting_id: e.id,
          conflicting_title: e.title,
          venue_name: venueName,
          start_time: eStart.toISOString(),
          end_time: eEnd.toISOString(),
          message: `Venue "${venueName}" is reserved for Community Event "${e.title}" from ${eStart.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} to ${eEnd.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`,
        });
      }
    }
  }

  // 3. Team A Conflicts against other matches
  if (teamAId) {
    const teamAMatches = allMatches.filter((m) => {
      if (m.id === targetMatchId) return false;
      if (m.team_a_id !== teamAId && m.team_b_id !== teamAId) return false;
      if (!m.scheduled_time) return false;
      if (m.status === 'completed' || m.status === 'cancelled' || m.status === 'postponed') return false;
      return true;
    });

    for (const m of teamAMatches) {
      const mStart = new Date(m.scheduled_time!);
      const mEnd = m.scheduled_end_time ? new Date(m.scheduled_end_time) : calculateEndTime(mStart, m.estimated_duration_minutes || 120);

      if (intervalsOverlap(targetInterval, { start: mStart, end: mEnd })) {
        const teamName = teamsMap.get(teamAId) || 'Team A';
        const tournTitle = tournsMap.get(m.tournament_id) || 'Tournament';
        const nodeLabel = m.bracket_node_id || `#${m.match_number}`;

        conflicts.push({
          conflict_type: 'TEAM_A_BUSY',
          conflicting_id: m.id,
          conflicting_title: `${tournTitle} (${nodeLabel})`,
          team_name: teamName,
          start_time: mStart.toISOString(),
          end_time: mEnd.toISOString(),
          message: `Team "${teamName}" is already scheduled in ${nodeLabel} of "${tournTitle}" during this time.`,
        });
      }
    }
  }

  // 4. Team B Conflicts against other matches
  if (teamBId) {
    const teamBMatches = allMatches.filter((m) => {
      if (m.id === targetMatchId) return false;
      if (m.team_a_id !== teamBId && m.team_b_id !== teamBId) return false;
      if (!m.scheduled_time) return false;
      if (m.status === 'completed' || m.status === 'cancelled' || m.status === 'postponed') return false;
      return true;
    });

    for (const m of teamBMatches) {
      const mStart = new Date(m.scheduled_time!);
      const mEnd = m.scheduled_end_time ? new Date(m.scheduled_end_time) : calculateEndTime(mStart, m.estimated_duration_minutes || 120);

      if (intervalsOverlap(targetInterval, { start: mStart, end: mEnd })) {
        const teamName = teamsMap.get(teamBId) || 'Team B';
        const tournTitle = tournsMap.get(m.tournament_id) || 'Tournament';
        const nodeLabel = m.bracket_node_id || `#${m.match_number}`;

        conflicts.push({
          conflict_type: 'TEAM_B_BUSY',
          conflicting_id: m.id,
          conflicting_title: `${tournTitle} (${nodeLabel})`,
          team_name: teamName,
          start_time: mStart.toISOString(),
          end_time: mEnd.toISOString(),
          message: `Team "${teamName}" is already scheduled in ${nodeLabel} of "${tournTitle}" during this time.`,
        });
      }
    }
  }

  return conflicts;
}

/**
 * Fetch and hydrate matches for administrative scheduling view.
 */
export async function fetchMatchesForScheduling(
  filters?: MatchFilterOptions
): Promise<{ data: MatchScheduleItem[]; error: string | null }> {
  try {
    const matches = getLocalMatchesStore();
    const tourns = getLocalTournamentsStore();
    const teams = getLocalTeamsStore();

    const tournsMap = new Map(tourns.map((t) => [t.id, t]));
    const teamsMap = new Map(teams.map((tm) => [tm.id, tm]));

    const hydrated: MatchScheduleItem[] = matches.map((m) => {
      const tourn = tournsMap.get(m.tournament_id);
      const teamA = m.team_a_id ? teamsMap.get(m.team_a_id) : null;
      const teamB = m.team_b_id ? teamsMap.get(m.team_b_id) : null;
      const venueInfo = resolveVenueInfo(m.venue_id);
      const isUnscheduled = !m.scheduled_time;

      const conflicts = m.scheduled_time && m.venue_id
        ? detectScheduleConflicts(m.id, m.tournament_id, m.venue_id, m.team_a_id, m.team_b_id, m.scheduled_time, m.estimated_duration_minutes, matches)
        : [];

      return {
        ...m,
        tournament_title: tourn ? tourn.title : 'Unknown Tournament',
        sport_type: tourn ? tourn.sport_type : 'Sport',
        discipline_category: tourn && ['Mobile Legends: Bang Bang', 'Call of Duty: Mobile', 'PUBG Mobile', 'Blood Strike'].includes(tourn.sport_type)
          ? 'esports'
          : 'sports',
        team_a_name: teamA ? teamA.name : (m.team_a_id ? 'Team A' : 'TBD'),
        team_b_name: teamB ? teamB.name : (m.team_b_id ? 'Team B' : 'TBD'),
        venue_name: venueInfo.name,
        venue_address: venueInfo.address,
        is_unscheduled: isUnscheduled,
        has_conflict: conflicts.length > 0,
        conflicts: conflicts,
      };
    });

    let filtered = hydrated;

    if (filters?.tournament_id && filters.tournament_id !== 'all') {
      filtered = filtered.filter((item) => item.tournament_id === filters.tournament_id);
    }

    if (filters?.venue_id && filters.venue_id !== 'all') {
      filtered = filtered.filter((item) => item.venue_id === filters.venue_id);
    }

    if (filters?.status && filters.status !== 'all') {
      if (filters.status === 'needs_scheduling') {
        filtered = filtered.filter((item) => item.is_unscheduled && item.status !== 'cancelled');
      } else if (filters.status === 'scheduled') {
        filtered = filtered.filter((item) => !item.is_unscheduled && item.status === 'scheduled');
      } else if (filters.status === 'postponed') {
        filtered = filtered.filter((item) => item.status === 'postponed');
      } else if (filters.status === 'completed') {
        filtered = filtered.filter((item) => item.status === 'completed');
      }
    }

    if (filters?.date) {
      filtered = filtered.filter((item) => item.scheduled_time && item.scheduled_time.startsWith(filters.date!));
    }

    if (filters?.searchQuery && filters.searchQuery.trim()) {
      const q = filters.searchQuery.toLowerCase();
      filtered = filtered.filter(
        (item) =>
          item.tournament_title.toLowerCase().includes(q) ||
          item.team_a_name.toLowerCase().includes(q) ||
          item.team_b_name.toLowerCase().includes(q) ||
          item.venue_name.toLowerCase().includes(q) ||
          (item.bracket_node_id && item.bracket_node_id.toLowerCase().includes(q))
      );
    }

    // Sort: needs scheduling first, then by scheduled_time ascending
    filtered.sort((a, b) => {
      if (a.is_unscheduled && !b.is_unscheduled) return -1;
      if (!a.is_unscheduled && b.is_unscheduled) return 1;
      if (a.scheduled_time && b.scheduled_time) {
        return new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime();
      }
      return a.match_number - b.match_number;
    });

    return { data: filtered, error: null };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch match schedules' };
  }
}

/**
 * Schedule or reschedule a match.
 * Preserves bracket node IDs and structure.
 */
export async function scheduleMatch(
  formData: ScheduleFormData
): Promise<{ success: boolean; match?: MatchRow; conflicts?: ScheduleConflictInfo[]; error: string | null }> {
  const matches = getLocalMatchesStore();
  const matchIndex = matches.findIndex((m) => m.id === formData.match_id);

  if (matchIndex < 0) {
    return { success: false, error: 'Match not found.' };
  }

  const existingMatch = matches[matchIndex];
  if (existingMatch.status === 'completed') {
    return { success: false, error: 'Cannot reschedule a completed match.' };
  }

  const scheduledTimeIso = combineDateTimeToIso(formData.scheduled_date, formData.scheduled_start_time);
  const duration = Number(formData.estimated_duration_minutes) || 120;
  const scheduledEndTimeIso = calculateEndTime(scheduledTimeIso, duration).toISOString();

  // Run conflict detection
  const conflicts = detectScheduleConflicts(
    existingMatch.id,
    existingMatch.tournament_id,
    formData.venue_id,
    existingMatch.team_a_id,
    existingMatch.team_b_id,
    scheduledTimeIso,
    duration,
    matches
  );

  if (conflicts.length > 0) {
    return {
      success: false,
      conflicts,
      error: conflicts[0].message,
    };
  }

  // Update match record while preserving all bracket integrity attributes
  const nowIso = new Date().toISOString();
  const updatedMatch: MatchRow = {
    ...existingMatch,
    venue_id: formData.venue_id,
    scheduled_time: scheduledTimeIso,
    estimated_duration_minutes: duration,
    scheduled_end_time: scheduledEndTimeIso,
    status: 'scheduled',
    cancellation_reason: null, // Clear any previous postponement reason
    updated_at: nowIso,
  };

  matches[matchIndex] = updatedMatch;
  setLocalMatchesStore([...matches]);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('magsaysay:matches-updated'));
  }

  return { success: true, match: updatedMatch, error: null };
}

/**
 * Postpone a match with a recorded reason.
 * Preserves bracket nodes and team pairings.
 */
export async function postponeMatch(
  matchId: string,
  reason: string
): Promise<{ success: boolean; match?: MatchRow; error: string | null }> {
  if (!reason || !reason.trim()) {
    return { success: false, error: 'A postponement reason is required.' };
  }

  const matches = getLocalMatchesStore();
  const matchIndex = matches.findIndex((m) => m.id === matchId);

  if (matchIndex < 0) {
    return { success: false, error: 'Match not found.' };
  }

  const existingMatch = matches[matchIndex];
  if (existingMatch.status === 'completed') {
    return { success: false, error: 'Cannot postpone a completed match.' };
  }

  const nowIso = new Date().toISOString();
  const updatedMatch: MatchRow = {
    ...existingMatch,
    status: 'postponed',
    cancellation_reason: reason.trim(),
    updated_at: nowIso,
  };

  matches[matchIndex] = updatedMatch;
  setLocalMatchesStore([...matches]);

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('magsaysay:matches-updated'));
  }

  return { success: true, match: updatedMatch, error: null };
}
