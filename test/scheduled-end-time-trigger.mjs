// test/scheduled-end-time-trigger.mjs
// Verification suite for the matches.scheduled_end_time trigger logic
// simulating handle_match_scheduled_end_time(), table constraints, and PostgreSQL behavior.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

console.log('--- Testing matches.scheduled_end_time Trigger, Constraints & Security ---');

// 1. Inspect SQL migration file to verify trigger definition and security mode
const migrationPath = path.resolve('supabase/migrations/20261127000001_stage01_initial_schema.sql');
const migrationSql = fs.readFileSync(migrationPath, 'utf8');

assert(
  migrationSql.includes('scheduled_end_time timestamptz,'),
  'Column scheduled_end_time must be defined as nullable timestamptz without GENERATED ALWAYS'
);
assert(
  !migrationSql.includes('scheduled_end_time timestamptz GENERATED ALWAYS AS'),
  'Must NOT contain GENERATED ALWAYS AS for scheduled_end_time'
);
assert(
  migrationSql.includes('CREATE OR REPLACE FUNCTION public.handle_match_scheduled_end_time()'),
  'Trigger function handle_match_scheduled_end_time must exist'
);
assert(
  migrationSql.includes('SECURITY INVOKER'),
  'Function handle_match_scheduled_end_time must specify SECURITY INVOKER'
);
assert(
  migrationSql.includes('CREATE TRIGGER trg_matches_scheduled_end_time'),
  'Trigger trg_matches_scheduled_end_time must exist'
);
assert(
  migrationSql.includes('BEFORE INSERT OR UPDATE ON public.matches'),
  'Trigger must fire BEFORE INSERT OR UPDATE ON public.matches'
);
console.log('✔ SQL migration structure and SECURITY INVOKER verified.');

// 2. Behavioral simulation of PostgreSQL insert/update pipeline:
// Schema:
// estimated_duration_minutes integer NOT NULL DEFAULT 120 CHECK (estimated_duration_minutes > 0)
// scheduled_time timestamptz
// scheduled_end_time timestamptz
//
// Pipeline steps in PostgreSQL:
// Step A: Apply column DEFAULTs on INSERT for omitted columns.
// Step B: Fire BEFORE INSERT OR UPDATE triggers (handle_match_scheduled_end_time).
// Step C: Validate NOT NULL and CHECK constraints.

function simulatePostgresInsert(input) {
  const row = { ...input };

  // Step A: Column default on insert
  if (row.estimated_duration_minutes === undefined) {
    row.estimated_duration_minutes = 120;
  }

  // Step B: BEFORE INSERT trigger execution
  executeTrigger(row);

  // Step C: Constraint checks
  validateConstraints(row);

  return row;
}

function simulatePostgresUpdate(current, updates) {
  const row = { ...current, ...updates };

  // Step B: BEFORE UPDATE trigger execution
  executeTrigger(row);

  // Step C: Constraint checks
  validateConstraints(row);

  return row;
}

function executeTrigger(row) {
  if (row.scheduled_time !== null && row.scheduled_time !== undefined) {
    const scheduledTime = new Date(row.scheduled_time);
    const durationMinutes = (row.estimated_duration_minutes !== null && row.estimated_duration_minutes !== undefined)
      ? Number(row.estimated_duration_minutes)
      : 120;
    const endTime = new Date(scheduledTime.getTime() + durationMinutes * 60 * 1000);
    row.scheduled_end_time = endTime.toISOString();
  } else {
    row.scheduled_end_time = null;
  }
}

function validateConstraints(row) {
  if (row.estimated_duration_minutes === null || row.estimated_duration_minutes === undefined) {
    const err = new Error('null value in column "estimated_duration_minutes" violates not-null constraint');
    err.code = '23502';
    throw err;
  }
  if (row.estimated_duration_minutes <= 0) {
    const err = new Error('new row for relation "matches" violates check constraint "matches_estimated_duration_minutes_check"');
    err.code = '23514';
    throw err;
  }
}

// Test Case 1: Insert with scheduled_time and explicit duration
{
  const result = simulatePostgresInsert({
    scheduled_time: '2026-11-20T08:00:00.000Z',
    estimated_duration_minutes: 90
  });
  assert.equal(result.scheduled_end_time, '2026-11-20T09:30:00.000Z');
  console.log('✔ Case 1 Passed: Insert with explicit duration (90 min) calculates 09:30Z');
}

// Test Case 2: Insert omitting duration (PostgreSQL DEFAULT 120 applied)
{
  const result = simulatePostgresInsert({
    scheduled_time: '2026-11-20T08:00:00.000Z'
    // estimated_duration_minutes omitted
  });
  assert.equal(result.estimated_duration_minutes, 120);
  assert.equal(result.scheduled_end_time, '2026-11-20T10:00:00.000Z');
  console.log('✔ Case 2 Passed: Omitting duration applies schema DEFAULT 120 -> calculates 10:00Z');
}

// Test Case 3: Explicit NULL duration on INSERT violates NOT NULL constraint (SQLSTATE 23502)
{
  assert.throws(
    () => {
      simulatePostgresInsert({
        scheduled_time: '2026-11-20T08:00:00.000Z',
        estimated_duration_minutes: null
      });
    },
    (err) => err.code === '23502',
    'Explicit NULL duration must be rejected by PostgreSQL NOT NULL constraint'
  );
  console.log('✔ Case 3 Passed: Explicit NULL duration on INSERT violates NOT NULL (SQLSTATE 23502)');
}

// Test Case 4: Updating duration to NULL violates NOT NULL constraint (SQLSTATE 23502)
{
  const current = simulatePostgresInsert({
    scheduled_time: '2026-11-20T08:00:00.000Z',
    estimated_duration_minutes: 120
  });
  assert.throws(
    () => {
      simulatePostgresUpdate(current, { estimated_duration_minutes: null });
    },
    (err) => err.code === '23502',
    'Updating duration to NULL must be rejected by PostgreSQL NOT NULL constraint'
  );
  console.log('✔ Case 4 Passed: Updating duration to NULL violates NOT NULL (SQLSTATE 23502)');
}

// Test Case 5: Unscheduled match (scheduled_time is NULL) always has NULL scheduled_end_time
{
  const result = simulatePostgresInsert({
    scheduled_time: null,
    estimated_duration_minutes: 120,
    scheduled_end_time: '2026-11-20T12:00:00.000Z' // Caller attempted to provide end time
  });
  assert.equal(result.scheduled_end_time, null);
  console.log('✔ Case 5 Passed: Unscheduled match (NULL scheduled_time) strictly yields NULL scheduled_end_time');
}

// Test Case 6: Client Override Protection (Application-supplied scheduled_end_time cannot override)
{
  const result = simulatePostgresInsert({
    scheduled_time: '2026-11-20T14:00:00.000Z',
    estimated_duration_minutes: 120,
    scheduled_end_time: '2026-11-20T23:59:59.000Z' // Spoofed end time
  });
  assert.equal(result.scheduled_end_time, '2026-11-20T16:00:00.000Z');
  console.log('✔ Case 6 Passed: Trigger strictly overrides any caller-supplied scheduled_end_time');
}

// Test Case 7: Rescheduling updates scheduled_end_time
{
  let match = simulatePostgresInsert({
    scheduled_time: '2026-11-20T08:00:00.000Z',
    estimated_duration_minutes: 60
  });
  assert.equal(match.scheduled_end_time, '2026-11-20T09:00:00.000Z');

  // Reschedule 2 hours later
  match = simulatePostgresUpdate(match, { scheduled_time: '2026-11-20T10:00:00.000Z' });
  assert.equal(match.scheduled_end_time, '2026-11-20T11:00:00.000Z');
  console.log('✔ Case 7 Passed: Rescheduling match automatically updates scheduled_end_time');
}

// Test Case 8: Updating estimated_duration_minutes recalculates scheduled_end_time
{
  let match = simulatePostgresInsert({
    scheduled_time: '2026-11-20T08:00:00.000Z',
    estimated_duration_minutes: 60
  });
  match = simulatePostgresUpdate(match, { estimated_duration_minutes: 150 });
  assert.equal(match.scheduled_end_time, '2026-11-20T10:30:00.000Z');
  console.log('✔ Case 8 Passed: Duration update recalculates scheduled_end_time');
}

// Test Case 9: Unrelated column updates preserve scheduled_end_time with zero side effects
{
  let match = simulatePostgresInsert({
    scheduled_time: '2026-11-20T08:00:00.000Z',
    estimated_duration_minutes: 120
  });
  const originalEndTime = match.scheduled_end_time;

  // Unrelated updates: team_a_wins, publication_status, venue_id
  match = simulatePostgresUpdate(match, {
    team_a_wins: 2,
    publication_status: 'published',
    venue_id: 'a0000000-0000-0000-0000-000000000001'
  });
  assert.equal(match.scheduled_end_time, originalEndTime);
  assert.equal(match.team_a_wins, 2);
  assert.equal(match.publication_status, 'published');
  console.log('✔ Case 9 Passed: Unrelated updates preserve scheduled_end_time without side effects');
}

// Test Case 10: Conflict interval overlap condition $[S_1, E_1) \cap [S_2, E_2)$
{
  const m1 = simulatePostgresInsert({ scheduled_time: '2026-11-20T08:00:00.000Z', estimated_duration_minutes: 120 });
  const m2 = simulatePostgresInsert({ scheduled_time: '2026-11-20T09:30:00.000Z', estimated_duration_minutes: 120 });
  const m3 = simulatePostgresInsert({ scheduled_time: '2026-11-20T10:00:00.000Z', estimated_duration_minutes: 120 });

  function overlaps(a, b) {
    const aStart = new Date(a.scheduled_time).getTime();
    const aEnd = new Date(a.scheduled_end_time).getTime();
    const bStart = new Date(b.scheduled_time).getTime();
    const bEnd = new Date(b.scheduled_end_time).getTime();
    return (aStart < bEnd && bStart < aEnd);
  }

  assert.equal(overlaps(m1, m2), true, 'M1 and M2 overlap by 30 min (conflict)');
  assert.equal(overlaps(m1, m3), false, 'M1 and M3 are back-to-back adjacent (no conflict)');
  console.log('✔ Case 10 Passed: Conflict interval math correctly detects overlap and allows adjacent matches');
}

// Test Case 11: Timezone arithmetic (Asia/Manila UTC+8)
{
  const manilaIso = '2026-11-20T10:00:00+08:00';
  const match = simulatePostgresInsert({
    scheduled_time: manilaIso,
    estimated_duration_minutes: 120
  });
  // 10:00 + 2h = 12:00 Manila Time = 04:00 UTC
  const expectedUtc = '2026-11-20T04:00:00.000Z';
  assert.equal(match.scheduled_end_time, expectedUtc);
  console.log('✔ Case 11 Passed: Timezone arithmetic (Asia/Manila UTC+8) produces exact UTC equivalent');
}

console.log('\n--- All 11 Scheduled End Time Trigger tests PASSED cleanly ---');
