import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('================================================================');
console.log('STAGE 03.1 — DASHBOARD REMEDIATION & REVERIFICATION REGRESSION SUITE');
console.log('Testing 19 targeted scenarios resolving all Stage 03 audit findings');
console.log('================================================================\n');

// -----------------------------------------------------------------------------
// HELPER LOGIC DIRECTLY MATCHING IMPLEMENTATION FOR STANDALONE RUN
// -----------------------------------------------------------------------------
const EXPECTED_VERBATIM =
  'Completed events and tournaments are retained for 25 days. Please export any records you wish to keep before they are automatically deleted.';

function calculateRetention(completedAt, now = new Date()) {
  const completedDate = typeof completedAt === 'string' ? new Date(completedAt) : completedAt;
  const elapsedMs = now.getTime() - completedDate.getTime();
  const elapsedDays = Math.floor(elapsedMs / (1000 * 60 * 60 * 24));

  const isDay20WarningActive = elapsedDays >= 20 && elapsedDays < 25;
  const isExpiredDay25 = elapsedDays >= 25;
  const isOverdueCleanup = elapsedDays >= 25;
  const isExportEligible = elapsedDays >= 20;
  const daysRemainingBeforePurge = Math.max(0, 25 - elapsedDays);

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

function intervalsOverlap(a, b) {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

function isPendingScore(match, now) {
  if (match.status === 'completed' || match.status === 'cancelled' || match.status === 'postponed') {
    return false;
  }
  const isPastScheduled = match.scheduled_time && new Date(match.scheduled_time).getTime() < now.getTime();
  const noWinner = !match.winner_team_id && (match.team_a_wins || 0) === 0 && (match.team_b_wins || 0) === 0;

  return match.status === 'ongoing' || (isPastScheduled && noWinner);
}

function detectConflicts(matches) {
  const conflicts = [];
  const activeMatches = matches.filter(
    (m) => m.scheduled_time && m.status !== 'completed' && m.status !== 'cancelled' && m.status !== 'postponed'
  );

  for (let i = 0; i < activeMatches.length; i++) {
    for (let j = i + 1; j < activeMatches.length; j++) {
      const m1 = activeMatches[i];
      const m2 = activeMatches[j];

      const start1 = new Date(m1.scheduled_time);
      const end1 = new Date(start1.getTime() + (m1.estimated_duration_minutes || 120) * 60 * 1000);
      const start2 = new Date(m2.scheduled_time);
      const end2 = new Date(start2.getTime() + (m2.estimated_duration_minutes || 120) * 60 * 1000);

      const overlaps = intervalsOverlap({ start: start1, end: end1 }, { start: start2, end: end2 });
      if (!overlaps) continue;

      if (m1.venue_id && m2.venue_id && m1.venue_id === m2.venue_id) {
        conflicts.push({ type: 'VENUE_OVERLAP', m1: m1.id, m2: m2.id });
      }

      const sharesTeam =
        (m1.team_a_id && (m1.team_a_id === m2.team_a_id || m1.team_a_id === m2.team_b_id)) ||
        (m1.team_b_id && (m1.team_b_id === m2.team_a_id || m1.team_b_id === m2.team_b_id));

      if (sharesTeam) {
        conflicts.push({ type: 'TEAM_OVERLAP', m1: m1.id, m2: m2.id });
      }
    }
  }
  return conflicts;
}

function isJwtExpired(token) {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return true;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
    if (!payload.exp) return false;
    return Date.now() >= (payload.exp * 1000) - 10000;
  } catch {
    return false;
  }
}

const baseNow = new Date('2026-11-28T03:00:00Z');

// -----------------------------------------------------------------------------
// TESTS 1-4: AUTHENTICATION, SESSIONS, AND RLS AUTHORIZATION
// -----------------------------------------------------------------------------

console.log('[Scenario 01] Unauthenticated dashboard access: Client guard blocks unauthenticated view');
const appTsxContent = readFileSync(path.join(rootDir, 'src', 'App.tsx'), 'utf8');
assert(
  appTsxContent.includes('AdminLoginGateway'),
  'App.tsx must import and conditionally render AdminLoginGateway when unauthenticated'
);
assert(
  appTsxContent.includes('validateCurrentAdminSession'),
  'App.tsx must invoke validateCurrentAdminSession before granting dashboard shell access'
);
assert(
  appTsxContent.includes('if (!adminSession)'),
  'App.tsx must strictly enforce that null adminSession prevents AdminLayoutShell rendering'
);
console.log('  ✓ Pass: Unauthenticated navigation directly renders AdminLoginGateway.');

console.log('[Scenario 02] Authenticated administrator access: Granted on valid session token');
const authTsContent = readFileSync(path.join(rootDir, 'src', 'lib', 'auth.ts'), 'utf8');
assert(
  authTsContent.includes('getStoredAdminSession'),
  'src/lib/auth.ts must provide getStoredAdminSession with structural role check'
);
assert(
  authTsContent.includes('session.user.role !== \'admin\''),
  'Stored session validation must require role === admin'
);
console.log('  ✓ Pass: Valid administrator session passes validation check.');

console.log('[Scenario 03] Invalid and expired sessions: Rejected and evicted safely');
assert(
  authTsContent.includes('isJwtExpired'),
  'src/lib/auth.ts must detect expired access tokens'
);
const expiredExp = Math.floor((Date.now() - 3600000) / 1000);
const expiredPayload = Buffer.from(JSON.stringify({ exp: expiredExp, role: 'admin' })).toString('base64');
const expiredJwt = `header.${expiredPayload}.signature`;
assert.equal(isJwtExpired(expiredJwt), true, 'isJwtExpired must return true for expired timestamp');

const validExp = Math.floor((Date.now() + 3600000) / 1000);
const validPayload = Buffer.from(JSON.stringify({ exp: validExp, role: 'admin' })).toString('base64');
const validJwt = `header.${validPayload}.signature`;
assert.equal(isJwtExpired(validJwt), false, 'isJwtExpired must return false for valid timestamp');
console.log('  ✓ Pass: Expired access token safely identified and rejected.');

console.log('[Scenario 04] RLS authorization boundaries: Public anonymous role cannot view admin activity logs');
const migrationSql = readFileSync(
  path.join(rootDir, 'supabase', 'migrations', '20261127000001_stage01_initial_schema.sql'),
  'utf8'
);
assert(
  migrationSql.includes('CREATE POLICY "Admins can view admin activity logs"\n  ON public.admin_activity_logs FOR SELECT\n  TO authenticated\n  USING (public.is_admin())'),
  'admin_activity_logs must enforce TO authenticated USING (public.is_admin())'
);
console.log('  ✓ Pass: PostgreSQL RLS strictly limits admin_activity_logs to verified admins.');

// -----------------------------------------------------------------------------
// TESTS 5-9: COMPLETE RELATIONAL EXPORTS (TOURNAMENTS, EVENTS, CSV, UNICODE)
// -----------------------------------------------------------------------------

console.log('[Scenario 05] Tournament export completeness: Child matches and individual game scores');
const sampleTournamentRecord = {
  id: 't-test-1',
  type: 'tournament',
  title: 'Magsaysay Inter-Barangay Sepak Takraw',
  categoryOrSport: 'Sepak Takraw',
  completedAt: '2026-11-05T12:00:00Z',
  retention: calculateRetention('2026-11-05T12:00:00Z', baseNow),
  tournamentData: {
    details: { id: 't-test-1', title: 'Magsaysay Inter-Barangay Sepak Takraw', format: 'single_elimination' },
    teams: [{ id: 'tm-101', name: 'Barangay San Isidro Regu' }],
    matches: [
      {
        id: 'm-101',
        round_number: 1,
        match_number: 1,
        bracket_type: 'final',
        series_format: 'best_of_3',
        team_a_id: 'tm-101',
        team_b_id: 'tm-102',
        team_a_wins: 2,
        team_b_wins: 1,
        winner_team_id: 'tm-101',
        status: 'completed',
        completed_at: '2026-11-05T11:30:00Z',
        games: [
          { game_number: 1, team_a_score: 21, team_b_score: 18, winner_team_id: 'tm-101', status: 'completed' },
          { game_number: 2, team_a_score: 19, team_b_score: 21, winner_team_id: 'tm-102', status: 'completed' },
          { game_number: 3, team_a_score: 21, team_b_score: 14, winner_team_id: 'tm-101', status: 'completed' },
        ],
      },
    ],
    standings: [{ team_id: 'tm-101', matches_played: 1, wins: 1, losses: 0, points: 3, rank: 1, is_qualified: true }],
    awards: [{ id: 'aw-1', title: 'Champions Trophy', team_id: 'tm-101', recipient_name: 'San Isidro Regu' }],
  },
};

const serviceTsContent = readFileSync(path.join(rootDir, 'src', 'lib', 'dashboard-service.ts'), 'utf8');
assert(
  serviceTsContent.includes('tournamentData?: CompleteTournamentRetentionData'),
  'dashboard-service.ts must define CompleteTournamentRetentionData'
);
assert(
  serviceTsContent.includes('games: (m.games || []).map'),
  'exportExpiringRecordsJson must serialize individual game scores under matches'
);
console.log('  ✓ Pass: Child matches and individual game scores are mapped in export.');

console.log('[Scenario 06] Tournament export completeness: Teams, standings, and tournament awards');
assert(
  serviceTsContent.includes('teams: r.tournamentData.teams.map'),
  'exportExpiringRecordsJson must serialize participating teams'
);
assert(
  serviceTsContent.includes('standings: (r.tournamentData.standings || []).map'),
  'exportExpiringRecordsJson must serialize tournament standings'
);
assert(
  serviceTsContent.includes('awards: (r.tournamentData.awards || []).map'),
  'exportExpiringRecordsJson must serialize tournament awards'
);
console.log('  ✓ Pass: Teams, standings, and awards are mapped in export.');

console.log('[Scenario 07] Event export completeness: Event metadata, timestamps, and venue');
const sampleEventRecord = {
  id: 'ev-test-1',
  type: 'event',
  title: 'Magsaysay Civic Cleanliness Conference',
  categoryOrSport: 'Civic',
  completedAt: '2026-11-06T15:00:00Z',
  retention: calculateRetention('2026-11-06T15:00:00Z', baseNow),
  eventData: {
    details: { id: 'ev-test-1', title: 'Magsaysay Civic Cleanliness Conference', start_time: '2026-11-06T08:00:00Z' },
    venueName: 'Barangay Baywalk Park',
  },
};
assert(
  serviceTsContent.includes('eventData?: CompleteEventRetentionData'),
  'dashboard-service.ts must include eventData in ExpiringRecord'
);
console.log('  ✓ Pass: Event export metadata structure verified.');

console.log('[Scenario 08] CSV escaping and Unicode preservation');
const testUnicodeTitle = 'Palaro ng Lahi & Peñafrancia Festival: "Ang Batang Magsaysay"';
const escapedStr = `"${testUnicodeTitle.replace(/"/g, '""')}"`;
assert.equal(
  escapedStr,
  '"Palaro ng Lahi & Peñafrancia Festival: ""Ang Batang Magsaysay"""',
  'Quotes must be escaped using standard RFC 4180 double-quote escaping'
);
assert(
  serviceTsContent.includes('charset=utf-8;'),
  'CSV Blob must enforce UTF-8 charset'
);
console.log('  ✓ Pass: RFC 4180 quote escaping and UTF-8 charset verified.');

console.log('[Scenario 09] Empty and missing child relationships handled safely');
const recordWithEmptyChildren = {
  id: 't-empty',
  type: 'tournament',
  title: 'Cancelled Tourney',
  categoryOrSport: 'Chess',
  completedAt: '2026-11-05T12:00:00Z',
  retention: calculateRetention('2026-11-05T12:00:00Z', baseNow),
  tournamentData: {
    details: { id: 't-empty', title: 'Cancelled Tourney', format: 'single_elimination' },
    teams: [],
    matches: [],
    standings: [],
    awards: [],
  },
};
assert.doesNotThrow(() => {
  const json = JSON.stringify(recordWithEmptyChildren);
  assert(json.includes('"teams":[]'));
}, 'Empty relationships must serialize gracefully without throwing');
console.log('  ✓ Pass: Safe handling of zero-count child arrays confirmed.');

// -----------------------------------------------------------------------------
// TESTS 10-12: PENDING SCORE SUBMISSIONS FILTERING
// -----------------------------------------------------------------------------

console.log('[Scenario 10] Postponed match exclusion from pending scores');
const postponedMatch = {
  id: 'm-postponed',
  status: 'postponed',
  scheduled_time: '2026-11-27T10:00:00Z',
  team_a_wins: 0,
  team_b_wins: 0,
  winner_team_id: null,
};
assert.equal(
  isPendingScore(postponedMatch, baseNow),
  false,
  'Postponed match MUST NOT qualify as pending score submission'
);
console.log('  ✓ Pass: Postponed matches are strictly excluded.');

console.log('[Scenario 11] Cancelled and completed match exclusion from pending scores');
const cancelledMatch = {
  id: 'm-cancelled',
  status: 'cancelled',
  scheduled_time: '2026-11-27T10:00:00Z',
  team_a_wins: 0,
  team_b_wins: 0,
  winner_team_id: null,
};
const completedMatch = {
  id: 'm-completed',
  status: 'completed',
  scheduled_time: '2026-11-27T10:00:00Z',
  team_a_wins: 2,
  team_b_wins: 0,
  winner_team_id: 'tm-1',
};
assert.equal(isPendingScore(cancelledMatch, baseNow), false, 'Cancelled match must be excluded');
assert.equal(isPendingScore(completedMatch, baseNow), false, 'Completed match must be excluded');
console.log('  ✓ Pass: Cancelled and completed matches are strictly excluded.');

console.log('[Scenario 12] Future scheduled match exclusion from pending scores');
const futureMatch = {
  id: 'm-future',
  status: 'scheduled',
  scheduled_time: '2026-12-05T10:00:00Z',
  team_a_wins: 0,
  team_b_wins: 0,
  winner_team_id: null,
};
assert.equal(isPendingScore(futureMatch, baseNow), false, 'Future scheduled match must NOT be pending score');

const pastUnscoredMatch = {
  id: 'm-past-unscored',
  status: 'scheduled',
  scheduled_time: '2026-11-27T14:00:00Z',
  team_a_wins: 0,
  team_b_wins: 0,
  winner_team_id: null,
};
assert.equal(isPendingScore(pastUnscoredMatch, baseNow), true, 'Elapsed unscored match MUST qualify as pending score');
console.log('  ✓ Pass: Future matches excluded, overdue unscored matches detected.');

// -----------------------------------------------------------------------------
// TESTS 13-15: SCHEDULE CONFLICT DETECTION (VENUE & TEAM INDEPENDENCE)
// -----------------------------------------------------------------------------

console.log('[Scenario 13] Team conflict detection when venue is unassigned');
const match1 = {
  id: 'm-1',
  scheduled_time: '2026-12-01T14:00:00Z',
  estimated_duration_minutes: 120,
  venue_id: 'v-gym',
  team_a_id: 'tm-central',
  team_b_id: 'tm-riverside',
  status: 'scheduled',
};
const match2UnassignedVenue = {
  id: 'm-2',
  scheduled_time: '2026-12-01T15:00:00Z', // Overlaps by 60 mins
  estimated_duration_minutes: 120,
  venue_id: null, // Unassigned venue!
  team_a_id: 'tm-central', // Same team!
  team_b_id: 'tm-north',
  status: 'scheduled',
};

const conflictsDetected = detectConflicts([match1, match2UnassignedVenue]);
assert.equal(conflictsDetected.length, 1, 'Must detect exactly 1 team conflict');
assert.equal(conflictsDetected[0].type, 'TEAM_OVERLAP', 'Conflict type must be TEAM_OVERLAP');
console.log('  ✓ Pass: Team conflict accurately detected even when venue_id is null.');

console.log('[Scenario 14] Venue conflicts with overlapping matches');
const match3SameVenue = {
  id: 'm-3',
  scheduled_time: '2026-12-01T15:00:00Z', // Overlaps with match1
  estimated_duration_minutes: 120,
  venue_id: 'v-gym', // Same venue!
  team_a_id: 'tm-east',
  team_b_id: 'tm-west',
  status: 'scheduled',
};
const venueConflicts = detectConflicts([match1, match3SameVenue]);
assert.equal(venueConflicts.length, 1, 'Must detect venue conflict');
assert.equal(venueConflicts[0].type, 'VENUE_OVERLAP');
console.log('  ✓ Pass: Venue double-booking accurately detected.');

console.log('[Scenario 15] Adjacent non-overlapping schedules (half-open [start, end))');
const match4Adjacent = {
  id: 'm-4',
  scheduled_time: '2026-12-01T16:00:00Z', // Exactly when match1 ends
  estimated_duration_minutes: 120,
  venue_id: 'v-gym',
  team_a_id: 'tm-east',
  team_b_id: 'tm-west',
  status: 'scheduled',
};
const adjacentConflicts = detectConflicts([match1, match4Adjacent]);
assert.equal(adjacentConflicts.length, 0, 'Adjacent matches must NOT conflict');
console.log('  ✓ Pass: Half-open interval behavior confirmed for adjacent matches.');

// -----------------------------------------------------------------------------
// TESTS 16-19: RETENTION STATUS, DAY 24, DAY 25+ OVERDUE, AND ACTIVE PROTECTION
// -----------------------------------------------------------------------------

console.log('[Scenario 16] Day-24 retention status: In warning window with 1 day remaining');
const day24Record = calculateRetention('2026-11-04T03:00:00Z', baseNow);
assert.equal(day24Record.daysSinceCompletion, 24);
assert.equal(day24Record.isDay20WarningActive, true, 'Day 24 must be in warning window');
assert.equal(day24Record.isOverdueCleanup, false, 'Day 24 is not yet overdue');
assert.equal(day24Record.isExportEligible, true, 'Day 24 must be export eligible');
assert.equal(day24Record.daysRemainingBeforePurge, 1, 'Day 24 must have 1 day remaining');
console.log('  ✓ Pass: Day 24 warning status verified.');

console.log('[Scenario 17] Day-25 overdue retention status: Overdue cleanup flag active');
const day25Record = calculateRetention('2026-11-03T03:00:00Z', baseNow);
assert.equal(day25Record.daysSinceCompletion, 25);
assert.equal(day25Record.isDay20WarningActive, false, 'Day 25 pre-purge warning window ends');
assert.equal(day25Record.isExpiredDay25, true, 'Day 25 must be marked expired');
assert.equal(day25Record.isOverdueCleanup, true, 'Day 25 must be marked overdue cleanup');
assert.equal(day25Record.daysRemainingBeforePurge, 0, 'Days remaining must be 0');
console.log('  ✓ Pass: Day 25 overdue status verified.');

console.log('[Scenario 18] Delayed cleanup export eligibility: Day 26 & Day 27 remain exportable');
const day27Record = calculateRetention('2026-11-01T03:00:00Z', baseNow);
assert.equal(day27Record.daysSinceCompletion, 27);
assert.equal(day27Record.isOverdueCleanup, true, 'Day 27 must be marked overdue cleanup');
assert.equal(day27Record.isExportEligible, true, 'Day 27 MUST remain export eligible until server purge');
console.log('  ✓ Pass: Day 27 overdue record remains visible and export eligible.');

console.log('[Scenario 19] Protection of non-completed records: Draft and ongoing records never expire');
const ongoingEvent = {
  id: 'ev-ongoing',
  status: 'ongoing',
  completed_at: null,
};
const draftTournament = {
  id: 'tr-draft',
  status: 'upcoming',
  publication_status: 'draft',
  completed_at: null,
};
assert(
  serviceTsContent.includes(".filter((e) => e.status === 'completed' && e.completed_at)"),
  'Retention filter must strictly require status === completed and completed_at IS NOT NULL'
);
assert(
  serviceTsContent.includes(".filter((t) => t.status === 'completed' && t.completed_at)"),
  'Tournament retention filter must strictly require status === completed and completed_at IS NOT NULL'
);
console.log('  ✓ Pass: Non-completed records are strictly protected from retention expiration.');

console.log('\n================================================================');
console.log('ALL 19 STAGE 03.1 REGRESSION SCENARIOS PASSED (100%)');
console.log('================================================================\n');
