// test/provision-admin-test.mjs
// Verification suite for scripts/provision-admin.mjs
// Tests Password Policy B, SHA-256 pre-hashing, Argon2id generation, and environment loading.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  validatePasswordPolicyB,
  sha256Hex,
  hashPasswordArgon2id,
  loadLocalEnvironment,
  ARGON2_CONFIG,
} from '../scripts/provision-admin.mjs';

console.log('--- Testing Administrator Provisioning Script Functions ---');

// 1. Password Policy B Tests
{
  // Test Case: Less than 8 characters
  assert.equal(validatePasswordPolicyB('Ab1!').valid, false);
  assert.equal(validatePasswordPolicyB('Ab1!').reason, 'Password must be at least 8 characters long.');

  // Test Case: Missing uppercase
  assert.equal(validatePasswordPolicyB('magsaysay123!').valid, false);
  assert.equal(validatePasswordPolicyB('magsaysay123!').reason, 'Password must contain at least one uppercase letter (A-Z).');

  // Test Case: Missing lowercase
  assert.equal(validatePasswordPolicyB('MAGSAYSAY123!').valid, false);
  assert.equal(validatePasswordPolicyB('MAGSAYSAY123!').reason, 'Password must contain at least one lowercase letter (a-z).');

  // Test Case: Missing digit
  assert.equal(validatePasswordPolicyB('MagsaysayCity!').valid, false);
  assert.equal(validatePasswordPolicyB('MagsaysayCity!').reason, 'Password must contain at least one numeric digit (0-9).');

  // Test Case: Missing punctuation
  assert.equal(validatePasswordPolicyB('MagsaysayCity2026').valid, false);
  assert.equal(validatePasswordPolicyB('MagsaysayCity2026').reason, 'Password must contain at least one printable ASCII punctuation symbol.');

  // Test Case: Valid conforming passwords
  assert.equal(validatePasswordPolicyB('Magsaysay@City2026').valid, true);
  assert.equal(validatePasswordPolicyB('Admin#2026!Sec').valid, true);
  assert.equal(validatePasswordPolicyB('Str0ng&P@ssw0rd!').valid, true);

  console.log('✔ Password Policy B validation tests PASSED.');
}

// 2. SHA-256 Pre-hashing Tests
{
  const testInput = 'Magsaysay@City2026';
  const prehash = sha256Hex(testInput);
  assert.equal(typeof prehash, 'string');
  assert.equal(prehash.length, 64);
  assert.match(prehash, /^[0-9a-f]{64}$/);
  console.log('✔ SHA-256 pre-hashing tests PASSED.');
}

// 3. Argon2id Modular Crypt Format Tests
{
  const testPrehash = sha256Hex('DummyTestPasswordForVerification#123');
  const argonHash = await hashPasswordArgon2id(testPrehash);

  assert.equal(typeof argonHash, 'string');
  assert.equal(argonHash.startsWith('$argon2id$v=19$m=65536,t=3,p=1$'), true, 'Must produce standard modular crypt prefix');

  // Verify modular format components: $argon2id$v=19$m=65536,t=3,p=1$<salt_b64>$<hash_b64>
  const parts = argonHash.split('$');
  assert.equal(parts.length, 6, 'Modular crypt format must contain exactly 6 dollar-separated segments');
  assert.equal(parts[1], 'argon2id');
  assert.equal(parts[2], 'v=19');
  assert.equal(parts[3], 'm=65536,t=3,p=1');
  assert(parts[4].length >= 20, 'Salt segment must be base64-encoded');
  assert(parts[5].length >= 40, 'Hash segment must be base64-encoded');

  console.log('✔ Argon2id modular crypt format tests PASSED.');
}

// 4. Configuration and Environment Isolation Tests
{
  const gitignore = fs.readFileSync('.gitignore', 'utf8');
  assert(gitignore.includes('.env'), '.gitignore must exclude .env');
  assert(gitignore.includes('.env.*'), '.gitignore must exclude .env.*');
  assert(gitignore.includes('!.env.example'), '.gitignore must preserve .env.example');

  const envExample = fs.readFileSync('.env.example', 'utf8');
  assert(!envExample.includes('SUPABASE_SERVICE_ROLE_KEY='), '.env.example must NOT contain service role key');
  assert(!envExample.includes('service_role'), '.env.example must NOT mention secret service role');

  const env = loadLocalEnvironment();
  assert(typeof env === 'object');
  assert(env.supabaseUrl.length > 0, 'Should locate SUPABASE_URL / VITE_SUPABASE_URL from local environment');

  console.log('✔ Environment isolation & gitignore checks PASSED.');
}

console.log('\n--- All Provisioning Script Tests PASSED Cleanly ---');
