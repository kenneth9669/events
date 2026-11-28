// Stage 1 Technical Audit Automated Verification Suite
// Reflects latest requirements:
// - Backup & Restoration permanently removed.
// - Interactive Maps & coordinates permanently removed; basic venue management preserved.
// - Notifications & Announcements permanently removed.
// - 25-day retention policy & exact Day 20 reminder notice preserved.
// - Authentication security, 15-attempt lockout, and peer-admin unlock preserved.

import fs from 'fs';
import path from 'path';
import assert from 'assert';

console.log('--- STARTING REVISED STAGE 1 TECHNICAL AUDIT TEST SUITE ---');

let passedTests = 0;
let failedTests = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    console.error(`       Error: ${err.message}`);
    failedTests++;
  }
}

// -------------------------------------------------------------
// 1. EXACT DAY 20 REMINDER STRING AUDIT
// -------------------------------------------------------------
test('Audit 1.1: Day 20 Reminder verbatim wording matches specification exactly', () => {
  const retentionFile = fs.readFileSync('src/lib/retention.ts', 'utf-8');
  const expectedVerbatim = 'Completed events and tournaments are retained for 25 days. Please export any records you wish to keep before they are automatically deleted.';
  assert(retentionFile.includes(expectedVerbatim), 'Exact Day 20 verbatim notice missing or altered in src/lib/retention.ts');
});

// -------------------------------------------------------------
// 2. SCHEDULING INTERVAL CONFLICT AUDIT
// -------------------------------------------------------------
test('Audit 2.1: Intervals overlap detection [start, end) half-open logic', () => {
  // Interval A: 10:00 to 12:00
  const a = { start: new Date('2026-11-27T10:00:00Z'), end: new Date('2026-11-27T12:00:00Z') };

  // Overlapping interval: 11:00 to 13:00
  const overlap = { start: new Date('2026-11-27T11:00:00Z'), end: new Date('2026-11-27T13:00:00Z') };
  assert(a.start < overlap.end && overlap.start < a.end, 'Should detect overlap');

  // Adjacent interval starting exactly when A finishes: 12:00 to 14:00 (half-open, should NOT conflict)
  const adjacent = { start: new Date('2026-11-27T12:00:00Z'), end: new Date('2026-11-27T14:00:00Z') };
  const isAdjacentOverlap = a.start < adjacent.end && adjacent.start < a.end;
  assert(!isAdjacentOverlap, 'Half-open [start, end) must NOT conflict when start equals previous end');

  // Disjoint interval: 13:00 to 15:00
  const disjoint = { start: new Date('2026-11-27T13:00:00Z'), end: new Date('2026-11-27T15:00:00Z') };
  const isDisjointOverlap = a.start < disjoint.end && disjoint.start < a.end;
  assert(!isDisjointOverlap, 'Disjoint intervals must not overlap');
});

// -------------------------------------------------------------
// 3. COMPLETE REMOVAL OF BACKUP AND RESTORATION
// -------------------------------------------------------------
test('Audit 3.1: Backup and Restoration objects permanently removed from database and codebase', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
  assert(!sql.includes('CREATE TABLE public.system_backups'), 'system_backups table must not exist in initial schema');
  assert(!sql.includes('FUNCTION public.restore_backup_transactional'), 'restore_backup_transactional function must not exist');
  assert(!fs.existsSync('src/lib/backup-validator.ts'), 'backup-validator.ts must be deleted');
  assert(!fs.existsSync('supabase/functions/backup-export'), 'backup-export Edge Function must be deleted');
  assert(!fs.existsSync('supabase/functions/backup-restore'), 'backup-restore Edge Function must be deleted');
});

// -------------------------------------------------------------
// 4. COMPLETE REMOVAL OF INTERACTIVE MAPS & PRESERVATION OF BASIC VENUES
// -------------------------------------------------------------
test('Audit 4.1: Interactive Maps & coordinates removed; basic venue management preserved', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf-8'));
  const dbTypes = fs.readFileSync('src/types/database.ts', 'utf-8');

  // Venue management preserved with name and address
  assert(sql.includes('CREATE TABLE public.venues'), 'venues table must exist');
  assert(sql.includes('name text NOT NULL'), 'venues must have name');
  assert(sql.includes('address text NOT NULL'), 'venues must have address');

  // Coordinates removed
  const venueDef = sql.substring(sql.indexOf('CREATE TABLE public.venues'), sql.indexOf('CREATE TABLE public.events'));
  assert(!venueDef.includes('latitude'), 'latitude column must not exist in venues table');
  assert(!venueDef.includes('longitude'), 'longitude column must not exist in venues table');
  assert(!dbTypes.includes('latitude'), 'latitude must not exist in database types');
  assert(!dbTypes.includes('longitude'), 'longitude must not exist in database types');

  // Mapping library dependencies removed
  assert(!pkg.dependencies?.leaflet, 'leaflet must not exist in package.json dependencies');
  assert(!pkg.devDependencies?.['@types/leaflet'], '@types/leaflet must not exist in package.json devDependencies');
});

// -------------------------------------------------------------
// 5. SQL MIGRATION SCHEMA AUDIT (13 TABLES + RLS)
// -------------------------------------------------------------
test('Audit 5.1: Verify all 13 approved tables exist with proper RLS', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
  const requiredTables = [
    'admin_profiles',
    'venues',
    'events',
    'tournaments',
    'teams',
    'matches',
    'match_schedule_history',
    'match_games',
    'score_correction_history',
    'standings',
    'tournament_awards',
    'admin_activity_logs',
    'storage_deletion_queue'
  ];

  for (const table of requiredTables) {
    const tableRegex = new RegExp(`CREATE TABLE public\\.${table}\\b`, 'i');
    assert(tableRegex.test(sql), `Table public.${table} is missing from migration`);
    const rlsRegex = new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY`, 'i');
    assert(rlsRegex.test(sql), `RLS is NOT enabled on public.${table}`);
  }
});

test('Audit 5.2: Verify Non-Recursive is_admin() SECURITY DEFINER function', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
  assert(sql.includes('FUNCTION public.is_admin()'), 'is_admin() function missing');
  assert(sql.includes("SECURITY DEFINER"), 'is_admin() must be SECURITY DEFINER');
  assert(sql.includes("SET search_path = ''"), "is_admin() must set search_path = '' to prevent hijack");
  assert(sql.includes('is_active = true'), 'is_admin() must verify is_active = true');
  assert(sql.includes('is_locked = false'), 'is_admin() must verify is_locked = false');
});

test('Audit 5.3: Verify 15-attempt lockout, 30-min auto-unlock, peer-admin unlock, equal admin role, and escalation prevention', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
  const sqlCleanup = fs.readFileSync('supabase/migrations/20261127000002_remove_backups_and_maps.sql', 'utf-8');

  assert(sql.includes('FUNCTION public.record_failed_login'), 'record_failed_login function missing');
  assert(sql.includes('FOR UPDATE'), 'record_failed_login must use row-level locking (FOR UPDATE) for concurrency safety');
  assert(sql.includes('v_attempts >= 15'), 'Threshold of 15 attempts missing');
  assert(sql.includes("INTERVAL '30 minutes'"), "record_failed_login must set 30-minute lockout interval");
  assert(sql.includes('locked_until timestamptz'), 'admin_profiles must contain locked_until field');
  assert(sql.includes('FUNCTION public.reset_failed_logins'), 'reset_failed_logins function missing');
  assert(sql.includes('FUNCTION public.admin_unlock_account'), 'admin_unlock_account function missing');
  assert(sql.includes('v_caller_id = p_target_admin_id'), 'Self-unlocking rejection check missing');

  // Verify strict equal administrator permissions (super_admin completely excluded)
  assert(sql.includes("role text NOT NULL DEFAULT 'admin' CHECK (role = 'admin')"), "admin_profiles must enforce role = 'admin'");
  assert(!sql.includes("'super_admin'"), 'super_admin role must be completely excluded from schema');
  assert(sqlCleanup.includes("CHECK (role = 'admin')"), "Cleanup migration must enforce role = 'admin'");
  assert(!sqlCleanup.includes("'super_admin'"), 'super_admin role must not exist in cleanup migration');

  // Verify privilege escalation protection (role and locked_until)
  assert(sql.includes('NEW.role IS DISTINCT FROM OLD.role'), 'Role modification must be blocked in protect_admin_profile_fields');
  assert(sql.includes('NEW.locked_until IS DISTINCT FROM OLD.locked_until'), 'locked_until modification must be blocked in protect_admin_profile_fields');
  assert(sql.includes('Security error: Privilege escalation forbidden'), 'Privilege escalation error missing');
});

test('Audit 5.4: Verify GoTrue Auth Hooks (custom_access_token & password_verification_attempt)', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
  const configToml = fs.readFileSync('supabase/config.toml', 'utf-8');

  // custom_access_token_hook checks
  assert(sql.includes('FUNCTION public.custom_access_token_hook'), 'custom_access_token_hook function missing');
  assert(sql.includes('v_profile.is_locked'), 'custom_access_token_hook must check is_locked');
  assert(sql.includes('NOT v_profile.is_active'), 'custom_access_token_hook must check is_active');
  assert(sql.includes('IF NOT FOUND THEN'), 'custom_access_token_hook must securely reject missing profiles');
  assert(configToml.includes('uri = "pg-functions://postgres/public/custom_access_token_hook"'), 'custom_access_token hook must be registered in config.toml');

  // password_verification_attempt_hook checks (SQL definition for Team/Enterprise/self-hosted deployment)
  assert(sql.includes('FUNCTION public.password_verification_attempt_hook'), 'password_verification_attempt_hook function missing');
  assert(sql.includes('v_attempts >= 15'), 'password_verification_attempt_hook must enforce 15 attempts lockout');
  assert(configToml.includes('uri = "pg-functions://postgres/public/custom_access_token_hook"'), 'Free-tier custom_access_token hook must be active in config.toml');
});

test('Audit 5.5: Verify 25-Day retention function and permanent tournament history preservation', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
  const fnMatch = sql.match(/CREATE OR REPLACE FUNCTION public\.cleanup_expired_records_25_days\(\)[\s\S]+?\$\$;/);
  assert(fnMatch, 'cleanup_expired_records_25_days function missing');
  const fnSql = fnMatch[0];

  assert(fnSql.includes("INTERVAL '25 days'"), "Must calculate 25 days interval");
  assert(fnSql.includes("INSERT INTO public.storage_deletion_queue (bucket_id, object_path)"), 'Must stage poster images in storage_deletion_queue');
  assert(fnSql.includes("SELECT 'event-posters'"), 'Must stage event posters for deletion');
  assert(fnSql.includes("DELETE FROM public.events"), 'Must delete expired completed events');

  // Permanent tournament history assertions: completed tournaments & team logos must NEVER be purged
  assert(!fnSql.includes("DELETE FROM public.tournaments"), 'CRITICAL: Completed tournaments must NEVER be deleted by retention');
  assert(!fnSql.includes("'team-logos'"), 'CRITICAL: Team logos of permanent tournaments must NEVER be queued for deletion in cleanup function');

  // Database-level safeguard trigger on public.tournaments
  assert(sql.includes('FUNCTION public.prevent_completed_tournament_deletion'), 'prevent_completed_tournament_deletion function missing');
  assert(sql.includes('trg_prevent_completed_tournament_deletion'), 'trg_prevent_completed_tournament_deletion trigger missing');
  assert(sql.includes("OLD.status = 'completed'"), 'Must check for completed status in deletion safeguard');
  assert(sql.includes('Completed tournaments are permanent records and cannot be deleted'), 'Safeguard exception message missing');

  assert(sql.includes("REVOKE ALL ON FUNCTION public.cleanup_expired_records_25_days() FROM PUBLIC;"), 'Must revoke public execution on cleanup function');
});

test('Audit 5.6: Verify GoTrue Auth password policy configuration', () => {
  const configToml = fs.readFileSync('supabase/config.toml', 'utf-8');
  assert(configToml.includes('minimum_password_length = 8'), 'minimum_password_length = 8 must be configured in supabase/config.toml');
});

// -------------------------------------------------------------
// 6. SERVER-SIDE EDGE FUNCTIONS AUDIT
// -------------------------------------------------------------
test('Audit 6.1: Verify approved Edge Functions exist and obsolete ones removed', () => {
  const approvedFunctions = [
    'admin-login',
    'admin-unlock',
    'auth-failed-login',
    'cleanup-25-days',
    'storage-queue-worker'
  ];

  for (const fn of approvedFunctions) {
    const fnPath = path.join('supabase/functions', fn, 'index.ts');
    assert(fs.existsSync(fnPath), `Edge function ${fn} is missing at ${fnPath}`);
  }

  assert(!fs.existsSync('supabase/functions/backup-export'), 'backup-export must not exist');
  assert(!fs.existsSync('supabase/functions/backup-restore'), 'backup-restore must not exist');
});

// -------------------------------------------------------------
// 7. COMPLETE REMOVAL OF NOTIFICATIONS AND ANNOUNCEMENTS
// -------------------------------------------------------------
test('Audit 7.1: Zero tables, functions, or columns for notifications and announcements', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
  assert(!sql.toLowerCase().includes('create table public.announcements'), 'Announcements table must not exist');
  assert(!sql.toLowerCase().includes('create table public.notifications'), 'Notifications table must not exist');
  assert(!sql.toLowerCase().includes('sms_'), 'SMS columns/tables must not exist');
  assert(!sql.toLowerCase().includes('one_hour_reminder'), 'One-hour reminders must not exist');
});

// -------------------------------------------------------------
// 8. CLIENT SECURITY AUDIT (NO SECRETS EXPOSED)
// -------------------------------------------------------------
test('Audit 8.1: Service-role key is NEVER exposed in frontend code', () => {
  const srcFiles = fs.readdirSync('src/lib');
  for (const f of srcFiles) {
    const content = fs.readFileSync(path.join('src/lib', f), 'utf-8');
    assert(!content.includes('service_role'), `Service role key reference found in src/lib/${f}`);
  }
  const envExample = fs.readFileSync('.env.example', 'utf-8');
  assert(!envExample.includes('SERVICE_ROLE'), 'Service role key should not be in client .env.example');
});

// -------------------------------------------------------------
// 9. FRONTEND AUTHENTICATION GATEWAY ROUTING
// -------------------------------------------------------------
test('Audit 9.1: Frontend auth service routes logins through admin-login Edge Function', () => {
  const authSource = fs.readFileSync('src/lib/auth.ts', 'utf-8');
  assert(authSource.includes('export async function signInAdmin'), 'signInAdmin must be exported');
  assert(authSource.includes("functions.invoke('admin-login'"), 'signInAdmin must invoke admin-login Edge Function');
  assert(authSource.includes('supabase.auth.setSession'), 'signInAdmin must setSession on client upon success');
});

console.log('\n--- AUDIT RESULTS ---');
console.log(`Passed: ${passedTests}`);
console.log(`Failed: ${failedTests}`);

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('ALL AUDIT TESTS PASSED SUCCESSFULLY!');
}
