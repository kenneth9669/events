/**
 * 25-Day Retention & Day 20 Reminder Specification
 * Houses the exact verbatim reminder banner notice, retention lifecycle logic,
 * server-side retention cleanup documentation/executor, and controlled match mistake deletion
 * with strict integrity guards and municipal audit logging.
 */

import { supabase } from './supabase';
import type { Database } from '../types/database';
import {
  type MatchRow,
  getLocalMatchesStore,
  setLocalMatchesStore
} from './bracket-service';
import {
  type TournamentRow,
  getLocalTournamentsStore,
  isLiveSupabaseAvailable
} from './tournaments-service';
import {
  getLocalScoreCorrectionsStore,
  getLocalMatchGamesStore
} from './scorekeeping-service';

export const RETENTION_PERIOD_DAYS = 25;
export const RETENTION_WARNING_DAYS = 20;

/**
 * Authoritative 25-Day Retention Notice
 */
export const DAY_20_REMINDER_MESSAGE =
  'Completed events and tournaments are retained for 25 days. Please export any records you wish to keep before they are automatically deleted.';

export interface RetentionStatus {
  completedAt: Date;
  daysSinceCompletion: number;
  isDay20WarningActive: boolean;
  isExpiredDay25: boolean;
  isOverdueCleanup: boolean;
  isExportEligible: boolean;
  daysRemainingBeforePurge: number;
}

export type AdminActivityLogRow = Database['public']['Tables']['admin_activity_logs']['Row'];

// In-memory admin activity logs store for offline/local development & tests
let localAdminActivityLogsStore: AdminActivityLogRow[] = [];

export function getLocalAdminActivityLogs(): AdminActivityLogRow[] {
  return localAdminActivityLogsStore;
}

export function setLocalAdminActivityLogs(logs: AdminActivityLogRow[]) {
  localAdminActivityLogsStore = logs;
}

/**
 * Calculates retention timeline for any completed record (community event, sports tournament, esports tournament).
 * All completed events and tournaments are retained for 25 days before automated purge to conserve free plan storage.
 * Records that have reached Day 25+ remain visible as overdue cleanup and export-eligible until physical deletion.
 */
export function calculateRetentionStatus(completedAt: string | Date, now: Date = new Date()): RetentionStatus {
  const completedDate = typeof completedAt === 'string' ? new Date(completedAt) : completedAt;
  const elapsedMs = now.getTime() - completedDate.getTime();
  const elapsedDays = Math.floor(elapsedMs / (1000 * 60 * 60 * 24));

  const isDay20WarningActive = elapsedDays >= RETENTION_WARNING_DAYS && elapsedDays < RETENTION_PERIOD_DAYS;
  const isExpiredDay25 = elapsedDays >= RETENTION_PERIOD_DAYS;
  const isOverdueCleanup = elapsedDays >= RETENTION_PERIOD_DAYS;
  const isExportEligible = elapsedDays >= RETENTION_WARNING_DAYS;
  const daysRemainingBeforePurge = Math.max(0, RETENTION_PERIOD_DAYS - elapsedDays);

  return {
    completedAt: completedDate,
    daysSinceCompletion: elapsedDays,
    isDay20WarningActive,
    isExpiredDay25,
    isOverdueCleanup,
    isExportEligible,
    daysRemainingBeforePurge,
  };
}

export interface MatchDeletionEligibility {
  canDelete: boolean;
  reason?: string;
  match?: MatchRow;
  tournament?: TournamentRow;
}

/**
 * Validates whether an individual match fixture is strictly eligible for manual mistake deletion.
 * Enforces municipal integrity requirements:
 * 1. Match must exist.
 * 2. Parent tournament must NOT be completed.
 * 3. Match must have NO recorded scores (team_a_wins === 0, team_b_wins === 0, !is_draw, status !== 'completed').
 * 4. Match must have NO completed or scored match games.
 * 5. Match must have NO score correction history.
 * 6. Match must have NO downstream bracket dependencies (advancing teams assigned downstream, ongoing subsequent rounds).
 */
export function validateMatchDeletionEligibility(matchId: string): MatchDeletionEligibility {
  const matches = getLocalMatchesStore();
  const match = matches.find((m) => m.id === matchId);

  if (!match) {
    return { canDelete: false, reason: 'Match fixture not found.' };
  }

  const tournaments = getLocalTournamentsStore();
  const tournament = tournaments.find((t) => t.id === match.tournament_id);

  if (!tournament) {
    return { canDelete: false, reason: 'Parent tournament not found.' };
  }

  // 1. Completed tournament check
  if (tournament.status === 'completed') {
    return {
      canDelete: false,
      reason: 'Cannot delete matches from a completed tournament. All completed tournament records are protected under retention safeguards.',
      match,
      tournament,
    };
  }

  // 2. Match status and score check
  if (match.status === 'completed') {
    return {
      canDelete: false,
      reason: 'Completed matches cannot be deleted. If scores were entered incorrectly, use the official Score Correction audit flow.',
      match,
      tournament,
    };
  }

  if (match.team_a_wins > 0 || match.team_b_wins > 0 || match.is_draw) {
    return {
      canDelete: false,
      reason: 'Cannot delete a match with recorded series results. Clear or correct scores through the scorekeeping engine first.',
      match,
      tournament,
    };
  }

  // 3. Match games with scores check
  const games = getLocalMatchGamesStore().filter((g) => g.match_id === matchId);
  const hasGameScores = games.some(
    (g) => (g.team_a_score ?? 0) > 0 || (g.team_b_score ?? 0) > 0 || g.status === 'completed'
  );
  if (hasGameScores) {
    return {
      canDelete: false,
      reason: 'Cannot delete a match with recorded game scores or completed individual games.',
      match,
      tournament,
    };
  }

  // 4. Score correction audit trail check
  const corrections = getLocalScoreCorrectionsStore().filter((c) => c.match_id === matchId);
  if (corrections.length > 0) {
    return {
      canDelete: false,
      reason: 'Cannot delete a match that has an official score correction audit trail.',
      match,
      tournament,
    };
  }

  // 5. Downstream bracket dependency check
  if (tournament.format === 'single_elimination' || tournament.format === 'double_elimination') {
    // Check if advancing teams from this match are already assigned to downstream matches
    if (match.winner_team_id) {
      const downstreamHasWinner = matches.some(
        (m) =>
          m.tournament_id === tournament.id &&
          m.round_number > match.round_number &&
          (m.team_a_id === match.winner_team_id || m.team_b_id === match.winner_team_id)
      );
      if (downstreamHasWinner) {
        return {
          canDelete: false,
          reason: 'Match has downstream dependencies: winner has already progressed into subsequent rounds.',
          match,
          tournament,
        };
      }
    }

    // Check if tournament is actively ongoing and subsequent rounds are in progress
    if (tournament.status === 'ongoing') {
      const subsequentInProgress = matches.some(
        (m) =>
          m.tournament_id === tournament.id &&
          m.round_number > match.round_number &&
          (m.status === 'ongoing' || m.status === 'completed')
      );
      if (subsequentInProgress) {
        return {
          canDelete: false,
          reason: 'Subsequent bracket rounds are already in progress or completed. Match deletion would corrupt bracket integrity.',
          match,
          tournament,
        };
      }
    }
  }

  return { canDelete: true, match, tournament };
}

export interface DeleteMatchMistakeInput {
  matchId: string;
  reason: string;
  adminId?: string | null;
  adminName?: string;
}

/**
 * Controlled administrator-only manual deletion for individual matches created by mistake.
 * Enforces all eligibility checks, records an entry in admin_activity_logs, and deletes the match.
 */
export async function deleteMatchMistake(
  input: DeleteMatchMistakeInput
): Promise<{ success: boolean; error?: string | null; deletedMatchId?: string }> {
  try {
    const trimmedReason = (input.reason || '').trim();
    if (!trimmedReason) {
      return { success: false, error: 'A mandatory non-empty administrative deletion reason is required.' };
    }

    const eligibility = validateMatchDeletionEligibility(input.matchId);
    if (!eligibility.canDelete) {
      return { success: false, error: eligibility.reason || 'Match is ineligible for deletion.' };
    }

    const match = eligibility.match!;
    const tournament = eligibility.tournament!;
    const nowIso = new Date().toISOString();

    // 1. Live Supabase database execution
    if (isLiveSupabaseAvailable()) {
      const { error } = await (supabase.rpc as any)('delete_scheduled_match_mistake', {
        p_match_id: input.matchId,
        p_reason: trimmedReason,
        p_admin_id: input.adminId || null,
        p_admin_name: input.adminName || 'Administrator',
      });

      if (error) {
        return { success: false, error: error.message };
      }

      // Sync local store
      const remaining = getLocalMatchesStore().filter((m) => m.id !== input.matchId);
      setLocalMatchesStore(remaining);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('magsaysay:matches-updated'));
      }

      return { success: true, deletedMatchId: input.matchId, error: null };
    }

    // 2. Offline / Mock fallback execution with complete audit logging
    const adminLog: AdminActivityLogRow = {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`,
      admin_id: input.adminId || '00000000-0000-0000-0000-000000000001',
      admin_name: input.adminName || 'Administrator',
      action: 'delete_match',
      affected_record_type: 'matches',
      affected_record_id: match.id,
      previous_values: {
        match_id: match.id,
        tournament_id: match.tournament_id,
        tournament_title: tournament.title,
        bracket_node_id: match.bracket_node_id,
        match_number: match.match_number,
        round_number: match.round_number,
        team_a_id: match.team_a_id,
        team_b_id: match.team_b_id,
        status: match.status,
        scheduled_time: match.scheduled_time,
        venue_id: match.venue_id,
      },
      updated_values: {
        reason: trimmedReason,
        deleted_at: nowIso,
      },
      created_at: nowIso,
    };

    localAdminActivityLogsStore.unshift(adminLog);

    // Remove match from store
    const matches = getLocalMatchesStore().filter((m) => m.id !== input.matchId);
    setLocalMatchesStore(matches);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('magsaysay:matches-updated'));
    }

    return { success: true, deletedMatchId: input.matchId, error: null };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Match deletion failed unexpectedly.',
    };
  }
}

export interface RetentionCleanupResult {
  success: boolean;
  cutoff: string;
  deleted_events: number;
  deleted_tournaments: number;
  deleted_logs: number;
  error?: string | null;
}

/**
 * Server-Side Retention Cleanup Routine
 * In production, this executes via pg_cron or Supabase Edge Functions on a scheduled cron
 * (e.g., daily at 02:00 AM UTC) running as the dedicated magsaysay_retention_worker role.
 *
 * This function documents the scheduling requirement and provides an administrative
 * simulation/test interface for verifying 25-day purging behavior.
 */
export async function executeRetentionCleanup(now: Date = new Date()): Promise<RetentionCleanupResult> {
  const cutoff = new Date(now.getTime() - RETENTION_PERIOD_DAYS * 24 * 60 * 60 * 1000);

  if (isLiveSupabaseAvailable()) {
    const { data, error } = await supabase.rpc('cleanup_expired_records_25_days');
    if (error) {
      return {
        success: false,
        cutoff: cutoff.toISOString(),
        deleted_events: 0,
        deleted_tournaments: 0,
        deleted_logs: 0,
        error: error.message,
      };
    }
    const result = data as {
      deleted_events?: number;
      deleted_tournaments?: number;
      deleted_logs?: number;
    };
    return {
      success: true,
      cutoff: cutoff.toISOString(),
      deleted_events: result.deleted_events ?? 0,
      deleted_tournaments: result.deleted_tournaments ?? 0,
      deleted_logs: result.deleted_logs ?? 0,
      error: null,
    };
  }

  // Offline / Mock purge simulation for records completed <= cutoff
  const tournaments = getLocalTournamentsStore();
  const expiredTournIds = new Set<string>();

  tournaments.forEach((t) => {
    if (t.status === 'completed' && t.completed_at && new Date(t.completed_at) <= cutoff) {
      expiredTournIds.add(t.id);
    }
  });

  // Purge matches belonging to expired tournaments
  const currentMatches = getLocalMatchesStore();
  const remainingMatches = currentMatches.filter((m) => !expiredTournIds.has(m.tournament_id));
  setLocalMatchesStore(remainingMatches);

  // Purge admin activity logs older than 25 days
  const remainingLogs = localAdminActivityLogsStore.filter(
    (l) => new Date(l.created_at) > cutoff
  );
  localAdminActivityLogsStore = remainingLogs;

  return {
    success: true,
    cutoff: cutoff.toISOString(),
    deleted_events: 0,
    deleted_tournaments: expiredTournIds.size,
    deleted_logs: localAdminActivityLogsStore.length - remainingLogs.length,
    error: null,
  };
}
