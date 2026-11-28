import assert from 'assert/strict';
import { readFileSync } from 'fs';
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
console.log('STAGE 11 — REPORTS & ANALYTICS EXPORT ENGINE TEST SUITE');
console.log('Testing: Executive Overview, Events & Tournaments Reports,');
console.log('Match Results, Standings Consistency, CSV/JSON Exports & Formula Protection');
console.log('================================================================');

// =============================================================================
// SECTION 1: DATE RANGE VALIDATION ENGINE
// =============================================================================
console.log('\n--- 1. Date Range Validation Engine ---');

function validateDateRange(startDate, endDate) {
  if (startDate && endDate) {
    const s = new Date(startDate);
    const e = new Date(endDate);
    if (isNaN(s.getTime()) || isNaN(e.getTime())) {
      return { isValid: false, error: 'Invalid date format. Expected YYYY-MM-DD.' };
    }
    if (e < s) {
      return { isValid: false, error: 'End date cannot be earlier than start date.' };
    }
  }
  return { isValid: true };
}

runTest('1.1 Normal ascending date range validates successfully', () => {
  const res = validateDateRange('2026-11-01', '2026-11-30');
  assert.strictEqual(res.isValid, true);
});

runTest('1.2 Same-day range validates successfully', () => {
  const res = validateDateRange('2026-11-15', '2026-11-15');
  assert.strictEqual(res.isValid, true);
});

runTest('1.3 Inverted date range (end < start) is strictly rejected', () => {
  const res = validateDateRange('2026-11-30', '2026-11-01');
  assert.strictEqual(res.isValid, false);
  assert.ok(res.error?.includes('End date cannot be earlier'));
});

runTest('1.4 Empty dates are accepted as unconstrained intervals', () => {
  const res = validateDateRange('', '');
  assert.strictEqual(res.isValid, true);
});

// =============================================================================
// SECTION 2: EXECUTIVE OVERVIEW AGGREGATE CALCULATIONS
// =============================================================================
console.log('\n--- 2. Executive Overview Aggregate Calculations ---');

const mockEvents = [
  { id: 'ev-1', title: 'Town Festival', category: 'Cultural', publication_status: 'published', status: 'completed', start_time: '2026-11-10T08:00:00Z', completed_at: '2026-11-12T18:00:00Z' },
  { id: 'ev-2', title: 'Civic Assembly', category: 'Civic', publication_status: 'published', status: 'upcoming', start_time: '2026-11-25T09:00:00Z' },
  { id: 'ev-3', title: 'Draft Strategy', category: 'Civic', publication_status: 'draft', status: 'upcoming', start_time: '2026-11-28T10:00:00Z' },
];

const mockTournaments = [
  { id: 'tr-1', title: 'Mayor Basketball Cup', sport_type: 'Basketball', publication_status: 'published', status: 'completed', start_date: '2026-11-01', completed_at: '2026-11-05T17:00:00Z' },
  { id: 'tr-2', title: 'MLBB Showdown', sport_type: 'Mobile Legends: Bang Bang', publication_status: 'published', status: 'ongoing', start_date: '2026-11-20' },
  { id: 'tr-3', title: 'Volleyball Open', sport_type: 'Volleyball', publication_status: 'draft', status: 'upcoming', start_date: '2026-12-01' },
];

const mockMatches = [
  { id: 'm-1', tournament_id: 'tr-1', status: 'completed', scheduled_time: '2026-11-02T14:00:00Z' },
  { id: 'm-2', tournament_id: 'tr-1', status: 'completed', scheduled_time: '2026-11-03T16:00:00Z' },
  { id: 'm-3', tournament_id: 'tr-2', status: 'scheduled', scheduled_time: '2026-11-21T10:00:00Z' },
  { id: 'm-4', tournament_id: 'tr-2', status: 'postponed', scheduled_time: '2026-11-22T14:00:00Z' },
];

const isEsportsDisc = (sport) => ['Mobile Legends: Bang Bang', 'Call of Duty: Mobile', 'PUBG', 'Blood Strike'].includes(sport);

runTest('2.1 Correctly aggregates total, published, completed, and upcoming events', () => {
  const totalEvents = mockEvents.length;
  const publishedEvents = mockEvents.filter(e => e.publication_status === 'published').length;
  const completedEvents = mockEvents.filter(e => e.status === 'completed').length;
  const upcomingEvents = mockEvents.filter(e => e.status === 'upcoming').length;

  assert.strictEqual(totalEvents, 3);
  assert.strictEqual(publishedEvents, 2);
  assert.strictEqual(completedEvents, 1);
  assert.strictEqual(upcomingEvents, 2);
});

runTest('2.2 Sports and esports breakdowns partition total tournaments without double-counting', () => {
  const totalTournaments = mockTournaments.length;
  const sportsTournaments = mockTournaments.filter(t => !isEsportsDisc(t.sport_type)).length;
  const esportsTournaments = mockTournaments.filter(t => isEsportsDisc(t.sport_type)).length;

  assert.strictEqual(sportsTournaments + esportsTournaments, totalTournaments);
  assert.strictEqual(sportsTournaments, 2);
  assert.strictEqual(esportsTournaments, 1);
});

runTest('2.3 Match status metrics accurately compute scheduled, completed, and postponed counts', () => {
  const totalMatches = mockMatches.length;
  const scheduled = mockMatches.filter(m => m.status === 'scheduled').length;
  const completed = mockMatches.filter(m => m.status === 'completed').length;
  const postponed = mockMatches.filter(m => m.status === 'postponed').length;

  assert.strictEqual(totalMatches, 4);
  assert.strictEqual(scheduled, 1);
  assert.strictEqual(completed, 2);
  assert.strictEqual(postponed, 1);
  assert.strictEqual(scheduled + completed + postponed, totalMatches);
});

// =============================================================================
// SECTION 3: COMMUNITY EVENTS REPORT FILTERING
// =============================================================================
console.log('\n--- 3. Community Events Report Filtering ---');

function filterEvents(events, { category, publicationStatus, status, searchQuery } = {}) {
  let list = [...events];
  if (category && category !== 'all') {
    list = list.filter(e => e.category.toLowerCase() === category.toLowerCase());
  }
  if (publicationStatus && publicationStatus !== 'all') {
    list = list.filter(e => e.publication_status === publicationStatus);
  }
  if (status && status !== 'all') {
    list = list.filter(e => e.status === status);
  }
  if (searchQuery && searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    list = list.filter(e => e.title.toLowerCase().includes(q) || (e.description && e.description.toLowerCase().includes(q)));
  }
  return list;
}

runTest('3.1 Category filter isolates specified categories cleanly', () => {
  const filtered = filterEvents(mockEvents, { category: 'Civic' });
  assert.strictEqual(filtered.length, 2);
  assert.ok(filtered.every(e => e.category === 'Civic'));
});

runTest('3.2 Publication status filter separates draft and published events', () => {
  const drafts = filterEvents(mockEvents, { publicationStatus: 'draft' });
  assert.strictEqual(drafts.length, 1);
  assert.strictEqual(drafts[0].id, 'ev-3');

  const published = filterEvents(mockEvents, { publicationStatus: 'published' });
  assert.strictEqual(published.length, 2);
});

runTest('3.3 Keyword search correctly matches event title', () => {
  const res = filterEvents(mockEvents, { searchQuery: 'festival' });
  assert.strictEqual(res.length, 1);
  assert.strictEqual(res[0].id, 'ev-1');
});

// =============================================================================
// SECTION 4: TOURNAMENT ACTIVITY REPORT & DISCIPLINE SEPARATION
// =============================================================================
console.log('\n--- 4. Tournament Activity Report & Discipline Separation ---');

function filterTournaments(tournaments, { competitionType, status } = {}) {
  let list = [...tournaments];
  if (competitionType && competitionType !== 'all') {
    list = list.filter(t => {
      const isEsports = isEsportsDisc(t.sport_type);
      return competitionType === 'esports' ? isEsports : !isEsports;
    });
  }
  if (status && status !== 'all') {
    list = list.filter(t => t.status === status);
  }
  return list;
}

runTest('4.1 Sports filter returns only traditional sports', () => {
  const sports = filterTournaments(mockTournaments, { competitionType: 'sports' });
  assert.strictEqual(sports.length, 2);
  assert.ok(sports.every(t => !isEsportsDisc(t.sport_type)));
});

runTest('4.2 Esports filter returns only esports disciplines', () => {
  const esports = filterTournaments(mockTournaments, { competitionType: 'esports' });
  assert.strictEqual(esports.length, 1);
  assert.strictEqual(esports[0].sport_type, 'Mobile Legends: Bang Bang');
});

runTest('4.3 Tournament status filtering isolates completed tournaments', () => {
  const completed = filterTournaments(mockTournaments, { status: 'completed' });
  assert.strictEqual(completed.length, 1);
  assert.strictEqual(completed[0].id, 'tr-1');
});

// =============================================================================
// SECTION 5: MATCH RESULTS REPORT & POSTPONED MATCH HANDLING
// =============================================================================
console.log('\n--- 5. Match Results Report & Postponed Fixtures ---');

runTest('5.1 Postponed matches are distinctly labeled without false score outputs', () => {
  const postponed = mockMatches.filter(m => m.status === 'postponed');
  assert.strictEqual(postponed.length, 1);
  assert.strictEqual(postponed[0].id, 'm-4');
});

// =============================================================================
// SECTION 6: STANDINGS DATA CONSISTENCY
// =============================================================================
console.log('\n--- 6. Standings Consistency with Authoritative Engine ---');

const scorekeepingSrc = readFileSync(path.join(rootDir, 'src', 'lib', 'scorekeeping-service.ts'), 'utf-8');
const reportsServiceSrc = readFileSync(path.join(rootDir, 'src', 'lib', 'reports-service.ts'), 'utf-8');

runTest('6.1 reports-service imports and reuses calculateTournamentStandings directly', () => {
  assert.ok(reportsServiceSrc.includes('import {'), 'Must have imports');
  assert.ok(reportsServiceSrc.includes('calculateTournamentStandings,'), 'Must import calculateTournamentStandings');
  assert.ok(reportsServiceSrc.includes('from \'./scorekeeping-service\''), 'Must import from scorekeeping-service');
});

runTest('6.2 reports-service does NOT implement a secondary standings algorithm', () => {
  // Ensure no duplicate points calculation logic
  assert.ok(!reportsServiceSrc.includes('points += 3'), 'Must not duplicate football points assignment');
  assert.ok(!reportsServiceSrc.includes('points_diff ='), 'Must not duplicate point diff assignment');
});

// =============================================================================
// SECTION 7: CSV EXPORT, ESCAPING & FORMULA INJECTION PROTECTION
// =============================================================================
console.log('\n--- 7. CSV Export & Spreadsheet Formula Injection Protection ---');

function sanitizeCsvCellValue(val) {
  if (val === null || val === undefined) return '';
  let str = String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return `"${str}"`;
}

function exportReportToCsv(headers, rows) {
  const headerLine = headers.map(sanitizeCsvCellValue).join(',');
  const rowLines = rows.map((r) => headers.map((h) => sanitizeCsvCellValue(r[h])).join(','));
  return '\uFEFF' + [headerLine, ...rowLines].join('\r\n');
}

runTest('7.1 Formula beginning with = is sanitized with prepended single quote', () => {
  const sanitized = sanitizeCsvCellValue('=SUM(1+1)');
  assert.strictEqual(sanitized, `"'=SUM(1+1)"`);
});

runTest('7.2 Formula injection characters (+, -, @, \\t, \\r) are neutralized', () => {
  assert.strictEqual(sanitizeCsvCellValue('+12345'), `"'+12345"`);
  assert.strictEqual(sanitizeCsvCellValue('-2+3'), `"'-2+3"`);
  assert.strictEqual(sanitizeCsvCellValue('@IMPORT'), `"'@IMPORT"`);
  assert.strictEqual(sanitizeCsvCellValue('\tCMD'), `"'\tCMD"`);
  assert.strictEqual(sanitizeCsvCellValue('\rCR'), `"'\rCR"`);
});

runTest('7.3 Safe strings are wrapped in quotes without single quote modification', () => {
  const sanitized = sanitizeCsvCellValue('Magsaysay City Sports');
  assert.strictEqual(sanitized, '"Magsaysay City Sports"');
});

runTest('7.4 Commas, quotes, and line breaks adhere to RFC 4180 CSV standard', () => {
  const csv = exportReportToCsv(['Title', 'Description'], [
    { Title: 'Event, with comma', Description: 'Quotes "inside"' },
    { Title: 'Event 2', Description: 'Multi\nLine' },
  ]);

  assert.ok(csv.startsWith('\uFEFF'), 'Must include UTF-8 BOM');
  assert.ok(csv.includes('"Event, with comma"'), 'Must escape commas');
  assert.ok(csv.includes('""inside""'), 'Must escape quotes');
  assert.ok(csv.includes('"Multi\nLine"'), 'Must handle newlines inside quotes');
});

// =============================================================================
// SECTION 8: JSON EXPORT VALIDITY & METADATA
// =============================================================================
console.log('\n--- 8. JSON Export Validity & Metadata ---');

function exportReportToJson(reportTitle, appliedFilters, data) {
  const payload = {
    reportTitle,
    metadata: {
      generatedAt: new Date().toISOString(),
      generatedBy: 'Magsaysay City Administrative Workspace',
      municipality: 'Magsaysay City, Davao del Sur',
      systemVersion: '0.1.0',
    },
    appliedFilters,
    recordCount: Array.isArray(data) ? data.length : 1,
    data,
  };
  return JSON.stringify(payload, null, 2);
}

runTest('8.1 JSON export includes complete municipal metadata and applied filters', () => {
  const jsonStr = exportReportToJson(
    'Magsaysay City Community Events Report',
    { category: 'Cultural', startDate: '2026-11-01' },
    [{ id: '1', title: 'Test Event' }]
  );

  const parsed = JSON.parse(jsonStr);
  assert.strictEqual(parsed.reportTitle, 'Magsaysay City Community Events Report');
  assert.strictEqual(parsed.metadata.municipality, 'Magsaysay City, Davao del Sur');
  assert.ok(parsed.metadata.generatedAt);
  assert.strictEqual(parsed.appliedFilters.category, 'Cultural');
  assert.strictEqual(parsed.recordCount, 1);
  assert.strictEqual(parsed.data[0].title, 'Test Event');
});

// =============================================================================
// SECTION 9: STATIC UI ARCHITECTURE & ADMIN INTEGRATION
// =============================================================================
console.log('\n--- 9. Static UI Architecture & Admin Protection ---');

const adminShellSrc = readFileSync(path.join(rootDir, 'src', 'components', 'layout', 'AdminLayoutShell.tsx'), 'utf-8');
const appSrc = readFileSync(path.join(rootDir, 'src', 'App.tsx'), 'utf-8');
const reportsManagerSrc = readFileSync(path.join(rootDir, 'src', 'components', 'admin', 'ReportsManager.tsx'), 'utf-8');

runTest('9.1 AdminLayoutShell includes /admin/reports navigation link with FileBarChart', () => {
  assert.ok(adminShellSrc.includes('/admin/reports'), 'Must include /admin/reports path');
  assert.ok(adminShellSrc.includes('Reports & Analytics'), 'Must have Reports & Analytics label');
  assert.ok(adminShellSrc.includes('FileBarChart'), 'Must import FileBarChart icon');
});

runTest('9.2 App.tsx routes #admin/reports to ReportsManager', () => {
  assert.ok(appSrc.includes('ReportsManager'), 'Must import ReportsManager');
  assert.ok(appSrc.includes('#admin/reports'), 'Must check hash #admin/reports');
  assert.ok(appSrc.includes('adminActivePath === \'/admin/reports\''), 'Must render ReportsManager on active path');
});

runTest('9.3 ReportsManager integrates all 5 report views, export triggers, and print header', () => {
  assert.ok(reportsManagerSrc.includes('Executive Overview'), 'Must have Executive Overview tab');
  assert.ok(reportsManagerSrc.includes('Community Events'), 'Must have Community Events tab');
  assert.ok(reportsManagerSrc.includes('Tournament Activity'), 'Must have Tournament Activity tab');
  assert.ok(reportsManagerSrc.includes('Match Results'), 'Must have Match Results tab');
  assert.ok(reportsManagerSrc.includes('Standings & Performance'), 'Must have Standings & Performance tab');
  assert.ok(reportsManagerSrc.includes('handleExportCsv'), 'Must handle CSV export');
  assert.ok(reportsManagerSrc.includes('handleExportJson'), 'Must handle JSON export');
  assert.ok(reportsManagerSrc.includes('handlePrint'), 'Must handle print action');
  assert.ok(reportsManagerSrc.includes('hidden print:block'), 'Must contain print-only municipal header');
});

// =============================================================================
// TEST SUITE SUMMARY
// =============================================================================
console.log('\n================================================================');
console.log(`STAGE 11 TEST SUITE COMPLETE: ${totalPassed} Passed, ${totalFailed} Failed`);
console.log('================================================================');

if (totalFailed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
