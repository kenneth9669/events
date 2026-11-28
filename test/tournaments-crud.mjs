import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('================================================================');
console.log('STAGE 05 — SPORTS & ESPORTS TOURNAMENT MANAGEMENT CRUD TEST SUITE');
console.log('Testing: Scope, Formats, CRUD, Draft/Publish, Permanent Deletion Safeguard,');
console.log('Participating Teams & Strict Duplicate Team Detection');
console.log('================================================================\n');

// -----------------------------------------------------------------------------
// STANDALONE EQUIVALENT BUSINESS LOGIC & HARNESS
// -----------------------------------------------------------------------------

const APPROVED_TRADITIONAL_SPORTS = [
  'Basketball',
  'Volleyball',
  'Badminton',
  'Football',
  'Pickleball',
];

const APPROVED_ESPORTS = [
  'Mobile Legends: Bang Bang',
  'Call of Duty: Mobile',
  'PUBG',
  'Blood Strike',
];

const APPROVED_TOURNAMENT_FORMATS = [
  'round_robin',
  'league',
  'single_elimination',
  'double_elimination',
];

function getDisciplineCategory(sportType) {
  if (APPROVED_ESPORTS.includes(sportType)) {
    return 'esports';
  }
  return 'sports';
}

function normalizeTeamName(name) {
  return name.trim().toLowerCase();
}

function validateTournamentData(data) {
  const errors = {};

  if (!data.title || !data.title.trim()) {
    errors.title = 'Tournament title is required.';
  } else if (data.title.trim().length < 3) {
    errors.title = 'Title must be at least 3 characters.';
  }

  if (!data.sport_type || !data.sport_type.trim()) {
    errors.sport_type = 'Sport or esports discipline is required.';
  } else {
    const isTraditional = APPROVED_TRADITIONAL_SPORTS.includes(data.sport_type);
    const isEsport = APPROVED_ESPORTS.includes(data.sport_type);
    if (!isTraditional && !isEsport) {
      errors.sport_type = `Invalid discipline: "${data.sport_type}". Must be an approved Traditional Sport or Esports category.`;
    }
  }

  if (!data.format) {
    errors.format = 'Tournament format is required.';
  } else if (!APPROVED_TOURNAMENT_FORMATS.includes(data.format)) {
    errors.format = `Invalid tournament format: "${data.format}".`;
  }

  if (!data.start_date || !data.start_date.trim()) {
    errors.start_date = 'Start date is required.';
  } else {
    const startDate = new Date(data.start_date);
    if (isNaN(startDate.getTime())) {
      errors.start_date = 'Invalid start date format (YYYY-MM-DD expected).';
    }
  }

  if (data.end_date && data.end_date.trim()) {
    const endDate = new Date(data.end_date);
    if (isNaN(endDate.getTime())) {
      errors.end_date = 'Invalid end date format (YYYY-MM-DD expected).';
    } else if (data.start_date && !isNaN(new Date(data.start_date).getTime())) {
      const start = new Date(data.start_date);
      if (endDate < start) {
        errors.end_date = 'End date must be on or after the start date.';
      }
    }
  }

  if (data.qualification_slots !== undefined && data.qualification_slots !== null) {
    if (!Number.isInteger(Number(data.qualification_slots)) || Number(data.qualification_slots) < 0) {
      errors.qualification_slots = 'Qualification slots must be a non-negative integer.';
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

function validateTeamData(data) {
  const errors = {};

  if (!data.tournament_id || !data.tournament_id.trim()) {
    errors.tournament_id = 'Tournament ID association is required.';
  }

  if (!data.name || !data.name.trim()) {
    errors.name = 'Team name is required.';
  } else if (data.name.trim().length < 2) {
    errors.name = 'Team name must be at least 2 characters.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

class MockTournamentsStore {
  constructor() {
    this.tournaments = [];
    this.teams = [];
  }

  createTournament(data) {
    const validation = validateTournamentData(data);
    if (!validation.isValid) {
      const firstError = Object.values(validation.errors)[0];
      return { data: null, error: firstError };
    }

    const nowIso = new Date().toISOString();
    const newTournament = {
      id: `tourn-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      title: data.title.trim(),
      sport_type: data.sport_type.trim(),
      format: data.format,
      rules: data.rules?.trim() || null,
      venue_id: data.venue_id || null,
      start_date: data.start_date,
      end_date: data.end_date || null,
      qualification_slots: Number(data.qualification_slots) || 0,
      publication_status: data.publication_status || 'draft',
      status: data.status || 'upcoming',
      completed_at: data.status === 'completed' ? (data.completed_at || nowIso) : null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    this.tournaments.push(newTournament);
    return { data: newTournament, error: null };
  }

  updateTournament(id, data) {
    const idx = this.tournaments.findIndex((t) => t.id === id);
    if (idx === -1) {
      return { data: null, error: 'Tournament not found.' };
    }

    const existing = this.tournaments[idx];
    const merged = { ...existing, ...data };
    const validation = validateTournamentData(merged);
    if (!validation.isValid) {
      const firstError = Object.values(validation.errors)[0];
      return { data: null, error: firstError };
    }

    const nowIso = new Date().toISOString();
    let completedAt = merged.completed_at;
    if (merged.status === 'completed' && !completedAt) {
      completedAt = nowIso;
    } else if (merged.status !== 'completed') {
      completedAt = null;
    }

    const updated = {
      ...existing,
      ...merged,
      completed_at: completedAt,
      updated_at: nowIso,
    };

    this.tournaments[idx] = updated;
    return { data: updated, error: null };
  }

  deleteTournament(id) {
    const target = this.tournaments.find((t) => t.id === id);
    if (!target) {
      return { success: false, error: 'Tournament not found.' };
    }

    // Permanent record safeguard
    if (target.status === 'completed') {
      return {
        success: false,
        error: 'Security error: Completed tournaments are permanent municipal records and cannot be deleted.',
      };
    }

    this.tournaments = this.tournaments.filter((t) => t.id !== id);
    // Cascade delete teams
    this.teams = this.teams.filter((tm) => tm.tournament_id !== id);
    return { success: true, error: null };
  }

  checkDuplicateTeamName(tournamentId, name, excludeTeamId = null) {
    const normalized = normalizeTeamName(name);
    const tournamentTeams = this.teams.filter(
      (tm) => tm.tournament_id === tournamentId && (!excludeTeamId || tm.id !== excludeTeamId)
    );
    const matched = tournamentTeams.find((tm) => normalizeTeamName(tm.name) === normalized);
    return {
      isDuplicate: Boolean(matched),
      matchedTeam: matched || null,
    };
  }

  createTeam(data, options = {}) {
    const validation = validateTeamData(data);
    if (!validation.isValid) {
      const firstError = Object.values(validation.errors)[0];
      return { data: null, error: firstError };
    }

    // Check duplicate
    const dupCheck = this.checkDuplicateTeamName(data.tournament_id, data.name);
    if (dupCheck.isDuplicate && !options.allowDuplicate) {
      return {
        data: null,
        isDuplicateWarning: true,
        matchedTeam: dupCheck.matchedTeam,
        error: `A team named "${dupCheck.matchedTeam.name}" already exists in this tournament.`,
      };
    }

    const nowIso = new Date().toISOString();
    const newTeam = {
      id: `team-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      tournament_id: data.tournament_id,
      name: data.name.trim(),
      organization: data.organization?.trim() || null,
      logo_url: data.logo_url || null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    this.teams.push(newTeam);
    return { data: newTeam, error: null };
  }

  updateTeam(id, data, options = {}) {
    const idx = this.teams.findIndex((tm) => tm.id === id);
    if (idx === -1) {
      return { data: null, error: 'Team not found.' };
    }

    const existing = this.teams[idx];
    const merged = { ...existing, ...data };
    const validation = validateTeamData(merged);
    if (!validation.isValid) {
      const firstError = Object.values(validation.errors)[0];
      return { data: null, error: firstError };
    }

    // Check duplicate
    const dupCheck = this.checkDuplicateTeamName(merged.tournament_id, merged.name, id);
    if (dupCheck.isDuplicate && !options.allowDuplicate) {
      return {
        data: null,
        isDuplicateWarning: true,
        matchedTeam: dupCheck.matchedTeam,
        error: `A team named "${dupCheck.matchedTeam.name}" already exists in this tournament.`,
      };
    }

    const nowIso = new Date().toISOString();
    const updated = {
      ...existing,
      ...merged,
      updated_at: nowIso,
    };

    this.teams[idx] = updated;
    return { data: updated, error: null };
  }

  deleteTeam(id) {
    const initialLen = this.teams.length;
    this.teams = this.teams.filter((tm) => tm.id !== id);
    if (this.teams.length < initialLen) {
      return { success: true, error: null };
    }
    return { success: false, error: 'Team not found.' };
  }

  getPublicTournaments() {
    return this.tournaments.filter((t) => t.publication_status === 'published');
  }

  getAdminTournaments(filters = {}) {
    return this.tournaments.filter((t) => {
      if (filters.publication_status && filters.publication_status !== 'all' && t.publication_status !== filters.publication_status) return false;
      if (filters.status && filters.status !== 'all' && t.status !== filters.status) return false;
      if (filters.category && filters.category !== 'all' && getDisciplineCategory(t.sport_type) !== filters.category) return false;
      return true;
    });
  }
}

// -----------------------------------------------------------------------------
// TEST RUNNER
// -----------------------------------------------------------------------------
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

// 1. Authoritative Scope & Taxonomy Tests
console.log('--- 1. Authoritative Scope & Taxonomy ---');

runTest('1.1 Should include exactly 5 approved traditional sports', () => {
  assert.equal(APPROVED_TRADITIONAL_SPORTS.length, 5);
  assert.deepEqual(APPROVED_TRADITIONAL_SPORTS, [
    'Basketball',
    'Volleyball',
    'Badminton',
    'Football',
    'Pickleball',
  ]);
});

runTest('1.2 Should include exactly 4 approved esports disciplines', () => {
  assert.equal(APPROVED_ESPORTS.length, 4);
  assert.deepEqual(APPROVED_ESPORTS, [
    'Mobile Legends: Bang Bang',
    'Call of Duty: Mobile',
    'PUBG',
    'Blood Strike',
  ]);
});

runTest('1.3 Should classify disciplines accurately into sports vs esports', () => {
  assert.equal(getDisciplineCategory('Basketball'), 'sports');
  assert.equal(getDisciplineCategory('Pickleball'), 'sports');
  assert.equal(getDisciplineCategory('Mobile Legends: Bang Bang'), 'esports');
  assert.equal(getDisciplineCategory('Blood Strike'), 'esports');
  assert.equal(getDisciplineCategory('Call of Duty: Mobile'), 'esports');
});

runTest('1.4 Should support exactly the 4 required tournament formats', () => {
  assert.equal(APPROVED_TOURNAMENT_FORMATS.length, 4);
  assert.deepEqual(APPROVED_TOURNAMENT_FORMATS, [
    'round_robin',
    'league',
    'single_elimination',
    'double_elimination',
  ]);
});

// 2. Tournament Validation Rules
console.log('\n--- 2. Tournament Validation Rules ---');

runTest('2.1 Rejects empty or too-short title', () => {
  const res1 = validateTournamentData({ title: '' });
  assert.equal(res1.isValid, false);
  assert.ok(res1.errors.title);

  const res2 = validateTournamentData({ title: 'AB' });
  assert.equal(res2.isValid, false);
  assert.ok(res2.errors.title.includes('at least 3 characters'));
});

runTest('2.2 Rejects unapproved sports or esports', () => {
  const res = validateTournamentData({
    title: 'Illegal Sport Cup',
    sport_type: 'Tennis', // not approved
    format: 'single_elimination',
    start_date: '2026-12-01',
  });
  assert.equal(res.isValid, false);
  assert.ok(res.errors.sport_type.includes('Invalid discipline'));
});

runTest('2.3 Accepts all 9 approved sports & esports', () => {
  const allDisciplines = [...APPROVED_TRADITIONAL_SPORTS, ...APPROVED_ESPORTS];
  for (const disc of allDisciplines) {
    const res = validateTournamentData({
      title: `${disc} Championship`,
      sport_type: disc,
      format: 'single_elimination',
      start_date: '2026-12-01',
    });
    assert.equal(res.isValid, true, `Failed for ${disc}: ${JSON.stringify(res.errors)}`);
  }
});

runTest('2.4 Rejects invalid tournament formats', () => {
  const res = validateTournamentData({
    title: 'Format Test',
    sport_type: 'Basketball',
    format: 'swiss_system', // unapproved
    start_date: '2026-12-01',
  });
  assert.equal(res.isValid, false);
  assert.ok(res.errors.format.includes('Invalid tournament format'));
});

runTest('2.5 Rejects inverted date ranges (end_date < start_date)', () => {
  const res = validateTournamentData({
    title: 'Date Inversion Test',
    sport_type: 'Basketball',
    format: 'round_robin',
    start_date: '2026-12-10',
    end_date: '2026-12-05',
  });
  assert.equal(res.isValid, false);
  assert.ok(res.errors.end_date.includes('on or after the start date'));
});

runTest('2.6 Rejects negative qualification_slots', () => {
  const res = validateTournamentData({
    title: 'Top-N Test',
    sport_type: 'Volleyball',
    format: 'league',
    start_date: '2026-12-01',
    qualification_slots: -2,
  });
  assert.equal(res.isValid, false);
  assert.ok(res.errors.qualification_slots.includes('non-negative integer'));
});

runTest('2.7 Accepts valid non-negative qualification_slots', () => {
  const res = validateTournamentData({
    title: 'Top-4 League',
    sport_type: 'Volleyball',
    format: 'league',
    start_date: '2026-12-01',
    qualification_slots: 4,
  });
  assert.equal(res.isValid, true);
});

// 3. Tournament CRUD & Publication Lifecycle
console.log('\n--- 3. Tournament CRUD & Publication Lifecycle ---');

const store = new MockTournamentsStore();

let tourn1Id = null;
let tourn2Id = null;

runTest('3.1 Create tournament in Draft state', () => {
  const res = store.createTournament({
    title: 'Mayor Summer Inter-Barangay Basketball Cup',
    sport_type: 'Basketball',
    format: 'double_elimination',
    start_date: '2026-12-10',
    end_date: '2026-12-20',
    venue_id: 'venue-gymnasium',
    publication_status: 'draft',
    status: 'upcoming',
  });

  assert.equal(res.error, null);
  assert.ok(res.data);
  assert.equal(res.data.publication_status, 'draft');
  assert.equal(res.data.status, 'upcoming');
  tourn1Id = res.data.id;
});

runTest('3.2 Draft tournament is hidden from public view', () => {
  const publicList = store.getPublicTournaments();
  const found = publicList.find((t) => t.id === tourn1Id);
  assert.equal(found, undefined, 'Draft tournament must NOT be in public view');
});

runTest('3.3 Draft tournament is visible in admin listing', () => {
  const adminList = store.getAdminTournaments({ publication_status: 'all' });
  const found = adminList.find((t) => t.id === tourn1Id);
  assert.ok(found, 'Draft tournament MUST be visible to admins');
  assert.equal(found.publication_status, 'draft');
});

runTest('3.4 Publish tournament and verify it appears in public views', () => {
  const updateRes = store.updateTournament(tourn1Id, {
    publication_status: 'published',
  });
  assert.equal(updateRes.error, null);
  assert.equal(updateRes.data.publication_status, 'published');

  const publicList = store.getPublicTournaments();
  const found = publicList.find((t) => t.id === tourn1Id);
  assert.ok(found, 'Published tournament MUST be visible in public views');
  assert.equal(found.title, 'Mayor Summer Inter-Barangay Basketball Cup');
});

runTest('3.5 Unpublish tournament (move back to draft) and verify immediate removal from public views', () => {
  const updateRes = store.updateTournament(tourn1Id, {
    publication_status: 'draft',
  });
  assert.equal(updateRes.error, null);
  assert.equal(updateRes.data.publication_status, 'draft');

  const publicList = store.getPublicTournaments();
  const found = publicList.find((t) => t.id === tourn1Id);
  assert.equal(found, undefined, 'Unpublished tournament must disappear from public views');
});

runTest('3.6 Create second tournament (Esports MLBB League with Top-4 advancement)', () => {
  const res = store.createTournament({
    title: 'Magsaysay Esports Invitational: MLBB Season 1',
    sport_type: 'Mobile Legends: Bang Bang',
    format: 'league',
    qualification_slots: 4,
    start_date: '2026-12-15',
    publication_status: 'published',
    status: 'ongoing',
  });

  assert.equal(res.error, null);
  assert.ok(res.data);
  assert.equal(res.data.qualification_slots, 4);
  assert.equal(res.data.format, 'league');
  tourn2Id = res.data.id;
});

// 4. Permanent Record Safeguard
console.log('\n--- 4. Permanent Record Safeguard ---');

runTest('4.1 Non-completed tournament can be deleted', () => {
  const tempRes = store.createTournament({
    title: 'Disposable Tournament',
    sport_type: 'Pickleball',
    format: 'single_elimination',
    start_date: '2026-12-25',
    status: 'upcoming',
  });
  assert.ok(tempRes.data);

  const delRes = store.deleteTournament(tempRes.data.id);
  assert.equal(delRes.success, true);
  assert.equal(delRes.error, null);
  assert.equal(store.tournaments.find((t) => t.id === tempRes.data.id), undefined);
});

runTest('4.2 Completed tournament CANNOT be deleted (Permanent municipal record)', () => {
  const completedRes = store.createTournament({
    title: 'City Championship 2025 (Finished)',
    sport_type: 'Basketball',
    format: 'double_elimination',
    start_date: '2025-11-01',
    end_date: '2025-11-15',
    status: 'completed',
  });
  assert.ok(completedRes.data);
  assert.equal(completedRes.data.status, 'completed');

  // Attempt delete
  const delRes = store.deleteTournament(completedRes.data.id);
  assert.equal(delRes.success, false, 'Completed tournament deletion must fail');
  assert.ok(delRes.error.includes('Completed tournaments are permanent municipal records'));

  // Ensure record still exists in store
  const stillExists = store.tournaments.find((t) => t.id === completedRes.data.id);
  assert.ok(stillExists, 'Completed tournament must remain in store');
});

// 5. Participating Team CRUD & Scope
console.log('\n--- 5. Participating Team CRUD & Scope ---');

let teamAlphaId = null;

runTest('5.1 Register team for Tournament 1', () => {
  const res = store.createTeam({
    tournament_id: tourn1Id,
    name: 'Barangay Poblacion Warriors',
    organization: 'Barangay Poblacion',
  });

  assert.equal(res.error, null);
  assert.ok(res.data);
  assert.equal(res.data.name, 'Barangay Poblacion Warriors');
  assert.equal(res.data.tournament_id, tourn1Id);
  teamAlphaId = res.data.id;
});

runTest('5.2 Register team for Tournament 2 with same name as Tournament 1 (Cross-tournament scope allowed)', () => {
  // Scoped per tournament: same name in a DIFFERENT tournament is NOT a duplicate
  const res = store.createTeam({
    tournament_id: tourn2Id,
    name: 'Barangay Poblacion Warriors', // Same name, different tournament
    organization: 'Barangay Poblacion Esports Club',
  });

  assert.equal(res.error, null);
  assert.ok(res.data);
  assert.equal(res.isDuplicateWarning, undefined);
  assert.notEqual(res.data.id, teamAlphaId);
});

runTest('5.3 Update team details', () => {
  const res = store.updateTeam(teamAlphaId, {
    name: 'Barangay Poblacion Warriors V2',
    organization: 'Barangay Poblacion Sports Council',
  });

  assert.equal(res.error, null);
  assert.ok(res.data);
  assert.equal(res.data.name, 'Barangay Poblacion Warriors V2');
});

runTest('5.4 Cascade team deletion when non-completed tournament is deleted', () => {
  const cascadeTourn = store.createTournament({
    title: 'Cascade Test Tournament',
    sport_type: 'Badminton',
    format: 'single_elimination',
    start_date: '2026-12-18',
    status: 'upcoming',
  });
  const tId = cascadeTourn.data.id;

  const team1 = store.createTeam({ tournament_id: tId, name: 'Team One' });
  const team2 = store.createTeam({ tournament_id: tId, name: 'Team Two' });
  assert.ok(team1.data);
  assert.ok(team2.data);
  assert.equal(store.teams.filter((tm) => tm.tournament_id === tId).length, 2);

  const del = store.deleteTournament(tId);
  assert.equal(del.success, true);
  assert.equal(store.teams.filter((tm) => tm.tournament_id === tId).length, 0, 'Teams must be cascade deleted');
});

// 6. Strict Duplicate Team Detection Rules
console.log('\n--- 6. Strict Duplicate Team Detection Rules ---');

runTest('6.1 Flag duplicate when exact team name exists in same tournament', () => {
  // tourn1 has 'Barangay Poblacion Warriors V2'
  const dupCheck = store.checkDuplicateTeamName(tourn1Id, 'Barangay Poblacion Warriors V2');
  assert.equal(dupCheck.isDuplicate, true);
  assert.ok(dupCheck.matchedTeam);
});

runTest('6.2 Flag duplicate with case-insensitive matching', () => {
  const dupCheck = store.checkDuplicateTeamName(tourn1Id, 'barangay poblacion warriors v2');
  assert.equal(dupCheck.isDuplicate, true);
  assert.equal(dupCheck.matchedTeam.name, 'Barangay Poblacion Warriors V2');
});

runTest('6.3 Flag duplicate with leading/trailing whitespace variations', () => {
  const dupCheck = store.checkDuplicateTeamName(tourn1Id, '   BARANGAY POBLACION WARRIORS V2   ');
  assert.equal(dupCheck.isDuplicate, true);
  assert.equal(dupCheck.matchedTeam.name, 'Barangay Poblacion Warriors V2');
});

runTest('6.4 Create team returns warning and refuses automatic creation without override', () => {
  const res = store.createTeam({
    tournament_id: tourn1Id,
    name: '  barangay poblacion warriors v2  ',
  });

  assert.equal(res.data, null);
  assert.equal(res.isDuplicateWarning, true);
  assert.ok(res.error.includes('already exists in this tournament'));
});

runTest('6.5 Admin can override warning with allowDuplicate: true (NEVER auto-merged)', () => {
  const beforeCount = store.teams.filter((tm) => tm.tournament_id === tourn1Id).length;

  const res = store.createTeam(
    {
      tournament_id: tourn1Id,
      name: '  barangay poblacion warriors v2  ',
      organization: 'Different Division',
    },
    { allowDuplicate: true }
  );

  assert.equal(res.error, null);
  assert.ok(res.data);
  assert.equal(res.data.name, 'barangay poblacion warriors v2');

  const afterCount = store.teams.filter((tm) => tm.tournament_id === tourn1Id).length;
  assert.equal(afterCount, beforeCount + 1, 'Team must be created as distinct record, NEVER merged');
});

runTest('6.6 Duplicate check on edit excludes the team itself', () => {
  const betaRes = store.createTeam({
    tournament_id: tourn1Id,
    name: 'Barangay San Jose Titans',
  });
  assert.ok(betaRes.data);
  const betaId = betaRes.data.id;

  // Editing betaId with its own current name should NOT flag a duplicate
  const dupCheck = store.checkDuplicateTeamName(tourn1Id, 'Barangay San Jose Titans', betaId);
  assert.equal(dupCheck.isDuplicate, false);
});

// 7. Schema & Migration Integrity Checks
console.log('\n--- 7. Schema & Migration Integrity Checks ---');

runTest('7.1 Initial migration includes tournament format check constraint', () => {
  const schemaSql = readFileSync(path.join(rootDir, 'supabase', 'migrations', '20261127000001_stage01_initial_schema.sql'), 'utf-8');
  assert.ok(schemaSql.includes("format IN ('round_robin', 'league', 'single_elimination', 'double_elimination')"));
});

runTest('7.2 Initial migration includes completed tournament deletion prevention trigger', () => {
  const schemaSql = readFileSync(path.join(rootDir, 'supabase', 'migrations', '20261127000001_stage01_initial_schema.sql'), 'utf-8');
  assert.ok(schemaSql.includes('prevent_completed_tournament_deletion'));
  assert.ok(schemaSql.includes("Security error: Completed tournaments are permanent records and cannot be deleted."));
});

runTest('7.3 Initial migration includes qualification_slots >= 0 constraint', () => {
  const schemaSql = readFileSync(path.join(rootDir, 'supabase', 'migrations', '20261127000001_stage01_initial_schema.sql'), 'utf-8');
  assert.ok(schemaSql.includes('CHECK (qualification_slots >= 0)'));
});

runTest('7.4 Initial migration includes teams table foreign key cascade to tournaments', () => {
  const schemaSql = readFileSync(path.join(rootDir, 'supabase', 'migrations', '20261127000001_stage01_initial_schema.sql'), 'utf-8');
  assert.ok(schemaSql.includes('REFERENCES public.tournaments(id) ON DELETE CASCADE'));
});

// Summary
console.log('\n================================================================');
console.log(`TEST RESULTS: ${totalPassed} PASSED | ${totalFailed} FAILED`);
console.log('================================================================\n');

if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
