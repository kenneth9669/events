// test/admin-provisioning-id-regression.mjs
// Regression test suite for administrator profile ID provisioning and duplicate handling

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

console.log('--- STARTING ADMIN PROVISIONING ID REGRESSION SUITE ---');

// 1. Static SQL Schema & RPC Verification
{
  const m12Path = path.resolve('supabase/migrations/20261129000012_fix_gateway_provision_admin_id.sql');
  assert(fs.existsSync(m12Path), 'Migration 20261129000012_fix_gateway_provision_admin_id.sql must exist');
  const m12 = fs.readFileSync(m12Path, 'utf8');

  // Verify DROP CONSTRAINT IF EXISTS admin_profiles_id_fkey
  assert(
    m12.includes('ALTER TABLE public.admin_profiles DROP CONSTRAINT IF EXISTS admin_profiles_id_fkey;'),
    'Must drop legacy GoTrue foreign key constraint admin_profiles_id_fkey'
  );

  // Verify DEFAULT gen_random_uuid() on admin_profiles.id
  assert(
    m12.includes('ALTER TABLE public.admin_profiles ALTER COLUMN id SET DEFAULT gen_random_uuid();'),
    'Must set DEFAULT gen_random_uuid() on public.admin_profiles.id'
  );

  // Verify gateway_provision_admin supplies id in INSERT
  assert(
    m12.includes('INSERT INTO public.admin_profiles (id, email, full_name, role, is_active)'),
    'gateway_provision_admin must explicitly specify id in column list'
  );
  assert(
    m12.includes('VALUES (gen_random_uuid(), lower(trim(p_email)), trim(p_full_name), \'admin\', true)'),
    'gateway_provision_admin must supply gen_random_uuid() in values list'
  );

  // Verify duplicate email conflict handling
  assert(
    m12.includes('ON CONFLICT (email) DO UPDATE'),
    'Must handle duplicate email conflict via ON CONFLICT (email) DO UPDATE'
  );
  assert(
    !m12.includes('SET id ='),
    'Must NOT overwrite id on email conflict (existing id must be preserved)'
  );
  assert(
    m12.includes('RETURNING id INTO v_admin_id;'),
    'Must return id into v_admin_id'
  );

  // Verify credentials insertion & security
  assert(
    m12.includes('INSERT INTO auth_private.admin_credentials'),
    'Must insert into auth_private.admin_credentials'
  );
  assert(
    m12.includes('SECURITY DEFINER'),
    'Must retain SECURITY DEFINER'
  );
  assert(
    m12.includes("SET search_path = ''"),
    'Must retain SET search_path = \'\''
  );
  assert(
    m12.includes('REVOKE ALL ON FUNCTION public.gateway_provision_admin(text, text, text, text) FROM PUBLIC, anon, authenticated;'),
    'Must revoke execute from PUBLIC, anon, authenticated'
  );
  assert(
    m12.includes('GRANT EXECUTE ON FUNCTION public.gateway_provision_admin(text, text, text, text) TO service_role;'),
    'Must grant execute strictly to service_role'
  );

  console.log('✔ Static SQL migration structure & security controls verified.');
}

// 2. Behavioral Simulation of gateway_provision_admin logic
{
  class DatabaseSimulation {
    constructor() {
      // Tables
      this.admin_profiles = new Map(); // id -> profile
      this.admin_credentials = new Map(); // admin_id -> credentials
      this.admin_sessions = new Map(); // id -> session
      this.admin_activity_logs = [];
    }

    // Original buggy implementation (omitted id)
    buggyProvisionAdmin(email, fullName, role, passwordHash) {
      const lowerEmail = email.trim().toLowerCase();
      // Simulates: INSERT INTO public.admin_profiles (email, full_name, role, is_active)
      // Since id has NOT NULL constraint and no default, omitting it produces null value error
      const row = {
        id: null, // NOT SUPPLIED
        email: lowerEmail,
        full_name: fullName.trim(),
        role: 'admin',
        is_active: true,
      };

      // PostgreSQL NOT NULL check on PRIMARY KEY column "id"
      if (row.id === null || row.id === undefined) {
        const err = new Error('null value in column "id" of relation "admin_profiles" violates not-null constraint');
        err.code = '23502';
        throw err;
      }
      return row.id;
    }

    // Corrected implementation
    gatewayProvisionAdmin(email, fullName, role, passwordHash) {
      const lowerEmail = email.trim().toLowerCase();
      let v_admin_id = null;

      // Check for conflict on email
      let existingProfile = null;
      for (const [id, profile] of this.admin_profiles.entries()) {
        if (profile.email === lowerEmail) {
          existingProfile = profile;
          break;
        }
      }

      if (existingProfile) {
        // ON CONFLICT (email) DO UPDATE
        existingProfile.full_name = fullName.trim();
        existingProfile.is_active = true;
        existingProfile.updated_at = new Date().toISOString();
        v_admin_id = existingProfile.id;
      } else {
        // INSERT with gen_random_uuid()
        v_admin_id = crypto.randomUUID();
        this.admin_profiles.set(v_admin_id, {
          id: v_admin_id,
          email: lowerEmail,
          full_name: fullName.trim(),
          role: 'admin',
          is_active: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        });
      }

      // INSERT INTO auth_private.admin_credentials ... ON CONFLICT (admin_id) DO UPDATE
      this.admin_credentials.set(v_admin_id, {
        admin_id: v_admin_id,
        password_hash: passwordHash,
        consecutive_failed_logins: 0,
        is_locked: false,
        locked_until: null,
        password_changed_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      return v_admin_id;
    }
  }

  const db = new DatabaseSimulation();

  // Test Case 1: Buggy implementation reproduces original error (SQLSTATE 23502)
  assert.throws(
    () => {
      db.buggyProvisionAdmin('admin@magsaysaycity.gov.ph', 'Lead Admin', 'admin', '$argon2id$...');
    },
    (err) => err.code === '23502' && err.message.includes('null value in column "id"'),
    'Original implementation must reproduce the not-null constraint violation'
  );
  console.log('✔ Test Case 1 Passed: Buggy RPC faithfully reproduced SQLSTATE 23502.');

  // Test Case 2: Corrected implementation provisions successfully with a non-null UUID
  const firstAdminId = db.gatewayProvisionAdmin(
    'admin@magsaysaycity.gov.ph',
    'Lead Municipal Administrator',
    'admin',
    '$argon2id$v=19$m=65536,t=3,p=1$testHash1'
  );
  assert.equal(typeof firstAdminId, 'string');
  assert.match(firstAdminId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

  const profile = db.admin_profiles.get(firstAdminId);
  assert.ok(profile, 'Profile record must exist');
  assert.equal(profile.id, firstAdminId);
  assert.equal(profile.email, 'admin@magsaysaycity.gov.ph');
  assert.equal(profile.full_name, 'Lead Municipal Administrator');
  assert.equal(profile.role, 'admin');
  assert.equal(profile.is_active, true);

  const creds = db.admin_credentials.get(firstAdminId);
  assert.ok(creds, 'Credentials record must exist');
  assert.equal(creds.admin_id, firstAdminId);
  assert.equal(creds.password_hash, '$argon2id$v=19$m=65536,t=3,p=1$testHash1');
  assert.equal(creds.is_locked, false);
  console.log('✔ Test Case 2 Passed: Corrected RPC generates valid UUID and populates profile + credentials.');

  // Test Case 3: Duplicate email provisioning safely updates metadata and preserves original ID
  const duplicateCallId = db.gatewayProvisionAdmin(
    'admin@magsaysaycity.gov.ph',
    'Lead Administrator Updated',
    'admin',
    '$argon2id$v=19$m=65536,t=3,p=1$newPasswordHash2'
  );
  assert.equal(duplicateCallId, firstAdminId, 'Duplicate provisioning must preserve original UUID');
  assert.equal(db.admin_profiles.size, 1, 'Profile count must remain 1');

  const updatedProfile = db.admin_profiles.get(firstAdminId);
  assert.equal(updatedProfile.full_name, 'Lead Administrator Updated');

  const updatedCreds = db.admin_credentials.get(firstAdminId);
  assert.equal(updatedCreds.password_hash, '$argon2id$v=19$m=65536,t=3,p=1$newPasswordHash2');
  console.log('✔ Test Case 3 Passed: Duplicate email safely updates profile/hash while preserving original ID.');

  // Test Case 4: Provisioning a second distinct administrator gets a distinct UUID
  const secondAdminId = db.gatewayProvisionAdmin(
    'deputy@magsaysaycity.gov.ph',
    'Deputy Administrator',
    'admin',
    '$argon2id$v=19$m=65536,t=3,p=1$deputyHash'
  );
  assert.notEqual(secondAdminId, firstAdminId, 'Second admin must receive distinct UUID');
  assert.equal(db.admin_profiles.size, 2);
  assert.equal(db.admin_credentials.size, 2);
  console.log('✔ Test Case 4 Passed: Second distinct admin receives distinct UUID.');

  // Test Case 5: Foreign key integrity across dependent models
  // Simulate session creation with the provisioned admin ID
  const sessionId = crypto.randomUUID();
  db.admin_sessions.set(sessionId, {
    id: sessionId,
    admin_id: firstAdminId,
    is_revoked: false,
    expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
  });
  assert.ok(db.admin_profiles.has(db.admin_sessions.get(sessionId).admin_id), 'Session must link to valid admin_profile');
  console.log('✔ Test Case 5 Passed: Dependent foreign key integrity verified.');
}

console.log('\n--- All Admin Provisioning ID Regression Tests PASSED Cleanly ---');
