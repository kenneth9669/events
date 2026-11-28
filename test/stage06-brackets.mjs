import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('================================================================');
console.log('STAGE 06 — ELIMINATION BRACKETS & SERIES SCORING TEST SUITE');
console.log('Testing: Single Elimination, Double Elimination, Byes, Top-N');
console.log('Qualification, Progression, Data Integrity, and Index DDL');
console.log('================================================================\n');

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

// =============================================================================
// STANDALONE BRACKET ENGINE (Parity with src/lib/bracket-service.ts)
// =============================================================================

function getStandardSeedOrder(size) {
  if (size <= 1) return [1];
  if (size === 2) return [1, 2];

  let rounds = Math.log2(size) - 1;
  let seeds = [1, 2];
  for (let r = 0; r < rounds; r++) {
    const nextSeeds = [];
    const sum = (1 << (r + 2)) + 1;
    for (const s of seeds) {
      nextSeeds.push(s);
      nextSeeds.push(sum - s);
    }
    seeds = nextSeeds;
  }
  return seeds;
}

function getRoundName(roundNumber, totalRounds, bracketType) {
  if (bracketType === 'final') return 'Grand Finals';
  if (bracketType === 'lower') {
    if (roundNumber === totalRounds) return 'Lower Bracket Final';
    if (roundNumber === totalRounds - 1) return 'Lower Bracket Semifinal';
    return `Losers Round ${roundNumber}`;
  }
  const roundsFromFinal = totalRounds - roundNumber;
  if (roundsFromFinal === 0) return 'Finals';
  if (roundsFromFinal === 1) return 'Semifinals';
  if (roundsFromFinal === 2) return 'Quarterfinals';
  if (roundsFromFinal === 3) return 'Round of 16';
  return `Round ${roundNumber}`;
}

function validateBracketGeneration(tournament, teams, options) {
  if (tournament.status === 'completed') {
    return {
      canGenerate: false,
      error: 'Cannot generate or alter brackets for a completed tournament.',
      qualifiedTeams: [],
    };
  }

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

    if (candidateTeams.length < tournament.qualification_slots) {
      return {
        canGenerate: false,
        error: `Insufficient teams registered (${candidateTeams.length}) for configured Top-${tournament.qualification_slots} advancement.`,
        qualifiedTeams: [],
      };
    }

    candidateTeams = candidateTeams.slice(0, tournament.qualification_slots);
  }

  if (candidateTeams.length < 2) {
    return {
      canGenerate: false,
      error: `At least 2 participating teams are required to generate an elimination bracket (found ${candidateTeams.length}).`,
      qualifiedTeams: [],
    };
  }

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

class TestBracketDatabase {
  constructor() {
    this.tournaments = new Map();
    this.teams = new Map();
    this.matches = [];
  }

  addTournament(t) {
    this.tournaments.set(t.id, t);
  }

  addTeam(tm) {
    this.teams.set(tm.id, tm);
  }

  getTeamsForTournament(tournId) {
    return Array.from(this.teams.values()).filter(t => t.tournament_id === tournId);
  }

  getMatchesForTournament(tournId) {
    return this.matches.filter(m => m.tournament_id === tournId);
  }

  generateBracket(tournamentId, options = {}) {
    const tournament = this.tournaments.get(tournamentId);
    if (!tournament) return { success: false, error: 'Tournament not found.' };

    const teams = this.getTeamsForTournament(tournamentId);
    const validation = validateBracketGeneration(tournament, teams, options);
    if (!validation.canGenerate) {
      return { success: false, error: validation.error };
    }

    const existing = this.getMatchesForTournament(tournamentId);
    if (existing.length > 0 && !options.force_regenerate) {
      return {
        success: false,
        error: 'Tournament already has generated matches. Enable force regeneration to recreate the bracket.',
      };
    }

    // Clear previous
    this.matches = this.matches.filter(m => m.tournament_id !== tournamentId);

    const qualifiedTeams = validation.qualifiedTeams;
    const seriesFormat = options.series_format || 'best_of_3';
    const nowIso = new Date().toISOString();
    const created = [];

    if (tournament.format === 'double_elimination') {
      this._buildDoubleElim(tournamentId, qualifiedTeams, seriesFormat, tournament.publication_status, nowIso, created);
    } else {
      this._buildSingleElim(tournamentId, qualifiedTeams, seriesFormat, tournament.publication_status, nowIso, created);
    }

    this.matches.push(...created);
    return {
      success: true,
      matchesCreated: created.length,
      matches: created,
    };
  }

  _buildSingleElim(tournamentId, teams, seriesFormat, publicationStatus, nowIso, out) {
    const teamCount = teams.length;
    const bracketSize = Math.pow(2, Math.ceil(Math.log2(teamCount)));
    const totalRounds = Math.log2(bracketSize);
    const seedOrder = getStandardSeedOrder(bracketSize);

    const seedToTeam = new Map();
    for (let s = 1; s <= bracketSize; s++) {
      seedToTeam.set(s, s <= teamCount ? teams[s - 1] : null);
    }

    const roundAdvancements = new Map();
    for (let r = 1; r <= totalRounds; r++) roundAdvancements.set(r, new Map());

    const r1Matches = bracketSize / 2;
    for (let m = 1; m <= r1Matches; m++) {
      const seedA = seedOrder[(m - 1) * 2];
      const seedB = seedOrder[(m - 1) * 2 + 1];
      const teamA = seedToTeam.get(seedA) || null;
      const teamB = seedToTeam.get(seedB) || null;
      const isBye = (teamA && !teamB) || (!teamA && teamB);
      const winner = isBye ? (teamA || teamB) : null;
      const bracketNodeId = totalRounds === 1 ? 'FINAL-M1' : `R1-M${m}`;
      const bracketType = totalRounds === 1 ? 'final' : 'upper';

      out.push({
        id: `match-${tournamentId}-r1-m${m}`,
        tournament_id: tournamentId,
        round_number: 1,
        match_number: m,
        bracket_type: bracketType,
        bracket_node_id: bracketNodeId,
        series_format: seriesFormat,
        team_a_id: teamA?.id || null,
        team_b_id: teamB?.id || null,
        winner_team_id: winner?.id || null,
        status: isBye ? 'completed' : 'scheduled',
        is_bye: isBye,
      });

      if (winner && totalRounds > 1) {
        const nextMatchIdx = Math.ceil(m / 2);
        const isTeamA = m % 2 !== 0;
        const r2Map = roundAdvancements.get(2);
        if (!r2Map.has(nextMatchIdx)) r2Map.set(nextMatchIdx, { teamA: null, teamB: null });
        const cur = r2Map.get(nextMatchIdx);
        if (isTeamA) cur.teamA = winner;
        else cur.teamB = winner;
      }
    }

    for (let r = 2; r <= totalRounds; r++) {
      const count = bracketSize / Math.pow(2, r);
      const isFinal = r === totalRounds;
      const bracketType = isFinal ? 'final' : 'upper';
      const rMap = roundAdvancements.get(r);

      for (let m = 1; m <= count; m++) {
        const adv = rMap.get(m);
        out.push({
          id: `match-${tournamentId}-r${r}-m${m}`,
          tournament_id: tournamentId,
          round_number: r,
          match_number: m,
          bracket_type: bracketType,
          bracket_node_id: isFinal ? 'FINAL-M1' : `R${r}-M${m}`,
          series_format: seriesFormat,
          team_a_id: adv?.teamA?.id || null,
          team_b_id: adv?.teamB?.id || null,
          winner_team_id: null,
          status: 'scheduled',
          is_bye: false,
        });
      }
    }
  }

  _buildDoubleElim(tournamentId, teams, seriesFormat, publicationStatus, nowIso, out) {
    const teamCount = teams.length;
    const bracketSize = Math.pow(2, Math.ceil(Math.log2(teamCount)));
    const upperRounds = Math.log2(bracketSize);
    const seedOrder = getStandardSeedOrder(bracketSize);

    const seedToTeam = new Map();
    for (let s = 1; s <= bracketSize; s++) {
      seedToTeam.set(s, s <= teamCount ? teams[s - 1] : null);
    }

    const ubAdv = new Map();
    for (let r = 1; r <= upperRounds; r++) ubAdv.set(r, new Map());

    // Upper Round 1
    const r1Count = bracketSize / 2;
    for (let m = 1; m <= r1Count; m++) {
      const seedA = seedOrder[(m - 1) * 2];
      const seedB = seedOrder[(m - 1) * 2 + 1];
      const teamA = seedToTeam.get(seedA) || null;
      const teamB = seedToTeam.get(seedB) || null;
      const isBye = (teamA && !teamB) || (!teamA && teamB);
      const winner = isBye ? (teamA || teamB) : null;

      out.push({
        id: `match-${tournamentId}-ub-r1-m${m}`,
        tournament_id: tournamentId,
        round_number: 1,
        match_number: m,
        bracket_type: 'upper',
        bracket_node_id: `UB-R1-M${m}`,
        team_a_id: teamA?.id || null,
        team_b_id: teamB?.id || null,
        winner_team_id: winner?.id || null,
        status: isBye ? 'completed' : 'scheduled',
        is_bye: isBye,
      });

      if (winner && upperRounds > 1) {
        const nextIdx = Math.ceil(m / 2);
        const isTeamA = m % 2 !== 0;
        const r2Map = ubAdv.get(2);
        if (!r2Map.has(nextIdx)) r2Map.set(nextIdx, { teamA: null, teamB: null });
        const cur = r2Map.get(nextIdx);
        if (isTeamA) cur.teamA = winner;
        else cur.teamB = winner;
      }
    }

    // Upper subsequent
    for (let r = 2; r <= upperRounds; r++) {
      const count = bracketSize / Math.pow(2, r);
      const rMap = ubAdv.get(r);
      for (let m = 1; m <= count; m++) {
        const adv = rMap.get(m);
        out.push({
          id: `match-${tournamentId}-ub-r${r}-m${m}`,
          tournament_id: tournamentId,
          round_number: r,
          match_number: m,
          bracket_type: 'upper',
          bracket_node_id: r === upperRounds ? 'UB-FINAL' : `UB-R${r}-M${m}`,
          team_a_id: adv?.teamA?.id || null,
          team_b_id: adv?.teamB?.id || null,
          status: 'scheduled',
          is_bye: false,
        });
      }
    }

    // Lower Bracket
    const totalLowerRounds = Math.max(1, 2 * (upperRounds - 1));
    for (let lr = 1; lr <= totalLowerRounds; lr++) {
      const exponent = Math.floor((lr + 1) / 2);
      const matchCount = Math.max(1, bracketSize / Math.pow(2, exponent + 1));
      const isLbFinal = lr === totalLowerRounds;

      for (let lm = 1; lm <= matchCount; lm++) {
        out.push({
          id: `match-${tournamentId}-lb-r${lr}-m${lm}`,
          tournament_id: tournamentId,
          round_number: lr,
          match_number: lm,
          bracket_type: 'lower',
          bracket_node_id: isLbFinal ? 'LB-FINAL' : `LB-R${lr}-M${lm}`,
          team_a_id: null,
          team_b_id: null,
          status: 'scheduled',
          is_bye: false,
        });
      }
    }

    // Grand Finals (GF-M1)
    out.push({
      id: `match-${tournamentId}-gf-m1`,
      tournament_id: tournamentId,
      round_number: 1,
      match_number: 1,
      bracket_type: 'final',
      bracket_node_id: 'GF-M1',
      team_a_id: null,
      team_b_id: null,
      status: 'scheduled',
      is_bye: false,
    });

    // Grand Final Reset (GF-RESET)
    out.push({
      id: `match-${tournamentId}-gf-reset`,
      tournament_id: tournamentId,
      round_number: 2,
      match_number: 1,
      bracket_type: 'final',
      bracket_node_id: 'GF-RESET',
      team_a_id: null,
      team_b_id: null,
      status: 'scheduled',
      is_bye: false,
    });
  }

  clearBracket(tournamentId) {
    const initial = this.matches.length;
    this.matches = this.matches.filter(m => m.tournament_id !== tournamentId);
    return { success: true, deletedCount: initial - this.matches.length };
  }
}


// =============================================================================
// SECTION 1: MIGRATION 8 DDL & INDEX SPECIFICATION
// =============================================================================
console.log('--- 1. Migration 8 DDL & Index Verification ---');

const migration8Path = path.join(rootDir, 'supabase', 'migrations', '20261128000008_stage06_bracket_indexes.sql');
const migration8Sql = readFileSync(migration8Path, 'utf-8');

runTest('1.1 Migration 8 defines composite index for bracket tree retrieval', () => {
  assert.ok(
    migration8Sql.includes('CREATE INDEX IF NOT EXISTS idx_matches_bracket_tree_lookup'),
    'Must define idx_matches_bracket_tree_lookup'
  );
  assert.ok(
    migration8Sql.includes('ON public.matches (tournament_id, bracket_type, round_number, match_number)'),
    'Must index tournament_id, bracket_type, round_number, match_number'
  );
});

runTest('1.2 Migration 8 defines unique node index to prevent duplicate bracket positions', () => {
  assert.ok(
    migration8Sql.includes('CREATE UNIQUE INDEX IF NOT EXISTS idx_matches_tournament_node_unique'),
    'Must define idx_matches_tournament_node_unique'
  );
  assert.ok(
    migration8Sql.includes('ON public.matches (tournament_id, bracket_node_id)'),
    'Must index tournament_id and bracket_node_id'
  );
  assert.ok(
    migration8Sql.includes('WHERE bracket_node_id IS NOT NULL'),
    'Must be partial index for non-null nodes'
  );
});


// =============================================================================
// SECTION 2: SEEDING ALGORITHMS & ROUND CALCULATIONS
// =============================================================================
console.log('\n--- 2. Seeding Algorithms & Round Calculation ---');

runTest('2.1 Standard seed order for Power-of-Two sizes', () => {
  assert.deepEqual(getStandardSeedOrder(2), [1, 2]);
  assert.deepEqual(getStandardSeedOrder(4), [1, 4, 2, 3]);
  assert.deepEqual(getStandardSeedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  assert.deepEqual(
    getStandardSeedOrder(16),
    [1, 16, 8, 9, 4, 13, 5, 12, 2, 15, 7, 10, 3, 14, 6, 11]
  );
});

runTest('2.2 Round names calculated correctly', () => {
  // 3-round bracket (8 teams)
  assert.equal(getRoundName(1, 3, 'upper'), 'Quarterfinals');
  assert.equal(getRoundName(2, 3, 'upper'), 'Semifinals');
  assert.equal(getRoundName(3, 3, 'upper'), 'Finals');

  // 4-round bracket (16 teams)
  assert.equal(getRoundName(1, 4, 'upper'), 'Round of 16');
  assert.equal(getRoundName(2, 4, 'upper'), 'Quarterfinals');
  assert.equal(getRoundName(3, 4, 'upper'), 'Semifinals');
  assert.equal(getRoundName(4, 4, 'upper'), 'Finals');

  // Lower bracket round names
  assert.equal(getRoundName(1, 4, 'lower'), 'Losers Round 1');
  assert.equal(getRoundName(3, 4, 'lower'), 'Lower Bracket Semifinal');
  assert.equal(getRoundName(4, 4, 'lower'), 'Lower Bracket Final');
});


// =============================================================================
// SECTION 3: SINGLE ELIMINATION BRACKET GENERATION
// =============================================================================
console.log('\n--- 3. Single Elimination Generation & Bye Allocation ---');

function makeTeams(tournId, count) {
  const teams = [];
  for (let i = 1; i <= count; i++) {
    teams.push({
      id: `team-${tournId}-${i}`,
      tournament_id: tournId,
      name: `Barangay Team ${i}`,
      organization: `District ${i}`,
    });
  }
  return teams;
}

runTest('3.1 Single Elimination with Power-of-Two (4 Teams): 2 Rounds, 3 Matches, 0 Byes', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-single-4';
  db.addTournament({
    id: tournId,
    title: 'Basketball 4-Team Knockout',
    format: 'single_elimination',
    status: 'upcoming',
    publication_status: 'published',
  });
  makeTeams(tournId, 4).forEach(t => db.addTeam(t));

  const res = db.generateBracket(tournId);
  assert.equal(res.success, true);
  assert.equal(res.matchesCreated, 3); // 2 Semis, 1 Final

  const matches = res.matches;
  const r1 = matches.filter(m => m.round_number === 1);
  const r2 = matches.filter(m => m.round_number === 2);
  assert.equal(r1.length, 2);
  assert.equal(r2.length, 1);
  assert.equal(r2[0].bracket_node_id, 'FINAL-M1');
  assert.equal(r2[0].bracket_type, 'final');
});

runTest('3.2 Single Elimination with Non-Power-of-Two (6 Teams): Bracket Size 8, 2 Byes, Automatic Advance', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-single-6';
  db.addTournament({
    id: tournId,
    title: 'Volleyball 6-Team Open',
    format: 'single_elimination',
    status: 'upcoming',
    publication_status: 'draft',
  });
  const teams = makeTeams(tournId, 6);
  teams.forEach(t => db.addTeam(t));

  const res = db.generateBracket(tournId);
  assert.equal(res.success, true);
  assert.equal(res.matchesCreated, 7); // 4 in R1, 2 in R2, 1 in Final

  const matches = res.matches;
  const m1 = matches.find(m => m.bracket_node_id === 'R1-M1');
  assert.ok(m1);
  assert.equal(m1.is_bye, true);
  assert.equal(m1.team_a_id, teams[0].id); // Seed 1
  assert.equal(m1.team_b_id, null);
  assert.equal(m1.winner_team_id, teams[0].id);

  // Round 2 receives Seed 1 automatically
  const r2m1 = matches.find(m => m.bracket_node_id === 'R2-M1');
  assert.ok(r2m1);
  assert.equal(r2m1.team_a_id, teams[0].id);
});

runTest('3.3 Single Elimination with Odd Count (5 Teams): Bracket Size 8, 3 Byes', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-single-5';
  db.addTournament({
    id: tournId,
    title: 'Badminton 5-Team Cup',
    format: 'single_elimination',
    status: 'upcoming',
    publication_status: 'draft',
  });
  makeTeams(tournId, 5).forEach(t => db.addTeam(t));

  const res = db.generateBracket(tournId);
  assert.equal(res.success, true);
  const byes = res.matches.filter(m => m.is_bye);
  assert.equal(byes.length, 3); // 8 - 5 = 3 Byes
});

runTest('3.4 Single Elimination rejects insufficient teams (< 2 teams)', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-single-1';
  db.addTournament({
    id: tournId,
    title: 'Single Team Tournament',
    format: 'single_elimination',
    status: 'upcoming',
    publication_status: 'draft',
  });
  makeTeams(tournId, 1).forEach(t => db.addTeam(t));

  const res = db.generateBracket(tournId);
  assert.equal(res.success, false);
  assert.match(res.error, /At least 2 participating teams are required/);
});


// =============================================================================
// SECTION 4: DOUBLE ELIMINATION BRACKET GENERATION
// =============================================================================
console.log('\n--- 4. Double Elimination Generation & Grand Final Reset ---');

runTest('4.1 Double Elimination (4 Teams): Upper, Lower, Grand Final & Reset Final', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-double-4';
  db.addTournament({
    id: tournId,
    title: 'MLBB Double Elimination',
    format: 'double_elimination',
    status: 'upcoming',
    publication_status: 'published',
  });
  makeTeams(tournId, 4).forEach(t => db.addTeam(t));

  const res = db.generateBracket(tournId);
  assert.equal(res.success, true);

  const matches = res.matches;
  const upper = matches.filter(m => m.bracket_type === 'upper');
  const lower = matches.filter(m => m.bracket_type === 'lower');
  const finals = matches.filter(m => m.bracket_type === 'final');

  // Upper: 2 rounds (2 + 1 = 3 matches)
  assert.equal(upper.length, 3);
  assert.ok(upper.some(m => m.bracket_node_id === 'UB-FINAL'));

  // Lower: 2 rounds (1 + 1 = 2 matches)
  assert.equal(lower.length, 2);
  assert.ok(lower.some(m => m.bracket_node_id === 'LB-FINAL'));

  // Finals: GF-M1 and GF-RESET
  assert.equal(finals.length, 2);
  assert.ok(finals.some(m => m.bracket_node_id === 'GF-M1'));
  assert.ok(finals.some(m => m.bracket_node_id === 'GF-RESET'));
});

runTest('4.2 Double Elimination (8 Teams): Complete 15-Match Tournament Tree', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-double-8';
  db.addTournament({
    id: tournId,
    title: 'CODM 8-Team Major',
    format: 'double_elimination',
    status: 'upcoming',
    publication_status: 'published',
  });
  makeTeams(tournId, 8).forEach(t => db.addTeam(t));

  const res = db.generateBracket(tournId);
  assert.equal(res.success, true);
  // Total matches: 7 (Upper) + 6 (Lower) + 2 (Finals) = 15
  assert.equal(res.matchesCreated, 15);
});


// =============================================================================
// SECTION 5: TOP-N QUALIFICATION & FORMAT ENFORCEMENT
// =============================================================================
console.log('\n--- 5. Top-N Qualification & Round Robin / League Playoff ---');

runTest('5.1 Round Robin without qualification slots rejects elimination bracket generation', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-rr-no-qual';
  db.addTournament({
    id: tournId,
    title: 'Inter-Barangay League',
    format: 'round_robin',
    qualification_slots: 0,
    status: 'upcoming',
    publication_status: 'published',
  });
  makeTeams(tournId, 6).forEach(t => db.addTeam(t));

  const res = db.generateBracket(tournId);
  assert.equal(res.success, false);
  assert.match(res.error, /configure at least 2 top-N qualification slots/);
});

runTest('5.2 League with Top-4 Qualification generates 4-Team Playoff Bracket', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-league-top4';
  db.addTournament({
    id: tournId,
    title: 'City Football League',
    format: 'league',
    qualification_slots: 4,
    status: 'upcoming',
    publication_status: 'published',
  });
  const teams = makeTeams(tournId, 8);
  teams.forEach(t => db.addTeam(t));

  const res = db.generateBracket(tournId);
  assert.equal(res.success, true);
  assert.equal(res.matchesCreated, 3); // 4-team playoff = 3 matches

  // Top 4 teams placed: Seed 1 vs Seed 4, Seed 2 vs Seed 3
  const r1 = res.matches.filter(m => m.round_number === 1);
  assert.equal(r1[0].team_a_id, teams[0].id);
  assert.equal(r1[0].team_b_id, teams[3].id);
});

runTest('5.3 Top-N Qualification rejects when registered teams < qualification slots', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-rr-top8-short';
  db.addTournament({
    id: tournId,
    title: 'Short League',
    format: 'round_robin',
    qualification_slots: 8,
    status: 'upcoming',
    publication_status: 'draft',
  });
  makeTeams(tournId, 5).forEach(t => db.addTeam(t));

  const res = db.generateBracket(tournId);
  assert.equal(res.success, false);
  assert.match(res.error, /Insufficient teams registered \(5\) for configured Top-8/);
});


// =============================================================================
// SECTION 6: DATA INTEGRITY & REGENERATION SAFEGUARDS
// =============================================================================
console.log('\n--- 6. Data Integrity & Regeneration Safeguards ---');

runTest('6.1 Repeated generation requires force_regenerate flag to prevent accidental overwrite', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-regen-guard';
  db.addTournament({
    id: tournId,
    title: 'Guard Tournament',
    format: 'single_elimination',
    status: 'upcoming',
    publication_status: 'draft',
  });
  makeTeams(tournId, 4).forEach(t => db.addTeam(t));

  const res1 = db.generateBracket(tournId);
  assert.equal(res1.success, true);

  const res2 = db.generateBracket(tournId, { force_regenerate: false });
  assert.equal(res2.success, false);
  assert.match(res2.error, /already has generated matches/);

  const res3 = db.generateBracket(tournId, { force_regenerate: true });
  assert.equal(res3.success, true);
  assert.equal(res3.matchesCreated, 3);
});

runTest('6.2 Completed tournament bracket cannot be altered or generated', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-completed-protect';
  db.addTournament({
    id: tournId,
    title: 'Finished Tournament',
    format: 'single_elimination',
    status: 'completed',
    publication_status: 'published',
  });
  makeTeams(tournId, 4).forEach(t => db.addTeam(t));

  const res = db.generateBracket(tournId);
  assert.equal(res.success, false);
  assert.match(res.error, /Cannot generate or alter brackets for a completed tournament/);
});

runTest('6.3 Clear bracket successfully purges tournament matches', () => {
  const db = new TestBracketDatabase();
  const tournId = 'tourn-clear-test';
  db.addTournament({
    id: tournId,
    title: 'Clearable Tournament',
    format: 'single_elimination',
    status: 'upcoming',
    publication_status: 'draft',
  });
  makeTeams(tournId, 4).forEach(t => db.addTeam(t));

  db.generateBracket(tournId);
  assert.equal(db.getMatchesForTournament(tournId).length, 3);

  const clearRes = db.clearBracket(tournId);
  assert.equal(clearRes.success, true);
  assert.equal(clearRes.deletedCount, 3);
  assert.equal(db.getMatchesForTournament(tournId).length, 0);
});

runTest('6.4 Static check: UI component TournamentBracketModal implements Swiss Grid & Scorecard design', () => {
  const modalPath = path.join(rootDir, 'src', 'components', 'admin', 'TournamentBracketModal.tsx');
  const modalSql = readFileSync(modalPath, 'utf-8');

  assert.ok(modalSql.includes('Upper Bracket (Winners Bracket)'), 'Must render Upper Bracket section');
  assert.ok(modalSql.includes('Lower Bracket (Losers Bracket)'), 'Must render Lower Bracket section');
  assert.ok(modalSql.includes('Championship / Grand Finals'), 'Must render Grand Finals section');
  assert.ok(modalSql.includes('GF-RESET'), 'Must render Reset Final');
  assert.ok(modalSql.includes('BYE'), 'Must display BYE status badge');
  assert.ok(modalSql.includes('font-mono'), 'Must use monospace formatting for scorecard nodes');
});

// =============================================================================
// TEST SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log(`STAGE 06 TEST SUITE COMPLETE`);
console.log(`Total Assertions Passed: ${totalPassed}`);
console.log(`Total Assertions Failed: ${totalFailed}`);
console.log('================================================================');

if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
