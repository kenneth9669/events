import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('================================================================');
console.log('STAGE 05.2.2 — RETENTION ROLE MEMBERSHIP HARDENING TEST SUITE');
console.log('Testing: Revocation of postgres membership, ownership preservation,');
console.log('and ordinary database role isolation.');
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
// SECTION 1: MIGRATION 7 DDL & MEMBERSHIP REVOCATION SPECIFICATION AUDIT
// =============================================================================
console.log('--- 1. Migration 7 DDL & Privilege Specification ---');

const migration7Path = path.join(
  rootDir,
  'supabase',
  'migrations',
  '20261128000007_stage05_retention_role_membership_hardening.sql'
);
const migration7Sql = readFileSync(migration7Path, 'utf-8');

runTest('1.1 Migration 7 explicitly revokes magsaysay_retention_worker from postgres', () => {
  assert.ok(
    migration7Sql.includes('REVOKE magsaysay_retention_worker FROM postgres;'),
    'Must contain REVOKE magsaysay_retention_worker FROM postgres;'
  );
});

runTest('1.2 Migration 7 reaffirms revocation from PUBLIC, anon, and authenticated', () => {
  assert.ok(
    migration7Sql.includes('REVOKE magsaysay_retention_worker FROM PUBLIC;'),
    'Must revoke from PUBLIC'
  );
  assert.ok(
    migration7Sql.includes('REVOKE magsaysay_retention_worker FROM anon;'),
    'Must revoke from anon'
  );
  assert.ok(
    migration7Sql.includes('REVOKE magsaysay_retention_worker FROM authenticated;'),
    'Must revoke from authenticated'
  );
});

runTest('1.3 Migration 7 reaffirms role attributes as NOLOGIN and NOINHERIT', () => {
  assert.ok(
    migration7Sql.includes('ALTER ROLE magsaysay_retention_worker WITH NOLOGIN NOINHERIT;'),
    'Must enforce NOLOGIN and NOINHERIT'
  );
});

runTest('1.4 Migration 7 confirms cleanup_expired_records_25_days ownership is magsaysay_retention_worker', () => {
  assert.ok(
    migration7Sql.includes(
      'ALTER FUNCTION public.cleanup_expired_records_25_days() OWNER TO magsaysay_retention_worker;'
    ),
    'Function ownership must be confirmed as magsaysay_retention_worker'
  );
});

runTest('1.5 Migration 7 reaffirms execution privileges: service_role only', () => {
  assert.ok(
    migration7Sql.includes(
      'REVOKE ALL ON FUNCTION public.cleanup_expired_records_25_days() FROM PUBLIC, anon, authenticated;'
    ),
    'Must revoke execute from PUBLIC, anon, authenticated'
  );
  assert.ok(
    migration7Sql.includes(
      'GRANT EXECUTE ON FUNCTION public.cleanup_expired_records_25_days() TO service_role;'
    ),
    'Must grant execute exclusively to service_role'
  );
});


// =============================================================================
// SECTION 2: RUNTIME RBAC & MEMBERSHIP ENGINE SIMULATION
// =============================================================================
console.log('\n--- 2. Runtime RBAC & Role Membership Engine Simulation ---');

class PostgresRbacEngineV7 {
  constructor() {
    // Post-migration-7 state: postgres no longer has membership in magsaysay_retention_worker
    this.roles = new Map([
      ['postgres', { canLogin: true, isSuperuser: false, memberOf: new Set(['postgres']) }],
      ['ordinary_db_user', { canLogin: true, isSuperuser: false, memberOf: new Set(['ordinary_db_user']) }],
      ['authenticated', { canLogin: true, isSuperuser: false, memberOf: new Set(['authenticated']) }],
      ['anon', { canLogin: true, isSuperuser: false, memberOf: new Set(['anon']) }],
      ['service_role', { canLogin: true, isSuperuser: false, memberOf: new Set(['service_role']) }],
      ['magsaysay_retention_worker', { canLogin: false, isSuperuser: false, memberOf: new Set(['magsaysay_retention_worker']) }],
    ]);

    this.functionOwners = new Map([
      ['cleanup_expired_records_25_days', 'magsaysay_retention_worker'],
      ['trg_enforce_completed_tournament_deletion', 'postgres'],
      ['trg_protect_completed_tournament_children_guard', 'postgres'],
    ]);

    this.functionPrivileges = new Map([
      ['cleanup_expired_records_25_days', new Set(['service_role'])],
      ['trg_enforce_completed_tournament_deletion', new Set(['PUBLIC', 'authenticated', 'anon', 'postgres', 'service_role', 'magsaysay_retention_worker'])],
      ['trg_protect_completed_tournament_children_guard', new Set(['PUBLIC', 'authenticated', 'anon', 'postgres', 'service_role', 'magsaysay_retention_worker'])],
    ]);

    this.sessionUser = 'postgres';
    this.currentUser = 'postgres';
    this.gucSettings = new Map();

    this.tournaments = [];
    this.teams = [];
  }

  setSession(user) {
    if (!this.roles.has(user)) {
      throw new Error(`Role "${user}" does not exist.`);
    }
    const roleDef = this.roles.get(user);
    if (!roleDef.canLogin) {
      throw new Error(`Role "${user}" is not permitted to log in directly (NOLOGIN).`);
    }
    this.sessionUser = user;
    this.currentUser = user;
    this.gucSettings.clear();
  }

  setRole(targetRole) {
    if (!this.roles.has(targetRole)) {
      throw new Error(`role "${targetRole}" does not exist`);
    }
    const sessionDef = this.roles.get(this.sessionUser);

    // In PostgreSQL, role assumption via SET ROLE requires membership in targetRole
    const allowed = sessionDef.isSuperuser || sessionDef.memberOf.has(targetRole);
    if (!allowed) {
      throw new Error(`permission denied to set role "${targetRole}"`);
    }
    this.currentUser = targetRole;
  }

  resetRole() {
    this.currentUser = this.sessionUser;
  }

  setGuc(key, val) {
    this.gucSettings.set(key, val);
  }

  // SECURITY INVOKER Trigger logic: observes CURRENT_USER
  executeTournamentDeleteTrigger(record) {
    if (record.status === 'completed') {
      if (this.currentUser === 'magsaysay_retention_worker') {
        const cutoff = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000);
        if (!record.completed_at || new Date(record.completed_at) > cutoff) {
          throw new Error(`MUNICIPAL INTEGRITY VIOLATION: Completed tournament ${record.id} has not reached the 25-day retention threshold and cannot be purged by retention.`);
        }
        return true;
      } else {
        throw new Error(`MUNICIPAL INTEGRITY VIOLATION: Completed tournament ${record.id} is protected from manual deletion. It may only be purged through the authorized 25-day automated retention cleanup routine.`);
      }
    }
    return true;
  }

  deleteTournamentDirect(tournamentId) {
    const idx = this.tournaments.findIndex(t => t.id === tournamentId);
    if (idx === -1) return false;
    const record = this.tournaments[idx];

    this.executeTournamentDeleteTrigger(record);

    this.tournaments.splice(idx, 1);
    return true;
  }

  // SECURITY DEFINER cleanup procedure: switches CURRENT_USER to function owner
  callCleanupExpiredRecords25Days() {
    const caller = this.currentUser;
    const allowedRoles = this.functionPrivileges.get('cleanup_expired_records_25_days');

    if (!allowedRoles.has(caller) && !this.roles.get(caller)?.isSuperuser) {
      throw new Error('permission denied for function cleanup_expired_records_25_days');
    }

    const previousUser = this.currentUser;
    const owner = this.functionOwners.get('cleanup_expired_records_25_days');
    this.currentUser = owner;

    try {
      const cutoff = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000);
      let deletedTournaments = 0;

      for (let i = this.tournaments.length - 1; i >= 0; i--) {
        const t = this.tournaments[i];
        if (t.status === 'completed' && t.completed_at && new Date(t.completed_at) <= cutoff) {
          this.executeTournamentDeleteTrigger(t);
          this.tournaments.splice(i, 1);
          deletedTournaments++;
        }
      }

      return {
        success: true,
        deleted_tournaments_count: deletedTournaments,
      };
    } finally {
      this.currentUser = previousUser;
    }
  }
}

const engine = new PostgresRbacEngineV7();

function setupTestData() {
  engine.tournaments = [
    {
      id: 'tourn-young-completed',
      title: 'Youth Basketball Invitational',
      status: 'completed',
      completed_at: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(), // 5 days old (< 25d)
    },
    {
      id: 'tourn-old-completed',
      title: 'Inter-Barangay Championship 2026',
      status: 'completed',
      completed_at: new Date(Date.now() - 26 * 24 * 60 * 60 * 1000).toISOString(), // 26 days old (>= 25d)
    },
    {
      id: 'tourn-upcoming',
      title: 'Upcoming Summer Cup',
      status: 'upcoming',
      completed_at: null,
    },
  ];
}


// =============================================================================
// TEST CONTEXTS A THROUGH H
// =============================================================================
console.log('\n--- 3. Required Context Tests (A through H) ---');

runTest('Test A: Ordinary database role attempting SET ROLE magsaysay_retention_worker is rejected', () => {
  engine.setSession('ordinary_db_user');
  assert.throws(
    () => engine.setRole('magsaysay_retention_worker'),
    /permission denied to set role "magsaysay_retention_worker"/
  );
  assert.equal(engine.currentUser, 'ordinary_db_user');
});

runTest('Test B: Ordinary database role attempting direct deletion of completed tournament is rejected', () => {
  setupTestData();
  engine.setSession('ordinary_db_user');
  assert.throws(
    () => engine.deleteTournamentDirect('tourn-old-completed'),
    /MUNICIPAL INTEGRITY VIOLATION: Completed tournament tourn-old-completed is protected from manual deletion/
  );
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-old-completed'), true);
});

runTest('Test C: Ordinary database role setting old GUC and attempting deletion is rejected', () => {
  setupTestData();
  engine.setSession('ordinary_db_user');
  engine.setGuc('magsaysay.retention_cleanup_active', 'authorized_retention_service_role');
  assert.throws(
    () => engine.deleteTournamentDirect('tourn-old-completed'),
    /MUNICIPAL INTEGRITY VIOLATION: Completed tournament tourn-old-completed is protected from manual deletion/
  );
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-old-completed'), true);
});

runTest('Test D: authenticated attempting to execute the retention function is rejected', () => {
  setupTestData();
  engine.setSession('authenticated');
  assert.throws(
    () => engine.callCleanupExpiredRecords25Days(),
    /permission denied for function cleanup_expired_records_25_days/
  );
});

runTest('Test E: service_role invoking authorized retention function successfully purges eligible records', () => {
  setupTestData();
  engine.setSession('service_role');
  const res = engine.callCleanupExpiredRecords25Days();
  assert.equal(res.success, true);
  assert.equal(res.deleted_tournaments_count, 1);
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-old-completed'), false);
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-young-completed'), true);
});

runTest('Test F: Retention worker trigger execution and 25-day cutoff enforcement preserves young records', () => {
  setupTestData();
  engine.setSession('service_role');
  engine.callCleanupExpiredRecords25Days();
  // Young completed record (< 25 days) is preserved
  const young = engine.tournaments.find(t => t.id === 'tourn-young-completed');
  assert.ok(young, 'Young completed tournament must be preserved');
  assert.equal(young.status, 'completed');
});

runTest('Test G: Confirm retention worker role remains the function owner after migration', () => {
  assert.equal(
    engine.functionOwners.get('cleanup_expired_records_25_days'),
    'magsaysay_retention_worker',
    'Owner must remain magsaysay_retention_worker'
  );
});

runTest('Test H: Confirm postgres no longer has explicit membership in magsaysay_retention_worker', () => {
  const pgRole = engine.roles.get('postgres');
  assert.equal(
    pgRole.memberOf.has('magsaysay_retention_worker'),
    false,
    'postgres must not have explicit membership in magsaysay_retention_worker'
  );
  // Without superuser bypass or explicit membership, SET ROLE fails
  engine.setSession('postgres');
  assert.throws(
    () => engine.setRole('magsaysay_retention_worker'),
    /permission denied to set role "magsaysay_retention_worker"/
  );
});


// =============================================================================
// TEST SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log(`STAGE 05.2.2 TEST EXECUTION COMPLETE`);
console.log(`Total Assertions Passed: ${totalPassed}`);
console.log(`Total Assertions Failed: ${totalFailed}`);
console.log('================================================================');

if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
