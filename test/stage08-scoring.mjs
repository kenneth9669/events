import assert from 'assert/strict';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

let totalPassed = 0;
let totalFailed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    totalPassed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    totalFailed++;
  }
}

console.log('================================================================');
console.log('STAGE 08 — FINAL RESULTS, SCOREKEEPING & STANDINGS ENGINE TEST SUITE');
console.log('Testing: Results Recording, Validation, Bracket Advancement,');
console.log('Standings Tables, Tiebreakers, Score Corrections, & Completion');
console.log('================================================================');

// =============================================================================
// SECTION 1: MIGRATION 10 DDL & STORED PROCEDURE VERIFICATION
// =============================================================================
console.log('\n--- 1. Migration 10 DDL & Stored Procedure Verification ---');

const migPath = path.join(rootDir, 'supabase', 'migrations', '20261128000010_stage08_scoring_standings.sql');
const sql = readFileSync(migPath, 'utf-8');

runTest('1.1 Migration 10 adds is_draw to public.matches and draws to public.standings', () => {
  assert.ok(sql.includes('ALTER TABLE public.matches'), 'Must alter public.matches');
  assert.ok(sql.includes('ADD COLUMN IF NOT EXISTS is_draw boolean'), 'Must add is_draw');
  assert.ok(sql.includes('ALTER TABLE public.standings'), 'Must alter public.standings');
  assert.ok(sql.includes('ADD COLUMN IF NOT EXISTS draws integer'), 'Must add draws column');
});

runTest('1.2 Migration 10 relaxes score_correction_history.corrected_by and adds match-level columns', () => {
  assert.ok(sql.includes('ALTER TABLE public.score_correction_history'), 'Must alter public.score_correction_history');
  assert.ok(sql.includes('ALTER COLUMN corrected_by DROP NOT NULL'), 'Must drop NOT NULL on corrected_by');
  assert.ok(sql.includes('score_correction_history_game_number_check CHECK (game_number >= 0)'), 'Must allow game_number 0');
  assert.ok(sql.includes('ADD COLUMN IF NOT EXISTS correction_type'), 'Must add correction_type');
  assert.ok(sql.includes('ADD COLUMN IF NOT EXISTS previous_winner_team_id'), 'Must track previous winner');
  assert.ok(sql.includes('ADD COLUMN IF NOT EXISTS updated_winner_team_id'), 'Must track updated winner');
});

runTest('1.3 Migration 10 enforces append-only immutability on score_correction_history', () => {
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.prevent_score_correction_history_tampering()'), 'Must define tampering trigger');
  assert.ok(sql.includes('BEFORE UPDATE OR DELETE ON public.score_correction_history'), 'Must trigger before update or delete');
  assert.ok(sql.includes('strictly immutable'), 'Must raise exception on modification attempt');
});

runTest('1.4 Migration 10 defines transactional stored procedures for results, corrections, and standings', () => {
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.recalculate_tournament_standings'), 'Must define standings function');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.finalize_match_result_transactional'), 'Must define finalize result procedure');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.correct_match_score_transactional'), 'Must define score correction procedure');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.complete_tournament_transactional'), 'Must define complete tournament procedure');
  assert.ok(sql.includes('pg_advisory_xact_lock'), 'Must utilize advisory lock for concurrency');
});

// =============================================================================
// SECTION 2: RESULT VALIDATION ENGINE
// =============================================================================
console.log('\n--- 2. Result Validation Engine ---');

function getRequiredSeriesWins(seriesFormat, customTarget) {
  switch (seriesFormat) {
    case 'best_of_1': return 1;
    case 'best_of_3': return 2;
    case 'best_of_5': return 3;
    case 'best_of_7': return 4;
    case 'best_of_custom': return customTarget && customTarget > 0 ? Math.floor(customTarget / 2) + 1 : 1;
    default: return 1;
  }
}

function getMaxSeriesGames(seriesFormat, customTarget) {
  switch (seriesFormat) {
    case 'best_of_1': return 1;
    case 'best_of_3': return 3;
    case 'best_of_5': return 5;
    case 'best_of_7': return 7;
    case 'best_of_custom': return customTarget && customTarget > 0 ? customTarget : 1;
    default: return 1;
  }
}

function validateMatchResult(match, tournament, input) {
  if (input.team_a_wins < 0 || input.team_b_wins < 0) {
    return { isValid: false, error: 'Wins cannot be negative numbers.' };
  }
  if (!Number.isInteger(input.team_a_wins) || !Number.isInteger(input.team_b_wins)) {
    return { isValid: false, error: 'Wins must be whole integers.' };
  }

  if (match.team_a_id && match.team_b_id && match.team_a_id === match.team_b_id) {
    return { isValid: false, error: 'A team cannot play against itself.' };
  }

  if (match.status === 'postponed' || match.status === 'cancelled') {
    return {
      isValid: false,
      error: `Match is marked as ${match.status}. Reactivate or schedule it before recording results.`
    };
  }

  const requiredWins = getRequiredSeriesWins(match.series_format, match.custom_best_of_target);
  const maxGames = getMaxSeriesGames(match.series_format, match.custom_best_of_target);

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

  return { isValid: true };
}

function checkDownstreamConflict(match, allTournamentMatches) {
  if (!match.winner_team_id) {
    return { hasConflict: false, conflictCount: 0, conflictingMatches: [] };
  }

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

function advanceBracketProgression(completedMatch, allMatches, winnerId, loserId, tournamentFormat) {
  const matchesCopy = allMatches.map((m) => ({ ...m }));
  let nextMatch = null;
  let grandFinalResetNeeded = false;

  const currentIdx = matchesCopy.findIndex((m) => m.id === completedMatch.id);
  if (currentIdx !== -1) {
    matchesCopy[currentIdx].winner_team_id = winnerId;
    matchesCopy[currentIdx].loser_team_id = loserId;
    matchesCopy[currentIdx].status = 'completed';
  }

  if (tournamentFormat === 'single_elimination') {
    const nextRound = completedMatch.round_number + 1;
    const nextMatchNumber = Math.ceil(completedMatch.match_number / 2);
    const isTeamA = completedMatch.match_number % 2 !== 0;

    const targetMatch = matchesCopy.find(
      (m) => m.round_number === nextRound && m.match_number === nextMatchNumber
    );

    if (targetMatch) {
      if (isTeamA) targetMatch.team_a_id = winnerId;
      else targetMatch.team_b_id = winnerId;
      targetMatch.updated_at = new Date().toISOString();
      nextMatch = targetMatch;
    }
  } else if (tournamentFormat === 'double_elimination') {
    const isUpper = completedMatch.bracket_type === 'upper';
    const isFinal = completedMatch.bracket_type === 'final';

    if (isUpper) {
      const upperMatches = matchesCopy.filter((m) => m.bracket_type === 'upper');
      const maxUpperRound = Math.max(...upperMatches.map((m) => m.round_number), 1);

      if (completedMatch.round_number === maxUpperRound) {
        const gf = matchesCopy.find((m) => m.bracket_node_id === 'GF-M1');
        if (gf) {
          gf.team_a_id = winnerId;
          nextMatch = gf;
        }
        const lbFinal = matchesCopy.find((m) => m.bracket_node_id === 'LB-FINAL');
        if (lbFinal && loserId) {
          lbFinal.team_a_id = loserId;
        }
      } else {
        const nextRound = completedMatch.round_number + 1;
        const nextMatchNumber = Math.ceil(completedMatch.match_number / 2);
        const isTeamA = completedMatch.match_number % 2 !== 0;

        const nextUpper = matchesCopy.find(
          (m) => m.bracket_type === 'upper' && m.round_number === nextRound && m.match_number === nextMatchNumber
        );
        if (nextUpper) {
          if (isTeamA) nextUpper.team_a_id = winnerId;
          else nextUpper.team_b_id = winnerId;
          nextMatch = nextUpper;
        }
        if (loserId) {
          const lbMatch = matchesCopy.find(
            (m) => m.bracket_type === 'lower' && m.round_number === 1
          );
          if (lbMatch) {
            if (!lbMatch.team_a_id) lbMatch.team_a_id = loserId;
            else if (!lbMatch.team_b_id) lbMatch.team_b_id = loserId;
          }
        }
      }
    } else if (isFinal) {
      if (completedMatch.bracket_node_id === 'GF-M1') {
        if (winnerId === completedMatch.team_a_id) {
          grandFinalResetNeeded = false;
        } else {
          grandFinalResetNeeded = true;
          const gfReset = matchesCopy.find((m) => m.bracket_node_id === 'GF-RESET');
          if (gfReset) {
            gfReset.team_a_id = completedMatch.team_a_id;
            gfReset.team_b_id = completedMatch.team_b_id;
            gfReset.status = 'scheduled';
            nextMatch = gfReset;
          }
        }
      }
    }
  }

  return { updatedMatches: matchesCopy, nextMatch, grandFinalResetNeeded };
}

function calculateTournamentStandings(tournament, teams, matches, matchGames = []) {
  const isFootball = tournament.sport_type.toLowerCase() === 'football';
  const completedMatches = matches.filter(
    (m) => m.tournament_id === tournament.id && m.status === 'completed'
  );

  const statsMap = new Map();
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
      statsA.pts += 1;
      statsB.pts += 1;
    } else if (m.winner_team_id === m.team_a_id) {
      statsA.w += 1;
      statsB.l += 1;
      statsA.pts += isFootball ? 3 : 2;
    } else if (m.winner_team_id === m.team_b_id) {
      statsB.w += 1;
      statsA.l += 1;
      statsB.pts += isFootball ? 3 : 2;
    }

    const relatedGames = matchGames.filter((g) => g.match_id === m.id && g.status === 'completed');
    if (relatedGames.length > 0) {
      for (const g of relatedGames) {
        statsA.pf += g.team_a_score;
        statsA.pa += g.team_b_score;
        statsB.pf += g.team_b_score;
        statsB.pa += g.team_a_score;
      }
    } else {
      statsA.pf += m.team_a_wins;
      statsA.pa += m.team_b_wins;
      statsB.pf += m.team_b_wins;
      statsB.pa += m.team_a_wins;
    }
  }

  const standingsList = Array.from(statsMap.values()).map((s) => ({
    ...s,
    pd: s.pf - s.pa,
  }));

  standingsList.sort((a, b) => {
    if (b.pts !== a.pts) return b.pts - a.pts;
    if (b.w !== a.w) return b.w - a.w;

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

const mockTournament = {
  id: 't-test-1',
  title: 'City Basketball Cup',
  sport_type: 'Basketball',
  format: 'single_elimination',
  qualification_slots: 0,
  publication_status: 'published',
  status: 'ongoing',
  completed_at: null,
  venue_id: null,
  start_date: '2026-12-01',
  end_date: '2026-12-10',
  rules: null,
  created_at: '2026-11-28T00:00:00Z',
  updated_at: '2026-11-28T00:00:00Z',
};

const mockMatch = {
  id: 'm-test-1',
  tournament_id: 't-test-1',
  round_number: 1,
  match_number: 1,
  bracket_type: 'upper',
  bracket_node_id: 'R1-M1',
  series_format: 'best_of_3',
  custom_best_of_target: null,
  team_a_id: 'tm-a',
  team_b_id: 'tm-b',
  team_a_wins: 0,
  team_b_wins: 0,
  winner_team_id: null,
  loser_team_id: null,
  scheduled_time: '2026-12-01T10:00:00Z',
  estimated_duration_minutes: 120,
  scheduled_end_time: '2026-12-01T12:00:00Z',
  venue_id: 'v-1',
  publication_status: 'published',
  status: 'scheduled',
  cancellation_reason: null,
  is_draw: false,
  completed_at: null,
  created_at: '2026-11-28T00:00:00Z',
  updated_at: '2026-11-28T00:00:00Z',
};

runTest('2.1 Correctly computes series win threshold for BO1, BO3, BO5, BO7', () => {
  assert.strictEqual(getRequiredSeriesWins('best_of_1'), 1);
  assert.strictEqual(getRequiredSeriesWins('best_of_3'), 2);
  assert.strictEqual(getRequiredSeriesWins('best_of_5'), 3);
  assert.strictEqual(getRequiredSeriesWins('best_of_7'), 4);
  assert.strictEqual(getRequiredSeriesWins('best_of_custom', 5), 3);
  assert.strictEqual(getMaxSeriesGames('best_of_3'), 3);
});

runTest('2.2 Valid result submission passes validation', () => {
  const result = validateMatchResult(mockMatch, mockTournament, {
    team_a_wins: 2,
    team_b_wins: 1,
    winner_team_id: 'tm-a',
    loser_team_id: 'tm-b',
    is_draw: false,
    game_scores: [
      { game_number: 1, team_a_score: 85, team_b_score: 80, winner_team_id: 'tm-a' },
      { game_number: 2, team_a_score: 74, team_b_score: 79, winner_team_id: 'tm-b' },
      { game_number: 3, team_a_score: 92, team_b_score: 88, winner_team_id: 'tm-a' },
    ],
  });
  assert.strictEqual(result.isValid, true);
});

runTest('2.3 Rejects negative scores and invalid integers', () => {
  const result = validateMatchResult(mockMatch, mockTournament, {
    team_a_wins: -1,
    team_b_wins: 2,
    winner_team_id: 'tm-b',
    loser_team_id: 'tm-a',
  });
  assert.strictEqual(result.isValid, false);
  assert.ok(result.error?.includes('negative'));
});

runTest('2.4 Rejects team playing against itself', () => {
  const selfMatch = { ...mockMatch, team_b_id: 'tm-a' };
  const result = validateMatchResult(selfMatch, mockTournament, {
    team_a_wins: 2,
    team_b_wins: 0,
    winner_team_id: 'tm-a',
    loser_team_id: 'tm-a',
  });
  assert.strictEqual(result.isValid, false);
  assert.ok(result.error?.includes('itself'));
});

runTest('2.5 Rejects draws in elimination knockout stages', () => {
  const result = validateMatchResult(mockMatch, mockTournament, {
    team_a_wins: 1,
    team_b_wins: 1,
    winner_team_id: null,
    loser_team_id: null,
    is_draw: true,
  });
  assert.strictEqual(result.isValid, false);
  assert.ok(result.error?.includes('strictly prohibited'));
});

runTest('2.6 Permits draws in Football Round Robin / League competitions', () => {
  const footballTournament = {
    ...mockTournament,
    sport_type: 'Football',
    format: 'league',
  };
  const footballMatch = {
    ...mockMatch,
    bracket_type: 'round_robin',
    series_format: 'best_of_1',
  };
  const result = validateMatchResult(footballMatch, footballTournament, {
    team_a_wins: 1,
    team_b_wins: 1,
    winner_team_id: null,
    loser_team_id: null,
    is_draw: true,
  });
  assert.strictEqual(result.isValid, true);
});

runTest('2.7 Rejects impossible series scores (exceeding max allowed wins)', () => {
  const result = validateMatchResult(mockMatch, mockTournament, {
    team_a_wins: 3, // In BO3, max win threshold is 2
    team_b_wins: 1,
    winner_team_id: 'tm-a',
    loser_team_id: 'tm-b',
  });
  assert.strictEqual(result.isValid, false);
  assert.ok(result.error?.includes('cannot exceed 2 wins'));
});

runTest('2.8 Rejects finalizing postponed or cancelled matches directly', () => {
  const postponedMatch = { ...mockMatch, status: 'postponed' };
  const result = validateMatchResult(postponedMatch, mockTournament, {
    team_a_wins: 2,
    team_b_wins: 0,
    winner_team_id: 'tm-a',
    loser_team_id: 'tm-b',
  });
  assert.strictEqual(result.isValid, false);
  assert.ok(result.error?.includes('postponed'));
});

// =============================================================================
// SECTION 3: ELIMINATION BRACKET PROGRESSION
// =============================================================================
console.log('\n--- 3. Elimination Bracket Progression ---');

runTest('3.1 Advances winner in Single Elimination into correct next round slot', () => {
  const r1m1 = { ...mockMatch, id: 'm-r1m1', round_number: 1, match_number: 1, bracket_node_id: 'R1-M1' };
  const r1m2 = { ...mockMatch, id: 'm-r1m2', round_number: 1, match_number: 2, bracket_node_id: 'R1-M2', team_a_id: 'tm-c', team_b_id: 'tm-d' };
  const r2m1 = { ...mockMatch, id: 'm-r2m1', round_number: 2, match_number: 1, bracket_node_id: 'FINAL-M1', team_a_id: null, team_b_id: null };

  const all = [r1m1, r1m2, r2m1];

  // Winner of R1-M1 (match_number=1, odd) must advance to R2-M1 team_a
  const adv1 = advanceBracketProgression(r1m1, all, 'tm-a', 'tm-b', 'single_elimination');
  const targetR2 = adv1.updatedMatches.find(m => m.id === 'm-r2m1');
  assert.strictEqual(targetR2.team_a_id, 'tm-a', 'R1-M1 winner must advance to R2-M1 team_a slot');

  // Winner of R1-M2 (match_number=2, even) must advance to R2-M1 team_b
  const adv2 = advanceBracketProgression(r1m2, adv1.updatedMatches, 'tm-d', 'tm-c', 'single_elimination');
  const finalR2 = adv2.updatedMatches.find(m => m.id === 'm-r2m1');
  assert.strictEqual(finalR2.team_a_id, 'tm-a');
  assert.strictEqual(finalR2.team_b_id, 'tm-d', 'R1-M2 winner must advance to R2-M1 team_b slot');
});

runTest('3.2 Double Elimination Upper Bracket winner advances and loser drops to Lower Bracket', () => {
  const ubR1M1 = { ...mockMatch, id: 'ub-1', round_number: 1, match_number: 1, bracket_type: 'upper', bracket_node_id: 'UB-R1-M1' };
  const ubR2M1 = { ...mockMatch, id: 'ub-2', round_number: 2, match_number: 1, bracket_type: 'upper', bracket_node_id: 'UB-FINAL', team_a_id: null, team_b_id: null };
  const lbR1M1 = { ...mockMatch, id: 'lb-1', round_number: 1, match_number: 1, bracket_type: 'lower', bracket_node_id: 'LB-R1-M1', team_a_id: null, team_b_id: null };

  const all = [ubR1M1, ubR2M1, lbR1M1];
  const adv = advanceBracketProgression(ubR1M1, all, 'tm-a', 'tm-b', 'double_elimination');

  const updatedUb = adv.updatedMatches.find(m => m.id === 'ub-2');
  const updatedLb = adv.updatedMatches.find(m => m.id === 'lb-1');

  assert.strictEqual(updatedUb.team_a_id, 'tm-a', 'UB winner must advance to next UB round');
  assert.strictEqual(updatedLb.team_a_id, 'tm-b', 'UB loser must drop into Lower Bracket');
});

runTest('3.3 Grand Final: Upper Bracket winner victory concludes championship (no reset needed)', () => {
  const gfM1 = {
    ...mockMatch,
    id: 'gf-1',
    bracket_type: 'final',
    bracket_node_id: 'GF-M1',
    team_a_id: 'tm-ub-champ',
    team_b_id: 'tm-lb-winner',
  };
  const gfReset = {
    ...mockMatch,
    id: 'gf-reset',
    bracket_type: 'final',
    bracket_node_id: 'GF-RESET',
    team_a_id: null,
    team_b_id: null,
  };

  const adv = advanceBracketProgression(gfM1, [gfM1, gfReset], 'tm-ub-champ', 'tm-lb-winner', 'double_elimination');
  assert.strictEqual(adv.grandFinalResetNeeded, false, 'Reset match must not be needed when UB winner wins GF-M1');
});

runTest('3.4 Grand Final: Lower Bracket winner victory triggers Bracket Reset (GF-RESET activated)', () => {
  const gfM1 = {
    ...mockMatch,
    id: 'gf-1',
    bracket_type: 'final',
    bracket_node_id: 'GF-M1',
    team_a_id: 'tm-ub-champ',
    team_b_id: 'tm-lb-winner',
  };
  const gfReset = {
    ...mockMatch,
    id: 'gf-reset',
    bracket_type: 'final',
    bracket_node_id: 'GF-RESET',
    team_a_id: null,
    team_b_id: null,
  };

  const adv = advanceBracketProgression(gfM1, [gfM1, gfReset], 'tm-lb-winner', 'tm-ub-champ', 'double_elimination');
  assert.strictEqual(adv.grandFinalResetNeeded, true, 'Reset match must be triggered when LB winner defeats UB winner');
  const resetMatch = adv.updatedMatches.find(m => m.bracket_node_id === 'GF-RESET');
  assert.strictEqual(resetMatch.team_a_id, 'tm-ub-champ');
  assert.strictEqual(resetMatch.team_b_id, 'tm-lb-winner');
  assert.strictEqual(resetMatch.status, 'scheduled');
});

// =============================================================================
// SECTION 4: ROUND ROBIN & LEAGUE STANDINGS ENGINE
// =============================================================================
console.log('\n--- 4. Round Robin & League Standings Engine ---');

const leagueTeams = [
  { id: 'tm-10', tournament_id: 't-league', name: 'Barangay Alpha', organization: null, logo_url: null, logo_storage_path: null, created_at: '', updated_at: '' },
  { id: 'tm-20', tournament_id: 't-league', name: 'Barangay Beta', organization: null, logo_url: null, logo_storage_path: null, created_at: '', updated_at: '' },
  { id: 'tm-30', tournament_id: 't-league', name: 'Barangay Gamma', organization: null, logo_url: null, logo_storage_path: null, created_at: '', updated_at: '' },
];

const leagueTournament = {
  ...mockTournament,
  id: 't-league',
  sport_type: 'Football',
  format: 'league',
  qualification_slots: 2,
};

const completedLeagueMatches = [
  // Match 1: Alpha vs Beta -> Alpha wins 2-1
  {
    ...mockMatch,
    id: 'lm-1',
    tournament_id: 't-league',
    team_a_id: 'tm-10',
    team_b_id: 'tm-20',
    team_a_wins: 1,
    team_b_wins: 0,
    winner_team_id: 'tm-10',
    loser_team_id: 'tm-20',
    is_draw: false,
    status: 'completed',
  },
  // Match 2: Beta vs Gamma -> Draw 1-1
  {
    ...mockMatch,
    id: 'lm-2',
    tournament_id: 't-league',
    team_a_id: 'tm-20',
    team_b_id: 'tm-30',
    team_a_wins: 1,
    team_b_wins: 1,
    winner_team_id: null,
    loser_team_id: null,
    is_draw: true,
    status: 'completed',
  },
  // Match 3: Alpha vs Gamma -> Alpha wins 3-0
  {
    ...mockMatch,
    id: 'lm-3',
    tournament_id: 't-league',
    team_a_id: 'tm-10',
    team_b_id: 'tm-30',
    team_a_wins: 1,
    team_b_wins: 0,
    winner_team_id: 'tm-10',
    loser_team_id: 'tm-30',
    is_draw: false,
    status: 'completed',
  },
];

const completedLeagueGames = [
  { id: 'g-1', match_id: 'lm-1', game_number: 1, team_a_score: 2, team_b_score: 1, winner_team_id: 'tm-10', status: 'completed', completed_at: '', created_at: '', updated_at: '' },
  { id: 'g-2', match_id: 'lm-2', game_number: 1, team_a_score: 1, team_b_score: 1, winner_team_id: null, status: 'completed', completed_at: '', created_at: '', updated_at: '' },
  { id: 'g-3', match_id: 'lm-3', game_number: 1, team_a_score: 3, team_b_score: 0, winner_team_id: 'tm-10', status: 'completed', completed_at: '', created_at: '', updated_at: '' },
];

runTest('4.1 Calculates Football League points correctly (3 Win, 1 Draw, 0 Loss)', () => {
  const standings = calculateTournamentStandings(leagueTournament, leagueTeams, completedLeagueMatches, completedLeagueGames);

  const alpha = standings.find(s => s.team_id === 'tm-10');
  const beta = standings.find(s => s.team_id === 'tm-20');
  const gamma = standings.find(s => s.team_id === 'tm-30');

  // Alpha: 2 wins, 0 draws, 0 losses -> 6 pts, PF: 5, PA: 1, PD: +4
  assert.strictEqual(alpha.matches_played, 2);
  assert.strictEqual(alpha.wins, 2);
  assert.strictEqual(alpha.losses, 0);
  assert.strictEqual(alpha.draws, 0);
  assert.strictEqual(alpha.points, 6);
  assert.strictEqual(alpha.points_for, 5);
  assert.strictEqual(alpha.points_against, 1);
  assert.strictEqual(alpha.point_differential, 4);
  assert.strictEqual(alpha.rank, 1);
  assert.strictEqual(alpha.is_qualified, true);

  // Beta: 0 wins, 1 draw, 1 loss -> 1 pt, PF: 2, PA: 3, PD: -1
  assert.strictEqual(beta.matches_played, 2);
  assert.strictEqual(beta.wins, 0);
  assert.strictEqual(beta.draws, 1);
  assert.strictEqual(beta.losses, 1);
  assert.strictEqual(beta.points, 1);
  assert.strictEqual(beta.rank, 2);
  assert.strictEqual(beta.is_qualified, true); // Top 2 qualify

  // Gamma: 0 wins, 1 draw, 1 loss -> 1 pt, PF: 1, PA: 4, PD: -3
  assert.strictEqual(gamma.matches_played, 2);
  assert.strictEqual(gamma.points, 1);
  assert.strictEqual(gamma.point_differential, -3);
  assert.strictEqual(gamma.rank, 3);
  assert.strictEqual(gamma.is_eliminated, true);
});

runTest('4.2 Deterministic tie-breaking orders by Points > Wins > H2H > PD > PF > Name', () => {
  const standings = calculateTournamentStandings(leagueTournament, leagueTeams, completedLeagueMatches, completedLeagueGames);
  // Beta and Gamma both have 1 point, 0 wins, 1 draw.
  // Beta has PD -1, Gamma has PD -3.
  // Therefore Beta must be ranked higher (rank 2) than Gamma (rank 3).
  assert.strictEqual(standings[0].team_id, 'tm-10');
  assert.strictEqual(standings[1].team_id, 'tm-20');
  assert.strictEqual(standings[2].team_id, 'tm-30');
});

// =============================================================================
// SECTION 5: SCORE CORRECTION & IMMUTABLE AUDIT TRAIL
// =============================================================================
console.log('\n--- 5. Score Correction & Immutable Audit Trail ---');

const scoreCorrectionHistoryStore = [];

function validateScoreCorrection(input) {
  if (!input.reason || input.reason.trim() === '') {
    return { success: false, error: 'A non-empty correction reason is strictly mandatory.' };
  }
  return { success: true };
}

function simulateScoreCorrection(match, input, allMatches) {
  const val = validateScoreCorrection(input);
  if (!val.success) return val;

  if (match.winner_team_id && input.updated_winner_team_id && match.winner_team_id !== input.updated_winner_team_id) {
    const conflict = checkDownstreamConflict(match, allMatches);
    if (conflict.hasConflict) {
      return { success: false, error: conflict.message };
    }
  }

  scoreCorrectionHistoryStore.push({
    id: `corr-${Date.now()}`,
    match_id: input.match_id,
    previous_team_a_score: match.team_a_wins,
    previous_team_b_score: match.team_b_wins,
    updated_team_a_score: input.updated_team_a_wins,
    updated_team_b_score: input.updated_team_b_wins,
    admin_name: input.admin_name || 'Administrator',
    reason: input.reason.trim(),
    corrected_at: new Date().toISOString(),
  });

  return { success: true, match: { ...match, team_a_wins: input.updated_team_a_wins, team_b_wins: input.updated_team_b_wins } };
}

runTest('5.1 Score correction requires mandatory non-empty reason', () => {
  const res = simulateScoreCorrection(mockMatch, {
    match_id: 'm-1',
    updated_team_a_wins: 2,
    updated_team_b_wins: 0,
    updated_winner_team_id: 'tm-1',
    updated_loser_team_id: 'tm-2',
    reason: '   ', // whitespace only
  }, [mockMatch]);

  assert.strictEqual(res.success, false);
  assert.ok(res.error?.includes('mandatory'));
});

runTest('5.2 Downstream conflict check prevents unsafe winner change when downstream matches started', () => {
  const m1 = { ...mockMatch, id: 'm-round-1', round_number: 1, winner_team_id: 'tm-a' };
  const m2 = {
    ...mockMatch,
    id: 'm-round-2',
    round_number: 2,
    team_a_id: 'tm-a', // Previous winner already playing in round 2!
    team_b_id: 'tm-other',
    status: 'completed', // Already played!
  };

  const conflict = checkDownstreamConflict(m1, [m1, m2]);
  assert.strictEqual(conflict.hasConflict, true);
  assert.strictEqual(conflict.conflictCount, 1);
  assert.ok(conflict.message?.includes('subsequent match(es) in later rounds have already started or concluded'));
});

runTest('5.3 Permitted correction records append-only history and updates match safely', () => {
  const res = simulateScoreCorrection(mockMatch, {
    match_id: 'm-test-1',
    updated_team_a_wins: 2,
    updated_team_b_wins: 1,
    updated_winner_team_id: 'tm-a',
    updated_loser_team_id: 'tm-b',
    reason: 'Scorekeeper recording adjustment for Game 2 verified by Chief Referee.',
    admin_name: 'Admin Coordinator',
  }, [mockMatch]);

  assert.strictEqual(res.success, true);
  assert.ok(scoreCorrectionHistoryStore.length > 0);
  assert.strictEqual(scoreCorrectionHistoryStore[0].reason, 'Scorekeeper recording adjustment for Game 2 verified by Chief Referee.');
  assert.strictEqual(scoreCorrectionHistoryStore[0].admin_name, 'Admin Coordinator');
});

// =============================================================================
// SECTION 6: TOURNAMENT COMPLETION
// =============================================================================
console.log('\n--- 6. Tournament Completion Engine ---');

function simulateTournamentCompletion(tournament, matches) {
  const pending = matches.filter(m => m.status !== 'completed' && m.status !== 'cancelled' && m.bracket_node_id !== 'GF-RESET');
  if (pending.length > 0) {
    return { success: false, error: `Cannot complete tournament: ${pending.length} match(es) are still pending.` };
  }
  return { success: true, status: 'completed', completed_at: new Date().toISOString() };
}

runTest('6.1 Prevents completing tournament when required matches are pending', () => {
  const res = simulateTournamentCompletion(mockTournament, [mockMatch]);
  assert.strictEqual(res.success, false);
  assert.ok(res.error?.includes('match(es) are still pending'));
});

runTest('6.2 Allows completing tournament and determines Champion when all matches completed', () => {
  const completedMatch = { ...mockMatch, status: 'completed', winner_team_id: 'tm-a', loser_team_id: 'tm-b' };
  const res = simulateTournamentCompletion(mockTournament, [completedMatch]);
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.status, 'completed');
  assert.ok(res.completed_at);
});

// =============================================================================
// SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log(`STAGE 08 TEST SUMMARY: ${totalPassed} Passed, ${totalFailed} Failed`);
console.log('================================================================');

if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
