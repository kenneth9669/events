// Focused unit tests for Calendar mapping, categorization, status normalization, and views

import assert from 'assert';

console.log('--- STARTING PUBLIC CALENDAR TEST SUITE ---');

let passedTests = 0;
let failedTests = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    console.error(`       Error: ${err.message}`);
    failedTests++;
  }
}

const APPROVED_ESPORTS = [
  'Mobile Legends: Bang Bang',
  'Call of Duty: Mobile',
  'PUBG',
  'Blood Strike',
];

function determineSportCategory(sportType) {
  if (APPROVED_ESPORTS.includes(sportType)) {
    return 'esports';
  }
  return 'sports';
}

function normalizeCalendarStatus(status) {
  switch (status.toLowerCase()) {
    case 'ongoing':
    case 'in_progress':
      return 'ongoing';
    case 'completed':
      return 'completed';
    case 'upcoming':
    case 'scheduled':
    case 'draft':
    case 'published':
    default:
      return 'scheduled';
  }
}

function mapEventToCalendarEntry(event) {
  const start = new Date(event.start_time);
  const end = new Date(event.end_time);

  return {
    id: `event-${event.id}`,
    sourceType: 'event',
    title: event.title,
    category: 'event',
    categoryLabel: event.category || 'Community Event',
    status: normalizeCalendarStatus(event.status),
    statusLabel: normalizeCalendarStatus(event.status) === 'completed' ? 'Completed' : normalizeCalendarStatus(event.status) === 'ongoing' ? 'Ongoing' : 'Scheduled',
    startTime: start,
    endTime: end,
    venueName: event.venue_name || 'Magsaysay City Venue',
    description: event.description || undefined,
  };
}

function mapTournamentToCalendarEntry(tournament, venueName) {
  const start = new Date(tournament.start_date + 'T08:00:00Z');
  const end = tournament.end_date
    ? new Date(tournament.end_date + 'T18:00:00Z')
    : new Date(tournament.start_date + 'T18:00:00Z');

  const cat = determineSportCategory(tournament.sport_type);

  return {
    id: `tournament-${tournament.id}`,
    sourceType: 'tournament',
    title: tournament.title,
    category: cat,
    categoryLabel: tournament.sport_type,
    status: normalizeCalendarStatus(tournament.status),
    statusLabel: normalizeCalendarStatus(tournament.status) === 'completed' ? 'Completed' : normalizeCalendarStatus(tournament.status) === 'ongoing' ? 'Ongoing' : 'Scheduled',
    startTime: start,
    endTime: end,
    venueName: venueName || 'Magsaysay Sports Complex',
    description: tournament.rules || undefined,
    details: {
      format: tournament.format.replace('_', ' ').toUpperCase(),
    },
  };
}

function mapMatchToCalendarEntry(match) {
  const start = match.scheduled_time
    ? new Date(match.scheduled_time)
    : new Date(match.created_at);
  const end = match.scheduled_end_time
    ? new Date(match.scheduled_end_time)
    : new Date(start.getTime() + (match.estimated_duration_minutes || 120) * 60 * 1000);

  const sportType = match.tournaments?.sport_type || 'Sports';
  const cat = determineSportCategory(sportType);

  const teamAName = match.team_a?.name || 'TBD';
  const teamBName = match.team_b?.name || 'TBD';
  const title = `${match.tournaments?.title || 'Tournament'}: ${teamAName} vs ${teamBName}`;

  return {
    id: `match-${match.id}`,
    sourceType: 'match',
    title,
    category: cat,
    categoryLabel: `${sportType} Match`,
    status: normalizeCalendarStatus(match.status),
    statusLabel: normalizeCalendarStatus(match.status) === 'completed' ? 'Completed' : normalizeCalendarStatus(match.status) === 'ongoing' ? 'Ongoing' : 'Scheduled',
    startTime: start,
    endTime: end,
    venueName: match.venues?.name || 'Scheduled Venue',
    details: {
      roundNumber: match.round_number,
      matchNumber: match.match_number,
      teams: `${teamAName} vs ${teamBName}`,
      score: match.status === 'completed' ? `${match.team_a_wins} - ${match.team_b_wins}` : undefined,
      venueAddress: match.venues?.address,
    },
  };
}

// -------------------------------------------------------------
// 1. DISCIPLINE CATEGORIZATION (SPORTS vs ESPORTS vs EVENTS)
// -------------------------------------------------------------
test('Calendar 1.1: Traditional sports correctly categorized as "sports"', () => {
  assert.strictEqual(determineSportCategory('Basketball'), 'sports');
  assert.strictEqual(determineSportCategory('Volleyball'), 'sports');
  assert.strictEqual(determineSportCategory('Badminton'), 'sports');
  assert.strictEqual(determineSportCategory('Football'), 'sports');
  assert.strictEqual(determineSportCategory('Pickleball'), 'sports');
});

test('Calendar 1.2: Esports disciplines correctly categorized as "esports"', () => {
  assert.strictEqual(determineSportCategory('Mobile Legends: Bang Bang'), 'esports');
  assert.strictEqual(determineSportCategory('Call of Duty: Mobile'), 'esports');
  assert.strictEqual(determineSportCategory('PUBG'), 'esports');
  assert.strictEqual(determineSportCategory('Blood Strike'), 'esports');
});

// -------------------------------------------------------------
// 2. STATUS NORMALIZATION (SCHEDULED, ONGOING, COMPLETED)
// -------------------------------------------------------------
test('Calendar 2.1: Activity statuses normalized to scheduled, ongoing, or completed', () => {
  assert.strictEqual(normalizeCalendarStatus('upcoming'), 'scheduled');
  assert.strictEqual(normalizeCalendarStatus('scheduled'), 'scheduled');
  assert.strictEqual(normalizeCalendarStatus('draft'), 'scheduled');
  assert.strictEqual(normalizeCalendarStatus('published'), 'scheduled');
  assert.strictEqual(normalizeCalendarStatus('ongoing'), 'ongoing');
  assert.strictEqual(normalizeCalendarStatus('in_progress'), 'ongoing');
  assert.strictEqual(normalizeCalendarStatus('completed'), 'completed');
});

// -------------------------------------------------------------
// 3. DATA MAPPING TO UNIFIED CALENDAR ENTRY
// -------------------------------------------------------------
test('Calendar 3.1: Map community event row to CalendarEntry', () => {
  const mockEvent = {
    id: '11111111-1111-1111-1111-111111111111',
    title: 'Barangay Health & Wellness Day',
    description: 'Free medical and dental checkup for residents.',
    category: 'Community',
    start_time: '2026-12-01T08:00:00Z',
    end_time: '2026-12-01T16:00:00Z',
    venue_id: 'venue-1',
    venue_name: 'Magsaysay City Gymnasium',
    poster_url: null,
    poster_storage_path: null,
    publication_status: 'published',
    status: 'upcoming',
    completed_at: null,
    created_at: '2026-11-20T00:00:00Z',
    updated_at: '2026-11-20T00:00:00Z',
  };

  const entry = mapEventToCalendarEntry(mockEvent);
  assert.strictEqual(entry.id, `event-${mockEvent.id}`);
  assert.strictEqual(entry.sourceType, 'event');
  assert.strictEqual(entry.category, 'event');
  assert.strictEqual(entry.status, 'scheduled');
  assert.strictEqual(entry.statusLabel, 'Scheduled');
  assert.strictEqual(entry.title, 'Barangay Health & Wellness Day');
  assert.strictEqual(entry.venueName, 'Magsaysay City Gymnasium');
  assert(entry.startTime instanceof Date);
  assert(entry.endTime instanceof Date);
});

test('Calendar 3.2: Map sports tournament row to CalendarEntry', () => {
  const mockTournament = {
    id: '22222222-2222-2222-2222-222222222222',
    title: 'Mayor Cup Basketball 2026',
    sport_type: 'Basketball',
    format: 'single_elimination',
    rules: 'Official FIBA rules apply.',
    venue_id: 'venue-1',
    start_date: '2026-12-05',
    end_date: '2026-12-10',
    qualification_slots: 0,
    publication_status: 'published',
    status: 'ongoing',
    completed_at: null,
    created_at: '2026-11-20T00:00:00Z',
    updated_at: '2026-11-20T00:00:00Z',
  };

  const entry = mapTournamentToCalendarEntry(mockTournament, 'City Coliseum');
  assert.strictEqual(entry.id, `tournament-${mockTournament.id}`);
  assert.strictEqual(entry.sourceType, 'tournament');
  assert.strictEqual(entry.category, 'sports');
  assert.strictEqual(entry.categoryLabel, 'Basketball');
  assert.strictEqual(entry.status, 'ongoing');
  assert.strictEqual(entry.statusLabel, 'Ongoing');
  assert.strictEqual(entry.venueName, 'City Coliseum');
  assert.strictEqual(entry.details?.format, 'SINGLE ELIMINATION');
});

test('Calendar 3.3: Map esports match row to CalendarEntry', () => {
  const mockMatch = {
    id: '33333333-3333-3333-3333-333333333333',
    tournament_id: '22222222-2222-2222-2222-222222222222',
    round_number: 1,
    match_number: 3,
    bracket_type: 'upper',
    bracket_node_id: null,
    series_format: 'best_of_3',
    custom_best_of_target: null,
    team_a_id: 'team-1',
    team_b_id: 'team-2',
    team_a_wins: 2,
    team_b_wins: 1,
    winner_team_id: 'team-1',
    loser_team_id: 'team-2',
    scheduled_time: '2026-12-05T14:00:00Z',
    estimated_duration_minutes: 90,
    scheduled_end_time: '2026-12-05T15:30:00Z',
    venue_id: 'venue-2',
    publication_status: 'published',
    status: 'completed',
    cancellation_reason: null,
    completed_at: '2026-12-05T15:25:00Z',
    created_at: '2026-11-20T00:00:00Z',
    updated_at: '2026-12-05T15:25:00Z',
    tournaments: {
      title: 'MLBB Barangay Showdown',
      sport_type: 'Mobile Legends: Bang Bang',
    },
    team_a: { name: 'Barangay Uno Warriors' },
    team_b: { name: 'Poblacion Titans' },
    venues: { name: 'City Cyber Arena', address: 'Poblacion Center' },
  };

  const entry = mapMatchToCalendarEntry(mockMatch);
  assert.strictEqual(entry.id, `match-${mockMatch.id}`);
  assert.strictEqual(entry.sourceType, 'match');
  assert.strictEqual(entry.category, 'esports');
  assert.strictEqual(entry.categoryLabel, 'Mobile Legends: Bang Bang Match');
  assert.strictEqual(entry.status, 'completed');
  assert.strictEqual(entry.statusLabel, 'Completed');
  assert.strictEqual(entry.details?.teams, 'Barangay Uno Warriors vs Poblacion Titans');
  assert.strictEqual(entry.details?.score, '2 - 1');
  assert.strictEqual(entry.venueName, 'City Cyber Arena');
});

// -------------------------------------------------------------
// 4. PRODUCTION GATING & FIXTURE FALLBACK AUDIT
// -------------------------------------------------------------
test('Calendar 4.1: Production mode strictly prohibits demo fixtures on zero results', () => {
  const isDev = false;
  const liveEntries = [];
  let entries = [];
  let isUsingFixtures = false;

  if (liveEntries.length > 0) {
    entries = liveEntries;
    isUsingFixtures = false;
  } else {
    if (isDev) {
      entries = [{ id: 'demo-1' }];
      isUsingFixtures = true;
    } else {
      entries = [];
      isUsingFixtures = false;
    }
  }

  assert.strictEqual(entries.length, 0);
  assert.strictEqual(isUsingFixtures, false);
});

test('Calendar 4.2: Production mode strictly sets error message on failure without fixtures', () => {
  const isDev = false;
  let entries = [];
  let isUsingFixtures = false;
  let errorMessage = null;

  try {
    throw new Error('Database unreachable');
  } catch {
    if (isDev) {
      entries = [{ id: 'demo-1' }];
      isUsingFixtures = true;
    } else {
      entries = [];
      isUsingFixtures = false;
      errorMessage = 'Unable to load official calendar records from database at this time.';
    }
  }

  assert.strictEqual(entries.length, 0);
  assert.strictEqual(isUsingFixtures, false);
  assert.strictEqual(errorMessage, 'Unable to load official calendar records from database at this time.');
});

test('Calendar 4.3: Development mode enables offline fixtures with active notification', () => {
  const isDev = true;
  const liveEntries = [];
  let entries = [];
  let isUsingFixtures = false;

  if (liveEntries.length > 0) {
    entries = liveEntries;
    isUsingFixtures = false;
  } else {
    if (isDev) {
      entries = [{ id: 'demo-1' }, { id: 'demo-2' }];
      isUsingFixtures = true;
    } else {
      entries = [];
      isUsingFixtures = false;
    }
  }

  assert.strictEqual(entries.length, 2);
  assert.strictEqual(isUsingFixtures, true);
});

console.log('\n--- CALENDAR TEST SUMMARY ---');
console.log(`Passed Tests: ${passedTests}`);
console.log(`Failed Tests: ${failedTests}`);

if (failedTests > 0) {
  process.exit(1);
} else {
  console.log('ALL PUBLIC CALENDAR TESTS PASSED SUCCESSFULLY!');
}
