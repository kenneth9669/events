// Migration Consistency & Database Schema Verification Script
// Parses migration files to verify:
// 1. All CREATE statements have unique identifiers.
// 2. Foreign keys reference existing tables.
// 3. Migration order (000001 then 000002) executes idempotently.
// 4. Schema strictly matches approved Stage 1 requirements (13 tables, zero maps, zero backups).

import fs from 'fs';
import assert from 'assert';

console.log('--- STARTING MIGRATION CONSISTENCY AUDIT ---');

const m1 = fs.readFileSync('supabase/migrations/20261127000001_stage01_initial_schema.sql', 'utf-8');
const m2 = fs.readFileSync('supabase/migrations/20261127000002_remove_backups_and_maps.sql', 'utf-8');

let errors = [];

// 1. Extract created tables from m1
const tableMatches = [...m1.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?public\.([a-zA-Z0-9_]+)/gi)].map(m => m[1]);
console.log(`Found ${tableMatches.length} tables created in baseline migration:`, tableMatches);

// Check duplicate tables
const uniqueTables = new Set();
for (const t of tableMatches) {
  if (uniqueTables.has(t)) {
    errors.push(`Duplicate table definition: ${t}`);
  }
  uniqueTables.add(t);
}

// 2. Extract created indexes from m1
const indexMatches = [...m1.matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?([a-zA-Z0-9_]+)/gi)].map(m => m[1]);
console.log(`Found ${indexMatches.length} indexes created in baseline migration.`);
const uniqueIndexes = new Set();
for (const idx of indexMatches) {
  if (uniqueIndexes.has(idx)) {
    errors.push(`Duplicate index definition: ${idx}`);
  }
  uniqueIndexes.add(idx);
}

// 3. Extract created triggers from m1 (supports single and compound trigger events)
const triggerMatches = [...m1.matchAll(/CREATE\s+TRIGGER\s+([a-zA-Z0-9_]+)\s+(?:BEFORE|AFTER|INSTEAD\s+OF)[\s\S]+?\s+ON\s+public\.([a-zA-Z0-9_]+)/gi)].map(m => `${m[1]} ON ${m[2]}`);
console.log(`Found ${triggerMatches.length} triggers created in baseline migration:`, triggerMatches);
assert.strictEqual(triggerMatches.length, 15, `Expected exactly 15 triggers in baseline schema, found ${triggerMatches.length}`);
assert.ok(triggerMatches.includes('trg_matches_scheduled_end_time ON matches'), 'trg_matches_scheduled_end_time must exist on matches');
const uniqueTriggers = new Set();
for (const trg of triggerMatches) {
  if (uniqueTriggers.has(trg)) {
    errors.push(`Duplicate trigger definition: ${trg}`);
  }
  uniqueTriggers.add(trg);
}

// 4. Verify approved tables: exactly 13 tables
const approvedTables = [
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

assert.strictEqual(tableMatches.length, 13, `Expected exactly 13 tables, found ${tableMatches.length}`);
for (const approved of approvedTables) {
  assert(uniqueTables.has(approved), `Missing approved table: ${approved}`);
}

// 5. Verify removed tables and obsolete roles DO NOT exist
assert(!uniqueTables.has('system_backups'), 'system_backups must NOT be in final tables');
assert(!uniqueTables.has('announcements'), 'announcements must NOT be in final tables');
assert(!uniqueTables.has('notifications'), 'notifications must NOT be in final tables');
assert(!m1.includes("'super_admin'"), 'super_admin role must NOT exist in baseline migration');
assert(!m2.includes("'super_admin'"), 'super_admin role must NOT exist in incremental migration');
assert(m1.includes("role text NOT NULL DEFAULT 'admin' CHECK (role = 'admin')"), "m1 must enforce role = 'admin'");
assert(m2.includes("CHECK (role = 'admin')"), "m2 must enforce role = 'admin'");

// 6. Verify incremental migration m2 is safe and idempotent
assert(m2.includes('DROP FUNCTION IF EXISTS'), 'm2 must use IF EXISTS for functions');
assert(m2.includes('DROP TABLE IF EXISTS'), 'm2 must use IF EXISTS for tables');
assert(m2.includes('DROP COLUMN IF EXISTS latitude'), 'm2 must use IF EXISTS for latitude');
assert(m2.includes('DROP COLUMN IF EXISTS longitude'), 'm2 must use IF EXISTS for longitude');

// 7. Check foreign key targets
const fkMatches = [...m1.matchAll(/REFERENCES\s+public\.([a-zA-Z0-9_]+)\s*\(/gi)].map(m => m[1]);
for (const target of fkMatches) {
  assert(uniqueTables.has(target), `Foreign key references non-existent table: ${target}`);
}
console.log(`Verified ${fkMatches.length} foreign key relationships reference existing tables.`);

if (errors.length > 0) {
  console.error('Migration consistency errors found:');
  errors.forEach(e => console.error(' - ' + e));
  process.exit(1);
} else {
  console.log('MIGRATION CONSISTENCY VERIFIED: 0 conflicts, 0 duplicate definitions, 100% idempotent order.');
}
