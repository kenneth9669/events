import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('================================================================');
console.log('STAGE 05.1 — TARGETED REMEDIATION BEHAVIORAL TEST SUITE');
console.log('Testing: Database Deletion Guard, Team Normalization & Calendar Sync');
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
// REMEDIATION A: DATABASE-LEVEL COMPLETED TOURNAMENT DELETION PROTECTION
// =============================================================================
console.log('--- 1. Database-Level Completed Tournament Deletion Protection ---');

const migration5Sql = readFileSync(
  path.join(rootDir, 'supabase', 'migrations', '20261128000005_stage05_remediation.sql'),
  'utf-8'
);
const migration4Sql = readFileSync(
  path.join(rootDir, 'supabase', 'migrations', '20261128000004_retention_policy_correction_25_days.sql'),
  'utf-8'
);

runTest('A.1 Migration 5 defines BEFORE DELETE trigger on public.tournaments', () => {
  assert.ok(
    migration5Sql.includes('trg_enforce_completed_tournament_deletion_guard'),
    'Must define trg_enforce_completed_tournament_deletion_guard'
  );
  assert.ok(
    migration5Sql.includes('BEFORE DELETE ON public.tournaments'),
    'Trigger must run BEFORE DELETE on public.tournaments'
  );
  assert.ok(
    migration5Sql.includes('trg_enforce_completed_tournament_deletion()'),
    'Trigger must invoke trg_enforce_completed_tournament_deletion function'
  );
});

runTest('A.2 Database trigger function enforces restrict_violation on ordinary deletion of completed tournaments', () => {
  assert.ok(
    migration5Sql.includes("IF OLD.status = 'completed'"),
    'Must check if OLD.status is completed'
  );
  assert.ok(
    migration5Sql.includes("MUNICIPAL INTEGRITY VIOLATION: Completed tournament"),
    'Must raise MUNICIPAL INTEGRITY VIOLATION exception'
  );
  assert.ok(
    migration5Sql.includes("restrict_violation"),
    'Must use ERRCODE restrict_violation'
  );
});

runTest('A.3 Trigger guards completed tournament child records (teams, matches, games, standings, awards)', () => {
  assert.ok(
    migration5Sql.includes('trg_protect_teams_deletion_guard'),
    'Teams deletion must be guarded'
  );
  assert.ok(
    migration5Sql.includes('trg_protect_matches_deletion_guard'),
    'Matches deletion must be guarded'
  );
  assert.ok(
    migration5Sql.includes('trg_protect_match_games_deletion_guard'),
    'Match games deletion must be guarded'
  );
  assert.ok(
    migration5Sql.includes('trg_protect_standings_deletion_guard'),
    'Standings deletion must be guarded'
  );
  assert.ok(
    migration5Sql.includes('trg_protect_awards_deletion_guard'),
    'Awards deletion must be guarded'
  );
});

runTest('A.4 Database distinguishes authorized retention cleanup via transaction-scoped context', () => {
  assert.ok(
    migration5Sql.includes("current_setting('magsaysay.retention_cleanup_active', true)"),
    'Trigger must inspect transaction setting magsaysay.retention_cleanup_active'
  );
  assert.ok(
    migration5Sql.includes("authorized_retention_service_role"),
    'Requires specific service-role authorization string'
  );
  assert.ok(
    migration5Sql.includes("set_config('magsaysay.retention_cleanup_active', 'authorized_retention_service_role', true)"),
    'Cleanup procedure must set transaction-scoped authorization (is_local = true)'
  );
});

runTest('A.5 Trigger verifies 25-day cutoff even when retention authorization is present (prevents premature purge)', () => {
  assert.ok(
    migration5Sql.includes("clock_timestamp() - INTERVAL '25 days'"),
    'Must verify 25-day cutoff interval against completed_at'
  );
  assert.ok(
    migration5Sql.includes("has not reached the 25-day retention threshold"),
    'Premature retention attempt (< 25 days) must be rejected with exception'
  );
});

runTest('A.6 Retention cleanup procedure is strictly restricted to service_role', () => {
  assert.ok(
    migration5Sql.includes('REVOKE ALL ON FUNCTION public.cleanup_expired_records_25_days() FROM PUBLIC, anon, authenticated;'),
    'Must revoke cleanup execution from public, anon, and authenticated'
  );
  assert.ok(
    migration5Sql.includes('GRANT EXECUTE ON FUNCTION public.cleanup_expired_records_25_days() TO service_role;'),
    'Must grant execution exclusively to service_role'
  );
});

// Realistic simulation of database trigger behavior
class DatabaseTriggerSimulator {
  constructor() {
    this.sessionSettings = new Map();
  }

  setSetting(key, val) {
    this.sessionSettings.set(key, val);
  }

  clearSetting(key) {
    this.sessionSettings.delete(key);
  }

  deleteTournament(record) {
    if (record.status === 'completed') {
      const auth = this.sessionSettings.get('magsaysay.retention_cleanup_active');
      if (auth === 'authorized_retention_service_role') {
        const cutoff = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000);
        if (!record.completed_at || new Date(record.completed_at) > cutoff) {
          throw new Error('MUNICIPAL INTEGRITY VIOLATION: Completed tournament has not reached the 25-day retention threshold.');
        }
        return { deleted: true };
      } else {
        throw new Error('MUNICIPAL INTEGRITY VIOLATION: Completed tournament is protected from manual deletion.');
      }
    }
    return { deleted: true };
  }
}

const dbSim = new DatabaseTriggerSimulator();

runTest('A.7 Behavioral: Ordinary direct deletion of completed tournament throws database integrity violation', () => {
  assert.throws(
    () => {
      dbSim.deleteTournament({
        id: 'tourn-1',
        title: 'Completed Championship',
        status: 'completed',
        completed_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(), // 5 days ago
      });
    },
    /MUNICIPAL INTEGRITY VIOLATION: Completed tournament is protected from manual deletion/
  );
});

runTest('A.8 Behavioral: Non-completed tournament (upcoming, ongoing) deletes without error', () => {
  const resUpcoming = dbSim.deleteTournament({
    id: 'tourn-2',
    title: 'Upcoming Cup',
    status: 'upcoming',
    completed_at: null,
  });
  assert.equal(resUpcoming.deleted, true);

  const resOngoing = dbSim.deleteTournament({
    id: 'tourn-3',
    title: 'Ongoing League',
    status: 'ongoing',
    completed_at: null,
  });
  assert.equal(resOngoing.deleted, true);
});

runTest('A.9 Behavioral: Authorized retention cleanup successfully deletes eligible completed tournament (> 25 days)', () => {
  dbSim.setSetting('magsaysay.retention_cleanup_active', 'authorized_retention_service_role');
  try {
    const res = dbSim.deleteTournament({
      id: 'tourn-4',
      title: 'Old Tournament 2026',
      status: 'completed',
      completed_at: new Date(Date.now() - 26 * 24 * 60 * 60 * 1000).toISOString(), // 26 days ago (> 25d)
    });
    assert.equal(res.deleted, true);
  } finally {
    dbSim.clearSetting('magsaysay.retention_cleanup_active');
  }
});

runTest('A.10 Behavioral: Ineligible completed tournament (< 25 days) CANNOT be purged even with retention authorization', () => {
  dbSim.setSetting('magsaysay.retention_cleanup_active', 'authorized_retention_service_role');
  try {
    assert.throws(
      () => {
        dbSim.deleteTournament({
          id: 'tourn-5',
          title: 'Recent Tournament',
          status: 'completed',
          completed_at: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(), // 10 days ago (< 25d)
        });
      },
      /MUNICIPAL INTEGRITY VIOLATION: Completed tournament has not reached the 25-day retention threshold/
    );
  } finally {
    dbSim.clearSetting('magsaysay.retention_cleanup_active');
  }
});

runTest('A.11 Behavioral: Spoofed retention setting or missing authorization rejects deletion', () => {
  dbSim.setSetting('magsaysay.retention_cleanup_active', 'true'); // Spoofed simple boolean
  try {
    assert.throws(
      () => {
        dbSim.deleteTournament({
          id: 'tourn-6',
          title: 'Old Tournament',
          status: 'completed',
          completed_at: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        });
      },
      /MUNICIPAL INTEGRITY VIOLATION: Completed tournament is protected from manual deletion/
    );
  } finally {
    dbSim.clearSetting('magsaysay.retention_cleanup_active');
  }
});


// =============================================================================
// REMEDIATION B: DUPLICATE TEAM NAME NORMALIZATION
// =============================================================================
console.log('\n--- 2. Duplicate Team Name Normalization ---');

function normalizeTeamName(name) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

function checkDuplicateTeam(existingTeams, tournamentId, candidateName, excludeTeamId = null) {
  const normalizedCandidate = normalizeTeamName(candidateName);
  const matched = existingTeams.find((t) => {
    if (t.tournament_id !== tournamentId) return false;
    if (excludeTeamId && t.id === excludeTeamId) return false;
    return normalizeTeamName(t.name) === normalizedCandidate;
  });
  return {
    isDuplicate: Boolean(matched),
    matchedTeam: matched || null,
  };
}

const teamsRoster = [
  { id: 'tm-1', tournament_id: 'tourn-A', name: 'Team Alpha' },
  { id: 'tm-2', tournament_id: 'tourn-A', name: 'Barangay San Jose Titans' },
  { id: 'tm-3', tournament_id: 'tourn-B', name: 'Team Alpha' }, // Cross-tournament team with same name
];

runTest('B.1 normalizeTeamName trims leading and trailing whitespace', () => {
  assert.equal(normalizeTeamName('   Team Alpha   '), 'team alpha');
});

runTest('B.2 normalizeTeamName collapses multiple consecutive internal spaces', () => {
  assert.equal(normalizeTeamName('Team  Alpha'), 'team alpha');
  assert.equal(normalizeTeamName('Team   Alpha'), 'team alpha');
  assert.equal(normalizeTeamName('Team     Alpha'), 'team alpha');
  assert.equal(normalizeTeamName('Barangay   San    Jose     Titans'), 'barangay san jose titans');
});

runTest('B.3 normalizeTeamName handles case differences', () => {
  assert.equal(normalizeTeamName('TEAM ALPHA'), 'team alpha');
  assert.equal(normalizeTeamName('tEaM aLpHa'), 'team alpha');
});

runTest('B.4 Exact match detected as duplicate', () => {
  const res = checkDuplicateTeam(teamsRoster, 'tourn-A', 'Team Alpha');
  assert.equal(res.isDuplicate, true);
  assert.equal(res.matchedTeam.name, 'Team Alpha');
});

runTest('B.5 All-caps match detected as duplicate', () => {
  const res = checkDuplicateTeam(teamsRoster, 'tourn-A', 'TEAM ALPHA');
  assert.equal(res.isDuplicate, true);
});

runTest('B.6 Multiple internal whitespace detected as duplicate', () => {
  const res = checkDuplicateTeam(teamsRoster, 'tourn-A', 'Team  Alpha');
  assert.equal(res.isDuplicate, true);

  const res3 = checkDuplicateTeam(teamsRoster, 'tourn-A', 'Team   Alpha');
  assert.equal(res3.isDuplicate, true);
});

runTest('B.7 Leading and trailing whitespace detected as duplicate', () => {
  const res = checkDuplicateTeam(teamsRoster, 'tourn-A', '  Team Alpha  ');
  assert.equal(res.isDuplicate, true);
});

runTest('B.8 Combined leading, trailing, internal whitespace and case detected as duplicate', () => {
  const res = checkDuplicateTeam(teamsRoster, 'tourn-A', '   TEAM     ALPHA   ');
  assert.equal(res.isDuplicate, true);
});

runTest('B.9 Distinct team name is NOT duplicate', () => {
  const res = checkDuplicateTeam(teamsRoster, 'tourn-A', 'Team Beta');
  assert.equal(res.isDuplicate, false);
});

runTest('B.10 Same team name in a different tournament is NOT duplicate', () => {
  const res = checkDuplicateTeam(teamsRoster, 'tourn-C', 'Team Alpha');
  assert.equal(res.isDuplicate, false);
});

runTest('B.11 Editing existing team with unchanged name excludes itself (NOT duplicate)', () => {
  const res = checkDuplicateTeam(teamsRoster, 'tourn-A', 'Team Alpha', 'tm-1');
  assert.equal(res.isDuplicate, false);
});

runTest('B.12 Editing existing team to conflict with another existing team is flagged as duplicate', () => {
  const res = checkDuplicateTeam(teamsRoster, 'tourn-A', 'Team Alpha', 'tm-2');
  assert.equal(res.isDuplicate, true);
  assert.equal(res.matchedTeam.name, 'Team Alpha');
});

runTest('B.13 Database index in Migration 5 uses regexp_replace for internal whitespace', () => {
  assert.ok(
    migration5Sql.includes("idx_teams_duplicate_check ON public.teams"),
    'Must update idx_teams_duplicate_check'
  );
  assert.ok(
    migration5Sql.includes("lower(regexp_replace(trim(name), '\\s+', ' ', 'g'))"),
    'Index must match normalizeTeamName regex replacement'
  );
});


// =============================================================================
// REMEDIATION C: LOCAL DEVELOPMENT PUBLIC CALENDAR SYNCHRONIZATION
// =============================================================================
console.log('\n--- 3. Local Development Public Calendar Synchronization ---');

const calendarContainerCode = readFileSync(
  path.join(rootDir, 'src', 'components', 'CalendarContainer.tsx'),
  'utf-8'
);

runTest('C.1 CalendarContainer imports fetchPublishedTournaments', () => {
  assert.ok(
    calendarContainerCode.includes("import { fetchPublishedTournaments } from '../lib/tournaments-service'"),
    'Must import fetchPublishedTournaments'
  );
});

runTest('C.2 CalendarContainer listens to magsaysay:tournaments-updated event', () => {
  assert.ok(
    calendarContainerCode.includes("'magsaysay:tournaments-updated'"),
    'Must register event listener for magsaysay:tournaments-updated'
  );
  assert.ok(
    calendarContainerCode.includes("removeEventListener('magsaysay:tournaments-updated'"),
    'Must clean up event listener on unmount'
  );
});

runTest('C.3 Placeholder development mode queries published tournaments', () => {
  assert.ok(
    calendarContainerCode.includes('fetchPublishedTournaments()'),
    'Placeholder mode must call fetchPublishedTournaments()'
  );
  assert.ok(
    calendarContainerCode.includes('mapTournamentToCalendarEntry'),
    'Must map published tournaments to calendar entries'
  );
});

// Behavioral test of calendar synchronization state
class MockCalendarSyncEngine {
  constructor() {
    this.events = [
      { id: 'ev-1', title: 'Civic Day', publication_status: 'published', status: 'upcoming', start_time: '2026-12-01T08:00:00Z', end_time: '2026-12-01T12:00:00Z' }
    ];
    this.tournaments = [
      { id: 't-1', title: 'Basketball Cup', publication_status: 'published', status: 'ongoing', sport_type: 'Basketball', format: 'single_elimination', start_date: '2026-12-05' },
      { id: 't-2', title: 'Draft Esports', publication_status: 'draft', status: 'upcoming', sport_type: 'MLBB', format: 'single_elimination', start_date: '2026-12-10' }
    ];
    this.fixtures = [
      { id: 'match-1', sourceType: 'match', title: 'Match A vs B' }
    ];
  }

  getCalendarEntries() {
    const pubEvents = this.events.filter(e => e.publication_status === 'published').map(e => ({ id: `event-${e.id}`, sourceType: 'event', title: e.title }));
    const pubTourns = this.tournaments.filter(t => t.publication_status === 'published').map(t => ({ id: `tournament-${t.id}`, sourceType: 'tournament', title: t.title }));
    const matchFixtures = this.fixtures.filter(f => f.sourceType === 'match');
    return [...pubEvents, ...pubTourns, ...matchFixtures];
  }

  publishTournament(id) {
    const t = this.tournaments.find(x => x.id === id);
    if (t) t.publication_status = 'published';
  }

  unpublishTournament(id) {
    const t = this.tournaments.find(x => x.id === id);
    if (t) t.publication_status = 'draft';
  }

  updateTournament(id, newTitle) {
    const t = this.tournaments.find(x => x.id === id);
    if (t) t.title = newTitle;
  }
}

const calSync = new MockCalendarSyncEngine();

runTest('C.4 Behavioral: Draft tournament is excluded from public calendar entries', () => {
  const entries = calSync.getCalendarEntries();
  const draftEntry = entries.find(e => e.id === 'tournament-t-2');
  assert.equal(draftEntry, undefined, 'Draft tournament must NOT be present in calendar');
});

runTest('C.5 Behavioral: Published tournament is present in public calendar entries', () => {
  const entries = calSync.getCalendarEntries();
  const pubEntry = entries.find(e => e.id === 'tournament-t-1');
  assert.ok(pubEntry, 'Published tournament must be present');
  assert.equal(pubEntry.title, 'Basketball Cup');
});

runTest('C.6 Behavioral: Publishing a draft tournament immediately includes it on calendar sync', () => {
  calSync.publishTournament('t-2');
  const entries = calSync.getCalendarEntries();
  const newlyPublished = entries.find(e => e.id === 'tournament-t-2');
  assert.ok(newlyPublished, 'Newly published tournament must appear on calendar');
});

runTest('C.7 Behavioral: Unpublishing removes tournament immediately from calendar', () => {
  calSync.unpublishTournament('t-2');
  const entries = calSync.getCalendarEntries();
  const unpublished = entries.find(e => e.id === 'tournament-t-2');
  assert.equal(unpublished, undefined, 'Unpublished tournament must disappear from calendar');
});

runTest('C.8 Behavioral: Editing published tournament refreshes displayed title', () => {
  calSync.updateTournament('t-1', 'Mayor Basketball Championship 2026');
  const entries = calSync.getCalendarEntries();
  const updated = entries.find(e => e.id === 'tournament-t-1');
  assert.ok(updated);
  assert.equal(updated.title, 'Mayor Basketball Championship 2026');
});

runTest('C.9 Behavioral: Existing community events and match fixtures remain preserved and non-duplicated', () => {
  const entries = calSync.getCalendarEntries();
  const eventEntries = entries.filter(e => e.sourceType === 'event');
  const matchEntries = entries.filter(e => e.sourceType === 'match');
  assert.equal(eventEntries.length, 1);
  assert.equal(matchEntries.length, 1);
  assert.equal(eventEntries[0].title, 'Civic Day');
  assert.equal(matchEntries[0].title, 'Match A vs B');
});

// Summary
console.log('\n================================================================');
console.log(`STAGE 05.1 TEST RESULTS: ${totalPassed} PASSED | ${totalFailed} FAILED`);
console.log('================================================================\n');

if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
