/**
 * Manual Bracket Adjustment Service
 * Allows authorized administrators to safely adjust eligible team placements
 * or match pairings for unplayed matches in an existing bracket tree.
 *
 * Strict integrity protections:
 * - Rejects matches that are already completed, ongoing, or have scores.
 * - Rejects matches with individual game scorecards or score-correction audits.
 * - Protects downstream fixtures from being silently invalidated.
 * - Preserves bracket node IDs, rounds, and linkage without regenerating the bracket.
 * - Records an immutable audit log entry in admin_activity_logs.
 */

import { supabase } from './supabase';
import { isLiveSupabaseAvailable } from './tournaments-service';
import {
  type MatchRow,
  type BracketNode,
  getLocalMatchesStore,
  setLocalMatchesStore,
  notifyMatchesChanged
} from './bracket-service';
import { getLocalMatchGamesStore, getLocalScoreCorrectionsStore } from './scorekeeping-service';
import { getLocalAdminActivityLogs, setLocalAdminActivityLogs, type AdminActivityLogRow } from './retention';

export interface MatchAdjustmentEligibility {
  isEligible: boolean;
  reasons: string[];
}

export interface ManualBracketAdjustParams {
  matchId: string;
  newTeamAId: string | null;
  newTeamBId: string | null;
  reason: string;
  adminName?: string;
}

/**
 * Checks if a match is eligible for manual bracket adjustment.
 */
export function checkMatchAdjustmentEligibility(
  match: MatchRow | BracketNode,
  allMatches: (MatchRow | BracketNode)[] = []
): MatchAdjustmentEligibility {
  const reasons: string[] = [];

  // 1. Cannot adjust completed match
  if (match.status === 'completed') {
    reasons.push('Match is already completed and finalized.');
  }

  // 2. Cannot adjust ongoing match or match with scores
  if (match.status === 'ongoing') {
    reasons.push('Match is currently in progress.');
  }
  if ((match.team_a_wins || 0) > 0 || (match.team_b_wins || 0) > 0) {
    reasons.push('Match already has recorded scores.');
  }

  // 3. Cannot adjust if match has recorded games
  const matchGames = getLocalMatchGamesStore().filter((g) => g.match_id === match.id);
  if (matchGames.length > 0) {
    reasons.push(`Match has ${matchGames.length} recorded game scorecards in the system.`);
  }

  // 4. Cannot adjust if match has score correction records
  const corrections = getLocalScoreCorrectionsStore().filter((c) => c.match_id === match.id);
  if (corrections.length > 0) {
    reasons.push('Match has score-correction audit records.');
  }

  // 5. Downstream fixture protection: check if any downstream match linked to this node is already played/in progress
  if (match.bracket_node_id && allMatches.length > 0) {
    const downstream = allMatches.filter(
      (m) =>
        m.bracket_node_id === (match as BracketNode).next_bracket_node_id ||
        m.bracket_node_id === (match as BracketNode).loser_bracket_node_id
    );
    for (const dm of downstream) {
      if (dm.status === 'completed' || dm.status === 'ongoing' || (dm.team_a_wins || 0) > 0 || (dm.team_b_wins || 0) > 0) {
        reasons.push(`Downstream fixture (${dm.bracket_node_id}) is already active or completed.`);
      }
    }
  }

  return {
    isEligible: reasons.length === 0,
    reasons,
  };
}

/**
 * Executes a manual bracket match adjustment with strict validation, confirmation, and audit logging.
 */
export async function adjustBracketMatchPairing(
  params: ManualBracketAdjustParams
): Promise<{ success: boolean; updatedMatch?: MatchRow; error?: string }> {
  const { matchId, newTeamAId, newTeamBId, reason, adminName = 'Administrator' } = params;

  if (!reason || !reason.trim()) {
    return { success: false, error: 'A justification reason is required for manual bracket adjustment.' };
  }

  if (newTeamAId && newTeamBId && newTeamAId === newTeamBId) {
    return { success: false, error: 'A team cannot be paired against itself.' };
  }

  const allMatches = getLocalMatchesStore();
  const matchIndex = allMatches.findIndex((m) => m.id === matchId);
  if (matchIndex === -1) {
    return { success: false, error: `Match with ID ${matchId} not found.` };
  }

  const currentMatch = allMatches[matchIndex];
  const eligibility = checkMatchAdjustmentEligibility(currentMatch, allMatches);
  if (!eligibility.isEligible) {
    return { success: false, error: eligibility.reasons.join(' ') };
  }

  const nowIso = new Date().toISOString();

  // If live database is available
  if (isLiveSupabaseAvailable()) {
    try {
      const { data, error } = await (supabase.from('matches') as any)
        .update({
          team_a_id: newTeamAId,
          team_b_id: newTeamBId,
          updated_at: nowIso,
        })
        .eq('id', matchId)
        .select()
        .single();

      if (error) {
        return { success: false, error: error.message };
      }

      // Record audit log
      await (supabase.from('admin_activity_logs') as any).insert({
        admin_id: 'admin',
        admin_name: adminName,
        action: 'MANUAL_BRACKET_ADJUSTMENT',
        affected_record_type: 'matches',
        affected_record_id: matchId,
        previous_values: {
          bracket_node_id: currentMatch.bracket_node_id,
          team_a_id: currentMatch.team_a_id,
          team_b_id: currentMatch.team_b_id,
        },
        updated_values: {
          team_a_id: newTeamAId,
          team_b_id: newTeamBId,
          reason: reason.trim(),
        },
      });

      if (data) {
        allMatches[matchIndex] = {
          ...currentMatch,
          team_a_id: newTeamAId,
          team_b_id: newTeamBId,
          updated_at: nowIso,
        };
        setLocalMatchesStore([...allMatches]);
        notifyMatchesChanged();
        return { success: true, updatedMatch: data };
      }
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : 'Database update failed.' };
    }
  }

  // Local in-memory update
  const updatedMatch: MatchRow = {
    ...currentMatch,
    team_a_id: newTeamAId,
    team_b_id: newTeamBId,
    updated_at: nowIso,
  };

  allMatches[matchIndex] = updatedMatch;
  setLocalMatchesStore([...allMatches]);

  // Log in local admin activity logs
  const logs = getLocalAdminActivityLogs();
  const logEntry: AdminActivityLogRow = {
    id: typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `log-${Date.now()}`,
    admin_id: 'admin',
    admin_name: adminName,
    action: 'MANUAL_BRACKET_ADJUSTMENT',
    affected_record_type: 'matches',
    affected_record_id: matchId,
    previous_values: {
      bracket_node_id: currentMatch.bracket_node_id,
      team_a_id: currentMatch.team_a_id,
      team_b_id: currentMatch.team_b_id,
    },
    updated_values: {
      team_a_id: newTeamAId,
      team_b_id: newTeamBId,
      reason: reason.trim(),
    },
    created_at: nowIso,
  };
  setLocalAdminActivityLogs([logEntry, ...logs]);

  notifyMatchesChanged();
  return { success: true, updatedMatch };
}
