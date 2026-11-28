import { supabase } from './supabase';
import { calculateRetentionStatus, DAY_20_REMINDER_MESSAGE, type RetentionStatus } from './retention';
import { intervalsOverlap, calculateEndTime } from './schedule-conflict';
import { fetchAdminEvents } from './events-service';
import {
  SAMPLE_DASHBOARD_EVENTS,
  SAMPLE_DASHBOARD_TOURNAMENTS,
  SAMPLE_DASHBOARD_MATCHES,
  SAMPLE_DASHBOARD_ACTIVITY_LOGS,
  SAMPLE_DASHBOARD_TEAMS,
  SAMPLE_DASHBOARD_MATCH_GAMES,
  SAMPLE_DASHBOARD_STANDINGS,
  SAMPLE_DASHBOARD_AWARDS,
  type EventRow,
  type TournamentRow,
  type MatchRow,
  type TeamRow,
  type MatchGameRow,
  type StandingRow,
  type AwardRow,
  type AdminActivityLogRow,
} from './dashboard-fixtures';

export interface CompleteTournamentRetentionData {
  details: TournamentRow;
  teams: TeamRow[];
  matches: Array<MatchRow & { games: MatchGameRow[] }>;
  standings: StandingRow[];
  awards: AwardRow[];
}

export interface CompleteEventRetentionData {
  details: EventRow;
  venueName?: string;
}

export interface ExpiringRecord {
  id: string;
  type: 'event' | 'tournament';
  title: string;
  categoryOrSport: string;
  completedAt: string;
  retention: RetentionStatus;
  tournamentData?: CompleteTournamentRetentionData;
  eventData?: CompleteEventRetentionData;
}

export interface DashboardMetricSummary {
  events: {
    total: number;
    published: number;
    draft: number;
    upcoming: number;
    ongoing: number;
    completed: number;
  };
  tournaments: {
    total: number;
    published: number;
    draft: number;
    ongoing: number;
    upcoming: number;
    completed: number;
  };
  matches: {
    total: number;
    scheduledToday: number;
    scheduledThisWeek: number;
    pendingScoreSubmission: number;
  };
  conflicts: {
    total: number;
    venueConflicts: number;
    teamConflicts: number;
  };
  retention: {
    totalCompleted: number;
    day20WarningActive: boolean;
    overdueCleanupActive: boolean;
    expiringCount: number;
    recordsExpiring: ExpiringRecord[];
  };
}

export interface DetectedScheduleConflict {
  id: string;
  matchIdA: string;
  matchIdB: string;
  titleA: string;
  titleB: string;
  venueName: string;
  startA: Date;
  endA: Date;
  startB: Date;
  endB: Date;
  conflictType: 'VENUE_OVERLAP' | 'TEAM_OVERLAP';
  description: string;
}

export interface DashboardData {
  metrics: DashboardMetricSummary;
  pendingScoreMatches: MatchRow[];
  detectedConflicts: DetectedScheduleConflict[];
  upcomingActivities: Array<{
    id: string;
    type: 'event' | 'tournament' | 'match';
    title: string;
    categoryOrSport: string;
    date: Date;
    timeLabel: string;
    venueName: string;
    publicationStatus: 'draft' | 'published';
    status: string;
  }>;
  recentActivity: AdminActivityLogRow[];
  isUsingFixtures: boolean;
}

/**
 * Fetches dashboard operational datasets from Supabase or development fixtures.
 */
export async function fetchDashboardData(): Promise<DashboardData> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
  const isPlaceholder = !supabaseUrl || supabaseUrl.includes('placeholder');

  if (isPlaceholder) {
    if (import.meta.env.DEV) {
      const { data: currentEvents } = await fetchAdminEvents().catch(() => ({ data: SAMPLE_DASHBOARD_EVENTS }));
      return computeDashboardFromRows(
        currentEvents.length > 0 ? currentEvents : SAMPLE_DASHBOARD_EVENTS,
        SAMPLE_DASHBOARD_TOURNAMENTS,
        SAMPLE_DASHBOARD_MATCHES,
        SAMPLE_DASHBOARD_ACTIVITY_LOGS,
        true,
        SAMPLE_DASHBOARD_TEAMS,
        SAMPLE_DASHBOARD_MATCH_GAMES,
        SAMPLE_DASHBOARD_STANDINGS,
        SAMPLE_DASHBOARD_AWARDS
      );
    } else {
      throw new Error('Supabase cloud service is unconfigured in this production environment.');
    }
  }

  try {
    const [eventsRes, tournamentsRes, matchesRes, logsRes, teamsRes, gamesRes, standingsRes, awardsRes] = await Promise.all([
      supabase.from('events').select('*').order('start_time', { ascending: true }),
      supabase.from('tournaments').select('*, venues(name)').order('start_date', { ascending: true }),
      supabase
        .from('matches')
        .select(`
          *,
          tournaments!inner(title, sport_type, publication_status),
          team_a:teams!matches_team_a_id_fkey(name),
          team_b:teams!matches_team_b_id_fkey(name),
          venues(name, address)
        `)
        .order('scheduled_time', { ascending: true }),
      supabase.from('admin_activity_logs').select('*').order('created_at', { ascending: false }).limit(10),
      supabase.from('teams').select('*'),
      supabase.from('match_games').select('*'),
      supabase.from('standings').select('*'),
      supabase.from('tournament_awards').select('*'),
    ]);

    if (eventsRes.error) throw eventsRes.error;
    if (tournamentsRes.error) throw tournamentsRes.error;
    if (matchesRes.error) throw matchesRes.error;

    const events = (eventsRes.data || []) as EventRow[];
    const tournaments = (tournamentsRes.data || []) as (TournamentRow & { venues?: { name: string } | null })[];
    const matches = (matchesRes.data || []) as MatchRow[];
    const logs = (logsRes.data || []) as AdminActivityLogRow[];
    const teams = (teamsRes.data || []) as TeamRow[];
    const games = (gamesRes.data || []) as MatchGameRow[];
    const standings = (standingsRes.data || []) as StandingRow[];
    const awards = (awardsRes.data || []) as AwardRow[];

    if (events.length === 0 && tournaments.length === 0 && matches.length === 0) {
      if (import.meta.env.DEV) {
        return computeDashboardFromRows(
          SAMPLE_DASHBOARD_EVENTS,
          SAMPLE_DASHBOARD_TOURNAMENTS,
          SAMPLE_DASHBOARD_MATCHES,
          SAMPLE_DASHBOARD_ACTIVITY_LOGS,
          true,
          SAMPLE_DASHBOARD_TEAMS,
          SAMPLE_DASHBOARD_MATCH_GAMES,
          SAMPLE_DASHBOARD_STANDINGS,
          SAMPLE_DASHBOARD_AWARDS
        );
      }
    }

    return computeDashboardFromRows(events, tournaments, matches, logs, false, teams, games, standings, awards);
  } catch (err) {
    if (import.meta.env.DEV) {
      console.warn('Dashboard live query failed, falling back to local dev fixtures:', err);
      return computeDashboardFromRows(
        SAMPLE_DASHBOARD_EVENTS,
        SAMPLE_DASHBOARD_TOURNAMENTS,
        SAMPLE_DASHBOARD_MATCHES,
        SAMPLE_DASHBOARD_ACTIVITY_LOGS,
        true,
        SAMPLE_DASHBOARD_TEAMS,
        SAMPLE_DASHBOARD_MATCH_GAMES,
        SAMPLE_DASHBOARD_STANDINGS,
        SAMPLE_DASHBOARD_AWARDS
      );
    }
    throw err;
  }
}

/**
 * Computes metrics, pending scores, schedule conflicts, and retention timeline from raw entity rows.
 */
export function computeDashboardFromRows(
  events: EventRow[],
  tournaments: (TournamentRow & { venues?: { name: string } | null })[],
  matches: MatchRow[],
  logs: AdminActivityLogRow[],
  isUsingFixtures: boolean,
  teams: TeamRow[] = [],
  games: MatchGameRow[] = [],
  standings: StandingRow[] = [],
  awards: AwardRow[] = []
): DashboardData {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  // Week boundaries (Sunday to Saturday)
  const currentDayOfWeek = now.getDay();
  const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - currentDayOfWeek, 0, 0, 0);
  const endOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (6 - currentDayOfWeek), 23, 59, 59);

  // 1. Events breakdown
  const eventsPublished = events.filter((e) => e.publication_status === 'published').length;
  const eventsDraft = events.filter((e) => e.publication_status === 'draft').length;
  const eventsUpcoming = events.filter((e) => e.status === 'upcoming').length;
  const eventsOngoing = events.filter((e) => e.status === 'ongoing').length;
  const eventsCompleted = events.filter((e) => e.status === 'completed').length;

  // 2. Tournaments breakdown
  const tournamentsPublished = tournaments.filter((t) => t.publication_status === 'published').length;
  const tournamentsDraft = tournaments.filter((t) => t.publication_status === 'draft').length;
  const tournamentsOngoing = tournaments.filter((t) => t.status === 'ongoing').length;
  const tournamentsUpcoming = tournaments.filter((t) => t.status === 'upcoming').length;
  const tournamentsCompleted = tournaments.filter((t) => t.status === 'completed').length;

  // 3. Matches Scheduled & Pending Scores
  let scheduledToday = 0;
  let scheduledThisWeek = 0;
  const pendingScoreMatches: MatchRow[] = [];

  matches.forEach((m) => {
    if (m.scheduled_time) {
      const matchTime = new Date(m.scheduled_time);
      if (matchTime >= startOfToday && matchTime <= endOfToday) {
        scheduledToday++;
      }
      if (matchTime >= startOfWeek && matchTime <= endOfWeek) {
        scheduledThisWeek++;
      }
    }

    // Explicit exclusions:
    // - completed matches (already have final results)
    // - cancelled matches (do not require scoring)
    // - postponed matches (awaiting rescheduling, not pending score submission)
    if (m.status === 'completed' || m.status === 'cancelled' || m.status === 'postponed') {
      return;
    }

    // A match genuinely requires score submission if:
    // - status is 'ongoing'
    // - OR scheduled_time is in the past AND no winner or scores have been recorded
    const isPastScheduled = m.scheduled_time && new Date(m.scheduled_time).getTime() < now.getTime();
    const noWinner = !m.winner_team_id && m.team_a_wins === 0 && m.team_b_wins === 0;

    if (m.status === 'ongoing' || (isPastScheduled && noWinner)) {
      pendingScoreMatches.push(m);
    }
  });

  // 4. Schedule Conflict Detection
  // Active matches must have scheduled_time and must not be completed, cancelled, or postponed.
  const detectedConflicts: DetectedScheduleConflict[] = [];
  const activeMatches = matches.filter(
    (m) => m.scheduled_time && m.status !== 'completed' && m.status !== 'cancelled' && m.status !== 'postponed'
  );

  for (let i = 0; i < activeMatches.length; i++) {
    for (let j = i + 1; j < activeMatches.length; j++) {
      const m1 = activeMatches[i];
      const m2 = activeMatches[j];

      const start1 = new Date(m1.scheduled_time!);
      const end1 = m1.scheduled_end_time
        ? new Date(m1.scheduled_end_time)
        : calculateEndTime(start1, m1.estimated_duration_minutes || 120);

      const start2 = new Date(m2.scheduled_time!);
      const end2 = m2.scheduled_end_time
        ? new Date(m2.scheduled_end_time)
        : calculateEndTime(start2, m2.estimated_duration_minutes || 120);

      const overlaps = intervalsOverlap({ start: start1, end: end1 }, { start: start2, end: end2 });
      if (!overlaps) continue;

      // 1. Venue Conflict: Requires both matches to have assigned venues AND be identical
      if (m1.venue_id && m2.venue_id && m1.venue_id === m2.venue_id) {
        detectedConflicts.push({
          id: `conflict-venue-${m1.id}-${m2.id}`,
          matchIdA: m1.id,
          matchIdB: m2.id,
          titleA: `${m1.tournaments?.title || 'Tournament'}: ${m1.team_a?.name || 'TBD'} vs ${m1.team_b?.name || 'TBD'}`,
          titleB: `${m2.tournaments?.title || 'Tournament'}: ${m2.team_a?.name || 'TBD'} vs ${m2.team_b?.name || 'TBD'}`,
          venueName: m1.venues?.name || 'Assigned Venue',
          startA: start1,
          endA: end1,
          startB: start2,
          endB: end2,
          conflictType: 'VENUE_OVERLAP',
          description: `Venue double-booking at ${m1.venues?.name || 'assigned venue'}: Match #${m1.match_number} overlaps with Match #${m2.match_number}.`,
        });
      }

      // 2. Team Conflict: Detected INDEPENDENTLY of venue assignment!
      const sharesTeam =
        (m1.team_a_id && (m1.team_a_id === m2.team_a_id || m1.team_a_id === m2.team_b_id)) ||
        (m1.team_b_id && (m1.team_b_id === m2.team_a_id || m1.team_b_id === m2.team_b_id));

      if (sharesTeam) {
        detectedConflicts.push({
          id: `conflict-team-${m1.id}-${m2.id}`,
          matchIdA: m1.id,
          matchIdB: m2.id,
          titleA: `${m1.team_a?.name || 'TBD'} vs ${m1.team_b?.name || 'TBD'}`,
          titleB: `${m2.team_a?.name || 'TBD'} vs ${m2.team_b?.name || 'TBD'}`,
          venueName: m1.venues?.name || m2.venues?.name || 'Unassigned / Multiple Venues',
          startA: start1,
          endA: end1,
          startB: start2,
          endB: end2,
          conflictType: 'TEAM_OVERLAP',
          description: `Team scheduling collision: One or more participating teams are assigned to play at overlapping times (Match #${m1.match_number} & Match #${m2.match_number}).`,
        });
      }
    }
  }

  // 5. 25-Day Retention Safeguards & Day 20+ Export Eligibility (including Day 25+ overdue cleanup)
  const recordsExpiring: ExpiringRecord[] = [];
  let day20WarningActive = false;
  let overdueCleanupActive = false;

  events
    .filter((e) => e.status === 'completed' && e.completed_at)
    .forEach((e) => {
      const status = calculateRetentionStatus(e.completed_at!, now);
      if (status.isExportEligible) {
        if (status.isDay20WarningActive) day20WarningActive = true;
        if (status.isOverdueCleanup) overdueCleanupActive = true;

        recordsExpiring.push({
          id: e.id,
          type: 'event',
          title: e.title,
          categoryOrSport: e.category,
          completedAt: e.completed_at!,
          retention: status,
          eventData: {
            details: e,
            venueName: e.venue_name,
          },
        });
      }
    });

  tournaments
    .filter((t) => t.status === 'completed' && t.completed_at)
    .forEach((t) => {
      const status = calculateRetentionStatus(t.completed_at!, now);
      if (status.isExportEligible) {
        if (status.isDay20WarningActive) day20WarningActive = true;
        if (status.isOverdueCleanup) overdueCleanupActive = true;

        const tournTeams = (teams || []).filter((tm) => tm.tournament_id === t.id);
        const tournMatches = (matches || [])
          .filter((m) => m.tournament_id === t.id)
          .map((m) => ({
            ...m,
            games: (games || []).filter((g) => g.match_id === m.id),
          }));
        const tournStandings = (standings || []).filter((s) => s.tournament_id === t.id);
        const tournAwards = (awards || []).filter((a) => a.tournament_id === t.id);

        recordsExpiring.push({
          id: t.id,
          type: 'tournament',
          title: t.title,
          categoryOrSport: t.sport_type,
          completedAt: t.completed_at!,
          retention: status,
          tournamentData: {
            details: t,
            teams: tournTeams,
            matches: tournMatches,
            standings: tournStandings,
            awards: tournAwards,
          },
        });
      }
    });

  // 6. Upcoming Activities Compilation
  const upcomingActivities: DashboardData['upcomingActivities'] = [];

  events
    .filter((e) => e.status === 'upcoming' || e.status === 'ongoing')
    .slice(0, 5)
    .forEach((e) => {
      const d = new Date(e.start_time);
      upcomingActivities.push({
        id: `ev-${e.id}`,
        type: 'event',
        title: e.title,
        categoryOrSport: e.category,
        date: d,
        timeLabel: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        venueName: e.venue_name,
        publicationStatus: e.publication_status,
        status: e.status,
      });
    });

  tournaments
    .filter((t) => t.status === 'upcoming' || t.status === 'ongoing')
    .slice(0, 5)
    .forEach((t) => {
      const d = new Date(t.start_date + 'T08:00:00Z');
      upcomingActivities.push({
        id: `tr-${t.id}`,
        type: 'tournament',
        title: t.title,
        categoryOrSport: t.sport_type,
        date: d,
        timeLabel: '08:00 AM',
        venueName: t.venues?.name || 'Magsaysay Sports Venue',
        publicationStatus: t.publication_status,
        status: t.status,
      });
    });

  matches
    .filter((m) => m.scheduled_time && m.status !== 'completed' && m.status !== 'cancelled' && m.status !== 'postponed')
    .slice(0, 5)
    .forEach((m) => {
      const d = new Date(m.scheduled_time!);
      upcomingActivities.push({
        id: `mt-${m.id}`,
        type: 'match',
        title: `${m.tournaments?.title || 'Tournament'}: ${m.team_a?.name || 'TBD'} vs ${m.team_b?.name || 'TBD'}`,
        categoryOrSport: `${m.tournaments?.sport_type || 'Sports'} Match`,
        date: d,
        timeLabel: d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        venueName: m.venues?.name || 'Scheduled Court',
        publicationStatus: m.publication_status,
        status: m.status,
      });
    });

  upcomingActivities.sort((a, b) => a.date.getTime() - b.date.getTime());

  return {
    metrics: {
      events: {
        total: events.length,
        published: eventsPublished,
        draft: eventsDraft,
        upcoming: eventsUpcoming,
        ongoing: eventsOngoing,
        completed: eventsCompleted,
      },
      tournaments: {
        total: tournaments.length,
        published: tournamentsPublished,
        draft: tournamentsDraft,
        ongoing: tournamentsOngoing,
        upcoming: tournamentsUpcoming,
        completed: tournamentsCompleted,
      },
      matches: {
        total: matches.length,
        scheduledToday,
        scheduledThisWeek,
        pendingScoreSubmission: pendingScoreMatches.length,
      },
      conflicts: {
        total: detectedConflicts.length,
        venueConflicts: detectedConflicts.filter((c) => c.conflictType === 'VENUE_OVERLAP').length,
        teamConflicts: detectedConflicts.filter((c) => c.conflictType === 'TEAM_OVERLAP').length,
      },
      retention: {
        totalCompleted: eventsCompleted + tournamentsCompleted,
        day20WarningActive,
        overdueCleanupActive,
        expiringCount: recordsExpiring.length,
        recordsExpiring,
      },
    },
    pendingScoreMatches,
    detectedConflicts,
    upcomingActivities: upcomingActivities.slice(0, 8),
    recentActivity: logs.slice(0, 6),
    isUsingFixtures,
  };
}

/**
 * Downloads client-side JSON export of expiring retention records including all child relationships.
 * Fulfills the Day-20 download requirement before permanent Day-25 purge.
 */
export function exportExpiringRecordsJson(records: ExpiringRecord[]): string {
  const exportPayload = {
    exportDate: new Date().toISOString(),
    retentionNotice: DAY_20_REMINDER_MESSAGE,
    totalExpiringRecords: records.length,
    records: records.map((r) => {
      if (r.type === 'tournament' && r.tournamentData) {
        return {
          id: r.id,
          entityType: 'tournament',
          title: r.title,
          sportType: r.categoryOrSport,
          format: r.tournamentData.details.format,
          completedAt: r.completedAt,
          retention: {
            daysSinceCompletion: r.retention.daysSinceCompletion,
            daysRemainingBeforePurge: r.retention.daysRemainingBeforePurge,
            isOverdueCleanup: r.retention.isOverdueCleanup,
          },
          details: r.tournamentData.details,
          teams: r.tournamentData.teams.map((tm) => ({
            id: tm.id,
            name: tm.name,
            organization: tm.organization,
          })),
          matches: r.tournamentData.matches.map((m) => ({
            id: m.id,
            roundNumber: m.round_number,
            matchNumber: m.match_number,
            bracketType: m.bracket_type,
            seriesFormat: m.series_format,
            teamA: { id: m.team_a_id, name: m.team_a?.name, wins: m.team_a_wins },
            teamB: { id: m.team_b_id, name: m.team_b?.name, wins: m.team_b_wins },
            winnerTeamId: m.winner_team_id,
            status: m.status,
            completedAt: m.completed_at,
            games: (m.games || []).map((g) => ({
              gameNumber: g.game_number,
              teamAScore: g.team_a_score,
              teamBScore: g.team_b_score,
              winnerTeamId: g.winner_team_id,
              status: g.status,
              completedAt: g.completed_at,
            })),
          })),
          standings: (r.tournamentData.standings || []).map((s) => ({
            teamId: s.team_id,
            matchesPlayed: s.matches_played,
            wins: s.wins,
            losses: s.losses,
            points: s.points,
            rank: s.rank,
            isQualified: s.is_qualified,
          })),
          awards: (r.tournamentData.awards || []).map((a) => ({
            id: a.id,
            title: a.title,
            teamId: a.team_id,
            recipientName: a.recipient_name,
          })),
        };
      }

      // Event record export
      return {
        id: r.id,
        entityType: 'event',
        title: r.title,
        category: r.categoryOrSport,
        completedAt: r.completedAt,
        retention: {
          daysSinceCompletion: r.retention.daysSinceCompletion,
          daysRemainingBeforePurge: r.retention.daysRemainingBeforePurge,
          isOverdueCleanup: r.retention.isOverdueCleanup,
        },
        eventDetails: r.eventData?.details || {
          id: r.id,
          title: r.title,
          category: r.categoryOrSport,
          completedAt: r.completedAt,
        },
      };
    }),
  };

  const jsonString = JSON.stringify(exportPayload, null, 2);

  if (typeof document !== 'undefined') {
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `magsaysay-retention-complete-export-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return jsonString;
}

/**
 * Downloads client-side CSV tabular summary of expiring retention records including all child records.
 */
export function exportExpiringRecordsCsv(records: ExpiringRecord[]): string {
  const headers = [
    'Record Level',
    'Entity ID',
    'Parent Title',
    'Category or Sport',
    'Detail or Sub-Entity',
    'Score or Standing Result',
    'Winner or Recipient',
    'Completed Timestamp',
    'Days Elapsed',
    'Days Until Purge',
    'Retention Status',
  ];

  const escapeCsv = (val: unknown): string => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const rows: string[] = [];

  records.forEach((r) => {
    const retentionLabel = r.retention.isOverdueCleanup
      ? 'OVERDUE FOR SERVER PURGE'
      : r.retention.isDay20WarningActive
      ? 'DAY 20-24 PRE-PURGE WARNING'
      : 'COMPLIANT';

    // Summary row
    rows.push(
      [
        escapeCsv(r.type.toUpperCase()),
        escapeCsv(r.id),
        escapeCsv(r.title),
        escapeCsv(r.categoryOrSport),
        escapeCsv('Summary Manifest Record'),
        escapeCsv('Completed Event/Tournament'),
        escapeCsv('N/A'),
        escapeCsv(r.completedAt),
        escapeCsv(r.retention.daysSinceCompletion),
        escapeCsv(r.retention.daysRemainingBeforePurge),
        escapeCsv(retentionLabel),
      ].join(',')
    );

    // If tournament, export child matches, games, standings, awards
    if (r.type === 'tournament' && r.tournamentData) {
      // Teams
      r.tournamentData.teams.forEach((tm) => {
        rows.push(
          [
            escapeCsv('TEAM'),
            escapeCsv(tm.id),
            escapeCsv(r.title),
            escapeCsv(r.categoryOrSport),
            escapeCsv(tm.name),
            escapeCsv(tm.organization || 'Independent'),
            escapeCsv('Participating Team'),
            escapeCsv(tm.created_at),
            escapeCsv(r.retention.daysSinceCompletion),
            escapeCsv(r.retention.daysRemainingBeforePurge),
            escapeCsv(retentionLabel),
          ].join(',')
        );
      });

      // Matches & Games
      r.tournamentData.matches.forEach((m) => {
        const teamAName = m.team_a?.name || m.team_a_id || 'TBD';
        const teamBName = m.team_b?.name || m.team_b_id || 'TBD';
        const winnerName = m.winner_team_id === m.team_a_id ? teamAName : m.winner_team_id === m.team_b_id ? teamBName : 'Unrecorded';
        rows.push(
          [
            escapeCsv('MATCH'),
            escapeCsv(m.id),
            escapeCsv(r.title),
            escapeCsv(r.categoryOrSport),
            escapeCsv(`Match #${m.match_number} (Round ${m.round_number}): ${teamAName} vs ${teamBName}`),
            escapeCsv(`Series Wins: ${m.team_a_wins} - ${m.team_b_wins}`),
            escapeCsv(winnerName),
            escapeCsv(m.completed_at || m.scheduled_time || 'N/A'),
            escapeCsv(r.retention.daysSinceCompletion),
            escapeCsv(r.retention.daysRemainingBeforePurge),
            escapeCsv(retentionLabel),
          ].join(',')
        );

        // Games inside match
        (m.games || []).forEach((g) => {
          rows.push(
            [
              escapeCsv('GAME'),
              escapeCsv(g.id),
              escapeCsv(r.title),
              escapeCsv(r.categoryOrSport),
              escapeCsv(`Match #${m.match_number} - Game ${g.game_number}`),
              escapeCsv(`Score: ${g.team_a_score} - ${g.team_b_score}`),
              escapeCsv(g.winner_team_id || 'TBD'),
              escapeCsv(g.completed_at || 'N/A'),
              escapeCsv(r.retention.daysSinceCompletion),
              escapeCsv(r.retention.daysRemainingBeforePurge),
              escapeCsv(retentionLabel),
            ].join(',')
          );
        });
      });

      // Standings
      r.tournamentData.standings.forEach((s) => {
        rows.push(
          [
            escapeCsv('STANDING'),
            escapeCsv(s.id),
            escapeCsv(r.title),
            escapeCsv(r.categoryOrSport),
            escapeCsv(`Standing Record: Team ${s.team_id}`),
            escapeCsv(`Played: ${s.matches_played} | W: ${s.wins} | L: ${s.losses} | Pts: ${s.points} | Diff: ${s.point_differential}`),
            escapeCsv(`Rank: ${s.rank || 'N/A'}${s.is_qualified ? ' (Qualified)' : s.is_eliminated ? ' (Eliminated)' : ''}`),
            escapeCsv(s.updated_at),
            escapeCsv(r.retention.daysSinceCompletion),
            escapeCsv(r.retention.daysRemainingBeforePurge),
            escapeCsv(retentionLabel),
          ].join(',')
        );
      });

      // Awards
      r.tournamentData.awards.forEach((a) => {
        rows.push(
          [
            escapeCsv('AWARD'),
            escapeCsv(a.id),
            escapeCsv(r.title),
            escapeCsv(r.categoryOrSport),
            escapeCsv(a.title),
            escapeCsv('Tournament Honor'),
            escapeCsv(a.recipient_name || a.team_id || 'Official Recipient'),
            escapeCsv(a.created_at),
            escapeCsv(r.retention.daysSinceCompletion),
            escapeCsv(r.retention.daysRemainingBeforePurge),
            escapeCsv(retentionLabel),
          ].join(',')
        );
      });
    }
  });

  const csvContent = [headers.join(','), ...rows].join('\n');

  if (typeof document !== 'undefined') {
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `magsaysay-retention-complete-export-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  return csvContent;
}
