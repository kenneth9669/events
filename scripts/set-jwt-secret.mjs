#!/usr/bin/env node

/**
 * Magsaysay City - Edge Gateway JWT Secret Configuration Script
 * Configures the required `JWT_PRIVATE_KEY_PEM` secret in Supabase Edge Functions.
 * 
 * - Can generate a fresh ECDSA P-256 (ES256) key pair or use an existing private key.
 * - Safely pushes the secret to the linked Supabase project using Supabase CLI.
 * - Outputs only the PUBLIC key (if generated) for dashboard verification; never prints the private key.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import readline from 'node:readline';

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

async function main() {
  console.log('\n=============================================================');
  console.log('  MAGSAYSAY CITY - CONFIGURE JWT_PRIVATE_KEY_PEM SECRET');
  console.log('=============================================================\n');

  console.log('The Option 4C Edge Gateway requires an ECDSA P-256 (ES256) private key');
  console.log('to sign native access tokens for administrator sessions.\n');

  console.log('Choose an option:');
  console.log('  [1] Generate a new ECDSA P-256 (ES256) key pair automatically');
  console.log('  [2] Provide an existing PKCS#8 PEM private key file\n');

  const choice = await askQuestion('Select option (1 or 2, default: 1): ');

  let privateKeyPem = '';
  let publicKeyPem = '';

  if (choice === '2') {
    const filePath = await askQuestion('Enter path to existing private key PEM file: ');
    const resolved = path.resolve(process.cwd(), filePath);
    if (!fs.existsSync(resolved)) {
      console.error(`❌ Error: File not found at ${resolved}`);
      process.exit(1);
    }
    privateKeyPem = fs.readFileSync(resolved, 'utf8').trim();
    if (!privateKeyPem.includes('PRIVATE KEY')) {
      console.error('❌ Error: The file does not appear to be a valid PEM private key.');
      process.exit(1);
    }
  } else {
    console.log('\nGenerating new ECDSA P-256 (ES256) key pair...');
    const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', {
      namedCurve: 'prime256v1',
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    privateKeyPem = privateKey.trim();
    publicKeyPem = publicKey.trim();
  }

  // Write temporary env file for supabase secrets set --env-file
  // (temporary file is immediately removed and located in git-ignored scratch)
  const tempDir = path.resolve(process.cwd(), 'scratch');
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  const tempEnvPath = path.resolve(tempDir, '.temp-jwt-secret.env');
  // Format PEM as single-line or quoted multiline in env file
  fs.writeFileSync(tempEnvPath, `JWT_PRIVATE_KEY_PEM="${privateKeyPem.replace(/\r?\n/g, '\\n')}"\n`, { mode: 0o600 });

  try {
    console.log('\nUploading JWT_PRIVATE_KEY_PEM secret to linked Supabase project (tmpawrkiowvnoyyhptfv)...');
    execSync(`npx supabase secrets set --env-file "${tempEnvPath}" --yes`, {
      stdio: 'inherit',
      cwd: process.cwd(),
    });
    console.log('\n✔ JWT_PRIVATE_KEY_PEM secret successfully configured on Supabase!');

    if (publicKeyPem) {
      console.log('\n-------------------------------------------------------------');
      console.log('CORRESPONDING PUBLIC KEY (SPKI PEM):');
      console.log('If your Supabase project verifies custom asymmetric JWTs via PostgREST,');
      console.log('you can copy this public key for your Supabase Project Settings:\n');
      console.log(publicKeyPem);
      console.log('-------------------------------------------------------------\n');
    }
  } catch (err) {
    console.error('\n❌ Failed to upload secret to Supabase:', err.message);
    process.exit(1);
  } finally {
    // Securely wipe temporary secret file
    if (fs.existsSync(tempEnvPath)) {
      fs.unlinkSync(tempEnvPath);
    }
  }
}

main().catch((err) => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
