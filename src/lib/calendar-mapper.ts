import type { Database, EsportDiscipline } from '../types/database.js';
import { APPROVED_ESPORTS } from '../types/database.js';

export type CalendarCategory = 'event' | 'sports' | 'esports';
export type CalendarStatus = 'scheduled' | 'ongoing' | 'completed';

export interface CalendarEntry {
  id: string;
  sourceType: 'event' | 'tournament' | 'match';
  title: string;
  category: CalendarCategory;
  categoryLabel: string; // e.g. "Community Event", "Basketball", "Mobile Legends: Bang Bang"
  status: CalendarStatus;
  statusLabel: 'Scheduled' | 'Ongoing' | 'Completed';
  startTime: Date;
  endTime: Date;
  venueName?: string;
  description?: string;
  posterUrl?: string | null;
  logoUrl?: string | null;
  sportType?: string;
  details?: {
    format?: string;
    roundNumber?: number;
    matchNumber?: number;
    teams?: string;
    score?: string;
    venueAddress?: string;
  };
}

export type EventRow = Database['public']['Tables']['events']['Row'];
export type TournamentRow = Database['public']['Tables']['tournaments']['Row'];
export type MatchRow = Database['public']['Tables']['matches']['Row'] & {
  tournaments?: { title: string; sport_type: string } | null;
  team_a?: { name: string } | null;
  team_b?: { name: string } | null;
  venues?: { name: string; address: string } | null;
};

/**
 * Categorizes an activity into 'sports' or 'esports' based on approved disciplines,
 * defaulting to 'event' for generic activities.
 */
export function determineSportCategory(sportType: string): 'sports' | 'esports' {
  if (APPROVED_ESPORTS.includes(sportType as EsportDiscipline)) {
    return 'esports';
  }
  return 'sports';
}

/**
 * Normalizes system activity status to standard Calendar status:
 * 'scheduled' | 'ongoing' | 'completed'
 */
export function normalizeCalendarStatus(status: string): CalendarStatus {
  switch (status.toLowerCase()) {
    case 'ongoing':
    case 'in_progress':
      return 'ongoing';
    case 'completed':
      return 'completed';
    case 'upcoming':
    case 'scheduled':
    case 'draft':
    case 'published':
    default:
      return 'scheduled';
  }
}

/**
 * Maps public events to unified CalendarEntry
 */
export function mapEventToCalendarEntry(event: EventRow): CalendarEntry {
  const start = new Date(event.start_time);
  const end = new Date(event.end_time);

  return {
    id: `event-${event.id}`,
    sourceType: 'event',
    title: event.title,
    category: 'event',
    categoryLabel: event.category || 'Community Event',
    status: normalizeCalendarStatus(event.status),
    statusLabel: normalizeCalendarStatus(event.status) === 'completed' ? 'Completed' : normalizeCalendarStatus(event.status) === 'ongoing' ? 'Ongoing' : 'Scheduled',
    startTime: start,
    endTime: end,
    venueName: event.venue_name || 'Magsaysay City Venue',
    description: event.description || undefined,
    posterUrl: event.poster_url || null,
    logoUrl: event.poster_url || null,
  };
}

/**
 * Maps public tournaments to unified CalendarEntry
 */
export function mapTournamentToCalendarEntry(tournament: TournamentRow, venueName?: string): CalendarEntry {
  const start = new Date(tournament.start_date + 'T08:00:00Z');
  const end = tournament.end_date
    ? new Date(tournament.end_date + 'T18:00:00Z')
    : new Date(tournament.start_date + 'T18:00:00Z');

  const cat = determineSportCategory(tournament.sport_type);

  return {
    id: `tournament-${tournament.id}`,
    sourceType: 'tournament',
    title: tournament.title,
    category: cat,
    categoryLabel: tournament.sport_type,
    status: normalizeCalendarStatus(tournament.status),
    statusLabel: normalizeCalendarStatus(tournament.status) === 'completed' ? 'Completed' : normalizeCalendarStatus(tournament.status) === 'ongoing' ? 'Ongoing' : 'Scheduled',
    startTime: start,
    endTime: end,
    venueName: venueName || 'Magsaysay Sports Complex',
    description: tournament.rules || undefined,
    sportType: tournament.sport_type,
    details: {
      format: tournament.format.replace('_', ' ').toUpperCase(),
    },
  };
}

/**
 * Maps scheduled matches to unified CalendarEntry
 */
export function mapMatchToCalendarEntry(match: MatchRow): CalendarEntry {
  const start = match.scheduled_time
    ? new Date(match.scheduled_time)
    : new Date(match.created_at);
  const end = match.scheduled_end_time
    ? new Date(match.scheduled_end_time)
    : new Date(start.getTime() + (match.estimated_duration_minutes || 120) * 60 * 1000);

  const sportType = match.tournaments?.sport_type || 'Sports';
  const cat = determineSportCategory(sportType);

  const teamAName = match.team_a?.name || 'TBD';
  const teamBName = match.team_b?.name || 'TBD';
  const title = `${match.tournaments?.title || 'Tournament'}: ${teamAName} vs ${teamBName}`;

  return {
    id: `match-${match.id}`,
    sourceType: 'match',
    title,
    category: cat,
    categoryLabel: `${sportType} Match`,
    status: normalizeCalendarStatus(match.status),
    statusLabel: normalizeCalendarStatus(match.status) === 'completed' ? 'Completed' : normalizeCalendarStatus(match.status) === 'ongoing' ? 'Ongoing' : 'Scheduled',
    startTime: start,
    endTime: end,
    venueName: match.venues?.name || 'Scheduled Venue',
    details: {
      roundNumber: match.round_number,
      matchNumber: match.match_number,
      teams: `${teamAName} vs ${teamBName}`,
      score: match.status === 'completed' ? `${match.team_a_wins} - ${match.team_b_wins}` : undefined,
      venueAddress: match.venues?.address,
    },
  };
}
