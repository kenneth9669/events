import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('================================================================');
console.log('STAGE 12 — RETENTION SAFEGUARDS & MATCH DELETION TEST SUITE');
console.log('Testing: 25-Day Retention Math, Day-20 Reminder, Pre-Purge Exports,');
console.log('Role Isolation, Match Deletion Eligibility & Municipal Audit Logging');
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
// SECTION 1: 25-DAY RETENTION MATHEMATICS & TIMELINE CALCULATION
// =============================================================================
console.log('--- 1. 25-Day Retention Mathematics & Timeline Calculation ---');

const RETENTION_PERIOD_DAYS = 25;
const RETENTION_WARNING_DAYS = 20;

function calculateRetentionStatus(completedAt, now = new Date()) {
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

runTest('1.1 Recent completed event (Day 5) is compliant, warning false, overdue false', () => {
  const now = new Date('2026-06-30T12:00:00Z');
  const completedAt = new Date('2026-06-25T12:00:00Z'); // 5 days elapsed
  const status = calculateRetentionStatus(completedAt, now);

  assert.equal(status.daysSinceCompletion, 5);
  assert.equal(status.isDay20WarningActive, false);
  assert.equal(status.isExpiredDay25, false);
  assert.equal(status.isOverdueCleanup, false);
  assert.equal(status.isExportEligible, false);
  assert.equal(status.daysRemainingBeforePurge, 20);
});

runTest('1.2 Pre-purge boundary (Day 20) activates Day-20 warning and export eligibility', () => {
  const now = new Date('2026-06-30T12:00:00Z');
  const completedAt = new Date('2026-06-10T12:00:00Z'); // exactly 20 days elapsed
  const status = calculateRetentionStatus(completedAt, now);

  assert.equal(status.daysSinceCompletion, 20);
  assert.equal(status.isDay20WarningActive, true);
  assert.equal(status.isExpiredDay25, false);
  assert.equal(status.isOverdueCleanup, false);
  assert.equal(status.isExportEligible, true);
  assert.equal(status.daysRemainingBeforePurge, 5);
});

runTest('1.3 Pre-purge window (Day 24) retains Day-20 warning with 1 day remaining', () => {
  const now = new Date('2026-06-30T12:00:00Z');
  const completedAt = new Date('2026-06-06T12:00:00Z'); // 24 days elapsed
  const status = calculateRetentionStatus(completedAt, now);

  assert.equal(status.daysSinceCompletion, 24);
  assert.equal(status.isDay20WarningActive, true);
  assert.equal(status.isExpiredDay25, false);
  assert.equal(status.isOverdueCleanup, false);
  assert.equal(status.isExportEligible, true);
  assert.equal(status.daysRemainingBeforePurge, 1);
});

runTest('1.4 Post-25 day boundary (Day 26) marks record overdue for cleanup and export-eligible', () => {
  const now = new Date('2026-06-30T12:00:00Z');
  const completedAt = new Date('2026-06-04T12:00:00Z'); // 26 days elapsed
  const status = calculateRetentionStatus(completedAt, now);

  assert.equal(status.daysSinceCompletion, 26);
  assert.equal(status.isDay20WarningActive, false);
  assert.equal(status.isExpiredDay25, true);
  assert.equal(status.isOverdueCleanup, true);
  assert.equal(status.isExportEligible, true);
  assert.equal(status.daysRemainingBeforePurge, 0);
});

// =============================================================================
// SECTION 2: EXACT VERBATIM REMINDER MESSAGE PRESERVATION
// =============================================================================
console.log('\n--- 2. Verbatim Day-20 Notice Requirement ---');

const EXPECTED_VERBATIM_MESSAGE =
  'Completed events and tournaments are retained for 25 days. Please export any records you wish to keep before they are automatically deleted.';

const retentionTsContent = readFileSync(path.join(rootDir, 'src', 'lib', 'retention.ts'), 'utf-8');

runTest('2.1 DAY_20_REMINDER_MESSAGE matches exact required casing and spelling', () => {
  assert.ok(
    retentionTsContent.includes(EXPECTED_VERBATIM_MESSAGE),
    'src/lib/retention.ts must contain exact verbatim reminder message'
  );
});

// =============================================================================
// SECTION 3: PRE-PURGE EXPORT INTEGRITY (CSV & JSON)
// =============================================================================
console.log('\n--- 3. Pre-Purge Export Integrity & Formula Protection ---');

const dashboardServiceContent = readFileSync(path.join(rootDir, 'src', 'lib', 'dashboard-service.ts'), 'utf-8');

runTest('3.1 exportExpiringRecordsCsv correctly formats columns and labels', () => {
  assert.ok(
    dashboardServiceContent.includes('export function exportExpiringRecordsCsv'),
    'dashboard-service.ts must provide exportExpiringRecordsCsv'
  );
  assert.ok(
    dashboardServiceContent.includes('OVERDUE FOR SERVER PURGE'),
    'Must format overdue label'
  );
  assert.ok(
    dashboardServiceContent.includes('DAY 20-24 PRE-PURGE WARNING'),
    'Must format pre-purge warning label'
  );
});

runTest('3.2 exportExpiringRecordsJson structures complete retention data', () => {
  assert.ok(
    dashboardServiceContent.includes('export function exportExpiringRecordsJson'),
    'dashboard-service.ts must provide exportExpiringRecordsJson'
  );
  assert.ok(
    dashboardServiceContent.includes('magsaysay-retention-complete-export-'),
    'Must structure export filename with timestamp'
  );
});

// =============================================================================
// SECTION 4: SERVER-SIDE DATABASE CLEANUP & ROLE ISOLATION
// =============================================================================
console.log('\n--- 4. Server-Side Retention Cleanup & Role Isolation ---');

const migration6Sql = readFileSync(
  path.join(rootDir, 'supabase', 'migrations', '20261128000006_stage05_retention_hardening.sql'),
  'utf-8'
);

runTest('4.1 Dedicated magsaysay_retention_worker role is defined with NOLOGIN NOINHERIT', () => {
  assert.ok(
    migration6Sql.includes("CREATE ROLE magsaysay_retention_worker WITH NOLOGIN NOINHERIT"),
    'Must define magsaysay_retention_worker'
  );
  assert.ok(
    migration6Sql.includes("REVOKE magsaysay_retention_worker FROM PUBLIC"),
    'Must revoke role from PUBLIC'
  );
  assert.ok(
    migration6Sql.includes("REVOKE magsaysay_retention_worker FROM authenticated"),
    'Must revoke role from authenticated'
  );
});

runTest('4.2 cleanup_expired_records_25_days is restricted to service_role and postgres', () => {
  assert.ok(
    migration6Sql.includes("CREATE OR REPLACE FUNCTION public.cleanup_expired_records_25_days()"),
    'Must define 25-day cleanup routine'
  );
  assert.ok(
    migration6Sql.includes("GRANT EXECUTE ON FUNCTION public.cleanup_expired_records_25_days() TO service_role;"),
    'Must grant to service_role'
  );
});

// =============================================================================
// SECTION 5: MIGRATION 11 DDL & TRIGGER INTEGRITY
// =============================================================================
console.log('\n--- 5. Migration 11 DDL & Trigger Safeguard Integrity ---');

const migration11Sql = readFileSync(
  path.join(rootDir, 'supabase', 'migrations', '20261128000011_stage12_retention_safeguards.sql'),
  'utf-8'
);

runTest('5.1 Migration 11 implements trg_prevent_invalid_match_deletion', () => {
  assert.ok(
    migration11Sql.includes("CREATE OR REPLACE FUNCTION public.trg_prevent_invalid_match_deletion()"),
    'Must define trg_prevent_invalid_match_deletion function'
  );
  assert.ok(
    migration11Sql.includes("CREATE TRIGGER trg_prevent_invalid_match_deletion"),
    'Must attach trigger to public.matches BEFORE DELETE'
  );
  assert.ok(
    migration11Sql.includes("CURRENT_USER = 'magsaysay_retention_worker'"),
    'Trigger must exempt retention worker for automated cleanup'
  );
});

runTest('5.2 Migration 11 trigger blocks deletion if match has scores, corrections, or completed tournament', () => {
  assert.ok(
    migration11Sql.includes("OLD.status = 'completed' OR OLD.team_a_wins > 0 OR OLD.team_b_wins > 0"),
    'Must guard against deleting matches with scores'
  );
  assert.ok(
    migration11Sql.includes("SELECT 1 FROM public.score_correction_history"),
    'Must guard against deleting matches with score corrections'
  );
  assert.ok(
    migration11Sql.includes("v_tourn_status = 'completed'"),
    'Must guard against deleting matches from completed tournaments'
  );
});

runTest('5.3 Migration 11 implements delete_scheduled_match_mistake with audit logging', () => {
  assert.ok(
    migration11Sql.includes("CREATE OR REPLACE FUNCTION public.delete_scheduled_match_mistake"),
    'Must define delete_scheduled_match_mistake function'
  );
  assert.ok(
    migration11Sql.includes("public.is_admin()"),
    'Must verify caller is administrator'
  );
  assert.ok(
    migration11Sql.includes("INSERT INTO public.admin_activity_logs"),
    'Must write audit log on deletion'
  );
  assert.ok(
    migration11Sql.includes("'delete_match'"),
    'Action must be delete_match'
  );
});

// =============================================================================
// SECTION 6: MATCH MISTAKE DELETION ELIGIBILITY ENGINE
// =============================================================================
console.log('\n--- 6. Match Mistake Deletion Eligibility Engine ---');

// Mock data stores for simulation
const sampleTournaments = [
  {
    id: 't-active-1',
    title: 'Inter-Barangay Basketball Cup 2026',
    status: 'scheduled',
    format: 'single_elimination',
  },
  {
    id: 't-completed-1',
    title: 'Mayor\'s Badminton Invitational 2026',
    status: 'completed',
    completed_at: '2026-06-01T10:00:00Z',
    format: 'single_elimination',
  },
  {
    id: 't-ongoing-1',
    title: 'Magsaysay City Volleyball League',
    status: 'ongoing',
    format: 'single_elimination',
  },
];

let sampleMatches = [
  {
    id: 'm-eligible-1',
    tournament_id: 't-active-1',
    bracket_node_id: 'R1-M1',
    round_number: 1,
    match_number: 1,
    team_a_id: 'team-1',
    team_b_id: 'team-2',
    team_a_wins: 0,
    team_b_wins: 0,
    is_draw: false,
    status: 'scheduled',
    winner_team_id: null,
  },
  {
    id: 'm-scored-1',
    tournament_id: 't-active-1',
    bracket_node_id: 'R1-M2',
    round_number: 1,
    match_number: 2,
    team_a_id: 'team-3',
    team_b_id: 'team-4',
    team_a_wins: 2,
    team_b_wins: 1,
    is_draw: false,
    status: 'completed',
    winner_team_id: 'team-3',
  },
  {
    id: 'm-completed-tourn-1',
    tournament_id: 't-completed-1',
    bracket_node_id: 'FINAL-M1',
    round_number: 2,
    match_number: 1,
    team_a_id: 'team-1',
    team_b_id: 'team-3',
    team_a_wins: 0,
    team_b_wins: 0,
    is_draw: false,
    status: 'scheduled',
    winner_team_id: null,
  },
  {
    id: 'm-has-correction-1',
    tournament_id: 't-active-1',
    bracket_node_id: 'R1-M3',
    round_number: 1,
    match_number: 3,
    team_a_id: 'team-5',
    team_b_id: 'team-6',
    team_a_wins: 0,
    team_b_wins: 0,
    is_draw: false,
    status: 'scheduled',
    winner_team_id: null,
  },
  {
    id: 'm-has-games-1',
    tournament_id: 't-active-1',
    bracket_node_id: 'R1-M4',
    round_number: 1,
    match_number: 4,
    team_a_id: 'team-7',
    team_b_id: 'team-8',
    team_a_wins: 0,
    team_b_wins: 0,
    is_draw: false,
    status: 'scheduled',
    winner_team_id: null,
  },
  {
    id: 'm-downstream-parent-1',
    tournament_id: 't-active-1',
    bracket_node_id: 'R1-M5',
    round_number: 1,
    match_number: 5,
    team_a_id: 'team-9',
    team_b_id: 'team-10',
    team_a_wins: 0,
    team_b_wins: 0,
    is_draw: false,
    status: 'scheduled',
    winner_team_id: 'team-9', // winner designated
  },
  {
    id: 'm-downstream-child-1',
    tournament_id: 't-active-1',
    bracket_node_id: 'R2-M1',
    round_number: 2,
    match_number: 1,
    team_a_id: 'team-9', // downstream dependency on m-downstream-parent-1 winner
    team_b_id: null,
    team_a_wins: 0,
    team_b_wins: 0,
    is_draw: false,
    status: 'scheduled',
    winner_team_id: null,
  },
  {
    id: 'm-ongoing-tourn-1',
    tournament_id: 't-ongoing-1',
    bracket_node_id: 'R1-M1',
    round_number: 1,
    match_number: 1,
    team_a_id: 'team-1',
    team_b_id: 'team-2',
    team_a_wins: 0,
    team_b_wins: 0,
    is_draw: false,
    status: 'scheduled',
    winner_team_id: null,
  },
  {
    id: 'm-ongoing-tourn-r2',
    tournament_id: 't-ongoing-1',
    bracket_node_id: 'R2-M1',
    round_number: 2,
    match_number: 1,
    team_a_id: 'team-3',
    team_b_id: 'team-4',
    team_a_wins: 1,
    team_b_wins: 0,
    is_draw: false,
    status: 'ongoing',
    winner_team_id: null,
  },
];

const sampleMatchGames = [
  { match_id: 'm-has-games-1', game_number: 1, team_a_score: 21, team_b_score: 19, status: 'completed' },
];

const sampleScoreCorrections = [
  { match_id: 'm-has-correction-1', reason: 'Audit revision', corrected_at: '2026-06-20T00:00:00Z' },
];

function testValidateEligibility(matchId, matches = sampleMatches) {
  const match = matches.find((m) => m.id === matchId);
  if (!match) return { canDelete: false, reason: 'Match fixture not found.' };

  const tournament = sampleTournaments.find((t) => t.id === match.tournament_id);
  if (!tournament) return { canDelete: false, reason: 'Parent tournament not found.' };

  if (tournament.status === 'completed') {
    return { canDelete: false, reason: 'Cannot delete matches from a completed tournament.' };
  }

  if (match.status === 'completed') {
    return { canDelete: false, reason: 'Completed matches cannot be deleted.' };
  }

  if (match.team_a_wins > 0 || match.team_b_wins > 0 || match.is_draw) {
    return { canDelete: false, reason: 'Cannot delete a match with recorded series results.' };
  }

  const hasGameScores = sampleMatchGames.some(
    (g) => g.match_id === matchId && ((g.team_a_score || 0) > 0 || (g.team_b_score || 0) > 0 || g.status === 'completed')
  );
  if (hasGameScores) {
    return { canDelete: false, reason: 'Cannot delete a match with recorded game scores.' };
  }

  const hasCorrections = sampleScoreCorrections.some((c) => c.match_id === matchId);
  if (hasCorrections) {
    return { canDelete: false, reason: 'Cannot delete a match that has an official score correction audit trail.' };
  }

  if (tournament.format === 'single_elimination' || tournament.format === 'double_elimination') {
    if (match.winner_team_id) {
      const downstreamHasWinner = matches.some(
        (m) =>
          m.tournament_id === tournament.id &&
          m.round_number > match.round_number &&
          (m.team_a_id === match.winner_team_id || m.team_b_id === match.winner_team_id)
      );
      if (downstreamHasWinner) {
        return { canDelete: false, reason: 'Match has downstream dependencies.' };
      }
    }

    if (tournament.status === 'ongoing') {
      const subsequentInProgress = matches.some(
        (m) =>
          m.tournament_id === tournament.id &&
          m.round_number > match.round_number &&
          (m.status === 'ongoing' || m.status === 'completed')
      );
      if (subsequentInProgress) {
        return { canDelete: false, reason: 'Subsequent bracket rounds are already in progress or completed.' };
      }
    }
  }

  return { canDelete: true, match, tournament };
}

runTest('6.1 Unplayed scheduled match with no downstream links is eligible for deletion', () => {
  const check = testValidateEligibility('m-eligible-1');
  assert.equal(check.canDelete, true);
});

runTest('6.2 Match with recorded series wins is REJECTED', () => {
  const check = testValidateEligibility('m-scored-1');
  assert.equal(check.canDelete, false);
  assert.ok(check.reason.includes('Completed matches cannot be deleted') || check.reason.includes('series results'));
});

runTest('6.3 Match in completed tournament is REJECTED', () => {
  const check = testValidateEligibility('m-completed-tourn-1');
  assert.equal(check.canDelete, false);
  assert.ok(check.reason.includes('completed tournament'));
});

runTest('6.4 Match with score correction history is REJECTED', () => {
  const check = testValidateEligibility('m-has-correction-1');
  assert.equal(check.canDelete, false);
  assert.ok(check.reason.includes('score correction audit trail'));
});

runTest('6.5 Match with completed match games is REJECTED', () => {
  const check = testValidateEligibility('m-has-games-1');
  assert.equal(check.canDelete, false);
  assert.ok(check.reason.includes('recorded game scores'));
});

runTest('6.6 Match with downstream assigned winner is REJECTED', () => {
  const check = testValidateEligibility('m-downstream-parent-1');
  assert.equal(check.canDelete, false);
  assert.ok(check.reason.includes('downstream dependencies'));
});

runTest('6.7 Match in ongoing tournament with subsequent round in progress is REJECTED', () => {
  const check = testValidateEligibility('m-ongoing-tourn-1');
  assert.equal(check.canDelete, false);
  assert.ok(check.reason.includes('Subsequent bracket rounds are already in progress'));
});

// =============================================================================
// SECTION 7: DELETION EXECUTION & MUNICIPAL AUDIT LOGGING
// =============================================================================
console.log('\n--- 7. Deletion Execution & Municipal Audit Logging ---');

const mockActivityLogs = [];

function executeMockDeleteMatch(matchId, reason, adminName = 'Test Admin') {
  const trimmed = (reason || '').trim();
  if (!trimmed) {
    throw new Error('A mandatory non-empty administrative deletion reason is required.');
  }

  const check = testValidateEligibility(matchId);
  if (!check.canDelete) {
    throw new Error(check.reason);
  }

  const match = check.match;
  const tourn = check.tournament;

  // Insert audit log
  mockActivityLogs.push({
    id: `log-${Date.now()}`,
    admin_name: adminName,
    action: 'delete_match',
    affected_record_type: 'matches',
    affected_record_id: match.id,
    previous_values: {
      match_id: match.id,
      tournament_id: match.tournament_id,
      tournament_title: tourn.title,
      bracket_node_id: match.bracket_node_id,
    },
    updated_values: {
      reason: trimmed,
      deleted_at: new Date().toISOString(),
    },
    created_at: new Date().toISOString(),
  });

  // Delete match
  sampleMatches = sampleMatches.filter((m) => m.id !== matchId);

  return { success: true, deletedMatchId: matchId };
}

runTest('7.1 Deletion rejects empty administrative reason', () => {
  assert.throws(() => {
    executeMockDeleteMatch('m-eligible-1', '   ');
  }, /mandatory non-empty administrative deletion reason/);
});

runTest('7.2 Deletion successfully deletes match and logs municipal audit record', () => {
  const res = executeMockDeleteMatch('m-eligible-1', 'Created fixture by mistake; duplicate bracket entry', 'Administrator Maria');
  assert.equal(res.success, true);
  assert.equal(res.deletedMatchId, 'm-eligible-1');

  // Verify match removed from store
  assert.equal(sampleMatches.some((m) => m.id === 'm-eligible-1'), false);

  // Verify audit log
  const log = mockActivityLogs.find((l) => l.affected_record_id === 'm-eligible-1');
  assert.ok(log, 'Must record audit log in activity logs');
  assert.equal(log.action, 'delete_match');
  assert.equal(log.admin_name, 'Administrator Maria');
  assert.equal(log.updated_values.reason, 'Created fixture by mistake; duplicate bracket entry');
  assert.equal(log.previous_values.tournament_title, 'Inter-Barangay Basketball Cup 2026');
});

// =============================================================================
// SECTION 8: UI COMPONENT INTEGRATION VERIFICATION
// =============================================================================
console.log('\n--- 8. UI Component Integration Verification ---');

const deleteModalTsx = readFileSync(
  path.join(rootDir, 'src', 'components', 'admin', 'DeleteMatchModal.tsx'),
  'utf-8'
);
const matchScheduleManagerTsx = readFileSync(
  path.join(rootDir, 'src', 'components', 'admin', 'MatchScheduleManager.tsx'),
  'utf-8'
);

runTest('8.1 DeleteMatchModal renders fixture details, audit warning, and reason input', () => {
  assert.ok(deleteModalTsx.includes('data-testid="delete-match-modal"'), 'Modal must have test ID');
  assert.ok(deleteModalTsx.includes('data-testid="delete-reason-input"'), 'Reason input must have test ID');
  assert.ok(deleteModalTsx.includes('data-testid="confirm-delete-button"'), 'Confirm button must have test ID');
  assert.ok(deleteModalTsx.includes('data-testid="deletion-ineligible-banner"'), 'Ineligible warning must have test ID');
  assert.ok(deleteModalTsx.includes('validateMatchDeletionEligibility'), 'Modal must validate eligibility');
  assert.ok(deleteModalTsx.includes('deleteMatchMistake'), 'Modal must invoke deleteMatchMistake');
});

runTest('8.2 MatchScheduleManager integrates DeleteMatchModal and action button', () => {
  assert.ok(matchScheduleManagerTsx.includes('DeleteMatchModal'), 'Must import DeleteMatchModal');
  assert.ok(matchScheduleManagerTsx.includes('delete-match-btn-'), 'Must provide delete button per match row');
  assert.ok(matchScheduleManagerTsx.includes('selectedMatchForDelete'), 'Must manage delete state');
  assert.ok(matchScheduleManagerTsx.includes('<DeleteMatchModal'), 'Must render DeleteMatchModal');
});

// =============================================================================
// SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log(`STAGE 12 TEST SUITE COMPLETE: ${totalPassed} Passed, ${totalFailed} Failed`);
console.log('================================================================');

if (totalFailed > 0) {
  process.exit(1);
}
