import type { EventRow } from './events-service';
import { getLocalEventsStore } from './events-service';
import type { TournamentRow } from './tournaments-service';
import { getLocalTournamentsStore, getLocalTeamsStore } from './tournaments-service';
import type { MatchRow } from './bracket-service';
import { getLocalMatchesStore } from './bracket-service';
import {
  calculateTournamentStandings,
  type StandingRow,
  getLocalMatchGamesStore,
} from './scorekeeping-service';
import { CANONICAL_VENUES } from './scheduling-service';
import { isEsportDiscipline, resolveTournamentChampionAndRunnerUp } from './public-portal-service';

// ----------------------------------------------------------------------------
// 1. DATA MODELS & INTERFACES
// ----------------------------------------------------------------------------

export type ReportCategory = 'overview' | 'events' | 'tournaments' | 'matches' | 'standings' | 'printables';

export interface DateRangeFilter {
  startDate?: string; // YYYY-MM-DD
  endDate?: string;   // YYYY-MM-DD
}

export interface EventsReportFilter extends DateRangeFilter {
  category?: string;
  publicationStatus?: 'all' | 'draft' | 'published';
  status?: 'all' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  searchQuery?: string;
}

export interface TournamentsReportFilter extends DateRangeFilter {
  competitionType?: 'all' | 'sports' | 'esports';
  discipline?: string;
  format?: string;
  publicationStatus?: 'all' | 'draft' | 'published';
  status?: 'all' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  searchQuery?: string;
}

export interface MatchesReportFilter extends DateRangeFilter {
  tournamentId?: string;
  competitionType?: 'all' | 'sports' | 'esports';
  discipline?: string;
  status?: 'all' | 'scheduled' | 'ongoing' | 'completed' | 'postponed' | 'cancelled';
  venueId?: string;
  searchQuery?: string;
}

export interface StandingsReportFilter {
  tournamentId: string;
}

// Executive Overview Data
export interface ExecutiveOverviewReport {
  generatedAt: string;
  dateRange: { startDate: string | null; endDate: string | null };
  kpis: {
    totalEvents: number;
    publishedEvents: number;
    completedEvents: number;
    upcomingEvents: number;
    totalTournaments: number;
    sportsTournaments: number;
    esportsTournaments: number;
    completedTournaments: number;
    totalMatches: number;
    scheduledMatches: number;
    completedMatches: number;
    postponedMatches: number;
    totalTeams: number;
  };
  eventsByCategory: Array<{ category: string; count: number; percentage: number }>;
  tournamentsByDiscipline: Array<{ discipline: string; category: 'sports' | 'esports'; count: number }>;
  matchesByStatus: Array<{ status: string; count: number; percentage: number }>;
  recentCompletedActivity: Array<{
    type: 'event' | 'tournament';
    title: string;
    completedAt: string;
    details: string;
  }>;
}

// Events Report Item
export interface EventReportItem {
  id: string;
  title: string;
  category: string;
  venueName: string;
  startTime: string;
  endTime: string;
  publicationStatus: 'draft' | 'published';
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  completedAt: string | null;
  createdAt: string;
}

// Tournament Activity Report Item
export interface TournamentReportItem {
  id: string;
  title: string;
  competitionType: 'sports' | 'esports';
  sportType: string;
  format: string;
  startDate: string;
  endDate: string | null;
  publicationStatus: 'draft' | 'published';
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
  teamsCount: number;
  scheduledMatchesCount: number;
  completedMatchesCount: number;
  postponedMatchesCount: number;
  championTeamName: string | null;
  runnerUpTeamName: string | null;
  completedAt: string | null;
}

// Match Results Report Item
export interface MatchReportItem {
  id: string;
  tournamentId: string;
  tournamentTitle: string;
  competitionType: 'sports' | 'esports';
  sportType: string;
  matchLabel: string;
  roundNumber: number;
  bracketType: string;
  teamAName: string;
  teamBName: string;
  teamAWins: number;
  teamBWins: number;
  scoreDisplay: string;
  winnerTeamName: string | null;
  status: 'scheduled' | 'ongoing' | 'completed' | 'postponed' | 'cancelled';
  scheduledTime: string | null;
  venueName: string;
  isDraw: boolean;
  isPostponed: boolean;
}

export interface EnrichedStandingRow extends StandingRow {
  team_name: string;
}

// Standings & Performance Report
export interface TournamentStandingsReport {
  tournament: TournamentReportItem | null;
  standings: EnrichedStandingRow[];
  tiebreakerRulesApplied: string[];
}

// ----------------------------------------------------------------------------
// 2. DATE & HELPER UTILITIES
// ----------------------------------------------------------------------------

/**
 * Validates a date range, returning error if end date precedes start date.
 */
export function validateDateRange(startDate?: string, endDate?: string): { isValid: boolean; error?: string } {
  if (startDate && endDate) {
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) {
      return { isValid: false, error: 'Invalid date format. Expected YYYY-MM-DD.' };
    }
    if (e < s) {
      return { isValid: false, error: 'End date cannot be earlier than start date.' };
    }
  }
  return { isValid: true };
}

/**
 * Determines whether a record's date falls within [startDate, endDate] inclusive.
 */
function isDateWithinRange(recordDateStr: string | null | undefined, startDate?: string, endDate?: string): boolean {
  if (!startDate && !endDate) return true;
  if (!recordDateStr) return false;

  const d = new Date(recordDateStr);
  if (isNaN(d.getTime())) return false;

  if (startDate) {
    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    if (d < start) return false;
  }

  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    if (d > end) return false;
  }

  return true;
}

/**
 * Resolves venue name safely.
 */
function resolveVenueName(venueId?: string | null, customVenueName?: string | null): string {
  if (venueId) {
    const matched = CANONICAL_VENUES.find((v) => v.id === venueId);
    if (matched) return matched.name;
  }
  return customVenueName || 'Magsaysay Municipal Grounds';
}

// ----------------------------------------------------------------------------
// 3. REPORT GENERATION ENGINE
// ----------------------------------------------------------------------------

/**
 * Generates the Executive Overview report with calculated KPI metrics and visual breakdowns.
 */
export function generateExecutiveOverview(filter?: DateRangeFilter): ExecutiveOverviewReport {
  const allEvents = getLocalEventsStore();
  const allTournaments = getLocalTournamentsStore();
  const allMatches = getLocalMatchesStore();
  const allTeams = getLocalTeamsStore();

  const startDate = filter?.startDate;
  const endDate = filter?.endDate;

  // Filter entities by date range
  const filteredEvents = allEvents.filter((e) => isDateWithinRange(e.start_time, startDate, endDate));
  const filteredTournaments = allTournaments.filter((t) => isDateWithinRange(t.start_date, startDate, endDate));
  const filteredMatches = allMatches.filter((m) => isDateWithinRange(m.scheduled_time || m.created_at, startDate, endDate));

  // KPIs
  const totalEvents = filteredEvents.length;
  const publishedEvents = filteredEvents.filter((e) => e.publication_status === 'published').length;
  const completedEvents = filteredEvents.filter((e) => e.status === 'completed').length;
  const upcomingEvents = filteredEvents.filter((e) => e.status === 'upcoming').length;

  const totalTournaments = filteredTournaments.length;
  const sportsTournaments = filteredTournaments.filter((t) => !isEsportDiscipline(t.sport_type)).length;
  const esportsTournaments = filteredTournaments.filter((t) => isEsportDiscipline(t.sport_type)).length;
  const completedTournaments = filteredTournaments.filter((t) => t.status === 'completed').length;

  const totalMatches = filteredMatches.length;
  const scheduledMatches = filteredMatches.filter((m) => m.status === 'scheduled').length;
  const completedMatches = filteredMatches.filter((m) => m.status === 'completed').length;
  const postponedMatches = filteredMatches.filter((m) => m.status === 'postponed').length;

  const totalTeams = allTeams.length;

  // Events by Category
  const catCountMap = new Map<string, number>();
  filteredEvents.forEach((e: EventRow) => {
    const cat = e.category || 'General';
    catCountMap.set(cat, (catCountMap.get(cat) || 0) + 1);
  });
  const eventsByCategory = Array.from(catCountMap.entries()).map(([category, count]) => ({
    category,
    count,
    percentage: totalEvents > 0 ? Math.round((count / totalEvents) * 100) : 0,
  }));

  // Tournaments by Discipline
  const discCountMap = new Map<string, { category: 'sports' | 'esports'; count: number }>();
  filteredTournaments.forEach((t: TournamentRow) => {
    const isEsports = isEsportDiscipline(t.sport_type);
    const existing = discCountMap.get(t.sport_type);
    if (existing) {
      existing.count += 1;
    } else {
      discCountMap.set(t.sport_type, { category: isEsports ? 'esports' : 'sports', count: 1 });
    }
  });
  const tournamentsByDiscipline = Array.from(discCountMap.entries()).map(([discipline, val]) => ({
    discipline,
    category: val.category,
    count: val.count,
  }));

  // Matches by Status
  const matchStatusMap = new Map<string, number>();
  filteredMatches.forEach((m: MatchRow) => {
    matchStatusMap.set(m.status, (matchStatusMap.get(m.status) || 0) + 1);
  });
  const matchesByStatus = Array.from(matchStatusMap.entries()).map(([status, count]) => ({
    status,
    count,
    percentage: totalMatches > 0 ? Math.round((count / totalMatches) * 100) : 0,
  }));

  // Recent completed activity
  const completedTourneys = filteredTournaments
    .filter((t: TournamentRow) => t.status === 'completed' && t.completed_at)
    .map((t: TournamentRow) => ({
      type: 'tournament' as const,
      title: t.title,
      completedAt: t.completed_at!,
      details: `${t.sport_type} (${t.format.replace('_', ' ')})`,
    }));

  const completedEvs = filteredEvents
    .filter((e: EventRow) => e.status === 'completed' && e.completed_at)
    .map((e: EventRow) => ({
      type: 'event' as const,
      title: e.title,
      completedAt: e.completed_at!,
      details: e.category,
    }));

  const recentCompletedActivity = [...completedTourneys, ...completedEvs]
    .sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime())
    .slice(0, 5);

  return {
    generatedAt: new Date().toISOString(),
    dateRange: { startDate: startDate || null, endDate: endDate || null },
    kpis: {
      totalEvents,
      publishedEvents,
      completedEvents,
      upcomingEvents,
      totalTournaments,
      sportsTournaments,
      esportsTournaments,
      completedTournaments,
      totalMatches,
      scheduledMatches,
      completedMatches,
      postponedMatches,
      totalTeams,
    },
    eventsByCategory,
    tournamentsByDiscipline,
    matchesByStatus,
    recentCompletedActivity,
  };
}

/**
 * Generates the Community Events Report.
 */
export function generateEventsReport(filters?: EventsReportFilter): EventReportItem[] {
  const allEvents = getLocalEventsStore();

  let filtered = allEvents.filter((e: EventRow) =>
    isDateWithinRange(e.start_time, filters?.startDate, filters?.endDate)
  );

  if (filters?.category && filters.category !== 'all') {
    filtered = filtered.filter((e: EventRow) => e.category.toLowerCase() === filters.category!.toLowerCase());
  }

  if (filters?.publicationStatus && filters.publicationStatus !== 'all') {
    filtered = filtered.filter((e: EventRow) => e.publication_status === filters.publicationStatus);
  }

  if (filters?.status && filters.status !== 'all') {
    filtered = filtered.filter((e: EventRow) => e.status === filters.status);
  }

  if (filters?.searchQuery && filters.searchQuery.trim()) {
    const q = filters.searchQuery.toLowerCase().trim();
    filtered = filtered.filter(
      (e: EventRow) =>
        e.title.toLowerCase().includes(q) ||
        e.venue_name.toLowerCase().includes(q) ||
        (e.description && e.description.toLowerCase().includes(q))
    );
  }

  return filtered
    .map((e: EventRow) => ({
      id: e.id,
      title: e.title,
      category: e.category,
      venueName: e.venue_name,
      startTime: e.start_time,
      endTime: e.end_time,
      publicationStatus: e.publication_status,
      status: e.status,
      completedAt: e.completed_at || null,
      createdAt: e.created_at,
    }))
    .sort((a: EventReportItem, b: EventReportItem) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
}

/**
 * Generates the Tournament Activity Report.
 */
export function generateTournamentsReport(filters?: TournamentsReportFilter): TournamentReportItem[] {
  const allTournaments = getLocalTournamentsStore();
  const allTeams = getLocalTeamsStore();
  const allMatches = getLocalMatchesStore();

  let filtered = allTournaments.filter((t: TournamentRow) =>
    isDateWithinRange(t.start_date, filters?.startDate, filters?.endDate)
  );

  if (filters?.competitionType && filters.competitionType !== 'all') {
    filtered = filtered.filter((t: TournamentRow) => {
      const isEsports = isEsportDiscipline(t.sport_type);
      return filters.competitionType === 'esports' ? isEsports : !isEsports;
    });
  }

  if (filters?.discipline && filters.discipline !== 'all') {
    filtered = filtered.filter((t: TournamentRow) => t.sport_type.toLowerCase() === filters.discipline!.toLowerCase());
  }

  if (filters?.format && filters.format !== 'all') {
    filtered = filtered.filter((t: TournamentRow) => t.format === filters.format);
  }

  if (filters?.publicationStatus && filters.publicationStatus !== 'all') {
    filtered = filtered.filter((t: TournamentRow) => t.publication_status === filters.publicationStatus);
  }

  if (filters?.status && filters.status !== 'all') {
    filtered = filtered.filter((t: TournamentRow) => t.status === filters.status);
  }

  if (filters?.searchQuery && filters.searchQuery.trim()) {
    const q = filters.searchQuery.toLowerCase().trim();
    filtered = filtered.filter(
      (t: TournamentRow) =>
        t.title.toLowerCase().includes(q) ||
        t.sport_type.toLowerCase().includes(q) ||
        (t.rules && t.rules.toLowerCase().includes(q))
    );
  }

  return filtered
    .map((t: TournamentRow) => {
      const isEsports = isEsportDiscipline(t.sport_type);
      const tourneyTeams = allTeams.filter((tm) => tm.tournament_id === t.id);
      const tourneyMatches = allMatches.filter((m) => m.tournament_id === t.id);
      const awards = resolveTournamentChampionAndRunnerUp(t, tourneyMatches, allTeams);

      const scheduledMatchesCount = tourneyMatches.filter((m) => m.status === 'scheduled').length;
      const completedMatchesCount = tourneyMatches.filter((m) => m.status === 'completed').length;
      const postponedMatchesCount = tourneyMatches.filter((m) => m.status === 'postponed').length;

      return {
        id: t.id,
        title: t.title,
        competitionType: isEsports ? ('esports' as const) : ('sports' as const),
        sportType: t.sport_type,
        format: t.format,
        startDate: t.start_date,
        endDate: t.end_date || null,
        publicationStatus: t.publication_status,
        status: t.status,
        teamsCount: tourneyTeams.length,
        scheduledMatchesCount,
        completedMatchesCount,
        postponedMatchesCount,
        championTeamName: awards.champion_name,
        runnerUpTeamName: awards.runner_up_name,
        completedAt: t.completed_at || null,
      };
    })
    .sort((a: TournamentReportItem, b: TournamentReportItem) => new Date(b.startDate).getTime() - new Date(a.startDate).getTime());
}

/**
 * Generates the Match Results Report.
 */
export function generateMatchesReport(filters?: MatchesReportFilter): MatchReportItem[] {
  const allMatches = getLocalMatchesStore();
  const allTournaments = getLocalTournamentsStore();
  const allTeams = getLocalTeamsStore();

  const tourneysMap = new Map(allTournaments.map((t) => [t.id, t]));
  const teamsMap = new Map(allTeams.map((t) => [t.id, t.name]));

  let filtered = allMatches.filter((m: MatchRow) =>
    isDateWithinRange(m.scheduled_time || m.created_at, filters?.startDate, filters?.endDate)
  );

  if (filters?.tournamentId && filters.tournamentId !== 'all') {
    filtered = filtered.filter((m: MatchRow) => m.tournament_id === filters.tournamentId);
  }

  if (filters?.competitionType && filters.competitionType !== 'all') {
    filtered = filtered.filter((m: MatchRow) => {
      const parent = tourneysMap.get(m.tournament_id);
      if (!parent) return false;
      const isEsports = isEsportDiscipline(parent.sport_type);
      return filters.competitionType === 'esports' ? isEsports : !isEsports;
    });
  }

  if (filters?.discipline && filters.discipline !== 'all') {
    filtered = filtered.filter((m: MatchRow) => {
      const parent = tourneysMap.get(m.tournament_id);
      return parent ? parent.sport_type.toLowerCase() === filters.discipline!.toLowerCase() : false;
    });
  }

  if (filters?.status && filters.status !== 'all') {
    filtered = filtered.filter((m: MatchRow) => m.status === filters.status);
  }

  if (filters?.venueId && filters.venueId !== 'all') {
    filtered = filtered.filter((m: MatchRow) => m.venue_id === filters.venueId);
  }

  if (filters?.searchQuery && filters.searchQuery.trim()) {
    const q = filters.searchQuery.toLowerCase().trim();
    filtered = filtered.filter((m: MatchRow) => {
      const parent = tourneysMap.get(m.tournament_id);
      const teamA = m.team_a_id ? teamsMap.get(m.team_a_id) || '' : '';
      const teamB = m.team_b_id ? teamsMap.get(m.team_b_id) || '' : '';
      const nodeMatch = m.bracket_node_id ? m.bracket_node_id.toLowerCase().includes(q) : false;
      return (
        (parent && parent.title.toLowerCase().includes(q)) ||
        teamA.toLowerCase().includes(q) ||
        teamB.toLowerCase().includes(q) ||
        nodeMatch
      );
    });
  }

  return filtered
    .map((m: MatchRow) => {
      const parent = tourneysMap.get(m.tournament_id);
      const isEsports = parent ? isEsportDiscipline(parent.sport_type) : false;
      const teamAName = m.team_a_id ? teamsMap.get(m.team_a_id) || 'Team A' : 'TBD';
      const teamBName = m.team_b_id ? teamsMap.get(m.team_b_id) || 'Team B' : 'TBD';
      const winnerName = m.winner_team_id ? teamsMap.get(m.winner_team_id) || null : null;
      const venueName = resolveVenueName(m.venue_id);

      let scoreDisplay = '-';
      if (m.status === 'completed') {
        scoreDisplay = m.is_draw ? `Draw (${m.team_a_wins}-${m.team_b_wins})` : `${m.team_a_wins} - ${m.team_b_wins}`;
      } else if (m.status === 'postponed') {
        scoreDisplay = 'POSTPONED';
      }

      const matchLabel = m.bracket_node_id ? `Match ${m.bracket_node_id}` : `Match #${m.match_number}`;

      return {
        id: m.id,
        tournamentId: m.tournament_id,
        tournamentTitle: parent ? parent.title : 'Tournament',
        competitionType: isEsports ? ('esports' as const) : ('sports' as const),
        sportType: parent ? parent.sport_type : 'Traditional Sport',
        matchLabel,
        roundNumber: m.round_number,
        bracketType: m.bracket_type,
        teamAName,
        teamBName,
        teamAWins: m.team_a_wins,
        teamBWins: m.team_b_wins,
        scoreDisplay,
        winnerTeamName: winnerName,
        status: m.status,
        scheduledTime: m.scheduled_time || null,
        venueName,
        isDraw: m.is_draw,
        isPostponed: m.status === 'postponed',
      };
    })
    .sort((a, b) => {
      const timeA = a.scheduledTime ? new Date(a.scheduledTime).getTime() : 0;
      const timeB = b.scheduledTime ? new Date(b.scheduledTime).getTime() : 0;
      return timeB - timeA;
    });
}

/**
 * Generates the Standings and Performance Report for a given tournament
 * strictly reusing the authoritative calculateTournamentStandings engine.
 */
export function generateTournamentStandingsReport(tournamentId: string): TournamentStandingsReport {
  const allTournaments = getLocalTournamentsStore();
  const allTeams = getLocalTeamsStore();
  const allMatches = getLocalMatchesStore();
  const matchGames = getLocalMatchGamesStore();

  const rawTourn = allTournaments.find((t) => t.id === tournamentId);
  if (!rawTourn) {
    return {
      tournament: null,
      standings: [],
      tiebreakerRulesApplied: [],
    };
  }

  const tourneyTeams = allTeams.filter((tm) => tm.tournament_id === rawTourn.id);
  const tourneyMatches = allMatches.filter((m) => m.tournament_id === rawTourn.id);

  // Authoritative standings calculation strictly via scorekeeping-service
  const rawStandings = calculateTournamentStandings(rawTourn, tourneyTeams, tourneyMatches, matchGames);
  const teamsMap = new Map(allTeams.map((t) => [t.id, t.name]));

  const enrichedStandings: EnrichedStandingRow[] = rawStandings.map((s) => ({
    ...s,
    team_name: teamsMap.get(s.team_id) || 'Team',
  }));

  const isEsports = isEsportDiscipline(rawTourn.sport_type);
  const awards = resolveTournamentChampionAndRunnerUp(rawTourn, tourneyMatches, allTeams);

  const tournamentItem: TournamentReportItem = {
    id: rawTourn.id,
    title: rawTourn.title,
    competitionType: isEsports ? 'esports' : 'sports',
    sportType: rawTourn.sport_type,
    format: rawTourn.format,
    startDate: rawTourn.start_date,
    endDate: rawTourn.end_date || null,
    publicationStatus: rawTourn.publication_status,
    status: rawTourn.status,
    teamsCount: tourneyTeams.length,
    scheduledMatchesCount: tourneyMatches.filter((m) => m.status === 'scheduled').length,
    completedMatchesCount: tourneyMatches.filter((m) => m.status === 'completed').length,
    postponedMatchesCount: tourneyMatches.filter((m) => m.status === 'postponed').length,
    championTeamName: awards.champion_name,
    runnerUpTeamName: awards.runner_up_name,
    completedAt: rawTourn.completed_at || null,
  };

  const tiebreakerRulesApplied = [
    'Standings Points (PTS)',
    'Match Wins (W)',
    'Head-to-Head Record',
    'Point / Goal Differential (PD)',
    'Points For / Scored (PF)',
    'Alphanumeric Team Name Order',
  ];

  return {
    tournament: tournamentItem,
    standings: enrichedStandings,
    tiebreakerRulesApplied,
  };
}

// ----------------------------------------------------------------------------
// 4. EXPORT ENGINE (CSV & JSON)
// ----------------------------------------------------------------------------

/**
 * Sanitizes cell values to guard against CSV Formula Injection.
 * Prefixes strings starting with =, +, -, @, \t, \r with a single quote.
 */
export function sanitizeCsvCellValue(val: unknown): string {
  if (val === null || val === undefined) return '';

  let str = String(val);

  // Check for spreadsheet formula injection characters
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }

  // Escape double quotes and enclose in quotes if needed
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }

  return `"${str}"`;
}

/**
 * Converts array of tabular objects into compliant RFC 4180 CSV with UTF-8 BOM.
 */
export function exportReportToCsv(headers: string[], rows: Array<Record<string, unknown>>): string {
  const headerLine = headers.map(sanitizeCsvCellValue).join(',');
  const rowLines = rows.map((r) => headers.map((h) => sanitizeCsvCellValue(r[h])).join(','));

  // Prepend UTF-8 Byte Order Mark for Excel compatibility
  return '\uFEFF' + [headerLine, ...rowLines].join('\r\n');
}

/**
 * Serializes report payload into formatted JSON with metadata and applied filters.
 */
export function exportReportToJson(
  reportTitle: string,
  appliedFilters: Record<string, unknown>,
  data: unknown
): string {
  const payload = {
    reportTitle,
    metadata: {
      generatedAt: new Date().toISOString(),
      generatedBy: 'Magsaysay City Administrative Workspace',
      municipality: 'Magsaysay City, Davao del Sur',
      systemVersion: '0.1.0',
    },
    appliedFilters,
    recordCount: Array.isArray(data) ? data.length : 1,
    data,
  };

  return JSON.stringify(payload, null, 2);
}

/**
 * Initiates browser file download for generated report files.
 */
export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  if (typeof window === 'undefined') return;

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
