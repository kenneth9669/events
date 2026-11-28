import { supabase } from './supabase';
import type { Database, BracketType, SeriesFormat, MatchStatus, PublicationStatus } from '../types/database';
import type { TournamentRow, TeamRow } from './tournaments-service';
import { fetchTeamsForTournament, isLiveSupabaseAvailable, getLocalTournamentsStore } from './tournaments-service';
import { SAMPLE_DASHBOARD_MATCHES } from './dashboard-fixtures';
import { getLocalAdminActivityLogs, setLocalAdminActivityLogs, type AdminActivityLogRow } from './retention';

export type MatchRow = Database['public']['Tables']['matches']['Row'];
export type MatchInsert = Database['public']['Tables']['matches']['Insert'];
export type MatchUpdate = Database['public']['Tables']['matches']['Update'];

export interface BracketNode {
  id: string;
  tournament_id: string;
  round_number: number;
  match_number: number;
  bracket_type: BracketType;
  bracket_node_id: string;
  series_format: SeriesFormat;
  team_a_id: string | null;
  team_b_id: string | null;
  team_a?: TeamRow | null;
  team_b?: TeamRow | null;
  team_a_wins: number;
  team_b_wins: number;
  winner_team_id: string | null;
  loser_team_id: string | null;
  scheduled_time: string | null;
  status: MatchStatus;
  publication_status: PublicationStatus;
  is_bye: boolean;
  advancing_team?: TeamRow | null;
  next_bracket_node_id?: string | null;
  loser_bracket_node_id?: string | null;
}

export interface BracketRound {
  round_number: number;
  round_name: string;
  bracket_type: BracketType;
  matches: BracketNode[];
}

export interface TournamentBracketTree {
  tournament: TournamentRow;
  format: 'single_elimination' | 'double_elimination' | 'round_robin_playoff' | 'league_playoff';
  total_teams: number;
  bracket_size: number;
  total_byes: number;
  upper_bracket: BracketRound[];
  lower_bracket?: BracketRound[];
  grand_final?: BracketNode | null;
  grand_final_reset?: BracketNode | null;
  all_matches: BracketNode[];
}

export interface ManualMatchupSlot {
  match_number: number;
  team_a_id: string | null;
  team_b_id: string | null;
}

export interface BracketGenerationOptions {
  series_format?: SeriesFormat;
  seeding_method?: 'standard' | 'random' | 'manual';
  custom_team_ids?: string[]; // Custom ordered seeds
  manual_matchups?: ManualMatchupSlot[]; // Direct Round 1 pairings
  force_regenerate?: boolean;
}

// In-memory matches store for offline/local development & tests
let localMatchesStore: MatchRow[] = [...SAMPLE_DASHBOARD_MATCHES];

export function getLocalMatchesStore(): MatchRow[] {
  return localMatchesStore;
}

export function setLocalMatchesStore(matches: MatchRow[]) {
  localMatchesStore = matches;
}

export function notifyMatchesChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('magsaysay:matches-updated'));
  }
}

/**
 * Standard tournament seed pairing algorithm.
 * Generates NCAA / FIBA standard fold-in seeding for any power of two.
 * e.g. for size=4 -> [1, 4, 2, 3]
 * e.g. for size=8 -> [1, 8, 4, 5, 2, 7, 3, 6]
 */
export function getStandardSeedOrder(size: number): number[] {
  if (size <= 1) return [1];
  if (size === 2) return [1, 2];

  let rounds = Math.log2(size) - 1;
  let seeds = [1, 2];
  for (let r = 0; r < rounds; r++) {
    const nextSeeds: number[] = [];
    const sum = (1 << (r + 2)) + 1;
    for (const s of seeds) {
      nextSeeds.push(s);
      nextSeeds.push(sum - s);
    }
    seeds = nextSeeds;
  }
  return seeds;
}

/**
 * Calculates human-readable round names.
 */
export function getRoundName(roundNumber: number, totalRounds: number, bracketType: BracketType): string {
  if (bracketType === 'final') {
    return 'Grand Finals';
  }
  if (bracketType === 'lower') {
    if (roundNumber === totalRounds) return 'Lower Bracket Final';
    if (roundNumber === totalRounds - 1) return 'Lower Bracket Semifinal';
    return `Losers Round ${roundNumber}`;
  }

  // Upper bracket / Single elimination
  const roundsFromFinal = totalRounds - roundNumber;
  if (roundsFromFinal === 0) return 'Finals';
  if (roundsFromFinal === 1) return 'Semifinals';
  if (roundsFromFinal === 2) return 'Quarterfinals';
  if (roundsFromFinal === 3) return 'Round of 16';
  return `Round ${roundNumber}`;
}

/**
 * Fetches all matches for a specific tournament.
 */
export async function fetchMatchesForTournament(
  tournamentId: string
): Promise<{ data: MatchRow[]; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      const matches = localMatchesStore.filter((m) => m.tournament_id === tournamentId);
      // Sort deterministically by bracket_type, round_number, match_number
      matches.sort((a, b) => {
        if (a.bracket_type !== b.bracket_type) {
          const typeOrder: Record<string, number> = { upper: 1, lower: 2, final: 3, round_robin: 4 };
          return (typeOrder[a.bracket_type] || 99) - (typeOrder[b.bracket_type] || 99);
        }
        if (a.round_number !== b.round_number) return a.round_number - b.round_number;
        return a.match_number - b.match_number;
      });
      return { data: matches, error: null };
    }

    const { data, error } = await supabase
      .from('matches')
      .select('*')
      .eq('tournament_id', tournamentId)
      .order('round_number')
      .order('match_number');

    if (error) {
      const fallback = localMatchesStore.filter((m) => m.tournament_id === tournamentId);
      return { data: fallback, error: null };
    }

    return { data: data || [], error: null };
  } catch (err: unknown) {
    const fallback = localMatchesStore.filter((m) => m.tournament_id === tournamentId);
    const message = err instanceof Error ? err.message : 'Failed to fetch matches';
    return { data: fallback, error: message };
  }
}

/**
 * Builds a structured tournament bracket tree from matches and teams.
 */
export async function getTournamentBracketTree(
  tournament: TournamentRow
): Promise<{ tree: TournamentBracketTree | null; error: string | null }> {
  const [matchesRes, teamsRes] = await Promise.all([
    fetchMatchesForTournament(tournament.id),
    fetchTeamsForTournament(tournament.id),
  ]);

  if (matchesRes.error && (!matchesRes.data || matchesRes.data.length === 0)) {
    return { tree: null, error: matchesRes.error };
  }

  const teamsMap = new Map<string, TeamRow>();
  for (const tm of teamsRes.data) {
    teamsMap.set(tm.id, tm);
  }

  const matches = matchesRes.data;
  if (!matches || matches.length === 0) {
    return { tree: null, error: null };
  }

  // Hydrate bracket nodes
  const nodes: BracketNode[] = matches.map((m) => {
    const teamA = m.team_a_id ? teamsMap.get(m.team_a_id) || null : null;
    const teamB = m.team_b_id ? teamsMap.get(m.team_b_id) || null : null;
    const isBye = (Boolean(m.team_a_id) && !m.team_b_id) || (!m.team_a_id && Boolean(m.team_b_id));
    const advancingTeam = m.winner_team_id ? teamsMap.get(m.winner_team_id) || null : (isBye ? (teamA || teamB) : null);

    return {
      id: m.id,
      tournament_id: m.tournament_id,
      round_number: m.round_number,
      match_number: m.match_number,
      bracket_type: m.bracket_type as BracketType,
      bracket_node_id: m.bracket_node_id || `R${m.round_number}-M${m.match_number}`,
      series_format: m.series_format as SeriesFormat,
      team_a_id: m.team_a_id,
      team_b_id: m.team_b_id,
      team_a: teamA,
      team_b: teamB,
      team_a_wins: m.team_a_wins,
      team_b_wins: m.team_b_wins,
      winner_team_id: m.winner_team_id,
      loser_team_id: m.loser_team_id,
      scheduled_time: m.scheduled_time,
      status: m.status,
      publication_status: m.publication_status,
      is_bye: isBye,
      advancing_team: advancingTeam,
    };
  });

  // Partition by bracket type
  const upperNodes = nodes.filter((n) => n.bracket_type === 'upper');
  const lowerNodes = nodes.filter((n) => n.bracket_type === 'lower');
  const finalNodes = nodes.filter((n) => n.bracket_type === 'final');

  // Group Upper Bracket by round
  const upperRoundsMap = new Map<number, BracketNode[]>();
  for (const n of upperNodes) {
    if (!upperRoundsMap.has(n.round_number)) upperRoundsMap.set(n.round_number, []);
    upperRoundsMap.get(n.round_number)!.push(n);
  }
  const maxUpperRound = Math.max(...Array.from(upperRoundsMap.keys()), 1);
  const upper_bracket: BracketRound[] = Array.from(upperRoundsMap.entries())
    .sort(([a], [b]) => a - b)
    .map(([r, ms]) => ({
      round_number: r,
      round_name: getRoundName(r, maxUpperRound, 'upper'),
      bracket_type: 'upper',
      matches: ms.sort((a, b) => a.match_number - b.match_number),
    }));

  // Group Lower Bracket by round
  let lower_bracket: BracketRound[] | undefined = undefined;
  if (lowerNodes.length > 0) {
    const lowerRoundsMap = new Map<number, BracketNode[]>();
    for (const n of lowerNodes) {
      if (!lowerRoundsMap.has(n.round_number)) lowerRoundsMap.set(n.round_number, []);
      lowerRoundsMap.get(n.round_number)!.push(n);
    }
    const maxLowerRound = Math.max(...Array.from(lowerRoundsMap.keys()), 1);
    lower_bracket = Array.from(lowerRoundsMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([r, ms]) => ({
        round_number: r,
        round_name: getRoundName(r, maxLowerRound, 'lower'),
        bracket_type: 'lower',
        matches: ms.sort((a, b) => a.match_number - b.match_number),
      }));
  }

  // Grand Final nodes
  const grand_final = finalNodes.find((n) => n.bracket_node_id === 'GF-M1' || n.round_number === 1) || null;
  const grand_final_reset = finalNodes.find((n) => n.bracket_node_id === 'GF-RESET') || null;

  // Determine tree format
  let format: TournamentBracketTree['format'] = 'single_elimination';
  if (tournament.format === 'double_elimination') {
    format = 'double_elimination';
  } else if (tournament.format === 'round_robin') {
    format = 'round_robin_playoff';
  } else if (tournament.format === 'league') {
    format = 'league_playoff';
  }

  const r1Matches = upper_bracket[0]?.matches || [];
  const bracketSize = r1Matches.length * 2;
  const totalByes = r1Matches.filter((m) => m.is_bye).length;

  return {
    tree: {
      tournament,
      format,
      total_teams: teamsRes.data.length,
      bracket_size: bracketSize,
      total_byes: totalByes,
      upper_bracket,
      lower_bracket,
      grand_final,
      grand_final_reset,
      all_matches: nodes,
    },
    error: null,
  };
}

/**
 * Validates whether bracket generation can proceed for a tournament.
 */
export function validateBracketGeneration(
  tournament: TournamentRow,
  teams: TeamRow[],
  options?: BracketGenerationOptions
): { canGenerate: boolean; error: string | null; qualifiedTeams: TeamRow[] } {
  if (tournament.status === 'completed') {
    return {
      canGenerate: false,
      error: 'Cannot generate or alter brackets for a completed tournament.',
      qualifiedTeams: [],
    };
  }

  // Handle format rules
  let candidateTeams = [...teams];

  if (tournament.format === 'round_robin' || tournament.format === 'league') {
    if (tournament.qualification_slots <= 0) {
      return {
        canGenerate: false,
        error: `Tournament format is "${tournament.format}". To generate an elimination bracket, configure at least 2 top-N qualification slots.`,
        qualifiedTeams: [],
      };
    }

    if (tournament.qualification_slots < 2) {
      return {
        canGenerate: false,
        error: 'Qualification slots must be at least 2 to form an elimination playoff bracket.',
        qualifiedTeams: [],
      };
    }

    // Use top-N qualification slots
    if (candidateTeams.length < tournament.qualification_slots) {
      return {
        canGenerate: false,
        error: `Insufficient teams registered (${candidateTeams.length}) for configured Top-${tournament.qualification_slots} advancement.`,
        qualifiedTeams: [],
      };
    }

    // Limit to configured qualification slots
    candidateTeams = candidateTeams.slice(0, tournament.qualification_slots);
  }

  if (candidateTeams.length < 2) {
    return {
      canGenerate: false,
      error: `At least 2 participating teams are required to generate an elimination bracket (found ${candidateTeams.length}).`,
      qualifiedTeams: [],
    };
  }

  // Check custom team ordering if provided
  if (options?.custom_team_ids && options.custom_team_ids.length > 0) {
    const teamIdSet = new Set(teams.map((t) => t.id));
    for (const cid of options.custom_team_ids) {
      if (!teamIdSet.has(cid)) {
        return {
          canGenerate: false,
          error: `Specified team ${cid} does not belong to tournament ${tournament.id}.`,
          qualifiedTeams: [],
        };
      }
    }
  }

  return {
    canGenerate: true,
    error: null,
    qualifiedTeams: candidateTeams,
  };
}

/**
 * Generates an Elimination Bracket (Single or Double Elimination).
 */
export async function generateTournamentBracket(
  tournamentId: string,
  options?: BracketGenerationOptions
): Promise<{ success: boolean; tree: TournamentBracketTree | null; matchesCreated: number; error: string | null }> {
  // 1. Fetch tournament and teams
  let targetTournament: TournamentRow | null = null;
  if (!isLiveSupabaseAvailable()) {
    targetTournament = getLocalTournamentsStore().find((t: TournamentRow) => t.id === tournamentId) || null;
  } else {
    const { data } = await supabase.from('tournaments').select('*').eq('id', tournamentId).single();
    targetTournament = data;
  }

  if (!targetTournament) {
    return { success: false, tree: null, matchesCreated: 0, error: 'Tournament not found.' };
  }

  const teamsRes = await fetchTeamsForTournament(tournamentId);
  const teams = teamsRes.data;

  // 2. Validate generation criteria
  const validation = validateBracketGeneration(targetTournament, teams, options);
  if (!validation.canGenerate) {
    return { success: false, tree: null, matchesCreated: 0, error: validation.error };
  }

  const qualifiedTeams = validation.qualifiedTeams;

  // 3. Check existing matches
  const existingMatchesRes = await fetchMatchesForTournament(tournamentId);
  if (existingMatchesRes.data && existingMatchesRes.data.length > 0) {
    if (!options?.force_regenerate) {
      return {
        success: false,
        tree: null,
        matchesCreated: 0,
        error: 'Tournament already has generated matches. Enable force regeneration to recreate the bracket.',
      };
    }
  }

  // 4. Build bracket matches according to format
  const seriesFormat: SeriesFormat = options?.series_format || 'best_of_3';
  const newMatches: MatchInsert[] = [];
  const nowIso = new Date().toISOString();

  // Reorder teams if custom_team_ids was provided
  let effectiveTeams = [...qualifiedTeams];
  if (options?.custom_team_ids && options.custom_team_ids.length > 0) {
    const teamMap = new Map(qualifiedTeams.map((t) => [t.id, t]));
    const mapped = options.custom_team_ids
      .map((id) => teamMap.get(id))
      .filter((t): t is TeamRow => Boolean(t));
    if (mapped.length > 0) {
      const mappedSet = new Set(mapped.map((t) => t.id));
      const remaining = qualifiedTeams.filter((t) => !mappedSet.has(t.id));
      effectiveTeams = [...mapped, ...remaining];
    }
  }

  if (targetTournament.format === 'double_elimination') {
    // Generate Double Elimination Bracket
    buildDoubleEliminationBracket(
      targetTournament.id,
      effectiveTeams,
      seriesFormat,
      targetTournament.publication_status,
      nowIso,
      newMatches,
      options
    );
  } else {
    // Generate Single Elimination Bracket (also used for top-N playoff phases of round robin/league)
    buildSingleEliminationBracket(
      targetTournament.id,
      effectiveTeams,
      seriesFormat,
      targetTournament.publication_status,
      nowIso,
      newMatches,
      options
    );
  }

  // Record audit log for manual bracket configuration
  if (options?.seeding_method === 'manual') {
    const logEntry: AdminActivityLogRow = {
      id: crypto.randomUUID(),
      admin_id: 'admin',
      admin_name: 'Administrator',
      action: 'bracket_manual_generation',
      affected_record_type: 'tournaments',
      affected_record_id: tournamentId,
      previous_values: null,
      updated_values: {
        tournament_id: tournamentId,
        tournament_title: targetTournament.title,
        series_format: seriesFormat,
        seeding_method: 'manual',
        manual_matchups_count: options.manual_matchups?.length || 0,
        fixtures_count: newMatches.length,
      },
      created_at: nowIso,
    };
    const currentLogs = getLocalAdminActivityLogs();
    setLocalAdminActivityLogs([logEntry, ...currentLogs]);
  }

  // 5. Commit to database / local store atomically
  try {
    if (!isLiveSupabaseAvailable()) {
      // Remove previous matches for this tournament
      localMatchesStore = localMatchesStore.filter((m) => m.tournament_id !== tournamentId);

      // Insert new matches
      const fullRows: MatchRow[] = newMatches.map((m, idx) => ({
        id: m.id || `match-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        tournament_id: m.tournament_id,
        round_number: m.round_number || 1,
        match_number: m.match_number || 1,
        bracket_type: m.bracket_type || 'upper',
        bracket_node_id: m.bracket_node_id || null,
        series_format: m.series_format || seriesFormat,
        custom_best_of_target: m.custom_best_of_target || null,
        team_a_id: m.team_a_id || null,
        team_b_id: m.team_b_id || null,
        team_a_wins: m.team_a_wins || 0,
        team_b_wins: m.team_b_wins || 0,
        winner_team_id: m.winner_team_id || null,
        loser_team_id: m.loser_team_id || null,
        scheduled_time: m.scheduled_time || null,
        estimated_duration_minutes: m.estimated_duration_minutes || 120,
        scheduled_end_time: null,
        venue_id: m.venue_id || targetTournament.venue_id || null,
        publication_status: m.publication_status || targetTournament.publication_status,
        status: m.status || 'scheduled',
        cancellation_reason: null,
        is_draw: false,
        completed_at: m.completed_at || null,
        created_at: nowIso,
        updated_at: nowIso,
      }));

      localMatchesStore.push(...fullRows);
      notifyMatchesChanged();

      const treeRes = await getTournamentBracketTree(targetTournament);
      return {
        success: true,
        tree: treeRes.tree,
        matchesCreated: fullRows.length,
        error: null,
      };
    }

    // In live Supabase: delete previous matches then batch insert
    const { error: deleteError } = await supabase.from('matches').delete().eq('tournament_id', tournamentId);
    if (deleteError) {
      return { success: false, tree: null, matchesCreated: 0, error: `Failed to clear old bracket: ${deleteError.message}` };
    }

    const { data: insertedData, error: insertError } = await (supabase
      .from('matches') as any)
      .insert(newMatches)
      .select();

    if (insertError) {
      return { success: false, tree: null, matchesCreated: 0, error: `Failed to insert bracket matches: ${insertError.message}` };
    }

    const treeRes = await getTournamentBracketTree(targetTournament);
    notifyMatchesChanged();
    return {
      success: true,
      tree: treeRes.tree,
      matchesCreated: insertedData ? insertedData.length : newMatches.length,
      error: null,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Bracket generation failed';
    return { success: false, tree: null, matchesCreated: 0, error: msg };
  }
}

/**
 * Builds Single Elimination match tree with automatic bye routing.
 */
function buildSingleEliminationBracket(
  tournamentId: string,
  teams: TeamRow[],
  seriesFormat: SeriesFormat,
  publicationStatus: PublicationStatus,
  nowIso: string,
  outMatches: MatchInsert[],
  options?: BracketGenerationOptions
) {
  const teamCount = teams.length;
  const bracketSize = Math.pow(2, Math.ceil(Math.log2(teamCount)));
  const totalRounds = Math.log2(bracketSize);

  // Calculate standard seed positions
  const seedOrder = getStandardSeedOrder(bracketSize);
  // Map seed number -> TeamRow (or null for BYE)
  const seedToTeam = new Map<number, TeamRow | null>();
  for (let s = 1; s <= bracketSize; s++) {
    if (s <= teamCount) {
      seedToTeam.set(s, teams[s - 1]);
    } else {
      seedToTeam.set(s, null); // BYE
    }
  }

  // Track advance teams for subsequent rounds: round -> matchIndex -> { teamA, teamB }
  const roundAdvancements = new Map<number, Map<number, { teamA: TeamRow | null; teamB: TeamRow | null }>>();
  for (let r = 1; r <= totalRounds; r++) {
    roundAdvancements.set(r, new Map());
  }

  // 1. Generate Round 1 Matchups
  const r1MatchCount = bracketSize / 2;
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  for (let m = 1; m <= r1MatchCount; m++) {
    let teamA: TeamRow | null = null;
    let teamB: TeamRow | null = null;

    if (options?.seeding_method === 'manual' && options?.manual_matchups && options.manual_matchups.length > 0) {
      const customSlot = options.manual_matchups.find((s) => s.match_number === m);
      if (customSlot) {
        teamA = customSlot.team_a_id ? teamMap.get(customSlot.team_a_id) || null : null;
        teamB = customSlot.team_b_id ? teamMap.get(customSlot.team_b_id) || null : null;
      } else {
        const seedA = seedOrder[(m - 1) * 2];
        const seedB = seedOrder[(m - 1) * 2 + 1];
        teamA = seedToTeam.get(seedA) || null;
        teamB = seedToTeam.get(seedB) || null;
      }
    } else {
      const seedA = seedOrder[(m - 1) * 2];
      const seedB = seedOrder[(m - 1) * 2 + 1];
      teamA = seedToTeam.get(seedA) || null;
      teamB = seedToTeam.get(seedB) || null;
    }

    const isBye = (teamA && !teamB) || (!teamA && teamB);

    // If bye, winner is the real team
    const winner = isBye ? (teamA || teamB) : null;
    const bracketNodeId = totalRounds === 1 ? 'FINAL-M1' : `R1-M${m}`;
    const bracketType: BracketType = totalRounds === 1 ? 'final' : 'upper';

    outMatches.push({
      tournament_id: tournamentId,
      round_number: 1,
      match_number: m,
      bracket_type: bracketType,
      bracket_node_id: bracketNodeId,
      series_format: seriesFormat,
      team_a_id: teamA?.id || null,
      team_b_id: teamB?.id || null,
      team_a_wins: 0,
      team_b_wins: 0,
      winner_team_id: winner?.id || null,
      loser_team_id: null,
      status: isBye ? 'completed' : 'scheduled',
      completed_at: isBye ? nowIso : null,
      publication_status: publicationStatus,
      created_at: nowIso,
      updated_at: nowIso,
    });

    // Advance bye winner directly into Round 2 if totalRounds > 1
    if (winner && totalRounds > 1) {
      const nextRound = 2;
      const nextMatchIdx = Math.ceil(m / 2);
      const isTeamA = m % 2 !== 0;

      const r2Map = roundAdvancements.get(nextRound)!;
      if (!r2Map.has(nextMatchIdx)) r2Map.set(nextMatchIdx, { teamA: null, teamB: null });
      const currentNext = r2Map.get(nextMatchIdx)!;
      if (isTeamA) currentNext.teamA = winner;
      else currentNext.teamB = winner;
    }
  }

  // 2. Generate Subsequent Rounds (2 .. totalRounds)
  for (let r = 2; r <= totalRounds; r++) {
    const roundMatchCount = bracketSize / Math.pow(2, r);
    const isFinalRound = r === totalRounds;
    const bracketType: BracketType = isFinalRound ? 'final' : 'upper';
    const rMap = roundAdvancements.get(r)!;

    for (let m = 1; m <= roundMatchCount; m++) {
      const advanced = rMap.get(m);
      const teamA = advanced?.teamA || null;
      const teamB = advanced?.teamB || null;
      const bracketNodeId = isFinalRound ? 'FINAL-M1' : `R${r}-M${m}`;

      outMatches.push({
        tournament_id: tournamentId,
        round_number: r,
        match_number: m,
        bracket_type: bracketType,
        bracket_node_id: bracketNodeId,
        series_format: seriesFormat,
        team_a_id: teamA?.id || null,
        team_b_id: teamB?.id || null,
        team_a_wins: 0,
        team_b_wins: 0,
        winner_team_id: null,
        loser_team_id: null,
        status: 'scheduled',
        publication_status: publicationStatus,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
  }
}

/**
 * Builds Double Elimination match tree:
 * - Upper Bracket (Winners)
 * - Lower Bracket (Losers)
 * - Grand Final (GF-M1)
 * - Grand Final Reset (GF-RESET)
 */
function buildDoubleEliminationBracket(
  tournamentId: string,
  teams: TeamRow[],
  seriesFormat: SeriesFormat,
  publicationStatus: PublicationStatus,
  nowIso: string,
  outMatches: MatchInsert[],
  options?: BracketGenerationOptions
) {
  const teamCount = teams.length;
  const bracketSize = Math.pow(2, Math.ceil(Math.log2(teamCount)));
  const upperRounds = Math.log2(bracketSize);

  // 1. Generate Upper Bracket
  const seedOrder = getStandardSeedOrder(bracketSize);
  const seedToTeam = new Map<number, TeamRow | null>();
  for (let s = 1; s <= bracketSize; s++) {
    seedToTeam.set(s, s <= teamCount ? teams[s - 1] : null);
  }

  const ubAdvancements = new Map<number, Map<number, { teamA: TeamRow | null; teamB: TeamRow | null }>>();
  for (let r = 1; r <= upperRounds; r++) {
    ubAdvancements.set(r, new Map());
  }

  // Upper Round 1
  const r1MatchCount = bracketSize / 2;
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  for (let m = 1; m <= r1MatchCount; m++) {
    let teamA: TeamRow | null = null;
    let teamB: TeamRow | null = null;

    if (options?.seeding_method === 'manual' && options?.manual_matchups && options.manual_matchups.length > 0) {
      const customSlot = options.manual_matchups.find((s) => s.match_number === m);
      if (customSlot) {
        teamA = customSlot.team_a_id ? teamMap.get(customSlot.team_a_id) || null : null;
        teamB = customSlot.team_b_id ? teamMap.get(customSlot.team_b_id) || null : null;
      } else {
        const seedA = seedOrder[(m - 1) * 2];
        const seedB = seedOrder[(m - 1) * 2 + 1];
        teamA = seedToTeam.get(seedA) || null;
        teamB = seedToTeam.get(seedB) || null;
      }
    } else {
      const seedA = seedOrder[(m - 1) * 2];
      const seedB = seedOrder[(m - 1) * 2 + 1];
      teamA = seedToTeam.get(seedA) || null;
      teamB = seedToTeam.get(seedB) || null;
    }

    const isBye = (teamA && !teamB) || (!teamA && teamB);
    const winner = isBye ? (teamA || teamB) : null;

    outMatches.push({
      tournament_id: tournamentId,
      round_number: 1,
      match_number: m,
      bracket_type: 'upper',
      bracket_node_id: `UB-R1-M${m}`,
      series_format: seriesFormat,
      team_a_id: teamA?.id || null,
      team_b_id: teamB?.id || null,
      team_a_wins: 0,
      team_b_wins: 0,
      winner_team_id: winner?.id || null,
      loser_team_id: null,
      status: isBye ? 'completed' : 'scheduled',
      completed_at: isBye ? nowIso : null,
      publication_status: publicationStatus,
      created_at: nowIso,
      updated_at: nowIso,
    });

    if (winner && upperRounds > 1) {
      const nextMatchIdx = Math.ceil(m / 2);
      const isTeamA = m % 2 !== 0;
      const r2Map = ubAdvancements.get(2)!;
      if (!r2Map.has(nextMatchIdx)) r2Map.set(nextMatchIdx, { teamA: null, teamB: null });
      const current = r2Map.get(nextMatchIdx)!;
      if (isTeamA) current.teamA = winner;
      else current.teamB = winner;
    }
  }

  // Upper Subsequent Rounds (2 .. upperRounds)
  for (let r = 2; r <= upperRounds; r++) {
    const matchCount = bracketSize / Math.pow(2, r);
    const rMap = ubAdvancements.get(r)!;

    for (let m = 1; m <= matchCount; m++) {
      const adv = rMap.get(m);
      outMatches.push({
        tournament_id: tournamentId,
        round_number: r,
        match_number: m,
        bracket_type: 'upper',
        bracket_node_id: r === upperRounds ? 'UB-FINAL' : `UB-R${r}-M${m}`,
        series_format: seriesFormat,
        team_a_id: adv?.teamA?.id || null,
        team_b_id: adv?.teamB?.id || null,
        team_a_wins: 0,
        team_b_wins: 0,
        winner_team_id: null,
        loser_team_id: null,
        status: 'scheduled',
        publication_status: publicationStatus,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
  }

  // 2. Generate Lower Bracket
  // For bracketSize S, Lower Bracket has 2*(log2(S) - 1) rounds
  const totalLowerRounds = Math.max(1, 2 * (upperRounds - 1));

  for (let lr = 1; lr <= totalLowerRounds; lr++) {
    // In LB:
    // Round 1 has (S / 4) matches
    // Round 2 has (S / 4) matches
    // Round 3 has (S / 8) matches
    // Round 4 has (S / 8) matches ...
    const exponent = Math.floor((lr + 1) / 2);
    const matchCount = Math.max(1, bracketSize / Math.pow(2, exponent + 1));
    const isLbFinal = lr === totalLowerRounds;

    for (let lm = 1; lm <= matchCount; lm++) {
      outMatches.push({
        tournament_id: tournamentId,
        round_number: lr,
        match_number: lm,
        bracket_type: 'lower',
        bracket_node_id: isLbFinal ? 'LB-FINAL' : `LB-R${lr}-M${lm}`,
        series_format: seriesFormat,
        team_a_id: null,
        team_b_id: null,
        team_a_wins: 0,
        team_b_wins: 0,
        winner_team_id: null,
        loser_team_id: null,
        status: 'scheduled',
        publication_status: publicationStatus,
        created_at: nowIso,
        updated_at: nowIso,
      });
    }
  }

  // 3. Grand Finals (Winner of UB vs Winner of LB)
  outMatches.push({
    tournament_id: tournamentId,
    round_number: 1,
    match_number: 1,
    bracket_type: 'final',
    bracket_node_id: 'GF-M1',
    series_format: seriesFormat,
    team_a_id: null, // Populated by UB-FINAL winner
    team_b_id: null, // Populated by LB-FINAL winner
    team_a_wins: 0,
    team_b_wins: 0,
    winner_team_id: null,
    loser_team_id: null,
    status: 'scheduled',
    publication_status: publicationStatus,
    created_at: nowIso,
    updated_at: nowIso,
  });

  // 4. Grand Final Reset Match (Bracket Reset if Lower Bracket winner takes GF-M1)
  outMatches.push({
    tournament_id: tournamentId,
    round_number: 2,
    match_number: 1,
    bracket_type: 'final',
    bracket_node_id: 'GF-RESET',
    series_format: seriesFormat,
    team_a_id: null,
    team_b_id: null,
    team_a_wins: 0,
    team_b_wins: 0,
    winner_team_id: null,
    loser_team_id: null,
    status: 'scheduled',
    publication_status: publicationStatus,
    created_at: nowIso,
    updated_at: nowIso,
  });
}

/**
 * Clears/deletes all bracket matches for a tournament.
 */
export async function clearTournamentBracket(
  tournamentId: string
): Promise<{ success: boolean; deletedCount: number; error: string | null }> {
  try {
    if (!isLiveSupabaseAvailable()) {
      const initial = localMatchesStore.length;
      localMatchesStore = localMatchesStore.filter((m) => m.tournament_id !== tournamentId);
      const count = initial - localMatchesStore.length;
      notifyMatchesChanged();
      return { success: true, deletedCount: count, error: null };
    }

    const { error, count } = await supabase
      .from('matches')
      .delete({ count: 'exact' })
      .eq('tournament_id', tournamentId);

    if (error) {
      return { success: false, deletedCount: 0, error: error.message };
    }

    notifyMatchesChanged();
    return { success: true, deletedCount: count || 0, error: null };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Failed to clear bracket';
    return { success: false, deletedCount: 0, error: msg };
  }
}
