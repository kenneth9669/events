import type { EsportDiscipline } from '../types/database';
import { APPROVED_ESPORTS } from '../types/database';
import {
  type EventRow,
  fetchPublishedEvents
} from './events-service';
import {
  type TournamentRow,
  type TeamRow,
  fetchPublishedTournaments,
  getLocalTeamsStore
} from './tournaments-service';
import {
  type MatchRow,
  getLocalMatchesStore,
  getTournamentBracketTree,
  type TournamentBracketTree
} from './bracket-service';
import {
  calculateTournamentStandings,
  type StandingRow,
  getLocalMatchGamesStore
} from './scorekeeping-service';
import { CANONICAL_VENUES } from './scheduling-service';

export type PublicSourceType = 'event' | 'sports_tournament' | 'esports_tournament' | 'match';
export type PublicCalendarFilterType = 'event' | 'sports_tournament' | 'esports_tournament' | 'match';
export type PublicCalendarStatus = 'scheduled' | 'ongoing' | 'completed' | 'postponed' | 'cancelled';

export interface PublicMatchItem extends MatchRow {
  tournament_title: string;
  sport_type: string;
  discipline_category: 'sports' | 'esports';
  team_a_name: string;
  team_b_name: string;
  venue_name: string;
  venue_address: string;
}

export interface PublicTournamentItem extends TournamentRow {
  discipline_category: 'sports' | 'esports';
  teams_count: number;
  venue_name: string;
  venue_address: string;
  champion_team_name?: string | null;
  runner_up_team_name?: string | null;
}

export interface PublicPortalOverview {
  kpis: {
    publishedEventsCount: number;
    upcomingTournamentsCount: number;
    ongoingTournamentsCount: number;
    scheduledMatchesCount: number;
    completedTournamentsCount: number;
  };
  featuredEvents: EventRow[];
  upcomingSportsTournaments: PublicTournamentItem[];
  upcomingEsportsTournaments: PublicTournamentItem[];
  ongoingTournaments: PublicTournamentItem[];
  upcomingMatches: PublicMatchItem[];
  recentlyCompleted: Array<{
    type: 'event' | 'tournament';
    id: string;
    title: string;
    sport_type?: string;
    discipline_category?: 'sports' | 'esports';
    completed_at: string;
    venue_name: string;
    champion_name?: string | null;
    runner_up_name?: string | null;
  }>;
}

export interface UnifiedCalendarEntry {
  id: string;
  sourceId: string;
  sourceType: PublicSourceType;
  title: string;
  category: 'event' | 'sports' | 'esports';
  filterType: PublicCalendarFilterType;
  categoryLabel: string;
  status: PublicCalendarStatus;
  statusLabel: string;
  startTime: Date;
  endTime: Date;
  isAllDay: boolean;
  venueName: string;
  venueAddress?: string;
  description?: string;
  tournamentId?: string;
  tournamentTitle?: string;
  details?: {
    format?: string;
    roundNumber?: number;
    roundName?: string;
    matchNumber?: number;
    teams?: string;
    score?: string;
    isDraw?: boolean;
    venueAddress?: string;
    champion?: string;
    runnerUp?: string;
  };
}

export interface PublicEventFilters {
  category?: string;
  searchQuery?: string;
  dateRange?: 'all' | 'today' | 'this_week' | 'this_month' | 'upcoming' | 'completed';
}

export interface PublicTournamentFilters {
  category?: 'all' | 'sports' | 'esports';
  discipline?: string;
  format?: string;
  status?: 'all' | 'upcoming' | 'ongoing' | 'completed';
  searchQuery?: string;
}

export interface CalendarQueryOptions {
  selectedFilterTypes?: Set<PublicCalendarFilterType>;
  statusFilter?: 'all' | PublicCalendarStatus;
  searchQuery?: string;
}

/**
 * Determines whether a sport type belongs to approved esports.
 */
export function isEsportDiscipline(sportType: string): boolean {
  return APPROVED_ESPORTS.includes(sportType as EsportDiscipline);
}

/**
 * Resolves venue details by ID using canonical venues and fallback.
 */
export function resolvePublicVenue(venueId?: string | null, customVenueName?: string | null): { name: string; address: string } {
  if (venueId) {
    const matched = CANONICAL_VENUES.find((v) => v.id === venueId);
    if (matched) {
      return { name: matched.name, address: matched.address };
    }
  }
  return {
    name: customVenueName || 'Magsaysay Municipal Grounds',
    address: 'Magsaysay City, Davao del Sur',
  };
}

/**
 * Normalizes status string for public display.
 */
export function normalizePublicStatus(status: string): PublicCalendarStatus {
  const s = status.toLowerCase();
  if (s === 'ongoing' || s === 'in_progress') return 'ongoing';
  if (s === 'completed') return 'completed';
  if (s === 'postponed') return 'postponed';
  if (s === 'cancelled') return 'cancelled';
  return 'scheduled';
}

/**
 * Resolves tournament Champion and Runner-up team names from completed fixtures or standings.
 */
export function resolveTournamentChampionAndRunnerUp(
  tournament: TournamentRow,
  matches: MatchRow[],
  teams: TeamRow[],
  matchGames = getLocalMatchGamesStore()
): { champion_name: string | null; runner_up_name: string | null } {
  if (tournament.status !== 'completed') {
    return { champion_name: null, runner_up_name: null };
  }
  const teamsMap = new Map(teams.map((t) => [t.id, t.name]));
  const tournMatches = matches.filter((m) => m.tournament_id === tournament.id && m.status === 'completed');

  if (tournament.format === 'single_elimination' || tournament.format === 'double_elimination') {
    const gfReset = tournMatches.find((m) => m.bracket_node_id === 'GF-RESET');
    if (gfReset && gfReset.winner_team_id) {
      return {
        champion_name: teamsMap.get(gfReset.winner_team_id) || 'Champion',
        runner_up_name: gfReset.loser_team_id ? teamsMap.get(gfReset.loser_team_id) || 'Runner-Up' : null,
      };
    }
    const finalMatch = tournMatches.find(
      (m) => m.bracket_node_id === 'GF-M1' || m.bracket_node_id === 'FINAL-M1' || m.bracket_type === 'final'
    );
    if (finalMatch && finalMatch.winner_team_id) {
      return {
        champion_name: teamsMap.get(finalMatch.winner_team_id) || 'Champion',
        runner_up_name: finalMatch.loser_team_id ? teamsMap.get(finalMatch.loser_team_id) || 'Runner-Up' : null,
      };
    }
  } else {
    // Round Robin / League
    const tourneyTeams = teams.filter((t) => t.tournament_id === tournament.id);
    const standings = calculateTournamentStandings(tournament, tourneyTeams, tournMatches, matchGames);
    const r1 = standings.find((s) => s.rank === 1);
    const r2 = standings.find((s) => s.rank === 2);
    return {
      champion_name: r1 ? teamsMap.get(r1.team_id) || 'Champion' : null,
      runner_up_name: r2 ? teamsMap.get(r2.team_id) || 'Runner-Up' : null,
    };
  }

  return { champion_name: null, runner_up_name: null };
}

/**
 * Fetches public homepage portal overview aggregating published events,
 * tournaments (sports & esports), upcoming matches, and completed competitions.
 */
export async function fetchPublicPortalOverview(): Promise<PublicPortalOverview> {
  const [eventsResult, tourneysResult] = await Promise.all([
    fetchPublishedEvents(),
    fetchPublishedTournaments(),
  ]);

  const events = eventsResult.data || [];
  const tournaments = tourneysResult.data || [];
  const allTeams = getLocalTeamsStore();
  const allMatches = getLocalMatchesStore();
  const teamsMap = new Map(allTeams.map((t) => [t.id, t.name]));

  // Hydrate tournaments
  const hydratedTournaments: PublicTournamentItem[] = tournaments.map((t) => {
    const isEsports = isEsportDiscipline(t.sport_type);
    const tourneyTeams = allTeams.filter((tm) => tm.tournament_id === t.id);
    const venue = resolvePublicVenue(t.venue_id);
    const awards = resolveTournamentChampionAndRunnerUp(t, allMatches, allTeams);

    return {
      ...t,
      discipline_category: isEsports ? 'esports' : 'sports',
      teams_count: tourneyTeams.length,
      venue_name: venue.name,
      venue_address: venue.address,
      champion_team_name: awards.champion_name,
      runner_up_team_name: awards.runner_up_name,
    };
  });

  const publishedTourneyIds = new Set(tournaments.map((t) => t.id));

  // Hydrate matches belonging strictly to published tournaments
  const publicMatches: PublicMatchItem[] = allMatches
    .filter((m) => publishedTourneyIds.has(m.tournament_id))
    .map((m) => {
      const tourn = tournaments.find((t) => t.id === m.tournament_id);
      const isEsports = tourn ? isEsportDiscipline(tourn.sport_type) : false;
      const venue = resolvePublicVenue(m.venue_id);

      return {
        ...m,
        tournament_title: tourn ? tourn.title : 'Tournament',
        sport_type: tourn ? tourn.sport_type : 'Traditional Sport',
        discipline_category: isEsports ? 'esports' : 'sports',
        team_a_name: m.team_a_id ? teamsMap.get(m.team_a_id) || 'Team A' : 'TBD',
        team_b_name: m.team_b_id ? teamsMap.get(m.team_b_id) || 'Team B' : 'TBD',
        venue_name: venue.name,
        venue_address: venue.address,
      };
    });

  // Calculate KPIs
  const publishedEventsCount = events.length;
  const upcomingTournamentsCount = hydratedTournaments.filter((t) => t.status === 'upcoming').length;
  const ongoingTournamentsCount = hydratedTournaments.filter((t) => t.status === 'ongoing').length;
  const scheduledMatchesCount = publicMatches.filter((m) => m.status === 'scheduled' || m.status === 'ongoing').length;
  const completedTournamentsCount = hydratedTournaments.filter((t) => t.status === 'completed').length;

  // Upcoming matches (scheduled, sorted by time)
  const upcomingMatches = publicMatches
    .filter((m) => m.status === 'scheduled' || m.status === 'ongoing')
    .sort((a, b) => {
      const timeA = a.scheduled_time ? new Date(a.scheduled_time).getTime() : 0;
      const timeB = b.scheduled_time ? new Date(b.scheduled_time).getTime() : 0;
      return timeA - timeB;
    })
    .slice(0, 6);

  // Featured events (upcoming / ongoing first)
  const featuredEvents = [...events]
    .sort((a, b) => {
      if (a.status === 'ongoing' && b.status !== 'ongoing') return -1;
      if (b.status === 'ongoing' && a.status !== 'ongoing') return 1;
      return new Date(a.start_time).getTime() - new Date(b.start_time).getTime();
    })
    .slice(0, 6);

  // Tournaments breakdown
  const upcomingSportsTournaments = hydratedTournaments
    .filter((t) => t.discipline_category === 'sports' && (t.status === 'upcoming' || t.status === 'ongoing'))
    .slice(0, 6);

  const upcomingEsportsTournaments = hydratedTournaments
    .filter((t) => t.discipline_category === 'esports' && (t.status === 'upcoming' || t.status === 'ongoing'))
    .slice(0, 6);

  const ongoingTournaments = hydratedTournaments
    .filter((t) => t.status === 'ongoing')
    .slice(0, 4);

  // Recently completed items (events + tournaments)
  const completedTourneys = hydratedTournaments
    .filter((t) => t.status === 'completed' && t.completed_at)
    .map((t) => ({
      type: 'tournament' as const,
      id: t.id,
      title: t.title,
      sport_type: t.sport_type,
      discipline_category: t.discipline_category,
      completed_at: t.completed_at!,
      venue_name: t.venue_name,
      champion_name: t.champion_team_name,
      runner_up_name: t.runner_up_team_name,
    }));

  const completedEvents = events
    .filter((e) => e.status === 'completed' && e.completed_at)
    .map((e) => ({
      type: 'event' as const,
      id: e.id,
      title: e.title,
      completed_at: e.completed_at!,
      venue_name: e.venue_name,
    }));

  const recentlyCompleted = [...completedTourneys, ...completedEvents]
    .sort((a, b) => new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime())
    .slice(0, 4);

  return {
    kpis: {
      publishedEventsCount,
      upcomingTournamentsCount,
      ongoingTournamentsCount,
      scheduledMatchesCount,
      completedTournamentsCount,
    },
    featuredEvents,
    upcomingSportsTournaments,
    upcomingEsportsTournaments,
    ongoingTournaments,
    upcomingMatches,
    recentlyCompleted,
  };
}

/**
 * Fetches published events with multi-faceted filtering.
 */
export async function fetchPublicEvents(filters?: PublicEventFilters): Promise<EventRow[]> {
  const res = await fetchPublishedEvents();
  let events = res.data || [];

  if (filters?.category && filters.category !== 'all') {
    const cat = filters.category.toLowerCase();
    events = events.filter((e) => e.category.toLowerCase() === cat);
  }

  if (filters?.searchQuery && filters.searchQuery.trim()) {
    const q = filters.searchQuery.toLowerCase().trim();
    events = events.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        (e.description && e.description.toLowerCase().includes(q)) ||
        e.category.toLowerCase().includes(q) ||
        e.venue_name.toLowerCase().includes(q)
    );
  }

  if (filters?.dateRange && filters.dateRange !== 'all') {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    if (filters.dateRange === 'today') {
      events = events.filter((e) => e.start_time.startsWith(todayStr));
    } else if (filters.dateRange === 'this_week') {
      const startOfWeek = new Date(now);
      startOfWeek.setDate(now.getDate() - now.getDay());
      const endOfWeek = new Date(startOfWeek);
      endOfWeek.setDate(startOfWeek.getDate() + 7);

      events = events.filter((e) => {
        const d = new Date(e.start_time);
        return d >= startOfWeek && d <= endOfWeek;
      });
    } else if (filters.dateRange === 'this_month') {
      const year = now.getFullYear();
      const month = now.getMonth();
      events = events.filter((e) => {
        const d = new Date(e.start_time);
        return d.getFullYear() === year && d.getMonth() === month;
      });
    } else if (filters.dateRange === 'upcoming') {
      events = events.filter((e) => e.status === 'upcoming' || e.status === 'ongoing');
    } else if (filters.dateRange === 'completed') {
      events = events.filter((e) => e.status === 'completed');
    }
  }

  events.sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
  return events;
}

/**
 * Fetches published tournaments with sports/esports, discipline, format, and status filtering.
 */
export async function fetchPublicTournaments(filters?: PublicTournamentFilters): Promise<PublicTournamentItem[]> {
  const res = await fetchPublishedTournaments();
  const rawTournaments = res.data || [];
  const allTeams = getLocalTeamsStore();
  const allMatches = getLocalMatchesStore();

  let tournaments: PublicTournamentItem[] = rawTournaments.map((t) => {
    const isEsports = isEsportDiscipline(t.sport_type);
    const tourneyTeams = allTeams.filter((tm) => tm.tournament_id === t.id);
    const venue = resolvePublicVenue(t.venue_id);
    const awards = resolveTournamentChampionAndRunnerUp(t, allMatches, allTeams);

    return {
      ...t,
      discipline_category: isEsports ? 'esports' : 'sports',
      teams_count: tourneyTeams.length,
      venue_name: venue.name,
      venue_address: venue.address,
      champion_team_name: awards.champion_name,
      runner_up_team_name: awards.runner_up_name,
    };
  });

  if (filters?.category && filters.category !== 'all') {
    tournaments = tournaments.filter((t) => t.discipline_category === filters.category);
  }

  if (filters?.discipline && filters.discipline !== 'all') {
    tournaments = tournaments.filter((t) => t.sport_type.toLowerCase() === filters.discipline!.toLowerCase());
  }

  if (filters?.format && filters.format !== 'all') {
    tournaments = tournaments.filter((t) => t.format === filters.format);
  }

  if (filters?.status && filters.status !== 'all') {
    tournaments = tournaments.filter((t) => t.status === filters.status);
  }

  if (filters?.searchQuery && filters.searchQuery.trim()) {
    const q = filters.searchQuery.toLowerCase().trim();
    tournaments = tournaments.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.sport_type.toLowerCase().includes(q) ||
        (t.rules && t.rules.toLowerCase().includes(q)) ||
        (t.champion_team_name && t.champion_team_name.toLowerCase().includes(q))
    );
  }

  tournaments.sort((a, b) => new Date(b.start_date).getTime() - new Date(a.start_date).getTime());
  return tournaments;
}

/**
 * Fetches complete details for a single published tournament (teams, matches, standings, bracket).
 */
export async function fetchPublicTournamentDetails(tournamentId: string): Promise<{
  tournament: PublicTournamentItem | null;
  teams: TeamRow[];
  matches: PublicMatchItem[];
  standings: StandingRow[];
  bracketTree: TournamentBracketTree | null;
  error: string | null;
}> {
  const tournamentsRes = await fetchPublishedTournaments();
  const rawTourn = (tournamentsRes.data || []).find((t) => t.id === tournamentId);

  if (!rawTourn) {
    return {
      tournament: null,
      teams: [],
      matches: [],
      standings: [],
      bracketTree: null,
      error: 'Tournament not found or not published.',
    };
  }

  const allTeams = getLocalTeamsStore().filter((t) => t.tournament_id === tournamentId);
  const teamsMap = new Map(allTeams.map((t) => [t.id, t.name]));
  const isEsports = isEsportDiscipline(rawTourn.sport_type);
  const venue = resolvePublicVenue(rawTourn.venue_id);
  const allMatches = getLocalMatchesStore().filter((m) => m.tournament_id === tournamentId);
  const awards = resolveTournamentChampionAndRunnerUp(rawTourn, allMatches, allTeams);

  const tournament: PublicTournamentItem = {
    ...rawTourn,
    discipline_category: isEsports ? 'esports' : 'sports',
    teams_count: allTeams.length,
    venue_name: venue.name,
    venue_address: venue.address,
    champion_team_name: awards.champion_name,
    runner_up_team_name: awards.runner_up_name,
  };

  const matches: PublicMatchItem[] = allMatches.map((m) => {
    const matchVenue = resolvePublicVenue(m.venue_id);
    return {
      ...m,
      tournament_title: rawTourn.title,
      sport_type: rawTourn.sport_type,
      discipline_category: isEsports ? 'esports' : 'sports',
      team_a_name: m.team_a_id ? teamsMap.get(m.team_a_id) || 'Team A' : 'TBD',
      team_b_name: m.team_b_id ? teamsMap.get(m.team_b_id) || 'Team B' : 'TBD',
      venue_name: matchVenue.name,
      venue_address: matchVenue.address,
    };
  });

  matches.sort((a, b) => {
    if (a.round_number !== b.round_number) return a.round_number - b.round_number;
    return a.match_number - b.match_number;
  });

  // Standings if Round Robin or League
  let standings: StandingRow[] = [];
  if (rawTourn.format === 'round_robin' || rawTourn.format === 'league') {
    standings = calculateTournamentStandings(rawTourn, allTeams, allMatches, getLocalMatchGamesStore());
  }

  // Bracket if Elimination
  let bracketTree: TournamentBracketTree | null = null;
  if (rawTourn.format === 'single_elimination' || rawTourn.format === 'double_elimination') {
    const bracketRes = await getTournamentBracketTree(rawTourn);
    if (bracketRes.tree) {
      bracketTree = bracketRes.tree;
    }
  }

  return {
    tournament,
    teams: allTeams,
    matches,
    standings,
    bracketTree,
    error: null,
  };
}

/**
 * Builds the unified calendar by combining:
 * 1. Published city events
 * 2. Published sports tournaments
 * 3. Published esports tournaments
 * 4. Scheduled tournament matches
 */
export async function fetchUnifiedCalendarEntries(
  options?: CalendarQueryOptions
): Promise<UnifiedCalendarEntry[]> {
  const [eventsRes, tourneysRes] = await Promise.all([
    fetchPublishedEvents(),
    fetchPublishedTournaments(),
  ]);

  const events = eventsRes.data || [];
  const tournaments = tourneysRes.data || [];
  const publishedTourneyMap = new Map(tournaments.map((t) => [t.id, t]));
  const allTeams = getLocalTeamsStore();
  const teamsMap = new Map(allTeams.map((t) => [t.id, t.name]));
  const allMatches = getLocalMatchesStore();

  const entries: UnifiedCalendarEntry[] = [];
  const seenIds = new Set<string>();

  // 1. Events -> Calendar Entries
  for (const ev of events) {
    const entryId = `event-${ev.id}`;
    if (seenIds.has(entryId)) continue;
    seenIds.add(entryId);

    const start = new Date(ev.start_time);
    const end = new Date(ev.end_time);
    const status = normalizePublicStatus(ev.status);

    entries.push({
      id: entryId,
      sourceId: ev.id,
      sourceType: 'event',
      title: ev.title,
      category: 'event',
      filterType: 'event',
      categoryLabel: ev.category || 'City Event',
      status,
      statusLabel: status === 'completed' ? 'Completed' : status === 'ongoing' ? 'Ongoing' : status === 'cancelled' ? 'Cancelled' : 'Scheduled',
      startTime: start,
      endTime: end,
      isAllDay: false,
      venueName: ev.venue_name || 'Magsaysay City Venue',
      description: ev.description || undefined,
      details: {
        format: 'Community Event',
        venueAddress: ev.venue_name,
      },
    });
  }

  // 2. Tournaments -> Calendar Entries (Sports & Esports)
  for (const tr of tournaments) {
    const isEsports = isEsportDiscipline(tr.sport_type);
    const entryId = `tournament-${tr.id}`;
    if (seenIds.has(entryId)) continue;
    seenIds.add(entryId);

    const start = new Date(tr.start_date + 'T08:00:00Z');
    const end = tr.end_date
      ? new Date(tr.end_date + 'T18:00:00Z')
      : new Date(tr.start_date + 'T18:00:00Z');
    const status = normalizePublicStatus(tr.status);
    const venue = resolvePublicVenue(tr.venue_id);
    const awards = resolveTournamentChampionAndRunnerUp(tr, allMatches, allTeams);

    entries.push({
      id: entryId,
      sourceId: tr.id,
      sourceType: isEsports ? 'esports_tournament' : 'sports_tournament',
      title: tr.title,
      category: isEsports ? 'esports' : 'sports',
      filterType: isEsports ? 'esports_tournament' : 'sports_tournament',
      categoryLabel: `${tr.sport_type} Tournament`,
      status,
      statusLabel: status === 'completed' ? 'Completed' : status === 'ongoing' ? 'Ongoing' : status === 'cancelled' ? 'Cancelled' : 'Scheduled',
      startTime: start,
      endTime: end,
      isAllDay: true,
      venueName: venue.name,
      venueAddress: venue.address,
      description: tr.rules || undefined,
      tournamentId: tr.id,
      tournamentTitle: tr.title,
      details: {
        format: tr.format.replace('_', ' ').toUpperCase(),
        champion: awards.champion_name || undefined,
        runnerUp: awards.runner_up_name || undefined,
      },
    });
  }

  // 3. Matches -> Calendar Entries (Strictly belonging to published tournaments)
  for (const mt of allMatches) {
    const parentTourn = publishedTourneyMap.get(mt.tournament_id);
    if (!parentTourn) continue; // Skip unpublished or orphan matches

    // Only include matches that have scheduled times or are completed
    if (!mt.scheduled_time && mt.status === 'scheduled') continue;

    const entryId = `match-${mt.id}`;
    if (seenIds.has(entryId)) continue;
    seenIds.add(entryId);

    const start = mt.scheduled_time ? new Date(mt.scheduled_time) : new Date(mt.created_at);
    const end = mt.scheduled_end_time
      ? new Date(mt.scheduled_end_time)
      : new Date(start.getTime() + (mt.estimated_duration_minutes || 120) * 60 * 1000);

    const isEsports = isEsportDiscipline(parentTourn.sport_type);
    const teamAName = mt.team_a_id ? teamsMap.get(mt.team_a_id) || 'Team A' : 'TBD';
    const teamBName = mt.team_b_id ? teamsMap.get(mt.team_b_id) || 'Team B' : 'TBD';
    const title = `${parentTourn.title}: ${teamAName} vs ${teamBName}`;
    const venue = resolvePublicVenue(mt.venue_id);
    const status = normalizePublicStatus(mt.status);

    const scoreDisplay = mt.status === 'completed'
      ? mt.is_draw ? `Draw (${mt.team_a_wins}-${mt.team_b_wins})` : `${mt.team_a_wins} - ${mt.team_b_wins}`
      : undefined;

    entries.push({
      id: entryId,
      sourceId: mt.id,
      sourceType: 'match',
      title,
      category: isEsports ? 'esports' : 'sports',
      filterType: 'match',
      categoryLabel: `${parentTourn.sport_type} Match`,
      status,
      statusLabel: status === 'completed' ? 'Completed' : status === 'ongoing' ? 'Ongoing' : status === 'postponed' ? 'Postponed' : status === 'cancelled' ? 'Cancelled' : 'Scheduled',
      startTime: start,
      endTime: end,
      isAllDay: false,
      venueName: venue.name,
      venueAddress: venue.address,
      tournamentId: parentTourn.id,
      tournamentTitle: parentTourn.title,
      details: {
        roundNumber: mt.round_number,
        matchNumber: mt.match_number,
        teams: `${teamAName} vs ${teamBName}`,
        score: scoreDisplay,
        isDraw: mt.is_draw,
        venueAddress: venue.address,
      },
    });
  }

  // Apply filters
  let filtered = entries;

  // Multi-category filtering
  if (options?.selectedFilterTypes && options.selectedFilterTypes.size > 0) {
    filtered = filtered.filter((e) => options.selectedFilterTypes!.has(e.filterType));
  }

  // Status filtering
  if (options?.statusFilter && options.statusFilter !== 'all') {
    filtered = filtered.filter((e) => e.status === options.statusFilter);
  }

  // Keyword search
  if (options?.searchQuery && options.searchQuery.trim()) {
    const q = options.searchQuery.toLowerCase().trim();
    filtered = filtered.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.categoryLabel.toLowerCase().includes(q) ||
        e.venueName.toLowerCase().includes(q) ||
        (e.details?.teams && e.details.teams.toLowerCase().includes(q)) ||
        (e.description && e.description.toLowerCase().includes(q))
    );
  }

  // Sort chronologically
  filtered.sort((a, b) => a.startTime.getTime() - b.startTime.getTime());

  return filtered;
}
