import React, { useState, useEffect, useMemo } from 'react';
import {
  FileBarChart,
  Calendar,
  Trophy,
  Swords,
  Award,
  Download,
  Printer,
  Search,
  RotateCcw,
  AlertTriangle,
  Sparkles,
  Gamepad2,
  CheckCircle2,
} from 'lucide-react';
import {
  type ReportCategory,
  type DateRangeFilter,
  type EventsReportFilter,
  type TournamentsReportFilter,
  type MatchesReportFilter,
  validateDateRange,
  generateExecutiveOverview,
  generateEventsReport,
  generateTournamentsReport,
  generateMatchesReport,
  generateTournamentStandingsReport,
  exportReportToCsv,
  exportReportToJson,
  triggerFileDownload,
} from '../../lib/reports-service';
import { getLocalTournamentsStore } from '../../lib/tournaments-service';
import { APPROVED_TRADITIONAL_SPORTS, APPROVED_ESPORTS } from '../../types/database';
import { CANONICAL_VENUES } from '../../lib/scheduling-service';
import { PrintableTournamentDocumentsView } from './PrintableTournamentDocumentsModal';
import { PrintableTournamentReportContent } from './PrintableTournamentReportContent';

export const ReportsManager: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ReportCategory>('overview');

  // Global Date Range
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [dateRangeError, setDateRangeError] = useState<string | null>(null);

  // Tab 2: Events Report Filters
  const [eventCategory, setEventCategory] = useState<string>('all');
  const [eventPubStatus, setEventPubStatus] = useState<'all' | 'draft' | 'published'>('all');
  const [eventStatus, setEventStatus] = useState<'all' | 'upcoming' | 'ongoing' | 'completed' | 'cancelled'>('all');
  const [eventSearch, setEventSearch] = useState<string>('');

  // Tab 3: Tournaments Report Filters
  const [tournCompType, setTournCompType] = useState<'all' | 'sports' | 'esports'>('all');
  const [tournDiscipline, setTournDiscipline] = useState<string>('all');
  const [tournFormat, setTournFormat] = useState<string>('all');
  const [tournPubStatus, setTournPubStatus] = useState<'all' | 'draft' | 'published'>('all');
  const [tournStatus, setTournStatus] = useState<'all' | 'upcoming' | 'ongoing' | 'completed'>('all');
  const [tournSearch, setTournSearch] = useState<string>('');

  // Tab 4: Match Results Report Filters
  const [matchTournId, setMatchTournId] = useState<string>('all');
  const [matchCompType, setMatchCompType] = useState<'all' | 'sports' | 'esports'>('all');
  const [matchDiscipline, setMatchDiscipline] = useState<string>('all');
  const [matchStatus, setMatchStatus] = useState<'all' | 'scheduled' | 'ongoing' | 'completed' | 'postponed' | 'cancelled'>('all');
  const [matchVenueId, setMatchVenueId] = useState<string>('all');
  const [matchSearch, setMatchSearch] = useState<string>('');

  // Tab 5: Standings & Performance Filters
  const [allTournaments, setAllTournaments] = useState(getLocalTournamentsStore());
  const [standingsTournId, setStandingsTournId] = useState<string>(() => {
    const list = getLocalTournamentsStore();
    return list.length > 0 ? list[0].id : '';
  });

  // Print Mode & Tournament Scope
  const [printTournamentScope, setPrintTournamentScope] = useState<string>('all');
  const [printMode, setPrintMode] = useState<'tournament-report' | 'single-document'>('tournament-report');

  // Date range validation
  useEffect(() => {
    const validation = validateDateRange(startDate, endDate);
    if (!validation.isValid) {
      setDateRangeError(validation.error || 'Invalid date range.');
    } else {
      setDateRangeError(null);
    }
  }, [startDate, endDate]);

  const handleClearFilters = () => {
    setStartDate('');
    setEndDate('');
    setDateRangeError(null);

    // Reset Events filters
    setEventCategory('all');
    setEventPubStatus('all');
    setEventStatus('all');
    setEventSearch('');

    // Reset Tournaments filters
    setTournCompType('all');
    setTournDiscipline('all');
    setTournFormat('all');
    setTournPubStatus('all');
    setTournStatus('all');
    setTournSearch('');

    // Reset Matches filters
    setMatchTournId('all');
    setMatchCompType('all');
    setMatchDiscipline('all');
    setMatchStatus('all');
    setMatchVenueId('all');
    setMatchSearch('');
  };

  // Re-fetch datasets when events/tournaments update
  useEffect(() => {
    const handleUpdate = () => {
      const tourns = getLocalTournamentsStore();
      setAllTournaments(tourns);
      if (!standingsTournId && tourns.length > 0) {
        setStandingsTournId(tourns[0].id);
      }
    };
    window.addEventListener('magsaysay:events-updated', handleUpdate);
    window.addEventListener('magsaysay:tournaments-updated', handleUpdate);
    window.addEventListener('magsaysay:matches-updated', handleUpdate);
    return () => {
      window.removeEventListener('magsaysay:events-updated', handleUpdate);
      window.removeEventListener('magsaysay:tournaments-updated', handleUpdate);
      window.removeEventListener('magsaysay:matches-updated', handleUpdate);
    };
  }, [standingsTournId]);

  // Active date filter object
  const dateFilter: DateRangeFilter = useMemo(
    () => ({
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    }),
    [startDate, endDate]
  );

  // Computed Report Datasets
  const overviewData = useMemo(() => generateExecutiveOverview(dateFilter), [dateFilter]);

  const eventsFilter: EventsReportFilter = useMemo(
    () => ({
      ...dateFilter,
      category: eventCategory,
      publicationStatus: eventPubStatus,
      status: eventStatus,
      searchQuery: eventSearch,
    }),
    [dateFilter, eventCategory, eventPubStatus, eventStatus, eventSearch]
  );
  const eventsData = useMemo(() => generateEventsReport(eventsFilter), [eventsFilter]);

  const tournamentsFilter: TournamentsReportFilter = useMemo(
    () => ({
      ...dateFilter,
      competitionType: tournCompType,
      discipline: tournDiscipline,
      format: tournFormat,
      publicationStatus: tournPubStatus,
      status: tournStatus,
      searchQuery: tournSearch,
    }),
    [dateFilter, tournCompType, tournDiscipline, tournFormat, tournPubStatus, tournStatus, tournSearch]
  );
  const tournamentsData = useMemo(() => generateTournamentsReport(tournamentsFilter), [tournamentsFilter]);

  const matchesFilter: MatchesReportFilter = useMemo(
    () => ({
      ...dateFilter,
      tournamentId: matchTournId,
      competitionType: matchCompType,
      discipline: matchDiscipline,
      status: matchStatus,
      venueId: matchVenueId,
      searchQuery: matchSearch,
    }),
    [dateFilter, matchTournId, matchCompType, matchDiscipline, matchStatus, matchVenueId, matchSearch]
  );
  const matchesData = useMemo(() => generateMatchesReport(matchesFilter), [matchesFilter]);

  const standingsData = useMemo(
    () => generateTournamentStandingsReport(standingsTournId),
    [standingsTournId]
  );

  // --------------------------------------------------------------------------
  // EXPORT HANDLERS
  // --------------------------------------------------------------------------
  const dateStr = new Date().toISOString().split('T')[0];

  const handleExportCsv = () => {
    if (activeTab === 'overview') {
      const headers = ['Metric', 'Count'];
      const rows = [
        { Metric: 'Total Events', Count: overviewData.kpis.totalEvents },
        { Metric: 'Published Events', Count: overviewData.kpis.publishedEvents },
        { Metric: 'Completed Events', Count: overviewData.kpis.completedEvents },
        { Metric: 'Upcoming Events', Count: overviewData.kpis.upcomingEvents },
        { Metric: 'Total Tournaments', Count: overviewData.kpis.totalTournaments },
        { Metric: 'Sports Tournaments', Count: overviewData.kpis.sportsTournaments },
        { Metric: 'Esports Tournaments', Count: overviewData.kpis.esportsTournaments },
        { Metric: 'Completed Tournaments', Count: overviewData.kpis.completedTournaments },
        { Metric: 'Total Matches', Count: overviewData.kpis.totalMatches },
        { Metric: 'Scheduled Matches', Count: overviewData.kpis.scheduledMatches },
        { Metric: 'Completed Matches', Count: overviewData.kpis.completedMatches },
        { Metric: 'Postponed Matches', Count: overviewData.kpis.postponedMatches },
        { Metric: 'Total Registered Teams', Count: overviewData.kpis.totalTeams },
      ];
      const csv = exportReportToCsv(headers, rows);
      triggerFileDownload(csv, `magsaysay-executive-overview-${dateStr}.csv`, 'text/csv;charset=utf-8;');
    } else if (activeTab === 'events') {
      const headers = [
        'Event Title',
        'Category',
        'Venue',
        'Start Time',
        'End Time',
        'Publication Status',
        'Operational Status',
        'Completed At',
      ];
      const rows = eventsData.map((e) => ({
        'Event Title': e.title,
        'Category': e.category,
        'Venue': e.venueName,
        'Start Time': e.startTime,
        'End Time': e.endTime,
        'Publication Status': e.publicationStatus,
        'Operational Status': e.status,
        'Completed At': e.completedAt || 'N/A',
      }));
      const csv = exportReportToCsv(headers, rows);
      triggerFileDownload(csv, `magsaysay-community-events-${dateStr}.csv`, 'text/csv;charset=utf-8;');
    } else if (activeTab === 'tournaments') {
      const headers = [
        'Tournament Title',
        'Type',
        'Discipline',
        'Format',
        'Start Date',
        'End Date',
        'Publication',
        'Status',
        'Teams',
        'Scheduled Matches',
        'Completed Matches',
        'Postponed Matches',
        'Champion',
        'Runner Up',
      ];
      const rows = tournamentsData.map((t) => ({
        'Tournament Title': t.title,
        'Type': t.competitionType.toUpperCase(),
        'Discipline': t.sportType,
        'Format': t.format.replace('_', ' ').toUpperCase(),
        'Start Date': t.startDate,
        'End Date': t.endDate || 'N/A',
        'Publication': t.publicationStatus,
        'Status': t.status,
        'Teams': t.teamsCount,
        'Scheduled Matches': t.scheduledMatchesCount,
        'Completed Matches': t.completedMatchesCount,
        'Postponed Matches': t.postponedMatchesCount,
        'Champion': t.championTeamName || 'TBD',
        'Runner Up': t.runnerUpTeamName || 'TBD',
      }));
      const csv = exportReportToCsv(headers, rows);
      triggerFileDownload(csv, `magsaysay-tournament-activity-${dateStr}.csv`, 'text/csv;charset=utf-8;');
    } else if (activeTab === 'matches') {
      const headers = [
        'Tournament',
        'Match Identifier',
        'Discipline',
        'Team A',
        'Team B',
        'Final Score',
        'Winner',
        'Status',
        'Scheduled Time',
        'Venue',
      ];
      const rows = matchesData.map((m) => ({
        'Tournament': m.tournamentTitle,
        'Match Identifier': m.matchLabel,
        'Discipline': m.sportType,
        'Team A': m.teamAName,
        'Team B': m.teamBName,
        'Final Score': m.scoreDisplay,
        'Winner': m.winnerTeamName || (m.isDraw ? 'Draw' : 'TBD'),
        'Status': m.status,
        'Scheduled Time': m.scheduledTime || 'Unscheduled',
        'Venue': m.venueName,
      }));
      const csv = exportReportToCsv(headers, rows);
      triggerFileDownload(csv, `magsaysay-match-results-${dateStr}.csv`, 'text/csv;charset=utf-8;');
    } else if (activeTab === 'standings') {
      const headers = ['Rank', 'Team Name', 'Played', 'Won', 'Drawn', 'Lost', 'Points For', 'Points Against', 'Diff', 'Points'];
      const rows = standingsData.standings.map((s) => ({
        'Rank': s.rank,
        'Team Name': s.team_name,
        'Played': s.matches_played,
        'Won': s.wins,
        'Drawn': s.draws || 0,
        'Lost': s.losses,
        'Points For': s.points_for,
        'Points Against': s.points_against,
        'Diff': s.point_differential,
        'Points': s.points,
      }));
      const csv = exportReportToCsv(headers, rows);
      triggerFileDownload(csv, `magsaysay-standings-${standingsData.tournament?.title || 'tournament'}-${dateStr}.csv`, 'text/csv;charset=utf-8;');
    }
  };

  const handleExportJson = () => {
    let title = '';
    let appliedFilters: Record<string, unknown> = {};
    let dataPayload: unknown = null;

    if (activeTab === 'overview') {
      title = 'Magsaysay Executive Overview Report';
      appliedFilters = { ...dateFilter };
      dataPayload = overviewData;
    } else if (activeTab === 'events') {
      title = 'Magsaysay Community Events Report';
      appliedFilters = { ...eventsFilter };
      dataPayload = eventsData;
    } else if (activeTab === 'tournaments') {
      title = 'Magsaysay Tournament Activity Report';
      appliedFilters = { ...tournamentsFilter };
      dataPayload = tournamentsData;
    } else if (activeTab === 'matches') {
      title = 'Magsaysay Match Results Report';
      appliedFilters = { ...matchesFilter };
      dataPayload = matchesData;
    } else if (activeTab === 'standings') {
      title = `Magsaysay Tournament Standings: ${standingsData.tournament?.title || 'Tournament'}`;
      appliedFilters = { tournamentId: standingsTournId };
      dataPayload = standingsData;
    }

    const json = exportReportToJson(title, appliedFilters, dataPayload);
    triggerFileDownload(json, `magsaysay-${activeTab}-report-${dateStr}.json`, 'application/json;charset=utf-8;');
  };

  const handlePrint = () => {
    setPrintMode('tournament-report');
    setTimeout(() => {
      window.print();
    }, 50);
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Dedicated Tournament Printable Report (Visible strictly during Print) */}
      <div className={`hidden print:block ${printMode === 'single-document' ? 'print:hidden' : ''}`}>
        <PrintableTournamentReportContent
          scope={printTournamentScope}
          tournaments={allTournaments}
          filterStartDate={startDate}
          filterEndDate={endDate}
        />
      </div>

      {/* Top Header Card */}
      <div className="p-4 sm:p-5 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[var(--text-primary)] font-heading font-bold text-xl sm:text-2xl tracking-tight">
              <FileBarChart className="w-5 h-5 text-[var(--primary-accent)]" />
              <span>Reports & Analytics Export Engine</span>
            </div>
            <p className="text-[var(--text-muted)] text-xs sm:text-sm mt-1 font-mono">
              Consolidated operational reports, competition performance analytics, and municipal records export.
            </p>
          </div>

          {/* Action Buttons: Export CSV, JSON, Print */}
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            {/* Tournament Scope Selector for Printing */}
            <div className="flex items-center gap-1.5 border border-[var(--border)] rounded px-2.5 py-1 bg-[var(--surface-elevated)] text-[var(--text-primary)]">
              <span className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-bold">
                Print Scope:
              </span>
              <select
                value={printTournamentScope}
                onChange={(e) => setPrintTournamentScope(e.target.value)}
                className="bg-transparent text-[var(--text-primary)] text-xs font-mono focus:outline-hidden cursor-pointer max-w-[180px] sm:max-w-[240px] truncate"
                title="Select Print Scope for Tournament Report"
                id="print-tournament-scope-select"
              >
                <option value="all">All Tournaments (Consolidated)</option>
                {allTournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded font-semibold bg-[var(--surface-elevated)] border border-[var(--border)] hover:bg-[var(--canvas)] text-[var(--text-primary)] transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
              title="Export Current View as CSV"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              onClick={handleExportJson}
              className="px-3 py-1.5 rounded font-semibold bg-[var(--surface-elevated)] border border-[var(--border)] hover:bg-[var(--canvas)] text-[var(--text-primary)] transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
              title="Export Current View as JSON"
            >
              <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>Export JSON</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded font-semibold bg-[var(--primary-accent)] text-white hover:opacity-90 transition-opacity cursor-pointer flex items-center gap-1.5 shadow-xs"
              title="Print Current Report"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Report</span>
            </button>
          </div>
        </div>

        {/* Global Date Range Filter Bar */}
        <div className="mt-4 pt-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-bold">
              Date Range:
            </span>

            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-2.5 py-1 text-xs rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] focus:outline-hidden focus:border-[var(--primary-accent)] cursor-pointer"
                title="Start Date (Inclusive)"
              />
              <span className="text-[var(--text-muted)]">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-2.5 py-1 text-xs rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] focus:outline-hidden focus:border-[var(--primary-accent)] cursor-pointer"
                title="End Date (Inclusive)"
              />
            </div>

            {(startDate || endDate) && (
              <span className="text-[10px] px-2 py-0.5 rounded bg-[var(--primary-accent)]/10 text-[var(--primary-accent)] border border-[var(--primary-accent)]/30 font-bold">
                Active: {startDate || 'Start'} → {endDate || 'Latest'}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleClearFilters}
            className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer flex items-center gap-1"
            title="Reset All Filters"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>
        </div>

        {/* Validation Warning if endDate < startDate */}
        {dateRangeError && (
          <div className="mt-3 p-2.5 rounded bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-mono flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{dateRangeError}</span>
          </div>
        )}
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center border-b border-[var(--border)] bg-[var(--surface)] px-2 rounded-t-lg font-mono text-xs overflow-x-auto print:hidden shadow-2xs">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`py-3 px-4 border-b-2 font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'overview'
              ? 'border-[var(--primary-accent)] text-[var(--primary-accent)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Executive Overview</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('events')}
          className={`py-3 px-4 border-b-2 font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'events'
              ? 'border-[var(--primary-accent)] text-[var(--primary-accent)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Community Events</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('tournaments')}
          className={`py-3 px-4 border-b-2 font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'tournaments'
              ? 'border-[var(--primary-accent)] text-[var(--primary-accent)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Trophy className="w-4 h-4" />
          <span>Tournament Activity</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('matches')}
          className={`py-3 px-4 border-b-2 font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'matches'
              ? 'border-[var(--primary-accent)] text-[var(--primary-accent)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Swords className="w-4 h-4" />
          <span>Match Results</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('standings')}
          className={`py-3 px-4 border-b-2 font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'standings'
              ? 'border-[var(--primary-accent)] text-[var(--primary-accent)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>Standings & Performance</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('printables')}
          className={`py-3 px-4 border-b-2 font-semibold transition-colors cursor-pointer whitespace-nowrap flex items-center gap-2 ${
            activeTab === 'printables'
              ? 'border-[var(--primary-accent)] text-[var(--primary-accent)]'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Printer className="w-4 h-4" />
          <span>Tournament Printables</span>
        </button>
      </div>

      <div className={printMode === 'tournament-report' ? 'print:hidden' : ''}>
        {/* ==================================================================== */}
        {/* TAB 1: EXECUTIVE OVERVIEW */}
        {/* ==================================================================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* KPI Cards Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 font-mono">
            <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs">
              <div className="flex items-center justify-between text-[var(--text-muted)] mb-2">
                <span className="text-[11px] uppercase tracking-wider font-bold">Total Events</span>
                <Calendar className="w-4 h-4 text-[var(--accent-event)]" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-heading">
                {overviewData.kpis.totalEvents}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1 flex items-center justify-between">
                <span>{overviewData.kpis.publishedEvents} published</span>
                <span>{overviewData.kpis.completedEvents} completed</span>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs">
              <div className="flex items-center justify-between text-[var(--text-muted)] mb-2">
                <span className="text-[11px] uppercase tracking-wider font-bold">Tournaments</span>
                <Trophy className="w-4 h-4 text-[var(--accent-sports)]" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-heading">
                {overviewData.kpis.totalTournaments}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1 flex items-center justify-between">
                <span>{overviewData.kpis.sportsTournaments} sports</span>
                <span>{overviewData.kpis.esportsTournaments} esports</span>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs">
              <div className="flex items-center justify-between text-[var(--text-muted)] mb-2">
                <span className="text-[11px] uppercase tracking-wider font-bold">Match Fixtures</span>
                <Swords className="w-4 h-4 text-blue-500" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-heading">
                {overviewData.kpis.totalMatches}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1 flex items-center justify-between">
                <span>{overviewData.kpis.completedMatches} completed</span>
                <span className="text-amber-500">{overviewData.kpis.postponedMatches} postponed</span>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs">
              <div className="flex items-center justify-between text-[var(--text-muted)] mb-2">
                <span className="text-[11px] uppercase tracking-wider font-bold">Registered Teams</span>
                <Award className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] font-heading">
                {overviewData.kpis.totalTeams}
              </div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1">Barangay & School squads</div>
            </div>
          </div>

          {/* Analytics Visual Scorecards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono text-xs">
            {/* Events by Category */}
            <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs space-y-3">
              <div className="font-bold text-[var(--text-primary)] flex items-center justify-between pb-2 border-b border-[var(--border)]">
                <span>Events by Category</span>
                <span className="text-[10px] text-[var(--text-muted)]">Distribution</span>
              </div>

              {overviewData.eventsByCategory.length === 0 ? (
                <div className="text-[var(--text-muted)] text-center py-6">No event records found.</div>
              ) : (
                <div className="space-y-2.5">
                  {overviewData.eventsByCategory.map((c) => (
                    <div key={c.category} className="space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-[var(--text-primary)]">{c.category}</span>
                        <span className="text-[var(--text-muted)]">
                          {c.count} ({c.percentage}%)
                        </span>
                      </div>
                      <div className="w-full bg-[var(--canvas)] h-2 rounded overflow-hidden border border-[var(--border)]">
                        <div
                          className="bg-[var(--accent-event)] h-full rounded"
                          style={{ width: `${c.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Tournaments by Discipline */}
            <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs space-y-3">
              <div className="font-bold text-[var(--text-primary)] flex items-center justify-between pb-2 border-b border-[var(--border)]">
                <span>Tournaments by Discipline</span>
                <span className="text-[10px] text-[var(--text-muted)]">Traditional & Esports</span>
              </div>

              {overviewData.tournamentsByDiscipline.length === 0 ? (
                <div className="text-[var(--text-muted)] text-center py-6">No tournament records found.</div>
              ) : (
                <div className="space-y-2">
                  {overviewData.tournamentsByDiscipline.map((d) => (
                    <div
                      key={d.discipline}
                      className="flex items-center justify-between p-1.5 rounded border border-[var(--border)] bg-[var(--surface-elevated)]"
                    >
                      <div className="flex items-center gap-1.5 truncate">
                        {d.category === 'esports' ? (
                          <Gamepad2 className="w-3.5 h-3.5 text-[var(--accent-esports)] shrink-0" />
                        ) : (
                          <Trophy className="w-3.5 h-3.5 text-[var(--accent-sports)] shrink-0" />
                        )}
                        <span className="truncate text-[11px] text-[var(--text-primary)]">{d.discipline}</span>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--canvas)] border border-[var(--border)]">
                        {d.count}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Matches by Status */}
            <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs space-y-3">
              <div className="font-bold text-[var(--text-primary)] flex items-center justify-between pb-2 border-b border-[var(--border)]">
                <span>Match Progression Status</span>
                <span className="text-[10px] text-[var(--text-muted)]">Active Fixtures</span>
              </div>

              {overviewData.matchesByStatus.length === 0 ? (
                <div className="text-[var(--text-muted)] text-center py-6">No match records found.</div>
              ) : (
                <div className="space-y-2.5">
                  {overviewData.matchesByStatus.map((s) => (
                    <div key={s.status} className="space-y-1">
                      <div className="flex justify-between text-[11px] capitalize">
                        <span className="text-[var(--text-primary)]">{s.status}</span>
                        <span className="text-[var(--text-muted)]">
                          {s.count} ({s.percentage}%)
                        </span>
                      </div>
                      <div className="w-full bg-[var(--canvas)] h-2 rounded overflow-hidden border border-[var(--border)]">
                        <div
                          className={`h-full rounded ${
                            s.status === 'completed'
                              ? 'bg-emerald-500'
                              : s.status === 'postponed'
                              ? 'bg-amber-500'
                              : s.status === 'ongoing'
                              ? 'bg-indigo-500'
                              : 'bg-blue-500'
                          }`}
                          style={{ width: `${s.percentage}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Recent Completed Activity */}
          <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs space-y-3 font-mono text-xs">
            <div className="font-bold text-[var(--text-primary)] flex items-center justify-between pb-2 border-b border-[var(--border)]">
              <span>Recently Concluded Municipal Activities</span>
              <span className="text-[10px] text-[var(--text-muted)]">Official History</span>
            </div>

            {overviewData.recentCompletedActivity.length === 0 ? (
              <div className="text-[var(--text-muted)] py-4 text-center">No completed records in active interval.</div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {overviewData.recentCompletedActivity.map((act, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                      <div>
                        <div className="font-bold text-[var(--text-primary)]">{act.title}</div>
                        <div className="text-[10px] text-[var(--text-muted)]">{act.details}</div>
                      </div>
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] shrink-0">
                      {new Date(act.completedAt).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: COMMUNITY EVENTS REPORT */}
      {/* ==================================================================== */}
      {activeTab === 'events' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="p-3.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex flex-wrap items-center gap-2.5 font-mono text-xs print:hidden">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                placeholder="Search event title, venue, or description..."
                className="w-full pl-9 pr-3 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary-accent)]"
              />
            </div>

            <select
              value={eventCategory}
              onChange={(e) => setEventCategory(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">All Categories</option>
              <option value="Cultural">Cultural</option>
              <option value="Civic">Civic</option>
              <option value="Sports">Sports</option>
              <option value="Environmental">Environmental</option>
              <option value="Youth">Youth</option>
              <option value="Health">Health</option>
            </select>

            <select
              value={eventPubStatus}
              onChange={(e) => setEventPubStatus(e.target.value as any)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">All Publication</option>
              <option value="published">Published</option>
              <option value="draft">Draft (Private)</option>
            </select>

            <select
              value={eventStatus}
              onChange={(e) => setEventStatus(e.target.value as any)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="upcoming">Upcoming</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          {/* Events Table */}
          <div className="rounded-lg border border-[var(--border)] overflow-hidden bg-[var(--surface)] shadow-xs">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left font-mono text-xs divide-y divide-[var(--border)] min-w-[640px]">
                <thead className="bg-[var(--surface-elevated)] text-[var(--text-muted)] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Event Title</th>
                    <th className="px-4 py-2.5">Category</th>
                    <th className="px-4 py-2.5">Venue</th>
                    <th className="px-4 py-2.5">Schedule</th>
                    <th className="px-4 py-2.5">Publication</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {eventsData.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-muted)]">
                        No community events match the specified criteria.
                      </td>
                    </tr>
                  ) : (
                    eventsData.map((e) => (
                      <tr key={e.id} className="hover:bg-[var(--canvas)]/50 transition-colors">
                        <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{e.title}</td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">{e.category}</td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">{e.venueName}</td>
                        <td className="px-4 py-3 text-[11px]">
                          <div>{new Date(e.startTime).toLocaleDateString()}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {new Date(e.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              e.publicationStatus === 'published'
                                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                                : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                            }`}
                          >
                            {e.publicationStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              e.status === 'completed'
                                ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30'
                                : e.status === 'ongoing'
                                ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30'
                                : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                            }`}
                          >
                            {e.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--surface-elevated)] font-mono text-[11px] text-[var(--text-muted)] flex justify-between">
              <span>Showing {eventsData.length} events</span>
              <span>Generated from authoritative municipal records</span>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: TOURNAMENT ACTIVITY REPORT */}
      {/* ==================================================================== */}
      {activeTab === 'tournaments' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="p-3.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex flex-wrap items-center gap-2.5 font-mono text-xs print:hidden">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tournSearch}
                onChange={(e) => setTournSearch(e.target.value)}
                placeholder="Search tournament title, discipline, or rules..."
                className="w-full pl-9 pr-3 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary-accent)]"
              />
            </div>

            <select
              value={tournCompType}
              onChange={(e) => {
                setTournCompType(e.target.value as any);
                setTournDiscipline('all');
              }}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">Sports & Esports</option>
              <option value="sports">Traditional Sports Only</option>
              <option value="esports">Esports Disciplines Only</option>
            </select>

            <select
              value={tournDiscipline}
              onChange={(e) => setTournDiscipline(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">All Disciplines</option>
              {tournCompType !== 'esports' &&
                APPROVED_TRADITIONAL_SPORTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              {tournCompType !== 'sports' &&
                APPROVED_ESPORTS.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
            </select>

            <select
              value={tournFormat}
              onChange={(e) => setTournFormat(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">All Formats</option>
              <option value="single_elimination">Single Elimination</option>
              <option value="double_elimination">Double Elimination</option>
              <option value="round_robin">Round Robin</option>
              <option value="league">League</option>
            </select>

            <select
              value={tournPubStatus}
              onChange={(e) => setTournPubStatus(e.target.value as any)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">All Publication</option>
              <option value="published">Published</option>
              <option value="draft">Draft (Private)</option>
            </select>

            <select
              value={tournStatus}
              onChange={(e) => setTournStatus(e.target.value as any)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="upcoming">Upcoming</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          {/* Tournaments Table */}
          <div className="rounded-lg border border-[var(--border)] overflow-hidden bg-[var(--surface)] shadow-xs">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left font-mono text-xs divide-y divide-[var(--border)] min-w-[640px]">
                <thead className="bg-[var(--surface-elevated)] text-[var(--text-muted)] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Tournament Title</th>
                    <th className="px-4 py-2.5">Category & Discipline</th>
                    <th className="px-4 py-2.5">Format</th>
                    <th className="px-4 py-2.5">Dates</th>
                    <th className="px-4 py-2.5 text-center">Teams</th>
                    <th className="px-4 py-2.5 text-center">Matches</th>
                    <th className="px-4 py-2.5">Honors (Champion / Runner-Up)</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {tournamentsData.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-[var(--text-muted)]">
                        No tournaments match the specified criteria.
                      </td>
                    </tr>
                  ) : (
                    tournamentsData.map((t) => (
                      <tr key={t.id} className="hover:bg-[var(--canvas)]/50 transition-colors">
                        <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">{t.title}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            {t.competitionType === 'esports' ? (
                              <Gamepad2 className="w-3.5 h-3.5 text-[var(--accent-esports)]" />
                            ) : (
                              <Trophy className="w-3.5 h-3.5 text-[var(--accent-sports)]" />
                            )}
                            <span>{t.sportType}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-[var(--text-muted)] uppercase text-[11px]">
                          {t.format.replace('_', ' ')}
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          <div>{t.startDate}</div>
                          {t.endDate && <div className="text-[10px] text-[var(--text-muted)]">to {t.endDate}</div>}
                        </td>
                        <td className="px-4 py-3 text-center font-bold">{t.teamsCount}</td>
                        <td className="px-4 py-3 text-center text-[11px]">
                          <div>
                            {t.completedMatchesCount} / {t.scheduledMatchesCount + t.completedMatchesCount}
                          </div>
                          {t.postponedMatchesCount > 0 && (
                            <div className="text-[10px] text-amber-500 font-bold">
                              ({t.postponedMatchesCount} postponed)
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          {t.status === 'completed' && t.championTeamName ? (
                            <div>
                              <div className="text-amber-600 dark:text-amber-400 font-bold flex items-center gap-1">
                                <span>🏆</span>
                                <span>{t.championTeamName}</span>
                              </div>
                              {t.runnerUpTeamName && (
                                <div className="text-[10px] text-zinc-500 flex items-center gap-1">
                                  <span>🥈</span>
                                  <span>{t.runnerUpTeamName}</span>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-[var(--text-muted)]">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              t.status === 'completed'
                                ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30'
                                : t.status === 'ongoing'
                                ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30'
                                : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--surface-elevated)] font-mono text-[11px] text-[var(--text-muted)] flex justify-between">
              <span>Showing {tournamentsData.length} tournaments</span>
              <span>Authoritative municipal records</span>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: MATCH RESULTS REPORT */}
      {/* ==================================================================== */}
      {activeTab === 'matches' && (
        <div className="space-y-4">
          {/* Filters Bar */}
          <div className="p-3.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex flex-wrap items-center gap-2.5 font-mono text-xs print:hidden">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={matchSearch}
                onChange={(e) => setMatchSearch(e.target.value)}
                placeholder="Search team, match ID, or tournament..."
                className="w-full pl-9 pr-3 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-hidden focus:border-[var(--primary-accent)]"
              />
            </div>

            <select
              value={matchTournId}
              onChange={(e) => setMatchTournId(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer max-w-[180px] truncate"
            >
              <option value="all">All Tournaments</option>
              {allTournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>

            <select
              value={matchStatus}
              onChange={(e) => setMatchStatus(e.target.value as any)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="ongoing">Ongoing</option>
              <option value="completed">Completed</option>
              <option value="postponed">Postponed</option>
              <option value="cancelled">Cancelled</option>
            </select>

            <select
              value={matchVenueId}
              onChange={(e) => setMatchVenueId(e.target.value)}
              className="px-2.5 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] cursor-pointer"
            >
              <option value="all">All Venues</option>
              {CANONICAL_VENUES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </select>
          </div>

          {/* Matches Table */}
          <div className="rounded-lg border border-[var(--border)] overflow-hidden bg-[var(--surface)] shadow-xs">
            <div className="overflow-x-auto w-full">
              <table className="w-full text-left font-mono text-xs divide-y divide-[var(--border)] min-w-[640px]">
                <thead className="bg-[var(--surface-elevated)] text-[var(--text-muted)] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-4 py-2.5">Tournament & Match</th>
                    <th className="px-4 py-2.5">Discipline</th>
                    <th className="px-4 py-2.5">Contending Teams</th>
                    <th className="px-4 py-2.5 text-center">Score / Outcome</th>
                    <th className="px-4 py-2.5">Winner</th>
                    <th className="px-4 py-2.5">Schedule</th>
                    <th className="px-4 py-2.5">Venue</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {matchesData.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-8 text-center text-[var(--text-muted)]">
                        No match fixtures match the specified criteria.
                      </td>
                    </tr>
                  ) : (
                    matchesData.map((m) => (
                      <tr key={m.id} className="hover:bg-[var(--canvas)]/50 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[var(--text-primary)]">{m.tournamentTitle}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">{m.matchLabel}</div>
                        </td>
                        <td className="px-4 py-3 text-[var(--text-muted)]">{m.sportType}</td>
                        <td className="px-4 py-3 font-semibold text-[var(--text-primary)]">
                          {m.teamAName} <span className="text-[var(--text-muted)] font-normal">vs</span> {m.teamBName}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {m.isPostponed ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                              POSTPONED
                            </span>
                          ) : (
                            <span className="font-bold text-[12px]">{m.scoreDisplay}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-600 dark:text-emerald-400">
                          {m.winnerTeamName || (m.isDraw ? 'Draw' : '-')}
                        </td>
                        <td className="px-4 py-3 text-[11px]">
                          {m.scheduledTime ? (
                            <div>
                              <div>{new Date(m.scheduledTime).toLocaleDateString()}</div>
                              <div className="text-[10px] text-[var(--text-muted)]">
                                {new Date(m.scheduledTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[var(--text-muted)]">Unscheduled</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-[var(--text-muted)]">{m.venueName}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              m.isPostponed
                                ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                                : m.status === 'completed'
                                ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30'
                                : m.status === 'ongoing'
                                ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30'
                                : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                            }`}
                          >
                            {m.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2 border-t border-[var(--border)] bg-[var(--surface-elevated)] font-mono text-[11px] text-[var(--text-muted)] flex justify-between">
              <span>Showing {matchesData.length} matches</span>
              <span>Authoritative municipal records</span>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 5: STANDINGS & PERFORMANCE */}
      {/* ==================================================================== */}
      {activeTab === 'standings' && (
        <div className="space-y-4">
          {/* Tournament Selector Bar */}
          <div className="p-3.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3 font-mono text-xs print:hidden">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-bold">
                Select Tournament:
              </span>
              <select
                value={standingsTournId}
                onChange={(e) => setStandingsTournId(e.target.value)}
                className="px-3 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] font-semibold cursor-pointer max-w-sm truncate"
              >
                {allTournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.sport_type} - {t.format.replace('_', ' ')})
                  </option>
                ))}
              </select>
            </div>

            {standingsData.tournament && (
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-[var(--surface-elevated)] border border-[var(--border)]">
                  {standingsData.tournament.format.replace('_', ' ')}
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    standingsData.tournament.status === 'completed'
                      ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30'
                      : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  }`}
                >
                  {standingsData.tournament.status}
                </span>
              </div>
            )}
          </div>

          {/* Standings Table Card */}
          <div className="rounded-lg border border-[var(--border)] overflow-hidden bg-[var(--surface)] shadow-xs">
            <div className="p-3.5 border-b border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-[var(--text-primary)] font-heading">
                  {standingsData.tournament?.title || 'Tournament Standings'}
                </h3>
                <div className="text-[10px] font-mono text-[var(--text-muted)]">
                  Authoritative points table calculated from completed match games
                </div>
              </div>
              {standingsData.tournament?.championTeamName && (
                <div className="text-xs font-mono font-bold text-amber-600 dark:text-amber-400 flex items-center gap-1">
                  <span>🏆 Champion:</span>
                  <span>{standingsData.tournament.championTeamName}</span>
                </div>
              )}
            </div>

            <div className="overflow-x-auto w-full">
              <table className="w-full text-left font-mono text-xs divide-y divide-[var(--border)] min-w-[640px]">
                <thead className="bg-[var(--surface-elevated)] text-[var(--text-muted)] uppercase text-[10px] tracking-wider">
                  <tr>
                    <th className="px-3.5 py-2.5 text-center w-12">Rank</th>
                    <th className="px-4 py-2.5">Team</th>
                    <th className="px-3 py-2.5 text-center">Played</th>
                    <th className="px-3 py-2.5 text-center">Won</th>
                    <th className="px-3 py-2.5 text-center">Drawn</th>
                    <th className="px-3 py-2.5 text-center">Lost</th>
                    <th className="px-3 py-2.5 text-center">Points For</th>
                    <th className="px-3 py-2.5 text-center">Points Against</th>
                    <th className="px-3 py-2.5 text-center">Diff</th>
                    <th className="px-4 py-2.5 text-center font-bold text-[var(--primary-accent)]">Points</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {standingsData.standings.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-8 text-center text-[var(--text-muted)]">
                        No participating teams or completed fixtures available to calculate standings.
                      </td>
                    </tr>
                  ) : (
                    standingsData.standings.map((s) => (
                      <tr key={s.id || s.team_id} className="hover:bg-[var(--canvas)]/50 transition-colors">
                        <td className="px-3.5 py-2.5 text-center font-bold">
                          {s.rank === 1 ? '🥇' : s.rank === 2 ? '🥈' : s.rank === 3 ? '🥉' : s.rank}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[var(--text-primary)]">
                          {s.team_name}
                        </td>
                        <td className="px-3 py-2.5 text-center">{s.matches_played}</td>
                        <td className="px-3 py-2.5 text-center text-emerald-600 dark:text-emerald-400 font-semibold">
                          {s.wins}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[var(--text-muted)]">
                          {s.draws || 0}
                        </td>
                        <td className="px-3 py-2.5 text-center text-red-500">
                          {s.losses}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[var(--text-muted)]">
                          {s.points_for}
                        </td>
                        <td className="px-3 py-2.5 text-center text-[var(--text-muted)]">
                          {s.points_against}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-center font-bold ${
                            s.point_differential > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : s.point_differential < 0
                              ? 'text-red-500'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {s.point_differential > 0 ? `+${s.point_differential}` : s.point_differential}
                        </td>
                        <td className="px-4 py-2.5 text-center font-extrabold text-[var(--primary-accent)] text-sm">
                          {s.points}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Tiebreaker Rules Footnote */}
            <div className="p-3 border-t border-[var(--border)] bg-[var(--surface-elevated)] font-mono text-[10px] text-[var(--text-muted)] space-y-1">
              <div className="font-bold text-[var(--text-primary)] uppercase tracking-wider">
                Authoritative Tiebreaking Hierarchy:
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {standingsData.tiebreakerRulesApplied.map((rule, idx) => (
                  <span key={rule}>
                    {idx + 1}. {rule}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

        {/* ==================================================================== */}
        {/* TAB 6: TOURNAMENT PRINTABLES */}
        {/* ==================================================================== */}
        {activeTab === 'printables' && (
          <PrintableTournamentDocumentsView
            initialTournamentId={standingsTournId}
            onBeforePrint={() => setPrintMode('single-document')}
          />
        )}
      </div>
    </div>
  );
};
