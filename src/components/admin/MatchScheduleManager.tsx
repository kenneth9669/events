import React, { useState, useEffect } from 'react';
import {
  Clock, MapPin, Search, Printer,
  PauseCircle, AlertTriangle, CheckCircle2, RefreshCw,
  Trophy, Gamepad2, AlertCircle, Award, History, Edit2, Trash2
} from 'lucide-react';
import {
  type MatchScheduleItem,
  fetchMatchesForScheduling
} from '../../lib/scheduling-service';
import { getLocalTournamentsStore, type TournamentRow } from '../../lib/tournaments-service';
import { ScheduleMatchModal } from './ScheduleMatchModal';
import { PostponeMatchModal } from './PostponeMatchModal';
import { PrintableMatchSheet } from './PrintableMatchSheet';
import { RecordMatchResultModal } from './RecordMatchResultModal';
import { ScoreCorrectionModal } from './ScoreCorrectionModal';
import { ScoreCorrectionHistoryModal } from './ScoreCorrectionHistoryModal';
import { DeleteMatchModal } from './DeleteMatchModal';

export const MatchScheduleManager: React.FC = () => {
  const [matches, setMatches] = useState<MatchScheduleItem[]>([]);
  const [tournaments, setTournaments] = useState<TournamentRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Filters
  const [tournamentFilter, setTournamentFilter] = useState<string>('all');
  const [venueFilter, setVenueFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'needs_scheduling' | 'scheduled' | 'postponed' | 'completed'>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Modals
  const [selectedMatchForSchedule, setSelectedMatchForSchedule] = useState<MatchScheduleItem | null>(null);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);

  const [selectedMatchForPostpone, setSelectedMatchForPostpone] = useState<MatchScheduleItem | null>(null);
  const [postponeModalOpen, setPostponeModalOpen] = useState(false);

  const [selectedMatchForPrint, setSelectedMatchForPrint] = useState<MatchScheduleItem | null>(null);
  const [printSheetOpen, setPrintSheetOpen] = useState(false);

  // Stage 08 Scorekeeping Modals
  const [selectedMatchForResult, setSelectedMatchForResult] = useState<MatchScheduleItem | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);

  const [selectedMatchForCorrection, setSelectedMatchForCorrection] = useState<MatchScheduleItem | null>(null);
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);

  const [selectedMatchForHistory, setSelectedMatchForHistory] = useState<MatchScheduleItem | null>(null);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);

  // Stage 12 Match Mistake Deletion Modal
  const [selectedMatchForDelete, setSelectedMatchForDelete] = useState<MatchScheduleItem | null>(null);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const matchesRes = await fetchMatchesForScheduling({
        tournament_id: tournamentFilter,
        venue_id: venueFilter,
        status: statusFilter,
        date: dateFilter || undefined,
        searchQuery: searchQuery || undefined,
      });

      setMatches(matchesRes.data);
      setTournaments(getLocalTournamentsStore());
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load match schedules');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [tournamentFilter, venueFilter, statusFilter, dateFilter, searchQuery]);

  useEffect(() => {
    const handleMatchesUpdated = () => {
      loadData();
    };
    window.addEventListener('magsaysay:matches-updated', handleMatchesUpdated);
    return () => window.removeEventListener('magsaysay:matches-updated', handleMatchesUpdated);
  }, [tournamentFilter, venueFilter, statusFilter, dateFilter, searchQuery]);

  // Overall counts for summary cards
  const allMatches = matches;
  const needsSchedulingCount = allMatches.filter((m) => m.is_unscheduled && m.status !== 'cancelled').length;
  const scheduledCount = allMatches.filter((m) => !m.is_unscheduled && m.status === 'scheduled').length;
  const postponedCount = allMatches.filter((m) => m.status === 'postponed').length;
  const conflictCount = allMatches.filter((m) => m.has_conflict).length;

  return (
    <>
      <div className={`space-y-6 ${printSheetOpen ? 'print:hidden' : ''}`}>
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[var(--color-primary-text)] font-sans">
              Match Scheduling & Conflict Management
            </h1>
            <p className="text-xs text-[var(--color-muted-text)] font-mono mt-0.5">
              Stage 07 • Assign host venues, resolve schedule collisions, and generate official match sheets.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-blue-500 text-[var(--color-primary-text)] text-xs font-mono transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-blue-500' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--color-muted-text)] uppercase mb-1">
            <span>Total Matches</span>
            <Clock className="w-3.5 h-3.5 text-zinc-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-[var(--color-primary-text)]">
            {allMatches.length}
          </div>
          <div className="text-[10px] text-[var(--color-muted-text)] mt-0.5">Across all tournaments</div>
        </div>

        <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--color-muted-text)] uppercase mb-1">
            <span>Needs Scheduling</span>
            <AlertCircle className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
            {needsSchedulingCount}
          </div>
          <div className="text-[10px] text-[var(--color-muted-text)] mt-0.5">Unassigned date/time</div>
        </div>

        <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--color-muted-text)] uppercase mb-1">
            <span>Active Fixtures</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            {scheduledCount}
          </div>
          <div className="text-[10px] text-[var(--color-muted-text)] mt-0.5">Confirmed venue & time</div>
        </div>

        <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs">
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--color-muted-text)] uppercase mb-1">
            <span>Postponed</span>
            <PauseCircle className="w-3.5 h-3.5 text-purple-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-purple-600 dark:text-purple-400">
            {postponedCount}
          </div>
          <div className="text-[10px] text-[var(--color-muted-text)] mt-0.5">Preserved for reschedule</div>
        </div>
      </div>

      {/* Global Conflict Warning Banner */}
      {conflictCount > 0 && (
        <div className="p-3 rounded border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 font-mono">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>{conflictCount} Scheduling Conflict(s) Detected:</strong> Overlapping venue or team reservations require resolution.
            </span>
          </div>
          <span className="text-[11px] font-mono uppercase bg-red-500/20 px-2 py-0.5 rounded font-bold">
            Attention Needed
          </span>
        </div>
      )}

      {/* Feedback Alerts */}
      {errorMessage && (
        <div className="p-3 rounded border border-red-500/30 bg-red-500/10 text-red-500 text-xs font-mono flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}
      {successMessage && (
        <div className="p-3 rounded border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 text-xs font-mono flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="p-4 rounded border border-[var(--color-border)] bg-[var(--color-surface)] space-y-3">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          {/* Search Input */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-muted-text)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by tournament, teams, venue, or match ID..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] placeholder-[var(--color-muted-text)] focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* Status Pills */}
          <div className="flex items-center border border-[var(--color-border)] rounded p-0.5 bg-[var(--color-surface-elevated)] text-xs">
            {(['all', 'needs_scheduling', 'scheduled', 'postponed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setStatusFilter(tab)}
                className={`px-2.5 py-1 text-xs font-semibold rounded uppercase tracking-wider transition-colors cursor-pointer ${
                  statusFilter === tab
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)]'
                }`}
              >
                {tab === 'needs_scheduling' ? 'Unscheduled' : tab}
              </button>
            ))}
          </div>
        </div>

        {/* Secondary Select Dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--color-border)]">
          {/* Tournament Dropdown */}
          <select
            value={tournamentFilter}
            onChange={(e) => setTournamentFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Tournaments</option>
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>

          {/* Venue Text Filter (No Predefined Dropdown) */}
          <div className="relative">
            <MapPin className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--color-muted-text)]" />
            <input
              type="text"
              value={venueFilter === 'all' ? '' : venueFilter}
              onChange={(e) => setVenueFilter(e.target.value ? e.target.value : 'all')}
              placeholder="Filter by venue name..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] font-mono focus:outline-none focus:ring-1 focus:ring-blue-500 placeholder:text-[var(--color-muted-text)]"
            />
          </div>

          {/* Date Picker */}
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs bg-[var(--color-surface-elevated)] border border-[var(--color-border)] rounded text-[var(--color-primary-text)] font-mono focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Matches Table */}
      <div className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] shadow-xs overflow-hidden">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left text-xs border-collapse min-w-[720px]">
            <thead>
              <tr className="border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-muted-text)] font-mono text-[11px] uppercase tracking-wider">
                <th className="py-2 px-2.5">Match ID</th>
                <th className="py-2 px-2">Tournament & Sport</th>
                <th className="py-2 px-2">Competitors</th>
                <th className="py-2 px-2">Assigned Venue</th>
                <th className="py-2 px-2">Date & Time</th>
                <th className="py-2 px-2">Status</th>
                <th className="py-2 px-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs font-mono text-[var(--color-muted-text)]">
                    <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-blue-500" />
                    <span>Loading match fixtures...</span>
                  </td>
                </tr>
              ) : matches.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs font-mono text-[var(--color-muted-text)]">
                    <Clock className="w-6 h-6 mx-auto mb-2 text-zinc-400" />
                    <span>No match fixtures matching current filters.</span>
                  </td>
                </tr>
              ) : (
                matches.map((item) => {
                  const isPostponed = item.status === 'postponed';
                  const isScheduled = !item.is_unscheduled && item.status === 'scheduled';
                  const isNeedsScheduling = item.is_unscheduled;

                  const dateFormatted = item.scheduled_time
                    ? new Date(item.scheduled_time).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
                    : 'Unassigned';

                  const timeFormatted = item.scheduled_time
                    ? `${new Date(item.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                    : '--:--';

                  return (
                    <tr
                      key={item.id}
                      className={`hover:bg-[var(--color-surface-elevated)]/60 transition-colors ${
                        item.has_conflict ? 'bg-red-500/5' : ''
                      }`}
                      data-match-row={item.id}
                    >
                      {/* Match ID / Series */}
                      <td className="py-2 px-2.5 font-mono">
                        <div className="font-bold text-[var(--color-primary-text)]">
                          {item.bracket_node_id || `M#${item.match_number}`}
                        </div>
                        <div className="text-[10px] text-blue-500 uppercase font-semibold">
                          {item.series_format.replace('best_of_', 'BO')}
                        </div>
                      </td>

                      {/* Tournament & Sport */}
                      <td className="py-2 px-2 max-w-[150px]">
                        <div className="font-medium text-[var(--color-primary-text)] truncate" title={item.tournament_title}>
                          {item.tournament_title}
                        </div>
                        <div className="text-[11px] text-[var(--color-muted-text)] font-mono flex items-center gap-1">
                          {item.discipline_category === 'esports' ? (
                            <Gamepad2 className="w-3 h-3 text-purple-500 shrink-0" />
                          ) : (
                            <Trophy className="w-3 h-3 text-blue-500 shrink-0" />
                          )}
                          <span className="truncate">{item.sport_type}</span>
                        </div>
                      </td>

                      {/* Competitors */}
                      <td className="py-2 px-2 font-mono max-w-[145px]">
                        <div className="font-semibold text-[var(--color-primary-text)] truncate">
                          {item.team_a_name}
                        </div>
                        <div className="text-[10px] text-[var(--color-muted-text)] leading-none my-0.5">vs</div>
                        <div className="font-semibold text-[var(--color-primary-text)] truncate">
                          {item.team_b_name}
                        </div>
                      </td>

                      {/* Venue */}
                      <td className="py-2 px-2 font-mono text-[11px] max-w-[115px]">
                        <div className="flex items-center gap-1 text-[var(--color-primary-text)]">
                          <MapPin className="w-3 h-3 text-zinc-400 shrink-0" />
                          <span className="truncate" title={item.venue_name}>{item.venue_name}</span>
                        </div>
                        {item.has_conflict && (
                          <div className="text-[10px] text-red-500 font-bold flex items-center gap-0.5 mt-0.5">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span>COLLISION</span>
                          </div>
                        )}
                      </td>

                      {/* Date & Time */}
                      <td className="py-2 px-2 font-mono text-[11px] whitespace-nowrap">
                        <div className="font-medium text-[var(--color-primary-text)]">
                          {dateFormatted}
                        </div>
                        <div className="text-[10px] text-[var(--color-muted-text)]">
                          {timeFormatted} {item.scheduled_time && `(${item.estimated_duration_minutes || 120}m)`}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-2 px-2 whitespace-nowrap">
                        {item.status === 'completed' ? (
                          <div className="space-y-0.5">
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" />
                              COMPLETED
                            </span>
                            <div className="text-[10px] font-mono font-bold text-[var(--color-primary-text)]">
                              Score: {item.team_a_wins} - {item.team_b_wins}
                            </div>
                          </div>
                        ) : isPostponed ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
                            <PauseCircle className="w-3 h-3" />
                            POSTPONED
                          </span>
                        ) : isScheduled ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                            <CheckCircle2 className="w-3 h-3" />
                            SCHEDULED
                          </span>
                        ) : isNeedsScheduling ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-zinc-500/10 text-zinc-500 border border-zinc-500/20">
                            <Clock className="w-3 h-3" />
                            UNSCHEDULED
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-zinc-500/10 text-zinc-500">
                            {item.status}
                          </span>
                        )}
                      </td>

                      {/* Action Buttons */}
                      <td className="py-2 px-2.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {/* Record or Correct Result Button */}
                          {item.status === 'completed' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMatchForCorrection(item);
                                  setCorrectionModalOpen(true);
                                }}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-mono font-medium border border-amber-500/40 text-amber-600 dark:text-amber-400 bg-amber-500/5 hover:bg-amber-500/10 transition-colors cursor-pointer"
                                title="Correct Official Score (Audit Logged)"
                              >
                                <Edit2 className="w-3 h-3" />
                                <span>Correct</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedMatchForHistory(item);
                                  setHistoryModalOpen(true);
                                }}
                                className="p-1 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-muted-text)] hover:text-purple-500 hover:border-purple-500 transition-colors cursor-pointer"
                                title="View Score Correction Audit Trail"
                              >
                                <History className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : item.status === 'cancelled' ? (
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-medium text-red-500 bg-red-500/10 border border-red-500/20"
                              title="Match is cancelled. Reactivate or schedule before recording results."
                            >
                              Cancelled
                            </span>
                          ) : !item.team_a_id || !item.team_b_id ? (
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-medium text-zinc-400 bg-zinc-500/10 border border-zinc-500/20"
                              title="Competing teams have not yet advanced to this fixture."
                            >
                              Awaiting Teams
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMatchForResult(item);
                                setResultModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer shadow-xs"
                              title="Enter Final Result & Score"
                            >
                              <Award className="w-3 h-3" />
                              <span>Score</span>
                            </button>
                          )}

                          {/* Schedule / Reschedule */}
                          {item.status !== 'completed' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMatchForSchedule(item);
                                setScheduleModalOpen(true);
                              }}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono font-medium border transition-colors cursor-pointer ${
                                isNeedsScheduling
                                  ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                                  : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-primary-text)] hover:border-blue-500 hover:text-blue-500'
                              }`}
                              title={isNeedsScheduling ? 'Schedule Match' : 'Reschedule Match'}
                            >
                              <Clock className="w-3 h-3" />
                              <span>{isNeedsScheduling ? 'Schedule' : 'Reschedule'}</span>
                            </button>
                          )}

                          {/* Postpone */}
                          {item.status !== 'postponed' && item.status !== 'completed' && item.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedMatchForPostpone(item);
                                setPostponeModalOpen(true);
                              }}
                              className="p-1 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-muted-text)] hover:text-amber-500 hover:border-amber-500 transition-colors cursor-pointer"
                              title="Postpone Match"
                            >
                              <PauseCircle className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {/* Print Match Sheet */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMatchForPrint(item);
                              setPrintSheetOpen(true);
                            }}
                            className="p-1 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-muted-text)] hover:text-purple-500 hover:border-purple-500 transition-colors cursor-pointer"
                            title="Generate Official Match Sheet"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Match (Mistake Correction) */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMatchForDelete(item);
                              setDeleteModalOpen(true);
                            }}
                            className="p-1 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-muted-text)] hover:text-red-500 hover:border-red-500 transition-colors cursor-pointer"
                            title="Delete Match (Mistake Correction)"
                            data-testid={`delete-match-btn-${item.id}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>

      {/* Modals */}
      <ScheduleMatchModal
        isOpen={scheduleModalOpen}
        match={selectedMatchForSchedule}
        onClose={() => setScheduleModalOpen(false)}
        onScheduledSuccess={() => {
          setSuccessMessage('Match schedule updated successfully.');
          loadData();
        }}
      />

      <PostponeMatchModal
        isOpen={postponeModalOpen}
        match={selectedMatchForPostpone}
        onClose={() => setPostponeModalOpen(false)}
        onPostponedSuccess={() => {
          setSuccessMessage('Match postponed successfully. Bracket positions preserved.');
          loadData();
        }}
      />

      <PrintableMatchSheet
        isOpen={printSheetOpen}
        match={selectedMatchForPrint}
        onClose={() => {
          setPrintSheetOpen(false);
          setSelectedMatchForPrint(null);
        }}
      />

      {/* Stage 08 Scorekeeping Modals */}
      <RecordMatchResultModal
        isOpen={resultModalOpen}
        match={selectedMatchForResult}
        onClose={() => setResultModalOpen(false)}
        onSuccess={() => {
          setSuccessMessage('Match result finalized and bracket/standings updated.');
          loadData();
        }}
      />

      <ScoreCorrectionModal
        isOpen={correctionModalOpen}
        match={selectedMatchForCorrection}
        onClose={() => setCorrectionModalOpen(false)}
        onSuccess={() => {
          setSuccessMessage('Score correction recorded in immutable audit log.');
          loadData();
        }}
        onOpenHistory={() => {
          setCorrectionModalOpen(false);
          setSelectedMatchForHistory(selectedMatchForCorrection);
          setHistoryModalOpen(true);
        }}
      />

      <ScoreCorrectionHistoryModal
        isOpen={historyModalOpen}
        match={selectedMatchForHistory}
        onClose={() => setHistoryModalOpen(false)}
      />

      {/* Stage 12 Match Mistake Deletion Modal */}
      <DeleteMatchModal
        isOpen={deleteModalOpen}
        match={selectedMatchForDelete}
        onClose={() => {
          setDeleteModalOpen(false);
          setSelectedMatchForDelete(null);
        }}
        onSuccess={() => {
          setSuccessMessage('Match fixture deleted successfully and logged to municipal audit trail.');
          loadData();
        }}
      />
    </>
  );
};
