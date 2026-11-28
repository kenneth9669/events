import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('================================================================');
console.log('STAGE 05.2 — RETENTION AUTHORIZATION SECURITY HARDENING TEST SUITE');
console.log('Testing: Restricted Retention Role, SECURITY INVOKER Trigger, Role Isolation');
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
// SECTION 1: MIGRATION SPECIFICATION & DDL INTEGRITY AUDIT
// =============================================================================
console.log('--- 1. Migration DDL & Privilege Specification ---');

const migration6Path = path.join(rootDir, 'supabase', 'migrations', '20261128000006_stage05_retention_hardening.sql');
const migration6Sql = readFileSync(migration6Path, 'utf-8');

runTest('1.1 Dedicated restricted retention worker role is created with NOLOGIN NOINHERIT', () => {
  assert.ok(
    migration6Sql.includes("CREATE ROLE magsaysay_retention_worker WITH NOLOGIN NOINHERIT"),
    'Must define magsaysay_retention_worker with NOLOGIN and NOINHERIT'
  );
  assert.ok(
    migration6Sql.includes("REVOKE magsaysay_retention_worker FROM PUBLIC"),
    'Must revoke role from PUBLIC'
  );
  assert.ok(
    migration6Sql.includes("REVOKE magsaysay_retention_worker FROM anon"),
    'Must revoke role from anon'
  );
  assert.ok(
    migration6Sql.includes("REVOKE magsaysay_retention_worker FROM authenticated"),
    'Must revoke role from authenticated'
  );
});

runTest('1.2 Minimal table privileges and explicit RLS policies are granted to retention role', () => {
  assert.ok(
    migration6Sql.includes("GRANT USAGE ON SCHEMA public TO magsaysay_retention_worker;"),
    'Must grant schema usage'
  );
  assert.ok(
    migration6Sql.includes("GRANT SELECT, DELETE ON public.tournaments TO magsaysay_retention_worker;"),
    'Must grant SELECT, DELETE on tournaments'
  );
  assert.ok(
    migration6Sql.includes("GRANT SELECT, DELETE ON public.teams TO magsaysay_retention_worker;"),
    'Must grant SELECT, DELETE on teams'
  );
  assert.ok(
    migration6Sql.includes('CREATE POLICY "Retention worker delete tournaments" ON public.tournaments FOR DELETE TO magsaysay_retention_worker USING (true);'),
    'Must establish explicit RLS delete policy on tournaments'
  );
});

runTest('1.3 Deletion trigger functions are configured as SECURITY INVOKER with hardened search_path', () => {
  assert.ok(
    migration6Sql.includes("CREATE OR REPLACE FUNCTION public.trg_enforce_completed_tournament_deletion()"),
    'Must define trg_enforce_completed_tournament_deletion'
  );
  assert.ok(
    migration6Sql.includes("SECURITY INVOKER"),
    'Trigger function must be explicitly SECURITY INVOKER'
  );
  assert.ok(
    migration6Sql.includes("SET search_path = ''"),
    'Trigger function must harden search_path'
  );
});

runTest('1.4 Deletion trigger function inspects CURRENT_USER against magsaysay_retention_worker and rejects custom GUCs', () => {
  assert.ok(
    migration6Sql.includes("IF CURRENT_USER = 'magsaysay_retention_worker' THEN"),
    'Trigger must strictly check CURRENT_USER against magsaysay_retention_worker'
  );
  // Trigger should NOT rely on custom setting
  assert.ok(
    !migration6Sql.includes("current_setting('magsaysay.retention_cleanup_active'"),
    'Hardened trigger must NOT trust or query magsaysay.retention_cleanup_active setting'
  );
  assert.ok(
    migration6Sql.includes("MUNICIPAL INTEGRITY VIOLATION: Completed tournament"),
    'Must raise MUNICIPAL INTEGRITY VIOLATION for non-retention roles'
  );
});

runTest('1.5 Child-record deletion trigger guards child tables via CURRENT_USER verification', () => {
  assert.ok(
    migration6Sql.includes("CREATE OR REPLACE FUNCTION public.trg_protect_completed_tournament_children_guard()"),
    'Must define trg_protect_completed_tournament_children_guard'
  );
  assert.ok(
    migration6Sql.includes("IF CURRENT_USER = 'magsaysay_retention_worker' THEN"),
    'Child trigger must strictly check CURRENT_USER against magsaysay_retention_worker'
  );
  assert.ok(
    migration6Sql.includes("trg_protect_teams_deletion_guard"),
    'Teams deletion trigger must be attached'
  );
  assert.ok(
    migration6Sql.includes("trg_protect_matches_deletion_guard"),
    'Matches deletion trigger must be attached'
  );
});

runTest('1.6 cleanup_expired_records_25_days is owned by retention worker and restricted to service_role', () => {
  assert.ok(
    migration6Sql.includes("ALTER FUNCTION public.cleanup_expired_records_25_days() OWNER TO magsaysay_retention_worker;"),
    'cleanup function must be owned by magsaysay_retention_worker'
  );
  assert.ok(
    migration6Sql.includes("REVOKE ALL ON FUNCTION public.cleanup_expired_records_25_days() FROM PUBLIC, anon, authenticated;"),
    'Must revoke execute from PUBLIC, anon, and authenticated'
  );
  assert.ok(
    migration6Sql.includes("GRANT EXECUTE ON FUNCTION public.cleanup_expired_records_25_days() TO service_role;"),
    'Must grant execute exclusively to service_role'
  );
  assert.ok(
    migration6Sql.includes("SECURITY DEFINER"),
    'cleanup function must be SECURITY DEFINER to assume owner role'
  );
});


// =============================================================================
// SECTION 2: RUNTIME POSTGRESQL RBAC & SECURITY DEFINER EXECUTION SIMULATOR
// =============================================================================
console.log('\n--- 2. Runtime RBAC & Trigger Execution Simulation ---');

/**
 * High-fidelity simulator modeling PostgreSQL Role-Based Access Control (RBAC),
 * SECURITY DEFINER privilege switching, SECURITY INVOKER trigger execution,
 * and session state isolation.
 */
class PostgresRbacEngine {
  constructor() {
    this.roles = new Map([
      ['postgres', { canLogin: true, isSuperuser: true, memberOf: new Set(['postgres', 'magsaysay_retention_worker']) }],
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
      ['cleanup_expired_records_25_days', new Set(['service_role', 'postgres'])],
      ['trg_enforce_completed_tournament_deletion', new Set(['PUBLIC', 'authenticated', 'anon', 'postgres', 'service_role', 'magsaysay_retention_worker'])],
      ['trg_protect_completed_tournament_children_guard', new Set(['PUBLIC', 'authenticated', 'anon', 'postgres', 'service_role', 'magsaysay_retention_worker'])],
    ]);

    // Active session state
    this.sessionUser = 'postgres';
    this.currentUser = 'postgres';
    this.gucSettings = new Map();

    // Data stores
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
    const currentDef = this.roles.get(this.currentUser);
    const sessionDef = this.roles.get(this.sessionUser);

    // In Postgres, a user can only SET ROLE to a role they are explicitly a member of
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

  getGuc(key) {
    return this.gucSettings.get(key) || null;
  }

  // Execute SECURITY INVOKER trigger
  executeTournamentDeleteTrigger(record) {
    // SECURITY INVOKER trigger runs with CURRENT_USER of the query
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

  // Execute child deletion trigger
  executeChildDeleteTrigger(table, tournamentRecord) {
    if (tournamentRecord.status === 'completed') {
      if (this.currentUser === 'magsaysay_retention_worker') {
        const cutoff = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000);
        if (!tournamentRecord.completed_at || new Date(tournamentRecord.completed_at) > cutoff) {
          throw new Error(`MUNICIPAL INTEGRITY VIOLATION: Cannot purge child record (${table}) for completed tournament ${tournamentRecord.id} before 25 days retention deadline.`);
        }
        return true;
      } else {
        throw new Error(`MUNICIPAL INTEGRITY VIOLATION: Cannot manually delete child record (${table}) belonging to protected completed tournament ${tournamentRecord.id}.`);
      }
    }
    return true;
  }

  // Ordinary DELETE statement issued directly in SQL / API
  deleteTournamentDirect(tournamentId) {
    const idx = this.tournaments.findIndex(t => t.id === tournamentId);
    if (idx === -1) return false;
    const record = this.tournaments[idx];

    // Trigger fires before delete
    this.executeTournamentDeleteTrigger(record);

    this.tournaments.splice(idx, 1);
    return true;
  }

  // Direct child deletion
  deleteTeamDirect(teamId) {
    const idx = this.teams.findIndex(t => t.id === teamId);
    if (idx === -1) return false;
    const team = this.teams[idx];
    const parent = this.tournaments.find(t => t.id === team.tournament_id);

    if (parent) {
      this.executeChildDeleteTrigger('teams', parent);
    }

    this.teams.splice(idx, 1);
    return true;
  }

  // Call the SECURITY DEFINER function
  callCleanupExpiredRecords25Days() {
    const caller = this.currentUser;
    const allowedRoles = this.functionPrivileges.get('cleanup_expired_records_25_days');

    if (!allowedRoles.has(caller) && !this.roles.get(caller)?.isSuperuser) {
      throw new Error('permission denied for function cleanup_expired_records_25_days');
    }

    // SECURITY DEFINER switches CURRENT_USER to function owner
    const previousUser = this.currentUser;
    const owner = this.functionOwners.get('cleanup_expired_records_25_days');
    this.currentUser = owner;

    try {
      const cutoff = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000);
      let deletedTournaments = 0;
      let deletedTeams = 0;

      // Clean up eligible tournaments and child records
      for (let i = this.tournaments.length - 1; i >= 0; i--) {
        const t = this.tournaments[i];
        if (t.status === 'completed' && t.completed_at && new Date(t.completed_at) <= cutoff) {
          // Trigger checks within function
          this.executeTournamentDeleteTrigger(t);
          this.tournaments.splice(i, 1);
          deletedTournaments++;

          // Delete children
          for (let j = this.teams.length - 1; j >= 0; j--) {
            if (this.teams[j].tournament_id === t.id) {
              this.executeChildDeleteTrigger('teams', t);
              this.teams.splice(j, 1);
              deletedTeams++;
            }
          }
        }
      }

      return {
        success: true,
        deleted_tournaments_count: deletedTournaments,
        deleted_teams_count: deletedTeams,
      };
    } finally {
      // Ensure role is restored on exit (no privilege leak)
      this.currentUser = previousUser;
    }
  }
}

// Instantiate simulator
const engine = new PostgresRbacEngine();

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
    {
      id: 'tourn-ongoing',
      title: 'Ongoing Volleyball League',
      status: 'ongoing',
      completed_at: null,
    },
  ];

  engine.teams = [
    { id: 'team-young', tournament_id: 'tourn-young-completed', name: 'Barangay 1' },
    { id: 'team-old', tournament_id: 'tourn-old-completed', name: 'Barangay 2' },
    { id: 'team-upcoming', tournament_id: 'tourn-upcoming', name: 'Barangay 3' },
  ];
}


// =============================================================================
// CONTEXT A: ORDINARY AUTHENTICATED ADMINISTRATOR
// =============================================================================
console.log('\n--- 3. Context A: Ordinary Authenticated Administrator ---');

runTest('A.1 Administrator cannot delete completed tournament younger than 25 days', () => {
  setupTestData();
  engine.setSession('authenticated');
  assert.throws(
    () => engine.deleteTournamentDirect('tourn-young-completed'),
    /MUNICIPAL INTEGRITY VIOLATION: Completed tournament tourn-young-completed is protected from manual deletion/
  );
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-young-completed'), true);
});

runTest('A.2 Administrator CANNOT delete completed tournament at least 25 days old via direct DELETE', () => {
  setupTestData();
  engine.setSession('authenticated');
  assert.throws(
    () => engine.deleteTournamentDirect('tourn-old-completed'),
    /MUNICIPAL INTEGRITY VIOLATION: Completed tournament tourn-old-completed is protected from manual deletion/
  );
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-old-completed'), true);
});

runTest('A.3 Administrator CAN delete non-completed tournament (upcoming, ongoing)', () => {
  setupTestData();
  engine.setSession('authenticated');
  const resUpcoming = engine.deleteTournamentDirect('tourn-upcoming');
  assert.equal(resUpcoming, true);
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-upcoming'), false);

  const resOngoing = engine.deleteTournamentDirect('tourn-ongoing');
  assert.equal(resOngoing, true);
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-ongoing'), false);
});


// =============================================================================
// CONTEXT B: ORDINARY DATABASE ROLE WITH DIRECT SQL ACCESS (e.g. postgres)
// =============================================================================
console.log('\n--- 4. Context B: Ordinary Database Role with Direct SQL Access ---');

runTest('B.1 Direct SQL session (postgres) cannot delete completed tournament younger than 25 days', () => {
  setupTestData();
  engine.setSession('postgres');
  assert.throws(
    () => engine.deleteTournamentDirect('tourn-young-completed'),
    /MUNICIPAL INTEGRITY VIOLATION: Completed tournament tourn-young-completed is protected from manual deletion/
  );
});

runTest('B.2 Direct SQL session (postgres) CANNOT delete completed tournament >= 25 days old via direct SQL DELETE', () => {
  setupTestData();
  engine.setSession('postgres');
  assert.throws(
    () => engine.deleteTournamentDirect('tourn-old-completed'),
    /MUNICIPAL INTEGRITY VIOLATION: Completed tournament tourn-old-completed is protected from manual deletion/
  );
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-old-completed'), true);
});

runTest('B.3 Direct SQL session CAN delete non-completed tournament', () => {
  setupTestData();
  engine.setSession('postgres');
  assert.equal(engine.deleteTournamentDirect('tourn-upcoming'), true);
});


// =============================================================================
// CONTEXT C: ORDINARY USER MANUALLY SETTING OLD RETENTION GUC
// =============================================================================
console.log('\n--- 5. Context C: User Manually Setting Old Retention GUC ---');

runTest('C.1 User setting magsaysay.retention_cleanup_active CANNOT delete young completed tournament', () => {
  setupTestData();
  engine.setSession('authenticated');
  engine.setGuc('magsaysay.retention_cleanup_active', 'authorized_retention_service_role');
  assert.throws(
    () => engine.deleteTournamentDirect('tourn-young-completed'),
    /MUNICIPAL INTEGRITY VIOLATION: Completed tournament tourn-young-completed is protected from manual deletion/
  );
});

runTest('C.2 User setting magsaysay.retention_cleanup_active CANNOT bypass guard on completed tournament >= 25 days', () => {
  setupTestData();
  engine.setSession('authenticated');
  engine.setGuc('magsaysay.retention_cleanup_active', 'authorized_retention_service_role');
  assert.throws(
    () => engine.deleteTournamentDirect('tourn-old-completed'),
    /MUNICIPAL INTEGRITY VIOLATION: Completed tournament tourn-old-completed is protected from manual deletion/
  );
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-old-completed'), true);
});

runTest('C.3 Direct SQL user (postgres) setting GUC CANNOT bypass guard on completed tournament >= 25 days', () => {
  setupTestData();
  engine.setSession('postgres');
  engine.setGuc('magsaysay.retention_cleanup_active', 'authorized_retention_service_role');
  assert.throws(
    () => engine.deleteTournamentDirect('tourn-old-completed'),
    /MUNICIPAL INTEGRITY VIOLATION: Completed tournament tourn-old-completed is protected from manual deletion/
  );
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-old-completed'), true);
});


// =============================================================================
// CONTEXT D: ORDINARY USER ATTEMPTING SET ROLE TO RETENTION ROLE
// =============================================================================
console.log('\n--- 6. Context D: Attempting SET ROLE to Retention Role ---');

runTest('D.1 Authenticated user attempting SET ROLE magsaysay_retention_worker is denied', () => {
  engine.setSession('authenticated');
  assert.throws(
    () => engine.setRole('magsaysay_retention_worker'),
    /permission denied to set role "magsaysay_retention_worker"/
  );
  assert.equal(engine.currentUser, 'authenticated');
});

runTest('D.2 Anonymous user attempting SET ROLE magsaysay_retention_worker is denied', () => {
  engine.setSession('anon');
  assert.throws(
    () => engine.setRole('magsaysay_retention_worker'),
    /permission denied to set role "magsaysay_retention_worker"/
  );
  assert.equal(engine.currentUser, 'anon');
});

runTest('D.3 Direct login as magsaysay_retention_worker is blocked (NOLOGIN)', () => {
  assert.throws(
    () => engine.setSession('magsaysay_retention_worker'),
    /not permitted to log in directly \(NOLOGIN\)/
  );
});


// =============================================================================
// CONTEXT E: ORDINARY USER ATTEMPTING TO EXECUTE RETENTION FUNCTION
// =============================================================================
console.log('\n--- 7. Context E: Ordinary User Executing Retention Function ---');

runTest('E.1 Authenticated user executing cleanup_expired_records_25_days is rejected with permission denied', () => {
  setupTestData();
  engine.setSession('authenticated');
  assert.throws(
    () => engine.callCleanupExpiredRecords25Days(),
    /permission denied for function cleanup_expired_records_25_days/
  );
});

runTest('E.2 Anonymous user executing cleanup_expired_records_25_days is rejected with permission denied', () => {
  setupTestData();
  engine.setSession('anon');
  assert.throws(
    () => engine.callCleanupExpiredRecords25Days(),
    /permission denied for function cleanup_expired_records_25_days/
  );
});


// =============================================================================
// CONTEXT F: AUTHORIZED RETENTION EXECUTION CONTEXT (service_role)
// =============================================================================
console.log('\n--- 8. Context F: Authorized Retention Execution Context ---');

runTest('F.1 Authorized retention execution purges eligible completed tournament (>= 25 days)', () => {
  setupTestData();
  engine.setSession('service_role');
  const result = engine.callCleanupExpiredRecords25Days();
  assert.equal(result.success, true);
  assert.equal(result.deleted_tournaments_count, 1);
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-old-completed'), false);
});

runTest('F.2 Authorized retention execution PRESERVES ineligible completed tournament (< 25 days)', () => {
  setupTestData();
  engine.setSession('service_role');
  engine.callCleanupExpiredRecords25Days();
  assert.equal(engine.tournaments.some(t => t.id === 'tourn-young-completed'), true);
});

runTest('F.3 Authorized retention execution cascade cleans child records of eligible tournament', () => {
  setupTestData();
  engine.setSession('service_role');
  const result = engine.callCleanupExpiredRecords25Days();
  assert.equal(result.deleted_teams_count, 1);
  assert.equal(engine.teams.some(tm => tm.id === 'team-old'), false);
});

runTest('F.4 Child records of ineligible completed tournament (< 25 days) are protected from manual purge', () => {
  setupTestData();
  engine.setSession('authenticated');
  assert.throws(
    () => engine.deleteTeamDirect('team-young'),
    /MUNICIPAL INTEGRITY VIOLATION: Cannot manually delete child record \(teams\) belonging to protected completed tournament tourn-young-completed/
  );
  assert.equal(engine.teams.some(tm => tm.id === 'team-young'), true);
});

runTest('F.5 Execution role does not leak into subsequent operations', () => {
  setupTestData();
  engine.setSession('service_role');
  assert.equal(engine.currentUser, 'service_role');
  engine.callCleanupExpiredRecords25Days();
  // Ensure CURRENT_USER is restored to service_role, not magsaysay_retention_worker
  assert.equal(engine.currentUser, 'service_role');
  assert.notEqual(engine.currentUser, 'magsaysay_retention_worker');
});


// =============================================================================
// TEST SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log(`STAGE 05.2 TEST EXECUTION COMPLETE`);
console.log(`Total Assertions Passed: ${totalPassed}`);
console.log(`Total Assertions Failed: ${totalFailed}`);
console.log('================================================================');

if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
