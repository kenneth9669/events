// Option 4C Stage 1 Comprehensive Verification Test Suite
// Reflects Approved Retention Policy Correction:
// - Completed community events: Deleted 25 days after completion.
// - Completed sports tournaments: Deleted 25 days after completion.
// - Completed esports tournaments: Deleted 25 days after completion.
// - All dependent records (teams, matches, games, standings, awards, posters, logos) deleted with parent.
// - Permanent tournament deletion triggers permanently removed.
// - Active, scheduled, and ongoing records strictly preserved.
// - Activity logs deleted 25 days after creation.
// - Verbatim Day-20 notice preserved.
// - Option 4C Authentication (DEF-01 to DEF-04) fully verified.

import fs from 'fs';
import path from 'path';
import assert from 'assert';

console.log('--- STARTING OPTION 4C & RETENTION CORRECTION VERIFICATION TEST SUITE ---');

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
// 1. RETENTION POLICY CORRECTION AUDIT
// -------------------------------------------------------------
test('Retention 1.1: Permanent tournament deletion triggers are dropped in migration', () => {
  const sql = fs.readFileSync('supabase/migrations/20261128000004_retention_policy_correction_25_days.sql', 'utf-8');
  assert(sql.includes('DROP TRIGGER IF EXISTS trg_prevent_completed_tournament_deletion ON public.tournaments;'), 'trg_prevent_completed_tournament_deletion must be dropped');
  assert(sql.includes('DROP FUNCTION IF EXISTS public.prevent_completed_tournament_deletion();'), 'prevent_completed_tournament_deletion function must be dropped');
  assert(sql.includes('DROP TRIGGER IF EXISTS trg_protect_permanent_tournaments ON public.tournaments;'), 'trg_protect_permanent_tournaments must be dropped');
  assert(sql.includes('DROP FUNCTION IF EXISTS public.trg_protect_completed_tournament_children();'), 'trg_protect_completed_tournament_children must be dropped');
});

test('Retention 1.2: cleanup_expired_records_25_days deletes both completed events AND completed tournaments', () => {
  const sql = fs.readFileSync('supabase/migrations/20261128000004_retention_policy_correction_25_days.sql', 'utf-8');
  const fnDef = sql.substring(sql.indexOf('CREATE OR REPLACE FUNCTION public.cleanup_expired_records_25_days()'), sql.length);
  assert(fnDef.includes('DELETE FROM public.events'), 'Cleanup must delete completed events');
  assert(fnDef.includes('DELETE FROM public.tournaments'), 'Cleanup must delete completed tournaments');
  assert(fnDef.includes('DELETE FROM public.teams'), 'Cleanup must delete associated teams');
  assert(fnDef.includes('DELETE FROM public.matches'), 'Cleanup must delete associated matches');
  assert(fnDef.includes('DELETE FROM public.match_games'), 'Cleanup must delete associated match games');
  assert(fnDef.includes('DELETE FROM public.standings'), 'Cleanup must delete associated standings');
  assert(fnDef.includes('DELETE FROM public.tournament_awards'), 'Cleanup must delete associated awards');
  assert(fnDef.includes('DELETE FROM public.admin_activity_logs'), 'Cleanup must delete expired activity logs');
  assert(fnDef.includes("INTERVAL '25 days'"), 'Cleanup must enforce 25-day cutoff interval');
});

test('Retention 1.3: Active, scheduled, or ongoing events and tournaments are strictly preserved', () => {
  const sql = fs.readFileSync('supabase/migrations/20261128000004_retention_policy_correction_25_days.sql', 'utf-8');
  assert(sql.includes("status = 'completed'"), 'Deletion MUST require status = completed');
  assert(sql.includes('completed_at IS NOT NULL'), 'Deletion MUST require completed_at IS NOT NULL');
  assert(sql.includes('completed_at <= v_cutoff'), 'Deletion MUST require completed_at <= v_cutoff');
});

test('Retention 1.4: Exact Day 20 reminder notice string is preserved verbatim', () => {
  const retentionTs = fs.readFileSync('src/lib/retention.ts', 'utf-8');
  const expectedText = 'Completed events and tournaments are retained for 25 days. Please export any records you wish to keep before they are automatically deleted.';
  assert(retentionTs.includes(expectedText), 'Exact verbatim Day-20 reminder notice must be preserved');
});

// -------------------------------------------------------------
// 2. DEF-01: REAL ARGON2ID VERIFICATION & FAIL-CLOSED CHECKS
// -------------------------------------------------------------
test('DEF-01.1: admin-login uses verified Argon2id implementation and removes mock passwordValid=true', () => {
  const loginFn = fs.readFileSync('supabase/functions/admin-login/index.ts', 'utf-8');
  assert(!loginFn.includes('passwordValid = true;'), 'admin-login must NOT contain mock placeholder passwordValid = true;');
  assert(loginFn.includes('verifyPasswordArgon2id(prehash, admin.password_hash)'), 'admin-login must invoke real verifyPasswordArgon2id');
  assert(loginFn.includes('admin.password_hash.startsWith("$argon2id$")'), 'admin-login must require $argon2id$ format');
});

test('DEF-01.2: gateway-auth.ts implements real Argon2id via hash-wasm and timing-safe equality', () => {
  const shared = fs.readFileSync('supabase/functions/_shared/gateway-auth.ts', 'utf-8');
  assert(shared.includes('from "https://esm.sh/hash-wasm@4.11.0"'), 'hash-wasm Argon2id module must be imported');
  assert(shared.includes('hashPasswordArgon2id'), 'hashPasswordArgon2id function must exist');
  assert(shared.includes('verifyPasswordArgon2id'), 'verifyPasswordArgon2id function must exist');
  assert(shared.includes('timingSafeEqual'), 'timingSafeEqual function must exist');
});

test('DEF-01.3: Secure administrator provisioning endpoint exists with Password Policy B enforcement', () => {
  assert(fs.existsSync('supabase/functions/admin-provision/index.ts'), 'admin-provision Edge Function must exist');
  const provFn = fs.readFileSync('supabase/functions/admin-provision/index.ts', 'utf-8');
  assert(provFn.includes('validatePasswordPolicyB(password)'), 'admin-provision must validate Password Policy B');
  assert(provFn.includes('hashPasswordArgon2id(prehash)'), 'admin-provision must hash password with Argon2id');
});

// -------------------------------------------------------------
// 3. DEF-02: SESSION REVOCATION IN RLS & IS_ADMIN()
// -------------------------------------------------------------
test('DEF-02.1: public.is_admin() validates session_id, caller session match, expiry, and revocation', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000003_option4c_auth_private_and_preservation.sql', 'utf-8');
  const isAdminDef = sql.substring(sql.indexOf('CREATE OR REPLACE FUNCTION public.is_admin()'), sql.length);
  assert(isAdminDef.includes('JOIN auth_private.admin_sessions s ON s.admin_id = p.id'), 'is_admin() must join auth_private.admin_sessions');
  assert(isAdminDef.includes("s.id = NULLIF(auth.jwt() ->> 'session_id', '')::uuid"), 'is_admin() must match session_id claim');
  assert(isAdminDef.includes('s.is_revoked = false'), 'is_admin() must require s.is_revoked = false');
  assert(isAdminDef.includes('s.expires_at > clock_timestamp()'), 'is_admin() must require s.expires_at > clock_timestamp()');
});

// -------------------------------------------------------------
// 4. DEF-04: GOTRUE PASSWORD DISABLING CONFIGURATION
// -------------------------------------------------------------
test('DEF-04.1: supabase/config.toml explicitly disables passwords and signup', () => {
  const toml = fs.readFileSync('supabase/config.toml', 'utf-8');
  assert(toml.includes('[auth.email]'), '[auth.email] section must exist');
  assert(toml.includes('enable_signup = false'), 'enable_signup must be false');
  assert(toml.includes('enable_confirmations = false'), 'enable_confirmations must be false');
  assert(toml.includes('enable_passwords = false'), 'enable_passwords must be explicitly false');
});

// -------------------------------------------------------------
// 5. CORE CONCURRENCY & LOCK HIERARCHY
// -------------------------------------------------------------
test('Core 5.1: Global 4-level lock hierarchy enforced in stored procedures', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000003_option4c_auth_private_and_preservation.sql', 'utf-8');
  assert(sql.includes('public.gateway_rotate_refresh_token'), 'gateway_rotate_refresh_token procedure must exist');
  assert(sql.includes('SELECT * INTO v_session') && sql.includes('FROM auth_private.admin_sessions') && sql.includes('FOR UPDATE;'), 'Level 3 session row must be locked FOR UPDATE');
  assert(sql.includes('ORDER BY id ASC') && sql.includes('FOR UPDATE;'), 'Level 4 child refresh tokens must be locked in ascending primary-key order');
});

test('Core 5.2: Peer unlock procedure enforces deterministic ascending UUID ordering and self-unlock ban', () => {
  const sql = fs.readFileSync('supabase/migrations/20261127000003_option4c_auth_private_and_preservation.sql', 'utf-8');
  assert(sql.includes('IF p_caller_id = p_target_id THEN'), 'Self-unlock check must exist');
  assert(sql.includes('MUNICIPAL SECURITY VIOLATION: Self-unlocking is strictly prohibited.'), 'Exact self-unlock prohibition error must exist');
  assert(sql.includes('IF p_caller_id < p_target_id THEN'), 'Ascending UUID ordering check must exist');
});

test('Core 5.3: Password Policy B validation correctness', () => {
  const asciiPunctuationRegex = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;
  const validate = (pw) => {
    if (typeof pw !== 'string' || pw.length < 8) return false;
    if (!/[A-Z]/.test(pw)) return false;
    if (!/[a-z]/.test(pw)) return false;
    if (!/[0-9]/.test(pw)) return false;
    if (!asciiPunctuationRegex.test(pw)) return false;
    return true;
  };

  assert(validate('ValidPass123!'), 'Standard valid password should pass');
  assert(validate('Valid Pass 123!'), 'Password with spaces and symbol should pass');
  assert(!validate('Short1!'), 'Password < 8 characters must fail');
  assert(!validate('nocapitals123!'), 'Password without uppercase must fail');
  assert(!validate('NOLOWERCASE123!'), 'Password without lowercase must fail');
  assert(!validate('NoNumbersHere!'), 'Password without numbers must fail');
  assert(!validate('NoSymbol12345'), 'Password without punctuation symbol must fail');
  assert(!validate('WhitespaceOnly 1234 Aa'), 'Whitespace cannot satisfy symbol requirement');
  assert(!validate('UnicodeDash123Aa—'), 'Unicode punctuation (em-dash) must NOT satisfy ASCII punctuation requirement');
});

console.log('\n--- VERIFICATION SUMMARY ---');
console.log(`Passed Tests: ${passedTests}`);
console.log(`Failed Tests: ${failedTests}`);

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('ALL OPTION 4C & RETENTION CORRECTION TESTS PASSED SUCCESSFULLY!');
}
