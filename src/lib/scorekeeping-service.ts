import { supabase } from './supabase';
import type { Database, SeriesFormat } from '../types/database';
import {
  type MatchRow,
  getLocalMatchesStore,
  setLocalMatchesStore
} from './bracket-service';
import {
  type TournamentRow,
  type TeamRow,
  isLiveSupabaseAvailable,
  getLocalTournamentsStore,
  getLocalTeamsStore
} from './tournaments-service';

export type StandingRow = Database['public']['Tables']['standings']['Row'];
export type ScoreCorrectionRow = Database['public']['Tables']['score_correction_history']['Row'];
export type MatchGameRow = Database['public']['Tables']['match_games']['Row'];

export interface GameScoreInput {
  game_number: number;
  team_a_score: number;
  team_b_score: number;
  winner_team_id?: string | null;
}

export interface FinalizeMatchInput {
  match_id: string;
  team_a_wins: number;
  team_b_wins: number;
  winner_team_id: string | null;
  loser_team_id: string | null;
  is_draw?: boolean;
  game_scores?: GameScoreInput[];
  admin_id?: string | null;
  admin_name?: string;
}

export interface ScoreCorrectionInput {
  match_id: string;
  updated_team_a_wins: number;
  updated_team_b_wins: number;
  updated_winner_team_id: string | null;
  updated_loser_team_id: string | null;
  is_draw?: boolean;
  game_scores?: GameScoreInput[];
  reason: string;
  admin_id?: string | null;
  admin_name?: string;
}

export interface ValidationResult {
  isValid: boolean;
  error?: string;
}

export interface DownstreamConflictCheck {
  hasConflict: boolean;
  conflictCount: number;
  conflictingMatches: MatchRow[];
  message?: string;
}

// In-memory standings store for local development / tests
let localStandingsStore: StandingRow[] = [];
let localScoreCorrectionsStore: ScoreCorrectionRow[] = [];
let localMatchGamesStore: MatchGameRow[] = [];

export function getLocalStandingsStore(): StandingRow[] {
  return localStandingsStore;
}

export function setLocalStandingsStore(standings: StandingRow[]) {
  localStandingsStore = standings;
}

export function getLocalScoreCorrectionsStore(): ScoreCorrectionRow[] {
  return localScoreCorrectionsStore;
}

export function setLocalScoreCorrectionsStore(records: ScoreCorrectionRow[]) {
  localScoreCorrectionsStore = records;
}

export function getLocalMatchGamesStore(): MatchGameRow[] {
  return localMatchGamesStore;
}

export function setLocalMatchGamesStore(games: MatchGameRow[]) {
  localMatchGamesStore = games;
}

function notifyStandingsUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('magsaysay:standings-updated'));
    window.dispatchEvent(new CustomEvent('magsaysay:matches-updated'));
  }
}

/**
 * Calculates required win threshold for any best-of series format.
 */
export function getRequiredSeriesWins(seriesFormat: SeriesFormat, customTarget?: number | null): number {
  switch (seriesFormat) {
    case 'best_of_1':
      return 1;
    case 'best_of_3':
      return 2;
    case 'best_of_5':
      return 3;
    case 'best_of_7':
      return 4;
    case 'best_of_custom':
      return customTarget && customTarget > 0 ? Math.floor(customTarget / 2) + 1 : 1;
    default:
      return 1;
  }
}

/**
 * Maximum possible games for a given series format.
 */
export function getMaxSeriesGames(seriesFormat: SeriesFormat, customTarget?: number | null): number {
  switch (seriesFormat) {
    case 'best_of_1':
      return 1;
    case 'best_of_3':
      return 3;
    case 'best_of_5':
      return 5;
    case 'best_of_7':
      return 7;
    case 'best_of_custom':
      return customTarget && customTarget > 0 ? customTarget : 1;
    default:
      return 1;
  }
}

/**
 * Validates match result before recording.
 */
export function validateMatchResult(
  match: MatchRow,
  tournament: TournamentRow,
  input: {
    team_a_wins: number;
    team_b_wins: number;
    winner_team_id: string | null;
    loser_team_id: string | null;
    is_draw?: boolean;
    game_scores?: GameScoreInput[];
  }
): ValidationResult {
  // 1. Basic score validity
  if (input.team_a_wins < 0 || input.team_b_wins < 0) {
    return { isValid: false, error: 'Wins cannot be negative numbers.' };
  }
  if (!Number.isInteger(input.team_a_wins) || !Number.isInteger(input.team_b_wins)) {
    return { isValid: false, error: 'Wins must be whole integers.' };
  }

  // 2. Prevent team playing itself
  if (match.team_a_id && match.team_b_id && match.team_a_id === match.team_b_id) {
    return { isValid: false, error: 'A team cannot play against itself.' };
  }

  // 3. Status checks
  if (match.status === 'postponed' || match.status === 'cancelled') {
    return {
      isValid: false,
      error: `Match is marked as ${match.status}. Reactivate or schedule it before recording results.`
    };
  }

  // 4. Series format constraints
  const requiredWins = getRequiredSeriesWins(match.series_format as SeriesFormat, match.custom_best_of_target);
  const maxGames = getMaxSeriesGames(match.series_format as SeriesFormat, match.custom_best_of_target);

  if (!input.is_draw && (input.team_a_wins > requiredWins || input.team_b_wins > requiredWins)) {
    return {
      isValid: false,
      error: `A team cannot exceed ${requiredWins} wins in a ${match.series_format.replace('_', ' ')} series.`
    };
  }

  if (!input.is_draw && (input.team_a_wins + input.team_b_wins > maxGames)) {
    return {
      isValid: false,
      error: `Total games played (${input.team_a_wins + input.team_b_wins}) exceeds series maximum of ${maxGames}.`
    };
  }

  // 5. Elimination format constraints
  const isElimination =
    tournament.format === 'single_elimination' ||
    tournament.format === 'double_elimination' ||
    match.bracket_type === 'upper' ||
    match.bracket_type === 'lower' ||
    match.bracket_type === 'final';

  if (isElimination) {
    if (input.is_draw) {
      return { isValid: false, error: 'Draws are strictly prohibited in elimination bracket matches.' };
    }
    if (!input.winner_team_id) {
      return { isValid: false, error: 'An elimination match must produce a clear winning team.' };
    }
    if (input.team_a_wins === input.team_b_wins) {
      return { isValid: false, error: 'Elimination series cannot end in a tied win count.' };
    }
    const winningWins = input.winner_team_id === match.team_a_id ? input.team_a_wins : input.team_b_wins;
    if (winningWins < requiredWins) {
      return {
        isValid: false,
        error: `Winning team must reach ${requiredWins} series win(s) to clinch a ${match.series_format.replace('_', ' ')} series.`
      };
    }
  }

  // 6. Draw rules (permitted only in Football round_robin / league)
  if (input.is_draw) {
    const isFootball = tournament.sport_type.toLowerCase() === 'football';
    const isRoundRobinOrLeague = tournament.format === 'round_robin' || tournament.format === 'league';

    if (!isFootball || !isRoundRobinOrLeague) {
      return {
        isValid: false,
        error: `Draws are only permitted in Football Round Robin or League competitions.`
      };
    }
    if (input.team_a_wins !== input.team_b_wins) {
      return { isValid: false, error: 'A drawn match must have equal team wins.' };
    }
    if (input.winner_team_id !== null) {
      return { isValid: false, error: 'A drawn match cannot have an assigned winner team.' };
    }
  }

  // 7. Individual game score validation if provided
  if (input.game_scores && input.game_scores.length > 0) {
    for (const g of input.game_scores) {
      if (g.team_a_score < 0 || g.team_b_score < 0) {
        return { isValid: false, error: `Game ${g.game_number}: Scores cannot be negative.` };
      }
      if (!Number.isInteger(g.team_a_score) || !Number.isInteger(g.team_b_score)) {
        return { isValid: false, error: `Game ${g.game_number}: Scores must be integers.` };
      }

      // Sport specific validations
      const sport = tournament.sport_type.toLowerCase();
      if (sport === 'basketball' && g.team_a_score === g.team_b_score && g.team_a_score > 0) {
        return { isValid: false, error: `Game ${g.game_number}: Basketball games cannot end in a tie.` };
      }
      if (sport === 'volleyball') {
        if (g.team_a_score === g.team_b_score && g.team_a_score > 0) {
          return { isValid: false, error: `Game ${g.game_number}: Volleyball sets cannot end in a tie.` };
        }
      }
      if (sport === 'badminton') {
        if (g.team_a_score === g.team_b_score && g.team_a_score > 0) {
          return { isValid: false, error: `Game ${g.game_number}: Badminton games cannot end in a tie.` };
        }
      }
    }
  }

  return { isValid: true };
}

/**
 * Checks if changing a match winner would conflict with downstream matches
 * that have already started or concluded.
 */
export function checkDownstreamConflict(
  match: MatchRow,
  allTournamentMatches: MatchRow[]
): DownstreamConflictCheck {
  if (!match.winner_team_id) {
    return { hasConflict: false, conflictCount: 0, conflictingMatches: [] };
  }

  // Find matches in subsequent rounds that involve the current winner
  const downstreamMatches = allTournamentMatches.filter(
    (m) =>
      m.tournament_id === match.tournament_id &&
      m.round_number > match.round_number &&
      (m.team_a_id === match.winner_team_id || m.team_b_id === match.winner_team_id)
  );

  const activeDownstream = downstreamMatches.filter(
    (m) => m.status === 'ongoing' || m.status === 'completed'
  );

  if (activeDownstream.length > 0) {
    return {
      hasConflict: true,
      conflictCount: activeDownstream.length,
      conflictingMatches: activeDownstream,
      message: `Cannot automatically change winner: ${activeDownstream.length} subsequent match(es) in later rounds have already started or concluded with the previous winner. Downstream fixtures must be corrected or reset first.`,
    };
  }

  return { hasConflict: false, conflictCount: 0, conflictingMatches: [] };
}

/**
 * Advances winner and loser through the bracket tree without regenerating matches.
 */
export function advanceBracketProgression(
  completedMatch: MatchRow,
  allMatches: MatchRow[],
  winnerId: string,
  loserId: string | null,
  tournamentFormat: string
): { updatedMatches: MatchRow[]; nextMatch: MatchRow | null; grandFinalResetNeeded?: boolean } {
  const matchesCopy = allMatches.map((m) => ({ ...m }));
  let nextMatch: MatchRow | null = null;
  let grandFinalResetNeeded = false;

  const currentIdx = matchesCopy.findIndex((m) => m.id === completedMatch.id);
  if (currentIdx !== -1) {
    matchesCopy[currentIdx].winner_team_id = winnerId;
    matchesCopy[currentIdx].loser_team_id = loserId;
    matchesCopy[currentIdx].status = 'completed';
  }

  // 1. Single Elimination Progression
  if (tournamentFormat === 'single_elimination') {
    const nextRound = completedMatch.round_number + 1;
    const nextMatchNumber = Math.ceil(completedMatch.match_number / 2);
    const isTeamA = completedMatch.match_number % 2 !== 0;

    // Find next round match
    const targetMatch = matchesCopy.find(
      (m) => m.round_number === nextRound && m.match_number === nextMatchNumber
    );

    if (targetMatch) {
      if (isTeamA) {
        targetMatch.team_a_id = winnerId;
      } else {
        targetMatch.team_b_id = winnerId;
      }
      targetMatch.updated_at = new Date().toISOString();
      nextMatch = targetMatch;
    }
  }

  // 2. Double Elimination Progression
  else if (tournamentFormat === 'double_elimination') {
    const isUpper = completedMatch.bracket_type === 'upper';
    const isLower = completedMatch.bracket_type === 'lower';
    const isFinal = completedMatch.bracket_type === 'final';

    if (isUpper) {
      // Upper Bracket progression
      // Calculate upper rounds
      const upperMatches = matchesCopy.filter((m) => m.bracket_type === 'upper');
      const maxUpperRound = Math.max(...upperMatches.map((m) => m.round_number), 1);

      if (completedMatch.round_number === maxUpperRound) {
        // Upper Final winner goes to Grand Finals (GF-M1) as team_a
        const gf = matchesCopy.find((m) => m.bracket_node_id === 'GF-M1');
        if (gf) {
          gf.team_a_id = winnerId;
          gf.updated_at = new Date().toISOString();
          nextMatch = gf;
        }

        // Upper Final loser drops to Lower Final (LB-FINAL)
        const lbFinal = matchesCopy.find((m) => m.bracket_node_id === 'LB-FINAL');
        if (lbFinal && loserId) {
          lbFinal.team_a_id = loserId;
          lbFinal.updated_at = new Date().toISOString();
        }
      } else {
        // Winner advances to next upper round
        const nextRound = completedMatch.round_number + 1;
        const nextMatchNumber = Math.ceil(completedMatch.match_number / 2);
        const isTeamA = completedMatch.match_number % 2 !== 0;

        const nextUpper = matchesCopy.find(
          (m) => m.bracket_type === 'upper' && m.round_number === nextRound && m.match_number === nextMatchNumber
        );
        if (nextUpper) {
          if (isTeamA) nextUpper.team_a_id = winnerId;
          else nextUpper.team_b_id = winnerId;
          nextUpper.updated_at = new Date().toISOString();
          nextMatch = nextUpper;
        }

        // Loser drops to Lower Bracket
        if (loserId) {
          // Round 1 losers drop to LB Round 1
          const targetLbRound = completedMatch.round_number === 1 ? 1 : (completedMatch.round_number - 1) * 2;
          const targetLbMatchNumber = Math.ceil(completedMatch.match_number / 2);
          const lbMatch = matchesCopy.find(
            (m) => m.bracket_type === 'lower' && m.round_number === targetLbRound && m.match_number === targetLbMatchNumber
          );
          if (lbMatch) {
            if (!lbMatch.team_a_id) lbMatch.team_a_id = loserId;
            else if (!lbMatch.team_b_id) lbMatch.team_b_id = loserId;
            lbMatch.updated_at = new Date().toISOString();
          }
        }
      }
    } else if (isLower) {
      // Lower Bracket progression
      const lowerMatches = matchesCopy.filter((m) => m.bracket_type === 'lower');
      const maxLowerRound = Math.max(...lowerMatches.map((m) => m.round_number), 1);

      if (completedMatch.round_number === maxLowerRound || completedMatch.bracket_node_id === 'LB-FINAL') {
        // Lower Final winner advances to Grand Finals (GF-M1) as team_b
        const gf = matchesCopy.find((m) => m.bracket_node_id === 'GF-M1');
        if (gf) {
          gf.team_b_id = winnerId;
          gf.updated_at = new Date().toISOString();
          nextMatch = gf;
        }
      } else {
        // Advance to next Lower round
        const nextRound = completedMatch.round_number + 1;
        const nextLower = matchesCopy.find(
          (m) => m.bracket_type === 'lower' && m.round_number === nextRound
        );
        if (nextLower) {
          if (!nextLower.team_a_id) nextLower.team_a_id = winnerId;
          else if (!nextLower.team_b_id) nextLower.team_b_id = winnerId;
          nextLower.updated_at = new Date().toISOString();
          nextMatch = nextLower;
        }
      }
    } else if (isFinal) {
      // Grand Finals logic
      if (completedMatch.bracket_node_id === 'GF-M1') {
        // If team_a (Upper Bracket winner) wins, they win the tournament!
        if (winnerId === completedMatch.team_a_id) {
          // Championship concluded!
          grandFinalResetNeeded = false;
        } else {
          // Lower bracket winner defeated Upper bracket winner!
          // Bracket Reset match (GF-RESET) is activated!
          grandFinalResetNeeded = true;
          const gfReset = matchesCopy.find((m) => m.bracket_node_id === 'GF-RESET');
          if (gfReset) {
            gfReset.team_a_id = completedMatch.team_a_id;
            gfReset.team_b_id = completedMatch.team_b_id;
            gfReset.status = 'scheduled';
            gfReset.updated_at = new Date().toISOString();
            nextMatch = gfReset;
          }
        }
      }
    }
  }

  return { updatedMatches: matchesCopy, nextMatch, grandFinalResetNeeded };
}

/**
 * Calculates Round Robin and League Standings deterministically.
 */
export function calculateTournamentStandings(
  tournament: TournamentRow,
  teams: TeamRow[],
  matches: MatchRow[],
  matchGames: MatchGameRow[] = []
): StandingRow[] {
  const isFootball = tournament.sport_type.toLowerCase() === 'football';
  const completedMatches = matches.filter(
    (m) => m.tournament_id === tournament.id && m.status === 'completed'
  );

  // Map to hold team stats
  const statsMap = new Map<
    string,
    {
      team: TeamRow;
      mp: number;
      w: number;
      l: number;
      d: number;
      pf: number;
      pa: number;
      pts: number;
    }
  >();

  for (const t of teams) {
    statsMap.set(t.id, {
      team: t,
      mp: 0,
      w: 0,
      l: 0,
      d: 0,
      pf: 0,
      pa: 0,
      pts: 0,
    });
  }

  // Aggregate match results
  for (const m of completedMatches) {
    if (!m.team_a_id || !m.team_b_id) continue;
    const statsA = statsMap.get(m.team_a_id);
    const statsB = statsMap.get(m.team_b_id);
    if (!statsA || !statsB) continue;

    statsA.mp += 1;
    statsB.mp += 1;

    if (m.is_draw) {
      statsA.d += 1;
      statsB.d += 1;
      statsA.pts += isFootball ? 1 : 1;
      statsB.pts += isFootball ? 1 : 1;
    } else if (m.winner_team_id === m.team_a_id) {
      statsA.w += 1;
      statsB.l += 1;
      statsA.pts += isFootball ? 3 : 2;
    } else if (m.winner_team_id === m.team_b_id) {
      statsB.w += 1;
      statsA.l += 1;
      statsB.pts += isFootball ? 3 : 2;
    }

    // Accumulate points for / against from match_games or wins
    const relatedGames = matchGames.filter((g) => g.match_id === m.id && g.status === 'completed');
    if (relatedGames.length > 0) {
      for (const g of relatedGames) {
        statsA.pf += g.team_a_score;
        statsA.pa += g.team_b_score;
        statsB.pf += g.team_b_score;
        statsB.pa += g.team_a_score;
      }
    } else {
      // Fallback to series game wins
      statsA.pf += m.team_a_wins;
      statsA.pa += m.team_b_wins;
      statsB.pf += m.team_b_wins;
      statsB.pa += m.team_a_wins;
    }
  }

  // Convert to array
  const standingsList = Array.from(statsMap.values()).map((s) => ({
    ...s,
    pd: s.pf - s.pa,
  }));

  // Deterministic Sorting:
  // 1. Points (DESC)
  // 2. Wins (DESC)
  // 3. Head to Head between tied teams (if 2 teams tied on points)
  // 4. Point Differential (DESC)
  // 5. Points For (DESC)
  // 6. Alphabetical by Team Name (ASC)
  standingsList.sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.w !== a.w) return b.w - a.w;

    // Head-to-Head check
    const h2h = completedMatches.find(
      (m) =>
        (m.team_a_id === a.team.id && m.team_b_id === b.team.id) ||
        (m.team_a_id === b.team.id && m.team_b_id === a.team.id)
    );
    if (h2h && !h2h.is_draw && h2h.winner_team_id) {
      if (h2h.winner_team_id === a.team.id) return -1;
      if (h2h.winner_team_id === b.team.id) return 1;
    }

    if (b.pd !== a.pd) return b.pd - a.pd;
    if (b.pf !== a.pf) return b.pf - a.pf;
    return a.team.name.localeCompare(b.team.name);
  });

  const nowIso = new Date().toISOString();
  const qualificationSlots = tournament.qualification_slots || 0;

  return standingsList.map((item, idx) => {
    const rank = idx + 1;
    const isQualified = qualificationSlots > 0 && rank <= qualificationSlots;
    const isEliminated = qualificationSlots > 0 && rank > qualificationSlots;

    return {
      id: `std-${tournament.id}-${item.team.id}`,
      tournament_id: tournament.id,
      team_id: item.team.id,
      matches_played: item.mp,
      wins: item.w,
      losses: item.l,
      draws: item.d,
      points: item.pts,
      points_for: item.pf,
      points_against: item.pa,
      point_differential: item.pd,
      rank: rank,
      is_qualified: isQualified,
      is_eliminated: isEliminated,
      updated_at: nowIso,
    };
  });
}

/**
 * Finalizes a match result transactionally.
 */
export async function finalizeMatchResult(
  input: FinalizeMatchInput
): Promise<{ success: boolean; match?: MatchRow; error?: string | null }> {
  try {
    const matches = getLocalMatchesStore();
    const match = matches.find((m) => m.id === input.match_id);
    if (!match) {
      return { success: false, error: `Match ${input.match_id} not found.` };
    }

    const tournaments = getLocalTournamentsStore();
    const tournament = tournaments.find((t) => t.id === match.tournament_id);
    if (!tournament) {
      return { success: false, error: `Parent tournament not found.` };
    }

    // Validation
    const validation = validateMatchResult(match, tournament, {
      team_a_wins: input.team_a_wins,
      team_b_wins: input.team_b_wins,
      winner_team_id: input.winner_team_id,
      loser_team_id: input.loser_team_id,
      is_draw: input.is_draw,
      game_scores: input.game_scores,
    });

    if (!validation.isValid) {
      return { success: false, error: validation.error };
    }

    const nowIso = new Date().toISOString();

    // 1. Live Supabase Execution
    if (isLiveSupabaseAvailable()) {
      const { error } = await (supabase.rpc as any)('finalize_match_result_transactional', {
        p_match_id: input.match_id,
        p_team_a_wins: input.team_a_wins,
        p_team_b_wins: input.team_b_wins,
        p_winner_team_id: input.winner_team_id,
        p_loser_team_id: input.loser_team_id,
        p_is_draw: input.is_draw || false,
        p_game_scores: input.game_scores || [],
        p_admin_id: input.admin_id || null,
        p_admin_name: input.admin_name || 'Administrator',
      });

      if (error) {
        return { success: false, error: error.message };
      }
    }

    // 2. Local State Execution
    const matchIdx = matches.findIndex((m) => m.id === input.match_id);
    if (matchIdx !== -1) {
      matches[matchIdx] = {
        ...matches[matchIdx],
        team_a_wins: input.team_a_wins,
        team_b_wins: input.team_b_wins,
        winner_team_id: input.winner_team_id,
        loser_team_id: input.loser_team_id,
        is_draw: input.is_draw || false,
        status: 'completed',
        completed_at: nowIso,
        updated_at: nowIso,
      };
    }

    // Handle game scores in local store
    if (input.game_scores && input.game_scores.length > 0) {
      for (const g of input.game_scores) {
        localMatchGamesStore = localMatchGamesStore.filter(
          (mg) => !(mg.match_id === input.match_id && mg.game_number === g.game_number)
        );
        localMatchGamesStore.push({
          id: `mg-${input.match_id}-${g.game_number}`,
          match_id: input.match_id,
          game_number: g.game_number,
          team_a_score: g.team_a_score,
          team_b_score: g.team_b_score,
          winner_team_id: g.winner_team_id || null,
          status: 'completed',
          completed_at: nowIso,
          created_at: nowIso,
          updated_at: nowIso,
        });
      }
    }

    // Bracket Advancement if Elimination
    if (
      tournament.format === 'single_elimination' ||
      tournament.format === 'double_elimination' ||
      match.bracket_type === 'upper' ||
      match.bracket_type === 'lower' ||
      match.bracket_type === 'final'
    ) {
      if (input.winner_team_id) {
        const advancement = advanceBracketProgression(
          matches[matchIdx],
          matches,
          input.winner_team_id,
          input.loser_team_id,
          tournament.format
        );
        setLocalMatchesStore(advancement.updatedMatches);
      }
    } else if (tournament.format === 'round_robin' || tournament.format === 'league') {
      // Recalculate standings
      const teams = getLocalTeamsStore().filter((tm) => tm.tournament_id === tournament.id);
      const updatedStandings = calculateTournamentStandings(
        tournament,
        teams,
        matches,
        localMatchGamesStore
      );
      // Replace standings for this tournament
      localStandingsStore = localStandingsStore.filter((s) => s.tournament_id !== tournament.id);
      localStandingsStore.push(...updatedStandings);
    }

    notifyStandingsUpdated();
    return { success: true, match: matches[matchIdx], error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to finalize match result' };
  }
}

/**
 * Submits an administrative score correction with a mandatory audit reason.
 */
export async function correctMatchScore(
  input: ScoreCorrectionInput
): Promise<{ success: boolean; match?: MatchRow; error?: string | null }> {
  try {
    if (!input.reason || input.reason.trim() === '') {
      return { success: false, error: 'A non-empty correction reason is strictly mandatory.' };
    }

    const matches = getLocalMatchesStore();
    const match = matches.find((m) => m.id === input.match_id);
    if (!match) {
      return { success: false, error: `Match ${input.match_id} not found.` };
    }

    const tournaments = getLocalTournamentsStore();
    const tournament = tournaments.find((t) => t.id === match.tournament_id);
    if (!tournament) {
      return { success: false, error: `Parent tournament not found.` };
    }

    // Downstream conflict check if winner changes
    if (
      match.winner_team_id &&
      input.updated_winner_team_id &&
      match.winner_team_id !== input.updated_winner_team_id
    ) {
      const conflictCheck = checkDownstreamConflict(match, matches);
      if (conflictCheck.hasConflict) {
        return { success: false, error: conflictCheck.message };
      }
    }

    const nowIso = new Date().toISOString();

    // 1. Live Supabase Execution
    if (isLiveSupabaseAvailable()) {
      const { error } = await (supabase.rpc as any)('correct_match_score_transactional', {
        p_match_id: input.match_id,
        p_updated_team_a_wins: input.updated_team_a_wins,
        p_updated_team_b_wins: input.updated_team_b_wins,
        p_updated_winner_team_id: input.updated_winner_team_id,
        p_updated_loser_team_id: input.updated_loser_team_id,
        p_is_draw: input.is_draw || false,
        p_game_scores: input.game_scores || [],
        p_reason: input.reason.trim(),
        p_admin_id: input.admin_id || null,
        p_admin_name: input.admin_name || 'Administrator',
      });

      if (error) {
        return { success: false, error: error.message };
      }
    }

    // 2. Append-only Audit Log to local store
    localScoreCorrectionsStore.push({
      id: `corr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      match_id: input.match_id,
      game_id: null,
      game_number: 0,
      correction_type: 'match_result',
      previous_team_a_score: match.team_a_wins,
      previous_team_b_score: match.team_b_wins,
      updated_team_a_score: input.updated_team_a_wins,
      updated_team_b_score: input.updated_team_b_wins,
      previous_winner_team_id: match.winner_team_id,
      updated_winner_team_id: input.updated_winner_team_id,
      previous_team_a_wins: match.team_a_wins,
      previous_team_b_wins: match.team_b_wins,
      updated_team_a_wins: input.updated_team_a_wins,
      updated_team_b_wins: input.updated_team_b_wins,
      corrected_by: input.admin_id || null,
      admin_name: input.admin_name || 'Administrator',
      reason: input.reason.trim(),
      corrected_at: nowIso,
    });

    // Update match record
    const matchIdx = matches.findIndex((m) => m.id === input.match_id);
    if (matchIdx !== -1) {
      matches[matchIdx] = {
        ...matches[matchIdx],
        team_a_wins: input.updated_team_a_wins,
        team_b_wins: input.updated_team_b_wins,
        winner_team_id: input.updated_winner_team_id,
        loser_team_id: input.updated_loser_team_id,
        is_draw: input.is_draw || false,
        updated_at: nowIso,
      };
    }

    // Propagate winner update to immediate downstream match if unplayed
    if (
      match.winner_team_id !== input.updated_winner_team_id &&
      input.updated_winner_team_id
    ) {
      if (tournament.format === 'single_elimination') {
        const nextRound = match.round_number + 1;
        const nextMatchNumber = Math.ceil(match.match_number / 2);
        const isTeamA = match.match_number % 2 !== 0;
        const nextMatch = matches.find(
          (m) => m.round_number === nextRound && m.match_number === nextMatchNumber
        );
        if (nextMatch && nextMatch.status === 'scheduled') {
          if (isTeamA) nextMatch.team_a_id = input.updated_winner_team_id;
          else nextMatch.team_b_id = input.updated_winner_team_id;
          nextMatch.updated_at = nowIso;
        }
      }
    }

    // Synchronize standings
    if (tournament.format === 'round_robin' || tournament.format === 'league') {
      const teams = getLocalTeamsStore().filter((tm) => tm.tournament_id === tournament.id);
      const updatedStandings = calculateTournamentStandings(
        tournament,
        teams,
        matches,
        localMatchGamesStore
      );
      localStandingsStore = localStandingsStore.filter((s) => s.tournament_id !== tournament.id);
      localStandingsStore.push(...updatedStandings);
    }

    notifyStandingsUpdated();
    return { success: true, match: matches[matchIdx], error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Score correction failed' };
  }
}

/**
 * Fetches score correction audit history for a match or entire tournament.
 */
export async function fetchScoreCorrectionHistory(
  matchId?: string
): Promise<{ data: ScoreCorrectionRow[]; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      const filtered = matchId
        ? localScoreCorrectionsStore.filter((c) => c.match_id === matchId)
        : localScoreCorrectionsStore;
      filtered.sort((a, b) => new Date(b.corrected_at).getTime() - new Date(a.corrected_at).getTime());
      return { data: filtered, error: null };
    }

    let query = supabase.from('score_correction_history').select('*');
    if (matchId) {
      query = query.eq('match_id', matchId);
    }
    const { data, error } = await query.order('corrected_at', { ascending: false });

    if (error) {
      const fallback = matchId
        ? localScoreCorrectionsStore.filter((c) => c.match_id === matchId)
        : localScoreCorrectionsStore;
      return { data: fallback, error: null };
    }

    return { data: (data as ScoreCorrectionRow[]) || [], error: null };
  } catch (err: unknown) {
    return { data: [], error: err instanceof Error ? err.message : 'Failed to fetch score history' };
  }
}

/**
 * Completes a tournament once all required matches are completed.
 */
export async function completeTournament(
  tournamentId: string,
  adminId?: string | null
): Promise<{ success: boolean; champion?: TeamRow | null; runnerUp?: TeamRow | null; error?: string | null }> {
  try {
    const tournaments = getLocalTournamentsStore();
    const tIdx = tournaments.findIndex((t) => t.id === tournamentId);
    if (tIdx === -1) {
      return { success: false, error: 'Tournament not found.' };
    }

    const tournament = tournaments[tIdx];
    const matches = getLocalMatchesStore().filter((m) => m.tournament_id === tournamentId);
    const teams = getLocalTeamsStore().filter((tm) => tm.tournament_id === tournamentId);

    // Check required matches
    const pendingMatches = matches.filter(
      (m) => m.status !== 'completed' && m.status !== 'cancelled' && m.bracket_node_id !== 'GF-RESET'
    );

    if (pendingMatches.length > 0) {
      return {
        success: false,
        error: `Cannot complete tournament: ${pendingMatches.length} match(es) are still pending.`
      };
    }

    let championId: string | null = null;
    let runnerUpId: string | null = null;

    if (tournament.format === 'single_elimination' || tournament.format === 'double_elimination') {
      const gfReset = matches.find((m) => m.bracket_node_id === 'GF-RESET' && m.status === 'completed');
      if (gfReset) {
        championId = gfReset.winner_team_id;
        runnerUpId = gfReset.loser_team_id;
      } else {
        const gf = matches.find(
          (m) => (m.bracket_node_id === 'GF-M1' || m.bracket_node_id === 'FINAL-M1' || m.bracket_type === 'final') && m.status === 'completed'
        );
        if (gf) {
          championId = gf.winner_team_id;
          runnerUpId = gf.loser_team_id;
        }
      }
    } else {
      // Standings
      const standings = calculateTournamentStandings(tournament, teams, matches, localMatchGamesStore);
      const rank1 = standings.find((s) => s.rank === 1);
      const rank2 = standings.find((s) => s.rank === 2);
      championId = rank1?.team_id || null;
      runnerUpId = rank2?.team_id || null;
    }

    const nowIso = new Date().toISOString();

    if (isLiveSupabaseAvailable()) {
      await (supabase.rpc as any)('complete_tournament_transactional', {
        p_tournament_id: tournamentId,
        p_admin_id: adminId || null,
      });
    }

    tournaments[tIdx] = {
      ...tournament,
      status: 'completed',
      completed_at: nowIso,
      updated_at: nowIso,
    };

    const championTeam = championId ? teams.find((tm) => tm.id === championId) || null : null;
    const runnerUpTeam = runnerUpId ? teams.find((tm) => tm.id === runnerUpId) || null : null;

    notifyStandingsUpdated();
    return { success: true, champion: championTeam, runnerUp: runnerUpTeam, error: null };
  } catch (err: unknown) {
    return { success: false, error: err instanceof Error ? err.message : 'Failed to complete tournament' };
  }
}
