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
console.log('STAGE 07 — MATCH SCHEDULING & CONFLICT DETECTION TEST SUITE');
console.log('Testing: Scheduling, Rescheduling, Postponing, Half-Open Overlap,');
console.log('Venue Collisions, Bracket Preservation, and Printable Match Sheets');
console.log('================================================================');

// =============================================================================
// SECTION 1: MIGRATION 9 DDL & STORED PROCEDURE VERIFICATION
// =============================================================================
console.log('\n--- 1. Migration 9 DDL & Stored Procedure Verification ---');

runTest('1.1 Migration 9 relaxes match_schedule_history.changed_by to allow NULL', () => {
  const migPath = path.join(rootDir, 'supabase', 'migrations', '20261128000009_stage07_scheduling.sql');
  const sql = readFileSync(migPath, 'utf-8');

  assert.ok(
    sql.includes('ALTER TABLE public.match_schedule_history') && sql.includes('ALTER COLUMN changed_by DROP NOT NULL'),
    'Must drop NOT NULL constraint on changed_by in match_schedule_history'
  );
});

runTest('1.2 Migration 9 inserts canonical municipal venues if not present', () => {
  const migPath = path.join(rootDir, 'supabase', 'migrations', '20261128000009_stage07_scheduling.sql');
  const sql = readFileSync(migPath, 'utf-8');

  assert.ok(sql.includes('INSERT INTO public.venues'), 'Must insert into public.venues');
  assert.ok(sql.includes('Magsaysay City Gymnasium'), 'Must include City Gymnasium');
  assert.ok(sql.includes('Youth Cyber Hub'), 'Must include Youth Cyber Hub');
  assert.ok(sql.includes('ON CONFLICT (id) DO NOTHING'), 'Must be idempotent');
});

runTest('1.3 Migration 9 implements upgraded schedule_match_transactional with interval overlap', () => {
  const migPath = path.join(rootDir, 'supabase', 'migrations', '20261128000009_stage07_scheduling.sql');
  const sql = readFileSync(migPath, 'utf-8');

  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.schedule_match_transactional'), 'Must define schedule_match_transactional');
  assert.ok(sql.includes('tstzrange('), 'Must use PostgreSQL tstzrange for interval overlap');
  assert.ok(sql.includes("'[)'"), 'Must use half-open interval [start, end)');
  assert.ok(sql.includes("status NOT IN ('completed', 'cancelled', 'postponed')"), 'Must exclude postponed matches from blocking venues');
});

runTest('1.4 Migration 9 implements postpone_match and check_schedule_conflicts functions', () => {
  const migPath = path.join(rootDir, 'supabase', 'migrations', '20261128000009_stage07_scheduling.sql');
  const sql = readFileSync(migPath, 'utf-8');

  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.postpone_match'), 'Must define postpone_match');
  assert.ok(sql.includes('CREATE OR REPLACE FUNCTION public.check_schedule_conflicts'), 'Must define check_schedule_conflicts');
});

// =============================================================================
// SECTION 2: HALF-OPEN TIME INTERVAL LOGIC
// =============================================================================
console.log('\n--- 2. Half-Open Interval Overlap & Boundary Mathematics ---');

function intervalsOverlap(a, b) {
  return a.start.getTime() < b.end.getTime() && b.start.getTime() < a.end.getTime();
}

function calculateEndTime(start, durationMinutes) {
  return new Date(start.getTime() + durationMinutes * 60 * 1000);
}

runTest('2.1 True overlap: Two matches overlapping within the interval', () => {
  const m1 = { start: new Date('2026-12-01T09:00:00Z'), end: new Date('2026-12-01T11:00:00Z') };
  const m2 = { start: new Date('2026-12-01T10:00:00Z'), end: new Date('2026-12-01T12:00:00Z') };

  assert.equal(intervalsOverlap(m1, m2), true, 'Intervals [09:00, 11:00) and [10:00, 12:00) must overlap');
});

runTest('2.2 Back-to-back matches: Match 2 starts exactly when Match 1 ends (NO conflict)', () => {
  const m1 = { start: new Date('2026-12-01T09:00:00Z'), end: new Date('2026-12-01T11:00:00Z') };
  const m2 = { start: new Date('2026-12-01T11:00:00Z'), end: new Date('2026-12-01T13:00:00Z') };

  assert.equal(intervalsOverlap(m1, m2), false, 'Back-to-back [09:00, 11:00) and [11:00, 13:00) must NOT overlap');
});

runTest('2.3 Completely disjoint matches on same date (NO conflict)', () => {
  const m1 = { start: new Date('2026-12-01T08:00:00Z'), end: new Date('2026-12-01T10:00:00Z') };
  const m2 = { start: new Date('2026-12-01T14:00:00Z'), end: new Date('2026-12-01T16:00:00Z') };

  assert.equal(intervalsOverlap(m1, m2), false, 'Disjoint intervals must not overlap');
});

runTest('2.4 Matches on different dates (NO conflict)', () => {
  const m1 = { start: new Date('2026-12-01T09:00:00Z'), end: new Date('2026-12-01T11:00:00Z') };
  const m2 = { start: new Date('2026-12-02T09:00:00Z'), end: new Date('2026-12-02T11:00:00Z') };

  assert.equal(intervalsOverlap(m1, m2), false, 'Different dates must not overlap');
});

// =============================================================================
// SECTION 3: SIMULATED IN-MEMORY SCHEDULING ENGINE
// =============================================================================
console.log('\n--- 3. Scheduling, Rescheduling & Postponement Lifecycle ---');

class TestSchedulingEngine {
  constructor() {
    this.tournaments = [
      { id: 'tourn-1', title: 'Inter-Barangay Basketball Cup 2026', sport_type: 'Basketball' },
      { id: 'tourn-2', title: 'City Esports Showdown', sport_type: 'Mobile Legends: Bang Bang' },
    ];
    this.venues = [
      { id: 'v-gym', name: 'Magsaysay City Gymnasium', address: 'Rizal St.' },
      { id: 'v-hub', name: 'Youth Cyber Hub', address: 'Youth Center 2F' },
    ];
    this.teams = [
      { id: 'tm-1', tournament_id: 'tourn-1', name: 'Barangay Central' },
      { id: 'tm-2', tournament_id: 'tourn-1', name: 'Barangay San Isidro' },
      { id: 'tm-3', tournament_id: 'tourn-1', name: 'Barangay Mabini' },
      { id: 'tm-4', tournament_id: 'tourn-1', name: 'Barangay Santa Cruz' },
    ];
    this.matches = [
      {
        id: 'match-1',
        tournament_id: 'tourn-1',
        round_number: 1,
        match_number: 1,
        bracket_type: 'upper',
        bracket_node_id: 'UB-R1-M1',
        series_format: 'best_of_3',
        team_a_id: 'tm-1',
        team_b_id: 'tm-2',
        venue_id: null,
        scheduled_time: null,
        scheduled_end_time: null,
        estimated_duration_minutes: 120,
        status: 'scheduled',
        cancellation_reason: null,
      },
      {
        id: 'match-2',
        tournament_id: 'tourn-1',
        round_number: 1,
        match_number: 2,
        bracket_type: 'upper',
        bracket_node_id: 'UB-R1-M2',
        series_format: 'best_of_3',
        team_a_id: 'tm-3',
        team_b_id: 'tm-4',
        venue_id: 'v-gym',
        scheduled_time: '2026-12-01T13:00:00Z',
        scheduled_end_time: '2026-12-01T15:00:00Z',
        estimated_duration_minutes: 120,
        status: 'scheduled',
        cancellation_reason: null,
      },
    ];
    this.history = [];
  }

  detectConflicts(matchId, venueId, teamAId, teamBId, startIso, durationMinutes) {
    const conflicts = [];
    const start = new Date(startIso);
    if (isNaN(start.getTime())) {
      conflicts.push({ type: 'INVALID_TIME', message: 'Invalid start time' });
      return conflicts;
    }
    if (durationMinutes <= 0) {
      conflicts.push({ type: 'INVALID_TIME', message: 'Duration must be positive' });
      return conflicts;
    }
    const end = calculateEndTime(start, durationMinutes);
    if (end <= start) {
      conflicts.push({ type: 'INVALID_TIME', message: 'End time must be after start time' });
      return conflicts;
    }

    const targetInterval = { start, end };

    // Venue overlap against other matches
    if (venueId) {
      const activeVenueMatches = this.matches.filter(
        (m) => m.id !== matchId && m.venue_id === venueId && m.scheduled_time && m.status !== 'completed' && m.status !== 'cancelled' && m.status !== 'postponed'
      );
      for (const m of activeVenueMatches) {
        const mStart = new Date(m.scheduled_time);
        const mEnd = new Date(m.scheduled_end_time);
        if (intervalsOverlap(targetInterval, { start: mStart, end: mEnd })) {
          conflicts.push({
            type: 'VENUE_OVERLAP',
            matchId: m.id,
            nodeId: m.bracket_node_id,
            message: `Venue conflict with match ${m.bracket_node_id}`,
          });
        }
      }
    }

    return conflicts;
  }

  scheduleMatch(matchId, venueId, dateStr, timeStr, durationMinutes, reason = null) {
    const match = this.matches.find((m) => m.id === matchId);
    if (!match) throw new Error('Match not found');
    if (match.status === 'completed') throw new Error('Cannot reschedule completed match');

    const startIso = `${dateStr}T${timeStr}:00Z`;
    const conflicts = this.detectConflicts(matchId, venueId, match.team_a_id, match.team_b_id, startIso, durationMinutes);
    if (conflicts.length > 0) {
      return { success: false, conflicts, error: conflicts[0].message };
    }

    const start = new Date(startIso);
    const end = calculateEndTime(start, durationMinutes);

    // Record history
    if (match.scheduled_time !== startIso || match.venue_id !== venueId) {
      this.history.push({
        match_id: matchId,
        previous_scheduled_time: match.scheduled_time,
        new_scheduled_time: startIso,
        previous_venue_id: match.venue_id,
        new_venue_id: venueId,
        reason,
      });
    }

    match.venue_id = venueId;
    match.scheduled_time = startIso;
    match.scheduled_end_time = end.toISOString();
    match.estimated_duration_minutes = durationMinutes;
    match.status = 'scheduled';
    match.cancellation_reason = null;

    return { success: true, match, error: null };
  }

  postponeMatch(matchId, reason) {
    const match = this.matches.find((m) => m.id === matchId);
    if (!match) throw new Error('Match not found');
    if (match.status === 'completed') throw new Error('Cannot postpone completed match');
    if (!reason || !reason.trim()) throw new Error('Postponement reason is required');

    match.status = 'postponed';
    match.cancellation_reason = reason.trim();

    this.history.push({
      match_id: matchId,
      previous_scheduled_time: match.scheduled_time,
      new_scheduled_time: null,
      reason: `POSTPONED: ${reason.trim()}`,
    });

    return { success: true, match, error: null };
  }
}

runTest('3.1 Scheduling an unscheduled match successfully assigns venue, date, and time', () => {
  const engine = new TestSchedulingEngine();
  const res = engine.scheduleMatch('match-1', 'v-gym', '2026-12-01', '09:00', 120);

  assert.equal(res.success, true);
  assert.equal(res.match.venue_id, 'v-gym');
  assert.equal(new Date(res.match.scheduled_time).toISOString(), new Date('2026-12-01T09:00:00Z').toISOString());
  assert.equal(new Date(res.match.scheduled_end_time).toISOString(), new Date('2026-12-01T11:00:00Z').toISOString());
  assert.equal(res.match.status, 'scheduled');
  assert.equal(res.match.bracket_node_id, 'UB-R1-M1', 'Bracket node ID must be preserved');
});

runTest('3.2 Venue collision detection rejects overlapping schedule', () => {
  const engine = new TestSchedulingEngine();
  // match-2 is at v-gym 13:00 to 15:00
  // Attempt to schedule match-1 at v-gym 14:00 to 16:00 (overlaps by 1 hour)
  const res = engine.scheduleMatch('match-1', 'v-gym', '2026-12-01', '14:00', 120);

  assert.equal(res.success, false);
  assert.ok(res.conflicts.length > 0);
  assert.match(res.error, /Venue conflict with match UB-R1-M2/);
});

runTest('3.3 Back-to-back schedule succeeds without false collision', () => {
  const engine = new TestSchedulingEngine();
  // match-2 is at v-gym 13:00 to 15:00
  // Schedule match-1 at v-gym 15:00 to 17:00 (exact adjacent boundary)
  const res = engine.scheduleMatch('match-1', 'v-gym', '2026-12-01', '15:00', 120);

  assert.equal(res.success, true);
  assert.equal(res.match.scheduled_time, '2026-12-01T15:00:00Z');
});

runTest('3.4 Rescheduling does not collide with self', () => {
  const engine = new TestSchedulingEngine();
  // Reschedule match-2 by adjusting duration from 120m to 90m at same start time
  const res = engine.scheduleMatch('match-2', 'v-gym', '2026-12-01', '13:00', 90, 'Adjusted series format');

  assert.equal(res.success, true);
  assert.equal(res.match.estimated_duration_minutes, 90);
  assert.equal(new Date(res.match.scheduled_end_time).toISOString(), new Date('2026-12-01T14:30:00Z').toISOString());
});

runTest('3.5 Postponing a match records reason, updates status, and preserves bracket structure', () => {
  const engine = new TestSchedulingEngine();
  const res = engine.postponeMatch('match-2', 'Heavy torrential rain');

  assert.equal(res.success, true);
  assert.equal(res.match.status, 'postponed');
  assert.equal(res.match.cancellation_reason, 'Heavy torrential rain');
  assert.equal(res.match.bracket_node_id, 'UB-R1-M2', 'Bracket node ID must remain intact');
  assert.equal(res.match.team_a_id, 'tm-3', 'Team A must remain intact');
  assert.equal(res.match.team_b_id, 'tm-4', 'Team B must remain intact');
});

runTest('3.6 Postponed match frees venue slot for another match', () => {
  const engine = new TestSchedulingEngine();
  // Postpone match-2 (which was at v-gym 13:00-15:00)
  engine.postponeMatch('match-2', 'Emergency court maintenance');

  // Now schedule match-1 into the exact 13:00-15:00 slot at v-gym
  const res = engine.scheduleMatch('match-1', 'v-gym', '2026-12-01', '13:00', 120);
  assert.equal(res.success, true, 'Postponed fixture must not block the venue slot');
});

runTest('3.7 Rescheduling a postponed match resets status to scheduled and clears reason', () => {
  const engine = new TestSchedulingEngine();
  engine.postponeMatch('match-2', 'Rain delay');
  assert.equal(engine.matches[1].status, 'postponed');

  // Reschedule for next day
  const res = engine.scheduleMatch('match-2', 'v-gym', '2026-12-02', '10:00', 120, 'Weather cleared');
  assert.equal(res.success, true);
  assert.equal(res.match.status, 'scheduled');
  assert.equal(res.match.cancellation_reason, null);
  assert.equal(res.match.scheduled_time, '2026-12-02T10:00:00Z');
});

runTest('3.8 Postponing requires non-empty reason', () => {
  const engine = new TestSchedulingEngine();
  assert.throws(() => engine.postponeMatch('match-1', ''), /Postponement reason is required/);
  assert.throws(() => engine.postponeMatch('match-1', '   '), /Postponement reason is required/);
});

runTest('3.9 Completed match cannot be rescheduled or postponed', () => {
  const engine = new TestSchedulingEngine();
  engine.matches[0].status = 'completed';

  assert.throws(() => engine.scheduleMatch('match-1', 'v-gym', '2026-12-05', '09:00', 120), /Cannot reschedule completed match/);
  assert.throws(() => engine.postponeMatch('match-1', 'Arbitrary reason'), /Cannot postpone completed match/);
});

// =============================================================================
// SECTION 4: PRINTABLE MATCH SHEET CONTENT & PRINT BEHAVIOR
// =============================================================================
console.log('\n--- 4. Printable Match Sheet Content & UI Static Checks ---');

runTest('4.1 PrintableMatchSheet component implements municipal letterhead, teams, and signatures', () => {
  const sheetPath = path.join(rootDir, 'src', 'components', 'admin', 'PrintableMatchSheet.tsx');
  const src = readFileSync(sheetPath, 'utf-8');

  assert.ok(src.includes('Magsaysay Events & Tournaments'), 'Must include letterhead');
  assert.ok(src.includes('Events & Tournament Management System'), 'Must identify system');
  assert.ok(src.includes('Official Match Sheet & Scorecard'), 'Must state document purpose');
  assert.ok(src.includes('window.print()'), 'Must invoke browser window.print()');
  assert.ok(src.includes('Chief Referee'), 'Must include referee signature block');
  assert.ok(src.includes('Table Scorer'), 'Must include scorer signature block');
  assert.ok(src.includes('Team A Captain'), 'Must include team A signature block');
  assert.ok(src.includes('Team B Captain'), 'Must include team B signature block');
  assert.ok(src.includes('print:hidden'), 'Must hide interactive screen controls during printing');
});

runTest('4.2 MatchScheduleManager component implements Swiss Grid KPIs, search, and action modals', () => {
  const mgrPath = path.join(rootDir, 'src', 'components', 'admin', 'MatchScheduleManager.tsx');
  const src = readFileSync(mgrPath, 'utf-8');

  assert.ok(src.includes('Match Scheduling & Conflict Management'), 'Must render management heading');
  assert.ok(src.includes('Needs Scheduling'), 'Must display unscheduled fixtures metric');
  assert.ok(src.includes('Active Fixtures'), 'Must display active scheduled fixtures metric');
  assert.ok(src.includes('ScheduleMatchModal'), 'Must integrate schedule modal');
  assert.ok(src.includes('PostponeMatchModal'), 'Must integrate postpone modal');
  assert.ok(src.includes('PrintableMatchSheet'), 'Must integrate printable match sheet');
});

// =============================================================================
// TEST SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log('STAGE 07 TEST SUITE COMPLETE');
console.log(`Total Assertions Passed: ${totalPassed}`);
console.log(`Total Assertions Failed: ${totalFailed}`);
console.log('================================================================');

if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
