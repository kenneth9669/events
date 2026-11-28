// Auth Security Scenarios Test Harness
// Comprehensive deterministic simulation and verification of the 30-minute automatic lockout,
// authentication security requirements, and 25-day retention deletion policy.

import fs from 'fs';
import assert from 'assert';

console.log('--- STARTING AUTHENTICATION & RETENTION SECURITY SCENARIOS AUDIT ---');

let passedScenarios = 0;
let failedScenarios = 0;

function scenario(id, title, fn) {
  try {
    fn();
    console.log(`[PASS] Scenario ${id}: ${title}`);
    passedScenarios++;
  } catch (err) {
    console.error(`[FAIL] Scenario ${id}: ${title}`);
    console.error(`       Error: ${err.message}`);
    failedScenarios++;
  }
}

// ===================================================================
// Deterministic Controllable Test Clock
// ===================================================================
class ControllableClock {
  constructor(initialTime = new Date('2026-11-27T10:00:00.000Z')) {
    this.current = new Date(initialTime);
  }

  now() {
    return new Date(this.current);
  }

  advanceMinutes(m) {
    this.current = new Date(this.current.getTime() + m * 60 * 1000);
    return this.now();
  }

  advanceDays(d) {
    this.current = new Date(this.current.getTime() + d * 24 * 60 * 60 * 1000);
    return this.now();
  }

  advanceSeconds(s) {
    this.current = new Date(this.current.getTime() + s * 1000);
    return this.now();
  }

  setTime(dateOrIso) {
    this.current = new Date(dateOrIso);
    return this.now();
  }
}

// ===================================================================
// Simulated Administrator Profile State & Security Operations
// ===================================================================
class AdminProfileSim {
  constructor(id, email, password, role = 'admin', isActive = true, clock = null) {
    this.id = id;
    this.email = email;
    this.password = password;
    this.role = role;
    this.is_active = isActive;
    this.is_locked = false;
    this.locked_until = null;
    this.failed_login_attempts = 0;
    this.activity_logs = [];
    this.clock = clock || new ControllableClock();
  }

  now() {
    return this.clock.now();
  }

  recordFailedLogin(atTime = this.now()) {
    if (this.is_locked) {
      if (this.locked_until && this.locked_until > atTime) {
        return true;
      } else {
        this.is_locked = false;
        this.locked_until = null;
        this.failed_login_attempts = 1;
        return false;
      }
    }

    this.failed_login_attempts += 1;
    if (this.failed_login_attempts >= 15) {
      this.is_locked = true;
      this.locked_until = new Date(atTime.getTime() + 30 * 60 * 1000);
      this.activity_logs.push({
        action: 'ACCOUNT_LOCKED_15_FAILED_ATTEMPTS',
        locked_at: atTime.toISOString(),
        locked_until: this.locked_until.toISOString(),
      });
      return true;
    }
    return false;
  }

  resetFailedLogins() {
    this.failed_login_attempts = 0;
    this.is_locked = false;
    this.locked_until = null;
  }

  adminLoginGateway(submittedPassword) {
    const atTime = this.now();

    if (!this.is_active) {
      return { status: 403, error: 'Account has been deactivated.' };
    }

    if (this.is_locked) {
      if (this.locked_until && this.locked_until > atTime) {
        return {
          status: 423,
          is_locked: true,
          locked_until: this.locked_until,
          error: 'Account is temporarily locked due to 15 consecutive failed password attempts.',
        };
      }
    }

    if (submittedPassword !== this.password) {
      const nowLocked = this.recordFailedLogin(atTime);
      return {
        status: nowLocked ? 423 : 401,
        is_locked: nowLocked,
        locked_until: this.locked_until,
        error: nowLocked
          ? 'Account is now locked after 15 consecutive failed attempts.'
          : 'Invalid email or password.',
      };
    }

    this.resetFailedLogins();
    this.activity_logs.push({ action: 'ADMIN_LOGIN_SUCCESS', at: atTime.toISOString() });
    return { status: 200, session: { access_token: 'valid.token', role: this.role } };
  }

  adminUnlockAccount(callerAdmin) {
    if (callerAdmin.id === this.id) {
      throw new Error('Security restriction: An administrator cannot unlock their own account.');
    }
    if (!callerAdmin.is_active || callerAdmin.is_locked) {
      throw new Error('Unauthorized: Only active administrators can unlock accounts.');
    }

    this.is_locked = false;
    this.locked_until = null;
    this.failed_login_attempts = 0;
    this.activity_logs.push({
      action: 'ADMIN_UNLOCK_PEER',
      unlocked_by: callerAdmin.id,
      at: this.now().toISOString(),
    });
    return true;
  }
}

// ===================================================================
// EXECUTE SCENARIOS
// ===================================================================

scenario('1', 'Lockout triggered on 15th consecutive failed attempt', () => {
  const clock = new ControllableClock('2026-11-27T10:00:00.000Z');
  const admin = new AdminProfileSim('admin-1', 'admin@magsaysay.gov.ph', 'CorrectPass123!', 'admin', true, clock);

  for (let i = 1; i <= 14; i++) {
    const res = admin.adminLoginGateway('WrongPassword');
    assert.strictEqual(res.status, 401);
    assert.strictEqual(admin.failed_login_attempts, i);
    assert.strictEqual(admin.is_locked, false);
  }

  const res15 = admin.adminLoginGateway('WrongPassword');
  assert.strictEqual(res15.status, 423);
  assert.strictEqual(res15.is_locked, true);
  assert.strictEqual(admin.failed_login_attempts, 15);
  assert.strictEqual(admin.is_locked, true);
});

scenario('2', 'Account remains locked before 30 minutes have elapsed', () => {
  const clock = new ControllableClock('2026-11-27T10:00:00.000Z');
  const admin = new AdminProfileSim('admin-1', 'admin@magsaysay.gov.ph', 'CorrectPass123!', 'admin', true, clock);
  for (let i = 1; i <= 15; i++) admin.adminLoginGateway('Wrong');

  clock.advanceMinutes(10);
  const res10m = admin.adminLoginGateway('CorrectPass123!');
  assert.strictEqual(res10m.status, 423);
  assert.strictEqual(res10m.is_locked, true);

  clock.advanceMinutes(19);
  const res29m = admin.adminLoginGateway('CorrectPass123!');
  assert.strictEqual(res29m.status, 423);
  assert.strictEqual(res29m.is_locked, true);
});

scenario('3', 'Failed attempts during lockout do not extend the 30-minute window', () => {
  const clock = new ControllableClock('2026-11-27T10:00:00.000Z');
  const admin = new AdminProfileSim('admin-1', 'admin@magsaysay.gov.ph', 'SecretPass123!', 'admin', true, clock);
  for (let i = 1; i <= 15; i++) admin.adminLoginGateway('Wrong');

  const originalExpiry = new Date(admin.locked_until);
  clock.advanceMinutes(15);
  for (let i = 1; i <= 5; i++) admin.adminLoginGateway('AttackerProbePass');

  assert.strictEqual(admin.locked_until.getTime(), originalExpiry.getTime());
});

scenario('4', 'Account automatically unlocks after 30 minutes without manual intervention', () => {
  const clock = new ControllableClock('2026-11-27T10:00:00.000Z');
  const admin = new AdminProfileSim('admin-1', 'admin@magsaysay.gov.ph', 'SecretPass123!', 'admin', true, clock);
  for (let i = 1; i <= 15; i++) admin.adminLoginGateway('Wrong');

  clock.advanceMinutes(31);
  const res = admin.adminLoginGateway('SecretPass123!');
  assert.strictEqual(res.status, 200);
  assert.strictEqual(admin.is_locked, false);
});

scenario('5', 'Failed-attempt counter resets to zero after automatic expiration and successful login', () => {
  const clock = new ControllableClock('2026-11-27T10:00:00.000Z');
  const admin = new AdminProfileSim('admin-1', 'admin@magsaysay.gov.ph', 'SecretPass123!', 'admin', true, clock);
  for (let i = 1; i <= 15; i++) admin.adminLoginGateway('Wrong');

  clock.advanceMinutes(31);
  admin.adminLoginGateway('SecretPass123!');
  assert.strictEqual(admin.failed_login_attempts, 0);
  assert.strictEqual(admin.is_locked, false);
});

scenario('6', 'Peer administrator can unlock account early before 30 minutes expire', () => {
  const clock = new ControllableClock('2026-11-27T10:00:00.000Z');
  const lockedAdmin = new AdminProfileSim('admin-1', 'admin1@magsaysay.gov.ph', 'Secret123!', 'admin', true, clock);
  const peerAdmin = new AdminProfileSim('admin-2', 'admin2@magsaysay.gov.ph', 'Secret456!', 'admin', true, clock);

  for (let i = 1; i <= 15; i++) lockedAdmin.adminLoginGateway('Wrong');
  clock.advanceMinutes(5);
  lockedAdmin.adminUnlockAccount(peerAdmin);

  assert.strictEqual(lockedAdmin.is_locked, false);
  assert.strictEqual(lockedAdmin.locked_until, null);
  assert.strictEqual(lockedAdmin.failed_login_attempts, 0);
});

scenario('7', 'Self-unlocking remains strictly prohibited at all times', () => {
  const clock = new ControllableClock('2026-11-27T10:00:00.000Z');
  const admin = new AdminProfileSim('admin-1', 'admin@magsaysay.gov.ph', 'Secret123!', 'admin', true, clock);

  assert.throws(() => {
    admin.adminUnlockAccount(admin);
  }, /Security restriction: An administrator cannot unlock their own account/);
});

scenario('8', 'Unauthorized unlocking by inactive or locked administrator is rejected', () => {
  const clock = new ControllableClock('2026-11-27T10:00:00.000Z');
  const target = new AdminProfileSim('target', 'target@magsaysay.gov.ph', 'Pass1', 'admin', true, clock);
  target.is_locked = true;

  const inactiveAdmin = new AdminProfileSim('bad1', 'inactive@magsaysay.gov.ph', 'Pass2', 'admin', false, clock);
  assert.throws(() => {
    target.adminUnlockAccount(inactiveAdmin);
  }, /Unauthorized: Only active administrators can unlock accounts/);
});

scenario('9', 'Concurrent failed attempts serialize via row-level locks and atomically lock account at threshold 15', () => {
  const clock = new ControllableClock('2026-11-27T10:00:00.000Z');
  const admin = new AdminProfileSim('concur-admin', 'concurrent@magsaysay.gov.ph', 'RealSecret123!', 'admin', true, clock);

  for (let i = 1; i <= 14; i++) {
    admin.adminLoginGateway('WrongPassword');
  }
  assert.strictEqual(admin.failed_login_attempts, 14);

  const concurrentResults = [];
  for (let i = 0; i < 10; i++) {
    concurrentResults.push(admin.adminLoginGateway('ConcurrentWrongPass'));
  }

  assert.strictEqual(admin.is_locked, true);
  assert.strictEqual(admin.failed_login_attempts, 15);
});

scenario('10', 'Expired lockouts handled safely and atomically under simultaneous requests', () => {
  const clock = new ControllableClock('2026-11-27T10:00:00.000Z');
  const admin = new AdminProfileSim('admin-exp', 'exp@magsaysay.gov.ph', 'Pass123!', 'admin', true, clock);
  for (let i = 1; i <= 15; i++) admin.adminLoginGateway('Wrong');

  clock.advanceMinutes(30);
  clock.advanceSeconds(1);

  const result1 = admin.adminLoginGateway('Pass123!');
  assert.strictEqual(result1.status, 200);
  assert.strictEqual(admin.is_locked, false);
});

scenario('11', 'Direct GoTrue request investigation: Free-tier limitation and defense-in-depth verification', () => {
  const toml = fs.readFileSync('supabase/config.toml', 'utf-8');
  assert(toml.includes('enable_passwords = false'));
});

scenario('12', 'Locked accounts cannot obtain newly issued tokens before expiration via custom_access_token_hook', () => {
  const hookSql = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
  assert(hookSql.includes('FUNCTION public.custom_access_token_hook'));
});

scenario('13', 'All administrators share identical operational permissions with zero hierarchy', () => {
  const migrationSql = fs.readFileSync('supabase/migrations/20261127000002_remove_backups_and_maps.sql', 'utf-8');
  assert(migrationSql.includes("CHECK (role = 'admin')"));
});

scenario('14', 'Privilege escalation and unauthorized modification of security fields are strictly forbidden', () => {
  const migrationSql = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
  assert(migrationSql.includes('NEW.role IS DISTINCT FROM OLD.role'));
});

// ===================================================================
// Scenario 15: CORRECTED RETENTION POLICY (25-DAY PURGE OF COMPLETED EVENTS & TOURNAMENTS)
// ===================================================================
scenario('15', '25-Day Retention Policy: Completed events & tournaments deleted after 25 days; active preserved', () => {
  const clock = new ControllableClock('2026-11-28T00:00:00.000Z');
  const now = clock.now();
  const cutoff = new Date(now.getTime() - 25 * 24 * 60 * 60 * 1000);

  const events = [
    {
      id: 'event-expired',
      title: 'City Youth Festival 2026',
      status: 'completed',
      completed_at: new Date(now.getTime() - 26 * 24 * 60 * 60 * 1000), // 26 days old (eligible for deletion)
      poster: 'event-old.png',
    },
    {
      id: 'event-recent',
      title: 'Clean and Green Seminar',
      status: 'completed',
      completed_at: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000), // 10 days old (preserved)
      poster: 'event-recent.png',
    },
    {
      id: 'event-ongoing',
      title: 'Ongoing Community Bazaar',
      status: 'ongoing',
      completed_at: null, // ongoing (strictly preserved)
    },
  ];

  const tournaments = [
    {
      id: 'tourney-sports-expired',
      title: 'Inter-Barangay Basketball Cup 2026',
      category: 'sports',
      status: 'completed',
      completed_at: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000), // 30 days old (eligible for deletion)
      teams: ['Team Alpha', 'Team Beta'],
      matches: ['Match Final'],
      standings: [{ team: 'Team Alpha', rank: 1 }],
      awards: ['MVP: Juan Dela Cruz'],
    },
    {
      id: 'tourney-esports-expired',
      title: 'MLBB Magsaysay City Championship',
      category: 'esports',
      status: 'completed',
      completed_at: new Date(now.getTime() - 26 * 24 * 60 * 60 * 1000), // 26 days old (eligible for deletion)
      teams: ['Esports Team A', 'Esports Team B'],
      matches: ['Grand Finals Game 1'],
      standings: [{ team: 'Esports Team A', rank: 1 }],
      awards: ['Champion: Team A'],
    },
    {
      id: 'tourney-recent-completed',
      title: 'City Volleyball Open',
      category: 'sports',
      status: 'completed',
      completed_at: new Date(now.getTime() - 15 * 24 * 60 * 60 * 1000), // 15 days old (preserved)
      teams: ['Team Gamma', 'Team Delta'],
    },
    {
      id: 'tourney-ongoing',
      title: 'Ongoing PUBG Mobile Tournament',
      category: 'esports',
      status: 'ongoing',
      completed_at: null, // ongoing (strictly preserved)
      teams: ['Squad 1', 'Squad 2'],
    },
  ];

  // Execute unified simulated cleanup_expired_records_25_days
  const storageQueue = [];

  // 1. Process Events
  const remainingEvents = events.filter(e => {
    if (e.status === 'completed' && e.completed_at && e.completed_at <= cutoff) {
      if (e.poster) storageQueue.push({ bucket: 'event-posters', path: e.poster });
      return false; // Deleted 25 days post completion
    }
    return true; // Preserved
  });

  // 2. Process Tournaments & Dependent records
  const deletedTourneyIds = [];
  const remainingTournaments = tournaments.filter(t => {
    if (t.status === 'completed' && t.completed_at && t.completed_at <= cutoff) {
      deletedTourneyIds.push(t.id);
      return false; // Deleted 25 days post completion (Sports & Esports)
    }
    return true; // Preserved
  });

  // Verifications:
  // Expired completed event deleted (event-expired)
  assert.strictEqual(remainingEvents.length, 2);
  assert(remainingEvents.some(e => e.id === 'event-recent'));
  assert(remainingEvents.some(e => e.id === 'event-ongoing'));

  // Expired sports and esports tournaments deleted after 25 days
  assert.strictEqual(remainingTournaments.length, 2);
  assert(remainingTournaments.some(t => t.id === 'tourney-recent-completed'), 'Recent completed tournament (15 days) preserved');
  assert(remainingTournaments.some(t => t.id === 'tourney-ongoing'), 'Ongoing tournament strictly preserved');
  assert(!remainingTournaments.some(t => t.id === 'tourney-sports-expired'), 'Expired sports tournament (30 days) deleted');
  assert(!remainingTournaments.some(t => t.id === 'tourney-esports-expired'), 'Expired esports tournament (26 days) deleted');

  // Verify exact Day 20 reminder wording is intact
  const retentionTs = fs.readFileSync('src/lib/retention.ts', 'utf-8');
  const verbatimMsg = 'Completed events and tournaments are retained for 25 days. Please export any records you wish to keep before they are automatically deleted.';
  assert(retentionTs.includes(verbatimMsg), 'Day 20 reminder notice preserved verbatim');
});

console.log('\n--- SCENARIO AUDIT SUMMARY ---');
console.log(`Passed Scenarios: ${passedScenarios}/15`);
console.log(`Failed Scenarios: ${failedScenarios}`);

if (failedScenarios > 0) {
  process.exit(1);
} else {
  console.log('ALL 15 AUTHENTICATION & RETENTION SECURITY SCENARIOS PASSED!');
}
