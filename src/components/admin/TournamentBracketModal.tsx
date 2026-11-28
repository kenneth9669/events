import React, { useState, useEffect } from 'react';
import {
  GitFork, X, RefreshCw, AlertCircle, CheckCircle2, Trophy,
  Users, Trash2, ArrowRight, Play, Award, Edit2, Sliders
} from 'lucide-react';
import { type Tournament, type TeamRow, fetchTeamsForTournament } from '../../lib/tournaments-service';
import type { SeriesFormat } from '../../types/database';
import {
  type TournamentBracketTree,
  type BracketNode,
  getTournamentBracketTree,
  generateTournamentBracket,
  clearTournamentBracket,
  getLocalMatchesStore,
  getStandardSeedOrder
} from '../../lib/bracket-service';
import { completeTournament } from '../../lib/scorekeeping-service';
import { RecordMatchResultModal } from './RecordMatchResultModal';
import { ScoreCorrectionModal } from './ScoreCorrectionModal';
import { ManualBracketAdjustModal } from './ManualBracketAdjustModal';
import type { MatchScheduleItem } from '../../lib/scheduling-service';

interface TournamentBracketModalProps {
  isOpen: boolean;
  tournament: Tournament | null;
  onClose: () => void;
  onOpenTeams?: (tournament: Tournament) => void;
}

export const TournamentBracketModal: React.FC<TournamentBracketModalProps> = ({
  isOpen,
  tournament,
  onClose,
  onOpenTeams,
}) => {
  const [bracketTree, setBracketTree] = useState<TournamentBracketTree | null>(null);
  const [teamCount, setTeamCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Configuration options
  const [seriesFormat, setSeriesFormat] = useState<SeriesFormat>('best_of_3');
  const [confirmRegenerateOpen, setConfirmRegenerateOpen] = useState(false);

  // Stage 08 Scorekeeping & Completion
  const [selectedMatchForResult, setSelectedMatchForResult] = useState<MatchScheduleItem | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);
  const [selectedMatchForCorrection, setSelectedMatchForCorrection] = useState<MatchScheduleItem | null>(null);
  const [correctionModalOpen, setCorrectionModalOpen] = useState(false);
  const [isCompletingTournament, setIsCompletingTournament] = useState(false);

  // Stage 13 Manual Bracket Adjustment
  const [tournamentTeams, setTournamentTeams] = useState<TeamRow[]>([]);
  const [selectedMatchForAdjust, setSelectedMatchForAdjust] = useState<BracketNode | null>(null);
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);

  // Stage 13 Automatic vs Manual Bracket Configuration Choice
  const [configMode, setConfigMode] = useState<'auto' | 'manual'>('auto');
  const [manualSlots, setManualSlots] = useState<Array<{ match_number: number; team_a_id: string | null; team_b_id: string | null }>>([]);
  const [manualConfirmed, setManualConfirmed] = useState<boolean>(false);

  const bracketSize = Math.max(2, Math.pow(2, Math.ceil(Math.log2(Math.max(tournamentTeams.length, 2)))));
  const r1MatchCount = bracketSize / 2;

  const fillStandardSeeds = () => {
    const seedOrder = getStandardSeedOrder(bracketSize);
    const slots: Array<{ match_number: number; team_a_id: string | null; team_b_id: string | null }> = [];
    for (let m = 1; m <= r1MatchCount; m++) {
      const sA = seedOrder[(m - 1) * 2];
      const sB = seedOrder[(m - 1) * 2 + 1];
      const tA = sA <= tournamentTeams.length ? tournamentTeams[sA - 1].id : null;
      const tB = sB <= tournamentTeams.length ? tournamentTeams[sB - 1].id : null;
      slots.push({ match_number: m, team_a_id: tA, team_b_id: tB });
    }
    setManualSlots(slots);
  };

  const clearManualSlots = () => {
    const slots: Array<{ match_number: number; team_a_id: string | null; team_b_id: string | null }> = [];
    for (let m = 1; m <= r1MatchCount; m++) {
      slots.push({ match_number: m, team_a_id: null, team_b_id: null });
    }
    setManualSlots(slots);
  };

  useEffect(() => {
    if (tournamentTeams.length >= 2 && manualSlots.length === 0) {
      fillStandardSeeds();
    }
  }, [tournamentTeams]);

  const handleManualSlotChange = (matchNum: number, slot: 'a' | 'b', teamId: string | null) => {
    setManualSlots((prev) =>
      prev.map((s) => (s.match_number === matchNum ? { ...s, [slot === 'a' ? 'team_a_id' : 'team_b_id']: teamId } : s))
    );
  };

  const handleManualGenerate = async (force = false) => {
    if (!tournament) return;
    if (!manualConfirmed) {
      setErrorMessage('Please certify the manual bracket pairing configuration checkbox before proceeding.');
      return;
    }

    const assignedTeamIds = manualSlots.flatMap((s) => [s.team_a_id, s.team_b_id]).filter(Boolean) as string[];
    const distinctAssigned = new Set(assignedTeamIds);
    if (distinctAssigned.size < 2) {
      setErrorMessage('At least 2 distinct participating teams must be placed into bracket slots.');
      return;
    }

    if (assignedTeamIds.length !== distinctAssigned.size) {
      setErrorMessage('Duplicate team assignments detected. Each participating team can only be assigned to one match slot.');
      return;
    }

    setIsGenerating(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await generateTournamentBracket(tournament.id, {
        series_format: seriesFormat,
        seeding_method: 'manual',
        manual_matchups: manualSlots,
        force_regenerate: force,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Failed to generate manual bracket');
      } else {
        setBracketTree(res.tree);
        setSuccessMessage(`Successfully generated custom manual bracket with ${res.matchesCreated} fixtures.`);
        setConfirmRegenerateOpen(false);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error generating manual bracket');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAdjustMatch = (node: BracketNode) => {
    setSelectedMatchForAdjust(node);
    setAdjustModalOpen(true);
  };

  const handleMatchClick = (node: BracketNode) => {
    if (node.is_bye || !node.team_a_id || !node.team_b_id) return;
    const matches = getLocalMatchesStore();
    const existing = matches.find((m) => m.id === node.id);

    const item: MatchScheduleItem = {
      id: node.id,
      tournament_id: node.tournament_id,
      round_number: node.round_number,
      match_number: node.match_number,
      bracket_type: node.bracket_type,
      bracket_node_id: node.bracket_node_id,
      series_format: node.series_format,
      custom_best_of_target: existing?.custom_best_of_target || null,
      team_a_id: node.team_a_id,
      team_b_id: node.team_b_id,
      team_a_wins: node.team_a_wins,
      team_b_wins: node.team_b_wins,
      winner_team_id: node.winner_team_id,
      loser_team_id: node.loser_team_id,
      scheduled_time: node.scheduled_time,
      estimated_duration_minutes: existing?.estimated_duration_minutes || 120,
      scheduled_end_time: existing?.scheduled_end_time || null,
      venue_id: existing?.venue_id || null,
      publication_status: node.publication_status,
      status: node.status,
      cancellation_reason: existing?.cancellation_reason || null,
      is_draw: existing?.is_draw || false,
      completed_at: existing?.completed_at || null,
      created_at: existing?.created_at || new Date().toISOString(),
      updated_at: existing?.updated_at || new Date().toISOString(),
      tournament_title: tournament?.title || '',
      sport_type: tournament?.sport_type || '',
      discipline_category: 'sports',
      team_a_name: node.team_a?.name || 'Team A',
      team_b_name: node.team_b?.name || 'Team B',
      venue_name: 'Scheduled Venue',
      venue_address: '',
      is_unscheduled: !node.scheduled_time,
    };

    if (node.status === 'completed') {
      setSelectedMatchForCorrection(item);
      setCorrectionModalOpen(true);
    } else {
      setSelectedMatchForResult(item);
      setResultModalOpen(true);
    }
  };

  const handleCompleteTournament = async () => {
    if (!tournament) return;
    setIsCompletingTournament(true);
    setErrorMessage(null);
    try {
      const res = await completeTournament(tournament.id);
      if (res.success) {
        setSuccessMessage(`Tournament officially completed! Champion: ${res.champion?.name || 'Declared'}`);
        loadBracket();
      } else {
        setErrorMessage(res.error || 'Failed to complete tournament');
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error completing tournament');
    } finally {
      setIsCompletingTournament(false);
    }
  };

  const loadBracket = async () => {
    if (!tournament) return;
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [teamsRes, treeRes] = await Promise.all([
        fetchTeamsForTournament(tournament.id),
        getTournamentBracketTree(tournament),
      ]);
      setTeamCount(teamsRes.data.length);
      setTournamentTeams(teamsRes.data);
      setBracketTree(treeRes.tree);
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load tournament bracket');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && tournament) {
      loadBracket();
      setSuccessMessage(null);
      setErrorMessage(null);
      setConfirmRegenerateOpen(false);
    }
  }, [isOpen, tournament]);

  if (!isOpen || !tournament) return null;

  const handleGenerate = async (force = false) => {
    setIsGenerating(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await generateTournamentBracket(tournament.id, {
        series_format: seriesFormat,
        force_regenerate: force,
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Failed to generate bracket');
      } else {
        setBracketTree(res.tree);
        setSuccessMessage(`Successfully generated ${res.matchesCreated} bracket matches.`);
        setConfirmRegenerateOpen(false);
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error generating bracket');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleClear = async () => {
    if (!confirm('Are you sure you want to clear this bracket? All generated matches will be removed.')) {
      return;
    }
    setIsGenerating(true);
    try {
      const res = await clearTournamentBracket(tournament.id);
      if (res.success) {
        setBracketTree(null);
        setSuccessMessage('Bracket matches cleared successfully.');
      } else {
        setErrorMessage(res.error || 'Failed to clear bracket');
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Error clearing bracket');
    } finally {
      setIsGenerating(false);
    }
  };

  const isCompleted = tournament.status === 'completed';
  const hasBracket = bracketTree !== null && bracketTree.all_matches.length > 0;
  const isRoundRobinOrLeague = tournament.format === 'round_robin' || tournament.format === 'league';
  const hasQualification = tournament.qualification_slots >= 2;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bracket-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/30">
              <GitFork className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="bracket-modal-title" className="text-base font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
                  {tournament.title}
                </h2>
                <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold uppercase bg-zinc-100 dark:bg-zinc-800 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200">
                  {tournament.format.replace('_', ' ')}
                </span>
                {tournament.qualification_slots > 0 && (
                  <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                    Top-{tournament.qualification_slots} Playoff
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono">
                {tournament.sport_type} • {teamCount} Registered Teams
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar & Status Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/80 text-xs">
          {/* Quick Metrics */}
          <div className="flex flex-wrap items-center gap-4 font-mono text-zinc-500 dark:text-zinc-400">
            <div>
              <span className="text-zinc-900 dark:text-zinc-100 font-bold">{teamCount}</span> Teams
            </div>
            {hasBracket && bracketTree && (
              <>
                <div>
                  <span className="text-zinc-900 dark:text-zinc-100 font-bold">{bracketTree.bracket_size}</span> Bracket Size
                </div>
                {bracketTree.total_byes > 0 && (
                  <div>
                    <span className="text-amber-500 font-bold">{bracketTree.total_byes}</span> Byes
                  </div>
                )}
                <div>
                  <span className="text-zinc-900 dark:text-zinc-100 font-bold">{bracketTree.all_matches.length}</span> Total Matches
                </div>
              </>
            )}
            <div className="flex items-center gap-1">
              <span className="text-zinc-500 dark:text-zinc-400">Status:</span>
              {hasBracket ? (
                <span className="text-emerald-500 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Generated
                </span>
              ) : (
                <span className="text-amber-500 font-semibold">Not Generated</span>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            {!hasBracket ? (
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => setConfigMode('auto')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer transition-colors ${
                      configMode === 'auto'
                        ? 'bg-white dark:bg-zinc-900 text-blue-600 dark:text-blue-400 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    Auto
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfigMode('manual')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded cursor-pointer transition-colors ${
                      configMode === 'manual'
                        ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    Manual
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <label htmlFor="series-format" className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                    Series:
                  </label>
                  <select
                    id="series-format"
                    value={seriesFormat}
                    onChange={(e) => setSeriesFormat(e.target.value as SeriesFormat)}
                    disabled={isGenerating || isCompleted}
                    className="px-2 py-1 rounded text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 font-mono"
                  >
                    <option value="best_of_1">Best of 1</option>
                    <option value="best_of_3">Best of 3</option>
                    <option value="best_of_5">Best of 5</option>
                    <option value="best_of_7">Best of 7</option>
                  </select>
                </div>

                {configMode === 'auto' && (
                  <button
                    type="button"
                    onClick={() => handleGenerate(false)}
                    disabled={isGenerating || isCompleted || teamCount < 2}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium shadow-xs disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                  >
                    {isGenerating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                    <span>Generate Bracket</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                {!confirmRegenerateOpen ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmRegenerateOpen(true)}
                      disabled={isGenerating || isCompleted}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 hover:border-amber-500 text-zinc-900 dark:text-zinc-100 hover:text-amber-500 font-medium transition-colors cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Regenerate Bracket</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleClear}
                      disabled={isGenerating || isCompleted}
                      className="p-1.5 rounded text-zinc-500 dark:text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      title="Clear bracket matches"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </>
                ) : (
                  <div className="flex items-center gap-1.5 p-1 rounded bg-amber-500/10 border border-amber-500/30">
                    <span className="text-[11px] font-mono text-amber-600 dark:text-amber-400 px-1">
                      Overwrite matches?
                    </span>
                    <button
                      type="button"
                      onClick={() => handleGenerate(true)}
                      disabled={isGenerating}
                      className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRegenerateOpen(false)}
                      className="px-2 py-0.5 rounded bg-white dark:bg-zinc-900 text-zinc-500 text-[11px] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Feedback alerts */}
        {errorMessage && (
          <div className="flex items-center gap-2 px-5 py-2.5 bg-red-500/10 border-b border-red-500/30 text-red-600 dark:text-red-400 text-xs">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="font-mono">{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="flex items-center gap-2 px-5 py-2.5 bg-emerald-500/10 border-b border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="font-mono">{successMessage}</span>
          </div>
        )}

        {/* Main Content Area (Bracket Visualization / Empty States) */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-zinc-100/60 dark:bg-zinc-950/60">
          {isLoading ? (
            <div className="h-64 flex flex-col items-center justify-center gap-2 text-zinc-500 dark:text-zinc-400 font-mono text-xs">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-500" />
              <span>Loading bracket tree...</span>
            </div>
          ) : !hasBracket ? (
            /* Bracket Configuration Choice */
            <div className="space-y-6 max-w-4xl mx-auto">
              {isRoundRobinOrLeague && !hasQualification ? (
                <div className="p-6 text-center border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 max-w-md mx-auto space-y-3">
                  <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center mx-auto">
                    <GitFork className="w-6 h-6" />
                  </div>
                  <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                    Playoff Qualification Required
                  </h3>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400 space-y-2">
                    <p>
                      This tournament format is configured as <strong>{tournament.format.toUpperCase()}</strong> without top-N qualification slots.
                    </p>
                    <p>
                      To generate an elimination playoff phase, configure at least 2 qualification slots in the tournament settings.
                    </p>
                  </div>
                </div>
              ) : teamCount < 2 ? (
                <div className="p-6 text-center border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 max-w-md mx-auto space-y-3">
                  <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center mx-auto">
                    <Users className="w-6 h-6" />
                  </div>
                  <h3 className="font-bold text-sm text-zinc-900 dark:text-zinc-100">
                    Insufficient Participating Teams
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    At least 2 participating teams are required to build a bracket tree (currently {teamCount} registered).
                  </p>
                  {onOpenTeams && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenTeams(tournament);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-xs cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5" />
                      <span>Register Teams Now</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Mode Selector Card */}
                  <div className="p-4 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
                    <div>
                      <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2 font-sans">
                        <GitFork className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <span>Choose Bracket Configuration Method</span>
                      </h3>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Select how initial tournament match fixtures and seed pairings are established.
                      </p>
                    </div>

                    <div className="inline-flex rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 p-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfigMode('auto')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer transition-colors ${
                          configMode === 'auto'
                            ? 'bg-white dark:bg-zinc-900 text-blue-600 dark:text-blue-400 shadow-xs'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                        }`}
                      >
                        Automatic Generation
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfigMode('manual')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer transition-colors ${
                          configMode === 'manual'
                            ? 'bg-white dark:bg-zinc-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                            : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                        }`}
                      >
                        Manual Configuration
                      </button>
                    </div>
                  </div>

                  {/* Mode Body */}
                  {configMode === 'auto' ? (
                    <div className="p-6 text-center border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 space-y-4 shadow-xs">
                      <div className="w-12 h-12 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
                        <GitFork className="w-6 h-6" />
                      </div>
                      <div>
                        <h4 className="font-bold text-sm text-zinc-900 dark:text-zinc-100 mb-1">
                          Automatic Bracket Generation
                        </h4>
                        <p className="max-w-md mx-auto text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          Generates standard fold-in seed pairings (Seed 1 vs N, Seed 2 vs N-1) with automatic BYE allocation for non-power-of-two team counts.
                        </p>
                      </div>

                      <div className="p-3 max-w-sm mx-auto rounded bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 text-xs font-mono space-y-1 text-left">
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Registered Teams:</span>
                          <span className="font-bold text-zinc-900 dark:text-zinc-100">{teamCount}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Bracket Size:</span>
                          <span className="font-bold text-zinc-900 dark:text-zinc-100">{bracketSize} slots</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Auto Byes:</span>
                          <span className="font-bold text-amber-600 dark:text-amber-400">{Math.max(0, bracketSize - teamCount)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-zinc-500">Series:</span>
                          <span className="font-bold text-blue-600 dark:text-blue-400">{seriesFormat.replace('best_of_', 'BO')}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleGenerate(false)}
                        disabled={isGenerating || isCompleted}
                        className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-xs transition-colors cursor-pointer"
                      >
                        {isGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                        <span>Auto-Generate Bracket Now</span>
                      </button>
                    </div>
                  ) : (
                    /* Manual Configuration Workspace */
                    <div className="p-5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-5 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
                        <div>
                          <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5 font-sans">
                            <Sliders className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                            <span>Manual Round 1 Matchup Configuration</span>
                          </h4>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Configure initial Round 1 pairings before generating. Empty slots automatically receive BYE advancements.
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={fillStandardSeeds}
                            className="px-2.5 py-1 text-xs font-mono font-medium rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                          >
                            Auto-Fill Seeds
                          </button>
                          <button
                            type="button"
                            onClick={clearManualSlots}
                            className="px-2.5 py-1 text-xs font-mono font-medium rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                          >
                            Clear All
                          </button>
                        </div>
                      </div>

                      {/* Registered Teams Status Bar */}
                      <div className="p-3 rounded bg-zinc-50 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-zinc-700 dark:text-zinc-300">Registered Teams ({tournamentTeams.length}):</span>
                          <div className="flex flex-wrap gap-1.5">
                            {tournamentTeams.map((t) => {
                              const isAssigned = manualSlots.some((s) => s.team_a_id === t.id || s.team_b_id === t.id);
                              return (
                                <span
                                  key={t.id}
                                  className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                                    isAssigned
                                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                                      : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-300'
                                  }`}
                                >
                                  {t.name}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* Round 1 Match Slots Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {manualSlots.map((slot) => {
                          const isBye = (Boolean(slot.team_a_id) && !slot.team_b_id) || (!slot.team_a_id && Boolean(slot.team_b_id));

                          return (
                            <div
                              key={slot.match_number}
                              className="p-3.5 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/60 space-y-2.5"
                            >
                              <div className="flex items-center justify-between text-xs font-mono">
                                <span className="font-bold text-zinc-900 dark:text-zinc-100">
                                  Match #{slot.match_number} • Round 1 (Node: R1-M{slot.match_number})
                                </span>
                                {isBye && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] bg-amber-500/20 text-amber-700 dark:text-amber-400 font-bold">
                                    BYE Advancing
                                  </span>
                                )}
                              </div>

                              {/* Team A Dropdown */}
                              <div>
                                <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-0.5">
                                  Top Slot (Seed #{slot.match_number * 2 - 1})
                                </label>
                                <select
                                  value={slot.team_a_id || ''}
                                  onChange={(e) => handleManualSlotChange(slot.match_number, 'a', e.target.value || null)}
                                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-900 dark:text-zinc-100 font-sans focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                >
                                  <option value="">-- Unassigned / BYE --</option>
                                  {tournamentTeams.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name} {t.organization ? `(${t.organization})` : ''}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {/* Team B Dropdown */}
                              <div>
                                <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-0.5">
                                  Bottom Slot (Seed #{slot.match_number * 2})
                                </label>
                                <select
                                  value={slot.team_b_id || ''}
                                  onChange={(e) => handleManualSlotChange(slot.match_number, 'b', e.target.value || null)}
                                  className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded text-zinc-900 dark:text-zinc-100 font-sans focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                >
                                  <option value="">-- Unassigned / BYE --</option>
                                  {tournamentTeams.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.name} {t.organization ? `(${t.organization})` : ''}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Certification Checkbox & Finalize Button */}
                      <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                        <label className="flex items-start gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={manualConfirmed}
                            onChange={(e) => setManualConfirmed(e.target.checked)}
                            className="mt-0.5 rounded border-zinc-300 dark:border-zinc-700 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                          />
                          <span className="text-xs text-zinc-800 dark:text-zinc-200">
                            I confirm and certify the manual pairing assignments above. Unplayed matches remain adjustable post-generation through manual adjustment safeguards.
                          </span>
                        </label>

                        <div className="flex items-center justify-end gap-2.5">
                          <button
                            type="button"
                            onClick={() => handleManualGenerate(false)}
                            disabled={isGenerating || isCompleted || !manualConfirmed}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-medium text-xs shadow-xs disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            {isGenerating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                            <span>Finalize & Create Custom Bracket</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            /* Bracket Tree Visualization */
            <div className="space-y-8">
              {/* Upper Bracket (Winners Bracket) */}
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-[var(--color-primary-text)]">
                    {tournament.format === 'double_elimination' ? 'Upper Bracket (Winners Bracket)' : 'Elimination Bracket'}
                  </h3>
                </div>

                <div className="overflow-x-auto pb-4">
                  <div className="flex items-start gap-6 min-w-max">
                    {bracketTree?.upper_bracket.map((round) => (
                      <div key={`ub-${round.round_number}`} className="w-64 flex flex-col shrink-0">
                        {/* Round Header */}
                        <div className="px-3 py-1.5 rounded-t bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-center font-mono text-[11px] font-bold text-zinc-900 dark:text-zinc-100 uppercase tracking-wide">
                          {round.round_name}
                        </div>

                        {/* Matches in Round */}
                        <div className="p-3 border-x border-b border-zinc-200 dark:border-zinc-700 bg-white/90 dark:bg-zinc-900/90 rounded-b space-y-4">
                          {round.matches.map((m) => (
                            <MatchCard
                              key={m.id}
                              match={m}
                              onMatchClick={handleMatchClick}
                              onAdjustClick={handleAdjustMatch}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Lower Bracket (Losers Bracket) if Double Elimination */}
              {tournament.format === 'double_elimination' && bracketTree?.lower_bracket && bracketTree.lower_bracket.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                    <span className="w-2 h-2 rounded-full bg-amber-500" />
                    <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                      Lower Bracket (Losers Bracket)
                    </h3>
                  </div>

                  <div className="overflow-x-auto pb-4">
                    <div className="flex items-start gap-6 min-w-max">
                      {bracketTree.lower_bracket.map((round) => (
                        <div key={`lb-${round.round_number}`} className="w-64 flex flex-col shrink-0">
                          <div className="px-3 py-1.5 rounded-t bg-amber-500/10 border border-amber-500/30 text-center font-mono text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wide">
                            {round.round_name}
                          </div>
                          <div className="p-3 border-x border-b border-zinc-200 dark:border-zinc-700 bg-white/90 dark:bg-zinc-900/90 rounded-b space-y-4">
                            {round.matches.map((m) => (
                              <MatchCard
                                key={m.id}
                                match={m}
                                onMatchClick={handleMatchClick}
                                onAdjustClick={handleAdjustMatch}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Grand Finals Section (for Double Elimination) */}
              {tournament.format === 'double_elimination' && (bracketTree?.grand_final || bracketTree?.grand_final_reset) && (
                <div>
                  <div className="flex items-center gap-2 mb-3 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                    <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-900 dark:text-zinc-100">
                      Championship / Grand Finals
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-start gap-6">
                    {bracketTree.grand_final && (
                      <div className="w-72 flex flex-col">
                        <div className="px-3 py-1.5 rounded-t bg-emerald-500/10 border border-emerald-500/30 text-center font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide flex items-center justify-center gap-1">
                          <Trophy className="w-3.5 h-3.5" />
                          <span>Grand Final (GF-M1)</span>
                        </div>
                        <div className="p-3 border-x border-b border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 rounded-b shadow-sm">
                          <MatchCard
                            match={bracketTree.grand_final}
                            isGrandFinal
                            onMatchClick={handleMatchClick}
                            onAdjustClick={handleAdjustMatch}
                          />
                        </div>
                      </div>
                    )}

                    {bracketTree.grand_final_reset && (
                      <div className="w-72 flex flex-col">
                        <div className="px-3 py-1.5 rounded-t bg-purple-500/10 border border-purple-500/30 text-center font-mono text-[11px] font-bold text-purple-700 dark:text-purple-400 uppercase tracking-wide flex items-center justify-center gap-1">
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Reset Final (GF-RESET)</span>
                        </div>
                        <div className="p-3 border-x border-b border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 rounded-b shadow-sm">
                          <MatchCard
                            match={bracketTree.grand_final_reset}
                            isResetFinal
                            onMatchClick={handleMatchClick}
                            onAdjustClick={handleAdjustMatch}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/80 text-xs text-zinc-500 dark:text-zinc-400 font-mono shrink-0">
          <div className="flex items-center gap-3">
            <span>Swiss Grid & Scorecard Architecture • Stage 08 Results & Brackets</span>
            {bracketTree && bracketTree.all_matches.length > 0 && tournament.status !== 'completed' && bracketTree.all_matches.every(m => m.status === 'completed' || m.status === 'cancelled' || m.bracket_node_id === 'GF-RESET') && (
              <button
                type="button"
                onClick={handleCompleteTournament}
                disabled={isCompletingTournament}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-mono font-bold text-xs shadow-xs cursor-pointer disabled:opacity-50"
              >
                <Trophy className="w-3.5 h-3.5" />
                <span>{isCompletingTournament ? 'Completing...' : 'Declare Champion & Complete Tournament'}</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {/* Stage 08 Result Recording & Correction Modals */}
      <RecordMatchResultModal
        isOpen={resultModalOpen}
        match={selectedMatchForResult}
        onClose={() => setResultModalOpen(false)}
        onSuccess={() => {
          setSuccessMessage('Match result finalized and bracket advanced.');
          loadBracket();
        }}
      />

      <ScoreCorrectionModal
        isOpen={correctionModalOpen}
        match={selectedMatchForCorrection}
        onClose={() => setCorrectionModalOpen(false)}
        onSuccess={() => {
          setSuccessMessage('Score correction recorded in audit trail.');
          loadBracket();
        }}
      />

      <ManualBracketAdjustModal
        isOpen={adjustModalOpen}
        match={selectedMatchForAdjust}
        teams={tournamentTeams}
        allMatches={bracketTree?.all_matches || []}
        onClose={() => setAdjustModalOpen(false)}
        onSuccess={() => {
          setSuccessMessage('Bracket pairing adjusted successfully.');
          loadBracket();
        }}
      />
    </div>
  );
};

interface MatchCardProps {
  match: BracketNode;
  isGrandFinal?: boolean;
  isResetFinal?: boolean;
  onMatchClick?: (node: BracketNode) => void;
  onAdjustClick?: (node: BracketNode) => void;
}

const MatchCard: React.FC<MatchCardProps> = ({ match, isGrandFinal, isResetFinal, onMatchClick, onAdjustClick }) => {
  const isBye = match.is_bye;
  const teamA = match.team_a;
  const teamB = match.team_b;
  const winnerId = match.winner_team_id;

  const isTeamAWinner = winnerId && teamA && winnerId === teamA.id;
  const isTeamBWinner = winnerId && teamB && winnerId === teamB.id;
  const canEnterScore = Boolean(onMatchClick && teamA && teamB && !isBye);
  const canAdjust = Boolean(
    onAdjustClick &&
    !isBye &&
    match.status !== 'completed' &&
    (match.team_a_wins || 0) === 0 &&
    (match.team_b_wins || 0) === 0
  );

  return (
    <div
      className={`rounded border text-xs overflow-hidden transition-all shadow-xs ${
        isGrandFinal
          ? 'border-emerald-500/50 bg-white dark:bg-zinc-900 ring-1 ring-emerald-500/20'
          : isResetFinal
          ? 'border-purple-500/50 bg-white dark:bg-zinc-900 ring-1 ring-purple-500/20'
          : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-zinc-300 dark:hover:border-zinc-600'
      }`}
      data-match-node={match.bracket_node_id}
    >
      {/* Node Meta Bar */}
      <div className="flex items-center justify-between px-2.5 py-1 bg-zinc-100 dark:bg-zinc-800 border-b border-zinc-200 dark:border-zinc-700 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
        <span className="font-bold text-zinc-900 dark:text-zinc-100">{match.bracket_node_id}</span>
        <div className="flex items-center gap-1.5">
          <span className="uppercase">{match.series_format.replace('best_of_', 'BO')}</span>
          {isBye ? (
            <span className="px-1 py-0.2 rounded text-[9px] bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold">
              BYE
            </span>
          ) : (
            <span className={`px-1 py-0.2 rounded text-[9px] font-bold ${
              match.status === 'completed'
                ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                : 'bg-zinc-500/20 text-zinc-500'
            }`}>
              {match.status.toUpperCase()}
            </span>
          )}
        </div>
      </div>

      {/* Team A Slot */}
      <div className={`flex items-center justify-between px-2.5 py-1.5 border-b border-zinc-200 dark:border-zinc-700 ${
        isTeamAWinner ? 'bg-emerald-500/10 font-bold text-emerald-600 dark:text-emerald-400' : ''
      }`}>
        <div className="flex items-center gap-1.5 min-w-0 pr-2">
          {teamA ? (
            <>
              <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400 shrink-0">
                #{match.match_number * 2 - 1}
              </span>
              <span className="truncate text-zinc-900 dark:text-zinc-100" title={teamA.name}>
                {teamA.name}
              </span>
              {teamA.organization && (
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate font-mono">
                  ({teamA.organization})
                </span>
              )}
            </>
          ) : isBye && !teamA && teamB ? (
            <span className="text-zinc-400 dark:text-zinc-500 italic font-mono text-[11px]">
              BYE
            </span>
          ) : (
            <span className="text-zinc-400 dark:text-zinc-500 italic font-mono text-[11px]">
              TBD / Winner
            </span>
          )}
        </div>
        <div className="font-mono text-xs font-bold shrink-0 text-zinc-900 dark:text-zinc-100">
          {match.status === 'completed' ? match.team_a_wins : '-'}
        </div>
      </div>

      {/* Team B Slot */}
      <div className={`flex items-center justify-between px-2.5 py-1.5 ${
        isTeamBWinner ? 'bg-emerald-500/10 font-bold text-emerald-600 dark:text-emerald-400' : ''
      }`}>
        <div className="flex items-center gap-1.5 min-w-0 pr-2">
          {teamB ? (
            <>
              <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400 shrink-0">
                #{match.match_number * 2}
              </span>
              <span className="truncate text-zinc-900 dark:text-zinc-100" title={teamB.name}>
                {teamB.name}
              </span>
              {teamB.organization && (
                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate font-mono">
                  ({teamB.organization})
                </span>
              )}
            </>
          ) : isBye ? (
            <span className="text-zinc-400 dark:text-zinc-500 italic font-mono text-[11px]">
              BYE (Auto Advance)
            </span>
          ) : (
            <span className="text-zinc-400 dark:text-zinc-500 italic font-mono text-[11px]">
              TBD / Winner
            </span>
          )}
        </div>
        <div className="font-mono text-xs font-bold shrink-0 text-zinc-900 dark:text-zinc-100">
          {match.status === 'completed' ? match.team_b_wins : '-'}
        </div>
      </div>

      {/* Score Button, Adjust Button, or Advancing Winner Indicator */}
      {(canEnterScore || canAdjust) && (
        <div className="px-2.5 py-1 bg-zinc-50 dark:bg-zinc-800/80 border-t border-zinc-200 dark:border-zinc-700 flex items-center justify-between text-[10px] font-mono">
          <div className="flex items-center gap-2">
            {canEnterScore && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onMatchClick && onMatchClick(match);
                }}
                className={`inline-flex items-center gap-1 font-bold transition-colors cursor-pointer ${
                  match.status === 'completed'
                    ? 'text-amber-600 dark:text-amber-400 hover:underline'
                    : 'text-emerald-600 dark:text-emerald-400 hover:underline'
                }`}
              >
                {match.status === 'completed' ? (
                  <>
                    <Edit2 className="w-3 h-3" />
                    <span>Correct Score</span>
                  </>
                ) : (
                  <>
                    <Award className="w-3 h-3" />
                    <span>Enter Result</span>
                  </>
                )}
              </button>
            )}

            {canAdjust && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAdjustClick && onAdjustClick(match);
                }}
                className="inline-flex items-center gap-1 font-bold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                title="Adjust team assignment or seed for this unplayed match"
              >
                <Sliders className="w-3 h-3" />
                <span>Adjust</span>
              </button>
            )}
          </div>

          {match.advancing_team && (
            <span className="text-emerald-600 dark:text-emerald-400 truncate max-w-[120px]">
              Adv: {match.advancing_team.name}
            </span>
          )}
        </div>
      )}

      {/* Advancing Winner Indicator if BYE */}
      {!canEnterScore && (match.advancing_team || (isBye && (teamA || teamB))) && (
        <div className="px-2.5 py-1 bg-zinc-50 dark:bg-zinc-800/50 border-t border-zinc-200 dark:border-zinc-700 flex items-center justify-between text-[10px] font-mono text-zinc-500 dark:text-zinc-400">
          <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <ArrowRight className="w-3 h-3" />
            <span>Advances: {(match.advancing_team || teamA || teamB)?.name}</span>
          </span>
        </div>
      )}
    </div>
  );
};
