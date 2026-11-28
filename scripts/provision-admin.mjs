#!/usr/bin/env node

/**
 * Magsaysay City - Events & Tournament Management System
 * Production Administrator Provisioning Script
 * 
 * Safely provisions the initial municipal administrator account using Option 4C architecture:
 * 1. Reads administrator credentials interactively (never from CLI args or temporary files).
 * 2. Enforces Password Policy B (min 8 chars, uppercase, lowercase, digit, punctuation).
 * 3. Pre-hashes password with SHA-256 and computes approved Argon2id modular crypt hash.
 * 4. Calls the protected PostgreSQL RPC `gateway_provision_admin` via service_role.
 * 5. Plaintext passwords and hashes are never printed, logged, or committed.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Writable } from 'node:stream';
import { createClient } from '@supabase/supabase-js';
import { argon2id } from 'hash-wasm';

// Approved Argon2id Configuration for Magsaysay City (matches gateway-auth.ts)
export const ARGON2_CONFIG = {
  memorySize: 65536, // 64 MiB
  iterations: 3,     // time cost
  parallelism: 1,    // threads
  hashLength: 32,    // 32-byte key
};

/**
 * Validates Password Policy B:
 * - At least 8 characters
 * - At least one uppercase letter [A-Z]
 * - At least one lowercase letter [a-z]
 * - At least one decimal digit [0-9]
 * - At least one printable ASCII punctuation symbol
 */
export function validatePasswordPolicyB(password) {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, reason: 'Password must be at least 8 characters long.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: 'Password must contain at least one uppercase letter (A-Z).' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: 'Password must contain at least one lowercase letter (a-z).' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, reason: 'Password must contain at least one numeric digit (0-9).' };
  }
  const asciiPunctuationRegex = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;
  if (!asciiPunctuationRegex.test(password)) {
    return { valid: false, reason: 'Password must contain at least one printable ASCII punctuation symbol.' };
  }
  return { valid: true };
}

/**
 * Deterministic SHA-256 pre-hash in hex encoding.
 */
export function sha256Hex(input) {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

/**
 * Computes standard Argon2id modular crypt format string for pre-hashed password.
 * Uses a cryptographically secure 16-byte random salt.
 */
export async function hashPasswordArgon2id(prehashedHex, customSalt = null) {
  const salt = customSalt || crypto.randomBytes(16);
  return await argon2id({
    password: prehashedHex,
    salt,
    parallelism: ARGON2_CONFIG.parallelism,
    iterations: ARGON2_CONFIG.iterations,
    memorySize: ARGON2_CONFIG.memorySize,
    hashLength: ARGON2_CONFIG.hashLength,
    outputType: 'encoded',
  });
}

/**
 * Reads local environment variables from process.env or .env.local without exposing them.
 */
export function loadLocalEnvironment() {
  const config = {
    supabaseUrl: process.env.SUPABASE_URL || '',
    serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  };

  const envLocalPath = path.resolve(process.cwd(), '.env.local');
  if (fs.existsSync(envLocalPath)) {
    try {
      const content = fs.readFileSync(envLocalPath, 'utf8');
      for (const line of content.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }

        if (!config.supabaseUrl && (key === 'SUPABASE_URL' || key === 'VITE_SUPABASE_URL')) {
          config.supabaseUrl = val;
        }
        if (!config.serviceRoleKey && key === 'SUPABASE_SERVICE_ROLE_KEY') {
          config.serviceRoleKey = val;
        }
      }
    } catch {
      // Ignore read errors; will prompt if missing
    }
  }

  return config;
}

/**
 * Terminal helper to prompt for text input.
 */
function askQuestion(query) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

/**
 * Terminal helper to prompt for hidden password input (does not echo characters).
 */
function askHidden(query) {
  if (!process.stdin.isTTY) {
    return askQuestion(query);
  }

  return new Promise((resolve) => {
    let muted = false;
    const mutableStdout = new Writable({
      write(chunk, encoding, callback) {
        if (!muted) {
          process.stdout.write(chunk, encoding);
        }
        callback();
      },
    });

    const rl = readline.createInterface({
      input: process.stdin,
      output: mutableStdout,
      terminal: true,
    });

    process.stdout.write(query);
    muted = true;

    rl.question('', (answer) => {
      muted = false;
      process.stdout.write('\n');
      rl.close();
      resolve(answer);
    });
  });
}

/**
 * Main interactive provisioning workflow
 */
async function main() {
  console.log('\n=============================================================');
  console.log('  MAGSAYSAY CITY - INITIAL ADMINISTRATOR PROVISIONING');
  console.log('  Architecture Option 4C (Argon2id + Private Credentials)');
  console.log('=============================================================\n');

  const env = loadLocalEnvironment();

  // 1. Resolve SUPABASE_URL
  let supabaseUrl = env.supabaseUrl;
  if (!supabaseUrl) {
    supabaseUrl = await askQuestion('Enter Supabase Project URL (e.g., https://xyz.supabase.co): ');
  }
  if (!supabaseUrl || !supabaseUrl.startsWith('https://')) {
    console.error('❌ Error: A valid HTTPS Supabase Project URL is required.');
    process.exit(1);
  }

  // 2. Resolve SUPABASE_SERVICE_ROLE_KEY
  let serviceRoleKey = env.serviceRoleKey;
  if (!serviceRoleKey) {
    console.log('\nNotice: SUPABASE_SERVICE_ROLE_KEY was not found in environment.');
    console.log('Enter the secret service_role key (found in Supabase Dashboard -> Settings -> API).');
    serviceRoleKey = await askHidden('Enter Supabase service_role Key: ');
  }
  if (!serviceRoleKey || serviceRoleKey.length < 20) {
    console.error('❌ Error: A valid Supabase service_role secret key is required.');
    process.exit(1);
  }

  // 3. Prompt for Administrator Details
  console.log('\n--- Administrator Account Details ---');
  const email = await askQuestion('Administrator Email: ');
  if (!email || !email.includes('@') || !email.includes('.')) {
    console.error('❌ Error: A valid email address is required.');
    process.exit(1);
  }

  const fullName = await askQuestion('Administrator Full Name: ');
  if (!fullName) {
    console.error('❌ Error: Full name is required.');
    process.exit(1);
  }

  // 4. Prompt for Password and Validate Policy B
  console.log('\n--- Password Requirements (Policy B) ---');
  console.log(' • Minimum 8 characters');
  console.log(' • At least 1 uppercase letter (A-Z)');
  console.log(' • At least 1 lowercase letter (a-z)');
  console.log(' • At least 1 decimal digit (0-9)');
  console.log(' • At least 1 printable ASCII punctuation symbol (!@#$%^&*...)');

  const password = await askHidden('\nEnter Administrator Password: ');
  const policyCheck = validatePasswordPolicyB(password);
  if (!policyCheck.valid) {
    console.error(`\n❌ Password Policy Violation: ${policyCheck.reason}`);
    process.exit(1);
  }

  const confirmPassword = await askHidden('Confirm Administrator Password: ');
  if (password !== confirmPassword) {
    console.error('\n❌ Error: Passwords do not match.');
    process.exit(1);
  }

  // 5. Compute SHA-256 pre-hash and Argon2id modular crypt string
  console.log('\nGenerating cryptographically secure salt and Argon2id hash (64 MiB, 3 iterations)...');
  const prehash = sha256Hex(password);
  const argonHash = await hashPasswordArgon2id(prehash);

  if (!argonHash || !argonHash.startsWith('$argon2id$v=19$m=65536,t=3,p=1$')) {
    console.error('❌ Cryptographic failure: Failed to generate standard Argon2id modular crypt string.');
    process.exit(1);
  }

  // 6. Connect to Supabase via service_role client
  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 7. Execute gateway_provision_admin RPC
  console.log(`Submitting provision request for: ${email.toLowerCase().trim()}...`);
  try {
    const { data: adminId, error } = await supabase.rpc('gateway_provision_admin', {
      p_email: email.trim().toLowerCase(),
      p_full_name: fullName.trim(),
      p_role: 'admin',
      p_password_hash: argonHash,
    });

    if (error) {
      console.error(`\n❌ Database Provisioning Error: ${error.message}`);
      process.exit(1);
    }

    if (!adminId) {
      console.error('\n❌ Error: Database did not return an administrator ID.');
      process.exit(1);
    }

    console.log('\n=============================================================');
    console.log('✔ SUCCESS: Administrator provisioned successfully!');
    console.log('=============================================================');
    console.log(`Administrator ID: ${adminId}`);
    console.log(`Email:            ${email.trim().toLowerCase()}`);
    console.log(`Full Name:        ${fullName.trim()}`);
    console.log(`Role:             admin (active: true)`);
    console.log('Security:         Argon2id ($argon2id$v=19$m=65536,t=3,p=1) verified.');
    console.log('Storage:          Stored in auth_private.admin_credentials (inaccessible to public/anon).');
    console.log('\nYou can now log in at /admin/login using these credentials.\n');
  } catch (err) {
    console.error(`\n❌ Network or execution error: ${(err).message}`);
    process.exit(1);
  }
}

// Execute main workflow if run directly from CLI
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  main().catch((err) => {
    console.error('Fatal error during execution:', err.message);
    process.exit(1);
  });
}
