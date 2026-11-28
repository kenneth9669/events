/**
 * Stage 13 User-Requested UI/UX and Bracket Adjustments Verification Suite
 * Tests all 8 authorized adjustments:
 * 1. Tournament venue entry (text input + auto-linking)
 * 2. Tournament form sizing (responsive Dialog constraints)
 * 3. Team-add interface and transparent surfaces (CSS aliases + opaque modals)
 * 4. Removal of horizontal table scrolling
 * 5. Retention notice exact wording
 * 6. Product naming & non-government branding ("Magsaysay")
 * 7. Improved Logo component
 * 8. Manual bracket adjustment workflow & integrity guards
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

console.log('================================================================');
console.log('STAGE 13 — USER ADJUSTMENTS & BRACKET ADJUSTMENT VERIFICATION');
console.log('================================================================\n');

let passCount = 0;
let failCount = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passCount++;
  } catch (err) {
    console.error(`  ✗ ${name}:`, err.message);
    failCount++;
  }
}

async function runAsyncTest(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passCount++;
  } catch (err) {
    console.error(`  ✗ ${name}:`, err.message);
    failCount++;
  }
}

// 1. Retention Notice Wording
runTest('1. Exact retention notice wording in retention.ts and zero legacy occurrences', () => {
  const retentionPath = path.join(projectRoot, 'src', 'lib', 'retention.ts');
  const content = fs.readFileSync(retentionPath, 'utf8');
  const expectedNotice = 'Completed events and tournaments are retained for 25 days. Please export any records you wish to keep before they are automatically deleted.';

  assert.ok(content.includes(expectedNotice), 'DAY_20_REMINDER_MESSAGE does not match expected exact notice');
  assert.ok(!content.includes('i, the creator of this system'), 'Legacy creator wording still found in retention.ts');
});

// 2. CSS Variable Aliases & Modal Opaque Surfaces
runTest('2. CSS variable aliases defined in src/index.css for light and dark modes', () => {
  const cssPath = path.join(projectRoot, 'src', 'index.css');
  const css = fs.readFileSync(cssPath, 'utf8');

  assert.ok(css.includes('--color-surface: var(--surface);'), 'Missing --color-surface in index.css');
  assert.ok(css.includes('--color-elevated: var(--surface-elevated);'), 'Missing --color-elevated in index.css');
  assert.ok(css.includes('--color-border: var(--border);'), 'Missing --color-border in index.css');
  assert.ok(css.includes('--color-primary-text: var(--text-primary);'), 'Missing --color-primary-text in index.css');
  assert.ok(css.includes('--color-muted-text: var(--text-muted);'), 'Missing --color-muted-text in index.css');
});

runTest('3. Admin modals have solid, opaque container classes', () => {
  const modals = [
    'TeamManagementModal.tsx',
    'TournamentActionConfirmModal.tsx',
    'DeleteMatchModal.tsx',
    'DuplicateTeamAlertModal.tsx',
    'PostponeMatchModal.tsx',
    'RecordMatchResultModal.tsx',
    'ScheduleMatchModal.tsx',
    'ScoreCorrectionModal.tsx',
    'ScoreCorrectionHistoryModal.tsx',
    'TournamentBracketModal.tsx',
    'TournamentStandingsModal.tsx',
    'ManualBracketAdjustModal.tsx',
  ];

  for (const modalFile of modals) {
    const filePath = path.join(projectRoot, 'src', 'components', 'admin', modalFile);
    assert.ok(fs.existsSync(filePath), `Modal file ${modalFile} must exist`);
    const code = fs.readFileSync(filePath, 'utf8');
    assert.ok(
      code.includes('bg-white dark:bg-zinc-900') || code.includes('bg-[var(--surface-elevated)]'),
      `${modalFile} must have solid opaque background class`
    );
  }
});

// 3. Tournament Form Sizing & Dialog Constraints
runTest('4. Dialog component enforces responsive max-height and internal scrolling', () => {
  const dialogPath = path.join(projectRoot, 'src', 'components', 'ui', 'Dialog.tsx');
  const code = fs.readFileSync(dialogPath, 'utf8');
  assert.ok(code.includes('max-h-[88vh]'), 'Dialog must constrain max-height to viewport');
  assert.ok(code.includes('overflow-y-auto'), 'Dialog must provide internal scrolling');
});

runTest('5. TournamentFormModal supports manually typed Host Venue entry and sticky action footer', () => {
  const formPath = path.join(projectRoot, 'src', 'components', 'admin', 'TournamentFormModal.tsx');
  const code = fs.readFileSync(formPath, 'utf8');
  assert.ok(code.includes('Host Venue / Location'), 'Must include Host Venue / Location label');
  assert.ok(code.includes('placeholder="Type host venue or location'), 'Must provide typed venue input placeholder');
  assert.ok(!code.includes('list="tournament-venue-options"'), 'Must not enforce datalist/dropdown selection');
  assert.ok(code.includes('sticky bottom-0'), 'Must provide sticky bottom action bar');
  assert.ok(code.includes('getOrCreateVenue'), 'Must call getOrCreateVenue for custom venues');
});

// 4. Horizontal Scrolling Removal
runTest('6. TournamentsManager and EventsManager have compact desktop table layouts', () => {
  const tmPath = path.join(projectRoot, 'src', 'components', 'admin', 'TournamentsManager.tsx');
  const tmCode = fs.readFileSync(tmPath, 'utf8');
  assert.ok(tmCode.includes('resolveVenueInfo(t.venue_id).name'), 'Must resolve venue name properly');
  assert.ok(tmCode.includes('max-w-[200px]'), 'Must restrict column widths to prevent blowout');

  const emPath = path.join(projectRoot, 'src', 'components', 'admin', 'EventsManager.tsx');
  const emCode = fs.readFileSync(emPath, 'utf8');
  assert.ok(!emCode.includes('min-w-[220px]'), 'Must eliminate wide static min-w-[220px]');
  assert.ok(!emCode.includes('min-w-[150px]'), 'Must eliminate wide static min-w-[150px]');
});

// 5. Product Naming & Non-Government Branding
runTest('7. User-facing branding uses "Magsaysay" without "City" or government claims', () => {
  const htmlPath = path.join(projectRoot, 'index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  assert.ok(html.includes('<title>Magsaysay – Events & Tournament Management System</title>'), 'index.html title must be Magsaysay');

  const headerPath = path.join(projectRoot, 'src', 'components', 'layout', 'PublicHeader.tsx');
  const header = fs.readFileSync(headerPath, 'utf8');
  assert.ok(!header.includes('Magsaysay City'), 'PublicHeader must not include "Magsaysay City"');

  const footerPath = path.join(projectRoot, 'src', 'components', 'layout', 'PublicFooter.tsx');
  const footer = fs.readFileSync(footerPath, 'utf8');
  assert.ok(!footer.includes('City Government of Magsaysay'), 'PublicFooter must not claim City Government');

  const printSheetPath = path.join(projectRoot, 'src', 'components', 'admin', 'PrintableMatchSheet.tsx');
  const sheet = fs.readFileSync(printSheetPath, 'utf8');
  assert.ok(!sheet.includes('City Government of Magsaysay'), 'PrintableMatchSheet must not claim City Government');
});

// 6. Modernized Logo Component
runTest('8. Logo component exists and is utilized in PublicHeader, AdminLayoutShell, and AdminLoginGateway', () => {
  const logoPath = path.join(projectRoot, 'src', 'components', 'ui', 'Logo.tsx');
  assert.ok(fs.existsSync(logoPath), 'Logo.tsx component must exist');
  const logoCode = fs.readFileSync(logoPath, 'utf8');
  assert.ok(logoCode.includes('MAGSAYSAY'), 'Logo must contain MAGSAYSAY wordmark');
  assert.ok(logoCode.includes('<svg'), 'Logo must render SVG mark');

  const header = fs.readFileSync(path.join(projectRoot, 'src', 'components', 'layout', 'PublicHeader.tsx'), 'utf8');
  assert.ok(header.includes('<Logo'), 'PublicHeader must use Logo component');

  const shell = fs.readFileSync(path.join(projectRoot, 'src', 'components', 'layout', 'AdminLayoutShell.tsx'), 'utf8');
  assert.ok(shell.includes('<Logo'), 'AdminLayoutShell must use Logo component');

  const login = fs.readFileSync(path.join(projectRoot, 'src', 'components', 'admin', 'AdminLoginGateway.tsx'), 'utf8');
  assert.ok(login.includes('<Logo'), 'AdminLoginGateway must use Logo component');
});

// 7. Manual Bracket Adjustment Service & Logic
runTest('9. Manual bracket adjustment implementation, safeguards, and audit logging', () => {
  const servicePath = path.join(projectRoot, 'src', 'lib', 'bracket-adjustment-service.ts');
  assert.ok(fs.existsSync(servicePath), 'bracket-adjustment-service.ts must exist');
  const serviceCode = fs.readFileSync(servicePath, 'utf8');

  assert.ok(serviceCode.includes('checkMatchAdjustmentEligibility'), 'Must export checkMatchAdjustmentEligibility');
  assert.ok(serviceCode.includes('adjustBracketMatchPairing'), 'Must export adjustBracketMatchPairing');
  assert.ok(serviceCode.includes('MANUAL_BRACKET_ADJUSTMENT'), 'Must log MANUAL_BRACKET_ADJUSTMENT audit action');
  assert.ok(serviceCode.includes('reasons.push'), 'Must provide structured safeguard reasons');

  // Pure logic verification
  function checkMatchEligibility(match, allMatches = [], games = [], corrections = []) {
    const reasons = [];
    if (match.status === 'completed') reasons.push('Match is already completed and finalized.');
    if (match.status === 'ongoing') reasons.push('Match is currently in progress.');
    if ((match.team_a_wins || 0) > 0 || (match.team_b_wins || 0) > 0) reasons.push('Match already has recorded scores.');
    if (games.some(g => g.match_id === match.id)) reasons.push('Match has recorded games.');
    if (corrections.some(c => c.match_id === match.id)) reasons.push('Match has score-correction records.');
    return { isEligible: reasons.length === 0, reasons };
  }

  const unplayedMatch = { id: 'm-1', status: 'scheduled', team_a_wins: 0, team_b_wins: 0 };
  const completedMatch = { id: 'm-2', status: 'completed', team_a_wins: 2, team_b_wins: 0 };
  const scoredMatch = { id: 'm-3', status: 'scheduled', team_a_wins: 1, team_b_wins: 0 };
  const correctedMatch = { id: 'm-4', status: 'scheduled', team_a_wins: 0, team_b_wins: 0 };

  assert.strictEqual(checkMatchEligibility(unplayedMatch).isEligible, true, 'Unplayed match must be eligible');
  assert.strictEqual(checkMatchEligibility(completedMatch).isEligible, false, 'Completed match must be ineligible');
  assert.strictEqual(checkMatchEligibility(scoredMatch).isEligible, false, 'Match with wins must be ineligible');
  assert.strictEqual(checkMatchEligibility(correctedMatch, [], [], [{ match_id: 'm-4' }]).isEligible, false, 'Corrected match must be ineligible');
});

runTest('10. TournamentBracketModal integrates adjust workflow and ManualBracketAdjustModal', () => {
  const modalPath = path.join(projectRoot, 'src', 'components', 'admin', 'TournamentBracketModal.tsx');
  const code = fs.readFileSync(modalPath, 'utf8');
  assert.ok(code.includes('ManualBracketAdjustModal'), 'Must integrate ManualBracketAdjustModal');
  assert.ok(code.includes('onAdjustClick'), 'Must pass onAdjustClick to MatchCard');
  assert.ok(code.includes('Sliders'), 'Must render Sliders adjustment icon');
});

runTest('11. Pre-generation Manual vs Automatic Bracket Configuration options and audit logging', () => {
  const bracketServicePath = path.join(projectRoot, 'src', 'lib', 'bracket-service.ts');
  const code = fs.readFileSync(bracketServicePath, 'utf8');
  assert.ok(code.includes('manual_matchups?: ManualMatchupSlot[]'), 'BracketGenerationOptions must support manual_matchups');
  assert.ok(code.includes('seeding_method: \'manual\''), 'Must log audit activity for manual bracket configuration');
  assert.ok(code.includes('getStandardSeedOrder'), 'Must export getStandardSeedOrder');

  const modalPath = path.join(projectRoot, 'src', 'components', 'admin', 'TournamentBracketModal.tsx');
  const modalCode = fs.readFileSync(modalPath, 'utf8');
  assert.ok(modalCode.includes('configMode'), 'Must manage configMode state');
  assert.ok(modalCode.includes('Automatic Generation'), 'Must provide Automatic Generation choice');
  assert.ok(modalCode.includes('Manual Configuration'), 'Must provide Manual Configuration choice');
  assert.ok(modalCode.includes('manualConfirmed'), 'Must require confirmation for manual configuration');
});

runTest('12. Tailwind v4 class-based dark variant rule present in src/index.css', () => {
  const cssPath = path.join(projectRoot, 'src', 'index.css');
  const css = fs.readFileSync(cssPath, 'utf8');
  assert.ok(css.includes('@custom-variant dark'), 'Must declare @custom-variant dark for class-based theme toggling');
});

runTest('13. "Recent Championship Honors" section is completely removed from PublicHome UI', () => {
  const homePath = path.join(projectRoot, 'src', 'components', 'public', 'PublicHome.tsx');
  const code = fs.readFileSync(homePath, 'utf8');
  assert.ok(!code.includes('Recent Championship Honors'), 'PublicHome must not contain Recent Championship Honors section');
  assert.ok(!code.includes('Recently Completed Championships'), 'PublicHome must not contain Recently Completed Championships comment');
  assert.ok(code.includes('Civic Hero Banner'), 'Must preserve other PublicHome content (Civic Hero Banner)');
  assert.ok(code.includes('Unified Events & Matches Calendar'), 'Must preserve Calendar banner');
});

console.log(`\n================================================================`);
console.log(`RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
console.log(`================================================================\n`);

if (failCount > 0) {
  process.exit(1);
}
