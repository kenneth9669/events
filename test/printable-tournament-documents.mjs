import assert from 'assert/strict';
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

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

console.log('================================================================');
console.log('PRINTABLE TOURNAMENT DOCUMENTS — FEATURE REFINEMENT TEST SUITE');
console.log('Testing: 6 Required Documents, Data Integrity, Magsaysay Branding,');
console.log('Multi-Page Print Styling, Sign-offs, Empty States, and UI Integration');
console.log('================================================================');

const modalPath = path.join(rootDir, 'src', 'components', 'admin', 'PrintableTournamentDocumentsModal.tsx');
const reportsManagerPath = path.join(rootDir, 'src', 'components', 'admin', 'ReportsManager.tsx');
const tournamentsManagerPath = path.join(rootDir, 'src', 'components', 'admin', 'TournamentsManager.tsx');
const cssPath = path.join(rootDir, 'src', 'index.css');

assert.ok(existsSync(modalPath), 'PrintableTournamentDocumentsModal.tsx must exist');
const modalSrc = readFileSync(modalPath, 'utf-8');
const reportsManagerSrc = readFileSync(reportsManagerPath, 'utf-8');
const tournamentsManagerSrc = readFileSync(tournamentsManagerPath, 'utf-8');
const cssSrc = readFileSync(cssPath, 'utf-8');

// =============================================================================
// SECTION 1: ARCHITECTURE & REQUIRED EXPORTS
// =============================================================================
console.log('\n--- 1. Architecture & Component Exports ---');

runTest('1.1 Exports PrintableTournamentDocumentsModal, View, and Content components', () => {
  assert.ok(modalSrc.includes('export const PrintableTournamentDocumentsModal'), 'Must export PrintableTournamentDocumentsModal');
  assert.ok(modalSrc.includes('export const PrintableTournamentDocumentsView'), 'Must export PrintableTournamentDocumentsView');
  assert.ok(modalSrc.includes('export const PrintableTournamentContent'), 'Must export PrintableTournamentContent');
});

runTest('1.2 Supports all 6 required printable document types', () => {
  const requiredTypes = ['summary', 'participants', 'schedule', 'results', 'standings', 'bracket'];
  for (const t of requiredTypes) {
    assert.ok(modalSrc.includes(`type: '${t}'`), `Must define document type '${t}'`);
  }
});

// =============================================================================
// SECTION 2: DOCUMENT A — TOURNAMENT SUMMARY
// =============================================================================
console.log('\n--- 2. Document A: Tournament Summary ---');

runTest('2.1 Tournament Summary includes tournament name, sport/game, category, format, dates, and venue', () => {
  assert.ok(modalSrc.includes('Official Tournament Summary'), 'Must display Official Tournament Summary title');
  assert.ok(modalSrc.includes('tournament.title'), 'Must display tournament title');
  assert.ok(modalSrc.includes('tournament.sport_type'), 'Must display sport/game discipline');
  assert.ok(modalSrc.includes('isEsports ? \'Esports\' : \'Traditional Sport\''), 'Must classify discipline category');
  assert.ok(modalSrc.includes('tournament.format.replace'), 'Must display tournament format');
  assert.ok(modalSrc.includes('tournament.start_date'), 'Must display start date');
  assert.ok(modalSrc.includes('venue.name'), 'Must display resolved host venue');
  assert.ok(modalSrc.includes('tournament.status'), 'Must display tournament status');
  assert.ok(modalSrc.includes('teams.length'), 'Must display number of participating teams/players');
});

runTest('2.2 Tournament Summary displays official honors when completed', () => {
  assert.ok(modalSrc.includes('awards.champion_name'), 'Must display champion when determined');
  assert.ok(modalSrc.includes('awards.runner_up_name'), 'Must display runner-up when determined');
  assert.ok(modalSrc.includes('tournament.status === \'completed\''), 'Must verify completed status for official championship banner');
});

// =============================================================================
// SECTION 3: DOCUMENT B — PARTICIPANTS LIST
// =============================================================================
console.log('\n--- 3. Document B: Participants List ---');

runTest('3.1 Participants List displays team name, organization/affiliation, date, and active status', () => {
  assert.ok(modalSrc.includes('Official Participants Roster'), 'Must display Official Participants Roster title');
  assert.ok(modalSrc.includes('Team / Competitor Name'), 'Must have team/competitor column header');
  assert.ok(modalSrc.includes('Organization / Affiliation'), 'Must have organization column header');
  assert.ok(modalSrc.includes('team.organization || \'Independent / Municipal\''), 'Must display actual organization or fallback');
  assert.ok(modalSrc.includes('Registration Date'), 'Must include registration date column');
  assert.ok(modalSrc.includes('Total Registered Competitors:'), 'Must include total registered count summary');
});

runTest('3.2 Participants List provides graceful empty state when no teams registered', () => {
  assert.ok(modalSrc.includes('No participating teams or competitors are currently registered'), 'Must provide clear empty state');
});

// =============================================================================
// SECTION 4: DOCUMENT C — MATCH SCHEDULE
// =============================================================================
console.log('\n--- 4. Document C: Match Schedule ---');

runTest('4.1 Match Schedule displays match number, round, contenders, date, time, venue, and status', () => {
  assert.ok(modalSrc.includes('Official Tournament Match Schedule'), 'Must display Official Tournament Match Schedule title');
  assert.ok(modalSrc.includes('m.bracket_node_id || `M-${m.match_number}`'), 'Must display match identifier');
  assert.ok(modalSrc.includes('Round {m.round_number'), 'Must display tournament round');
  assert.ok(modalSrc.includes('tA ? tA.name : \'TBD\''), 'Must display contender names');
  assert.ok(modalSrc.includes('matchVenue.name'), 'Must display designated venue');
  assert.ok(modalSrc.includes('m.status'), 'Must display match status');
});

runTest('4.2 Match Schedule organizes matches chronologically and provides clear empty state', () => {
  assert.ok(modalSrc.includes('sort((a, b) =>'), 'Must sort fixtures chronologically');
  assert.ok(modalSrc.includes('No match fixtures have been scheduled or generated'), 'Must provide empty state');
});

// =============================================================================
// SECTION 5: DOCUMENT D — TOURNAMENT RESULTS
// =============================================================================
console.log('\n--- 5. Document D: Tournament Results ---');

runTest('5.1 Tournament Results displays strictly completed matches with scores and official winners', () => {
  assert.ok(modalSrc.includes('Official Tournament Match Results'), 'Must display Official Tournament Match Results title');
  assert.ok(modalSrc.includes('completedMatches = matches.filter((m) => m.status === \'completed\')'), 'Must filter strictly completed matches');
  assert.ok(modalSrc.includes('scoreDisplay'), 'Must display final series score');
  assert.ok(modalSrc.includes('winner ? `🏆 ${winner.name}` : m.is_draw ? \'🤝 Draw\' : \'Concluded\''), 'Must display official winner or draw');
  assert.ok(modalSrc.includes('Date Concluded'), 'Must display conclusion date');
});

runTest('5.2 Tournament Results displays notice that unplayed/ongoing matches are excluded and handles empty results', () => {
  assert.ok(modalSrc.includes('Incomplete, ongoing, or postponed matches are excluded'), 'Must display exclusion notice');
  assert.ok(modalSrc.includes('No match results have been officially finalized'), 'Must provide empty state');
});

// =============================================================================
// SECTION 6: DOCUMENT E — FINAL STANDINGS
// =============================================================================
console.log('\n--- 6. Document E: Final Standings ---');

runTest('6.1 Final Standings uses authoritative calculateTournamentStandings and displays complete table', () => {
  assert.ok(modalSrc.includes('Official Final Tournament Standings'), 'Must display Official Final Tournament Standings title');
  assert.ok(modalSrc.includes('generateTournamentStandingsReport'), 'Must use authoritative report service');
  assert.ok(modalSrc.includes('s.rank'), 'Must display ranking column');
  assert.ok(modalSrc.includes('s.team_name'), 'Must display team name');
  assert.ok(modalSrc.includes('s.matches_played'), 'Must display matches played');
  assert.ok(modalSrc.includes('s.wins'), 'Must display wins');
  assert.ok(modalSrc.includes('s.points'), 'Must display points');
  assert.ok(modalSrc.includes('tiebreakers.map'), 'Must display authoritative tiebreaking criteria footnote');
});

runTest('6.2 Final Standings handles uncalculated or ongoing tournament standings gracefully', () => {
  assert.ok(modalSrc.includes('Official final standings are not yet available or have not been calculated'), 'Must provide uncalculated notice');
});

// =============================================================================
// SECTION 7: DOCUMENT F — TOURNAMENT BRACKET
// =============================================================================
console.log('\n--- 7. Document F: Tournament Bracket ---');

runTest('7.1 Tournament Bracket renders round-by-round elimination matches and advancing winners', () => {
  assert.ok(modalSrc.includes('Official Tournament Elimination Bracket'), 'Must display Official Tournament Elimination Bracket title');
  assert.ok(modalSrc.includes('allBracketRounds.map'), 'Must iterate through bracket rounds');
  assert.ok(modalSrc.includes('round.round_name'), 'Must display round name');
  assert.ok(modalSrc.includes('node.team_a'), 'Must display team A');
  assert.ok(modalSrc.includes('node.team_b'), 'Must display team B');
  assert.ok(modalSrc.includes('node.winner_team_id'), 'Must highlight advancing winner');
  assert.ok(modalSrc.includes('isBye ? \'BYE\' : \'TBD\''), 'Must handle byes and TBDs');
});

runTest('7.2 Tournament Bracket explains format relevance for Round Robin and ungenerated brackets', () => {
  assert.ok(modalSrc.includes('Round Robin and League tournaments use points standings tables'), 'Must explain round robin / league format handling');
  assert.ok(modalSrc.includes('Tournament elimination bracket has not yet been generated'), 'Must handle ungenerated brackets');
});

// =============================================================================
// SECTION 8: BRANDING, PRINT STYLES & SIGNATURE BLOCKS
// =============================================================================
console.log('\n--- 8. Branding, Print Styles & Signatures ---');

runTest('8.1 Product name is Magsaysay without "City" in document header and no government claims', () => {
  assert.ok(modalSrc.includes('MAGSAYSAY'), 'Header must display MAGSAYSAY');
  assert.ok(modalSrc.includes('Events & Tournament Management System'), 'Must display official system subtitle');
  assert.ok(!modalSrc.includes('City Government of Magsaysay'), 'Must not claim City Government');
  assert.ok(!modalSrc.includes('Official Seal'), 'Must not include government seal');
});

runTest('8.2 Includes official Prepared By and Certified Official signature blocks and timestamp', () => {
  assert.ok(modalSrc.includes('Prepared By:'), 'Must include Prepared By sign-off');
  assert.ok(modalSrc.includes('Certified Official:'), 'Must include Certified Official sign-off');
  assert.ok(modalSrc.includes('Document Generated:'), 'Must include generated date and time');
});

runTest('8.3 Multi-page print styles are declared in src/index.css', () => {
  assert.ok(cssSrc.includes('@media print'), 'index.css must declare @media print');
  assert.ok(cssSrc.includes('thead {'), 'Must specify thead display for page repeats');
  assert.ok(cssSrc.includes('display: table-header-group'), 'Must repeat table headers on subsequent pages');
  assert.ok(cssSrc.includes('break-inside: avoid'), 'Must prevent row splitting between pages');
  assert.ok(cssSrc.includes('print-color-adjust: exact'), 'Must preserve contrast during printing');
});

// =============================================================================
// SECTION 9: WORKSPACE INTEGRATION (REPORTS & TOURNAMENTS MANAGERS)
// =============================================================================
console.log('\n--- 9. Workspace Integration ---');

runTest('9.1 ReportsManager integrates Tournament Printables tab and PrintableTournamentDocumentsView', () => {
  assert.ok(reportsManagerSrc.includes('Tournament Printables'), 'ReportsManager must have Tournament Printables tab');
  assert.ok(reportsManagerSrc.includes('PrintableTournamentDocumentsView'), 'ReportsManager must render PrintableTournamentDocumentsView');
  assert.ok(reportsManagerSrc.includes('activeTab === \'printables\''), 'ReportsManager must handle printables tab state');
});

runTest('9.2 TournamentsManager integrates Printer button in row actions and PrintableTournamentDocumentsModal', () => {
  assert.ok(tournamentsManagerSrc.includes('PrintableTournamentDocumentsModal'), 'TournamentsManager must import PrintableTournamentDocumentsModal');
  assert.ok(tournamentsManagerSrc.includes('handleOpenPrintables'), 'TournamentsManager must have handleOpenPrintables handler');
  assert.ok(tournamentsManagerSrc.includes('Generate printable tournament records'), 'Row actions must have print action button');
  assert.ok(tournamentsManagerSrc.includes('<PrintableTournamentDocumentsModal'), 'TournamentsManager must render modal component');
});

// =============================================================================
// TEST SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log(`PRINTABLE TOURNAMENT DOCUMENTS TEST SUITE COMPLETE: ${totalPassed} Passed, ${totalFailed} Failed`);
console.log('================================================================');

if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
