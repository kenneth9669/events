import React, { useState, useEffect } from 'react';
import {
  Trophy, CheckCircle2, AlertCircle, X, Award, Shield
} from 'lucide-react';
import type { MatchScheduleItem } from '../../lib/scheduling-service';
import type { SeriesFormat } from '../../types/database';
import {
  validateMatchResult,
  finalizeMatchResult,
  getRequiredSeriesWins,
  getMaxSeriesGames,
  type GameScoreInput
} from '../../lib/scorekeeping-service';
import { getLocalTournamentsStore } from '../../lib/tournaments-service';

interface RecordMatchResultModalProps {
  isOpen: boolean;
  match: MatchScheduleItem | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const RecordMatchResultModal: React.FC<RecordMatchResultModalProps> = ({
  isOpen,
  match,
  onClose,
  onSuccess,
}) => {
  const [teamAWins, setTeamAWins] = useState<number>(0);
  const [teamBWins, setTeamBWins] = useState<number>(0);
  const [selectedWinnerId, setSelectedWinnerId] = useState<string | null>(null);
  const [isDraw, setIsDraw] = useState<boolean>(false);
  const [gameScores, setGameScores] = useState<GameScoreInput[]>([]);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Initialize modal state when match opens
  useEffect(() => {
    if (match) {
      setTeamAWins(match.team_a_wins || 0);
      setTeamBWins(match.team_b_wins || 0);
      setSelectedWinnerId(match.winner_team_id || null);
      setIsDraw((match as any).is_draw || false);
      setErrorMessage(null);

      // Initialize game score rows based on series format
      const seriesFormat = (match.series_format as SeriesFormat) || 'best_of_1';
      const maxGames = getMaxSeriesGames(seriesFormat, match.custom_best_of_target);

      const initialGames: GameScoreInput[] = [];
      for (let i = 1; i <= Math.min(maxGames, 3); i++) {
        initialGames.push({
          game_number: i,
          team_a_score: 0,
          team_b_score: 0,
          winner_team_id: null,
        });
      }
      setGameScores(initialGames);
    }
  }, [match]);

  if (!isOpen || !match) return null;

  const tournament = getLocalTournamentsStore().find((t) => t.id === match.tournament_id);
  const sportType = match.sport_type || tournament?.sport_type || 'Sports';
  const isFootball = sportType.toLowerCase() === 'football';
  const isElimination =
    match.bracket_type === 'upper' ||
    match.bracket_type === 'lower' ||
    match.bracket_type === 'final' ||
    tournament?.format === 'single_elimination' ||
    tournament?.format === 'double_elimination';

  const seriesFormat = (match.series_format as SeriesFormat) || 'best_of_1';
  const requiredWins = getRequiredSeriesWins(seriesFormat, match.custom_best_of_target);

  const ineligibilityReason =
    match.status === 'cancelled' ? 'This match has been cancelled. Only active or scheduled matches can be scored.' :
    match.status === 'postponed' ? 'This match has been postponed. Reschedule the match before recording official results.' :
    !match.team_a_id || !match.team_b_id ? 'Competing teams have not yet advanced to this fixture. Both teams must be determined before scoring.' :
    null;

  const handleWinnerSelect = (winnerId: string | null) => {
    setSelectedWinnerId(winnerId);
    setIsDraw(false);
    if (winnerId === match.team_a_id) {
      setTeamAWins(requiredWins);
      if (teamBWins >= requiredWins) setTeamBWins(Math.max(0, requiredWins - 1));
    } else if (winnerId === match.team_b_id) {
      setTeamBWins(requiredWins);
      if (teamAWins >= requiredWins) setTeamAWins(Math.max(0, requiredWins - 1));
    }
  };

  const handleTeamAWinsChange = (val: number) => {
    const wins = Math.max(0, val);
    setTeamAWins(wins);
    if (wins > teamBWins) {
      setSelectedWinnerId(match.team_a_id);
      setIsDraw(false);
    } else if (wins < teamBWins) {
      setSelectedWinnerId(match.team_b_id);
      setIsDraw(false);
    } else if (wins === teamBWins && wins > 0 && isFootball && !isElimination) {
      setIsDraw(true);
      setSelectedWinnerId(null);
    }
  };

  const handleTeamBWinsChange = (val: number) => {
    const wins = Math.max(0, val);
    setTeamBWins(wins);
    if (wins > teamAWins) {
      setSelectedWinnerId(match.team_b_id);
      setIsDraw(false);
    } else if (wins < teamAWins) {
      setSelectedWinnerId(match.team_a_id);
      setIsDraw(false);
    } else if (wins === teamAWins && wins > 0 && isFootball && !isElimination) {
      setIsDraw(true);
      setSelectedWinnerId(null);
    }
  };

  const handleDrawToggle = () => {
    if (isDraw) {
      setIsDraw(false);
    } else {
      setIsDraw(true);
      setSelectedWinnerId(null);
      setTeamAWins(1);
      setTeamBWins(1);
    }
  };

  const handleGameScoreChange = (index: number, field: 'team_a_score' | 'team_b_score', val: string) => {
    const num = parseInt(val, 10);
    const updated = [...gameScores];
    updated[index] = {
      ...updated[index],
      [field]: isNaN(num) ? 0 : Math.max(0, num),
    };

    // Auto determine game winner if scores differ
    const scoreA = updated[index].team_a_score;
    const scoreB = updated[index].team_b_score;
    if (scoreA > scoreB) {
      updated[index].winner_team_id = match.team_a_id;
    } else if (scoreB > scoreA) {
      updated[index].winner_team_id = match.team_b_id;
    } else {
      updated[index].winner_team_id = null;
    }

    setGameScores(updated);

    // Auto update series wins from game scores
    let winsA = 0;
    let winsB = 0;
    for (const g of updated) {
      if (g.winner_team_id === match.team_a_id) winsA++;
      if (g.winner_team_id === match.team_b_id) winsB++;
    }
    setTeamAWins(winsA);
    setTeamBWins(winsB);

    if (winsA >= requiredWins) {
      setSelectedWinnerId(match.team_a_id);
      setIsDraw(false);
    } else if (winsB >= requiredWins) {
      setSelectedWinnerId(match.team_b_id);
      setIsDraw(false);
    }
  };

  const addGameRow = () => {
    const maxGames = getMaxSeriesGames(seriesFormat, match.custom_best_of_target);
    if (gameScores.length < maxGames) {
      setGameScores([
        ...gameScores,
        {
          game_number: gameScores.length + 1,
          team_a_score: 0,
          team_b_score: 0,
          winner_team_id: null,
        },
      ]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const loserId = isDraw
      ? null
      : selectedWinnerId === match.team_a_id
      ? match.team_b_id
      : match.team_a_id;

    // Validate
    if (tournament) {
      const validation = validateMatchResult(match, tournament, {
        team_a_wins: teamAWins,
        team_b_wins: teamBWins,
        winner_team_id: selectedWinnerId,
        loser_team_id: loserId,
        is_draw: isDraw,
        game_scores: gameScores,
      });

      if (!validation.isValid) {
        setErrorMessage(validation.error || 'Invalid result');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const res = await finalizeMatchResult({
        match_id: match.id,
        team_a_wins: teamAWins,
        team_b_wins: teamBWins,
        winner_team_id: selectedWinnerId,
        loser_team_id: loserId,
        is_draw: isDraw,
        game_scores: gameScores,
      });

      if (res.success) {
        onSuccess();
        onClose();
      } else {
        setErrorMessage(res.error || 'Failed to finalize match result');
      }
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'An unexpected error occurred');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-2xl rounded-lg bg-white dark:bg-zinc-900 bg-[var(--color-surface)] border border-zinc-200 dark:border-zinc-800 border-[var(--color-border)] shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-result-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h2 id="record-result-title" className="text-base font-bold text-[var(--color-primary-text)] tracking-tight">
                Record Official Match Result
              </h2>
              <p className="text-xs text-[var(--color-muted-text)] font-mono">
                {match.bracket_node_id || `Round ${match.round_number}`} • {match.tournament_title}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
            title="Close dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {errorMessage && (
            <div className="p-3 rounded bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400 text-xs font-mono flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>{errorMessage}</div>
            </div>
          )}

          {ineligibilityReason && (
            <div className="p-3 rounded bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-xs font-mono flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
              <div>
                <div className="font-bold">Match Not Ready for Scoring</div>
                <div className="mt-0.5">{ineligibilityReason}</div>
              </div>
            </div>
          )}

          {/* Fixture Matchup Card */}
          <div className="p-4 rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)] shadow-xs">
            <div className="flex items-center justify-between mb-3 text-xs font-mono text-[var(--color-muted-text)]">
              <span className="uppercase font-semibold">{sportType} • {seriesFormat.replace('_', ' ').toUpperCase()}</span>
              <span>Requires {requiredWins} {requiredWins === 1 ? 'Win' : 'Wins'} to Clinch</span>
            </div>

            <div className="grid grid-cols-11 items-center gap-2 text-center">
              {/* Team A */}
              <div
                onClick={() => handleWinnerSelect(match.team_a_id)}
                className={`col-span-5 p-3 rounded border text-left cursor-pointer transition-all ${
                  selectedWinnerId === match.team_a_id
                    ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-zinc-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold text-zinc-400">TEAM A (HOME)</span>
                  {selectedWinnerId === match.team_a_id && (
                    <span className="text-[10px] font-mono font-bold text-emerald-500 flex items-center gap-1">
                      <Award className="w-3 h-3" /> WINNER
                    </span>
                  )}
                </div>
                <div className="font-bold text-sm text-[var(--color-primary-text)] truncate mt-1">
                  {match.team_a_name || 'TBD'}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <label className="text-xs font-mono text-[var(--color-muted-text)]">Series Wins:</label>
                  <input
                    type="number"
                    min="0"
                    max={requiredWins}
                    value={teamAWins}
                    onChange={(e) => handleTeamAWinsChange(parseInt(e.target.value, 10) || 0)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-14 px-2 py-1 rounded bg-[var(--color-surface)] border border-[var(--color-border)] font-mono font-bold text-center text-sm text-[var(--color-primary-text)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleWinnerSelect(match.team_a_id);
                  }}
                  className={`mt-2.5 w-full py-1 px-2 rounded text-xs font-mono font-medium transition-colors cursor-pointer ${
                    selectedWinnerId === match.team_a_id
                      ? 'bg-emerald-600 text-white font-bold'
                      : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] hover:border-emerald-500'
                  }`}
                >
                  {selectedWinnerId === match.team_a_id ? '✓ Winner Selected' : 'Declare as Winner'}
                </button>
              </div>

              {/* VS Divider */}
              <div className="col-span-1 font-mono font-bold text-xs text-[var(--color-muted-text)]">
                VS
              </div>

              {/* Team B */}
              <div
                onClick={() => handleWinnerSelect(match.team_b_id)}
                className={`col-span-5 p-3 rounded border text-left cursor-pointer transition-all ${
                  selectedWinnerId === match.team_b_id
                    ? 'border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-zinc-400'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono font-bold text-zinc-400">TEAM B (AWAY)</span>
                  {selectedWinnerId === match.team_b_id && (
                    <span className="text-[10px] font-mono font-bold text-emerald-500 flex items-center gap-1">
                      <Award className="w-3 h-3" /> WINNER
                    </span>
                  )}
                </div>
                <div className="font-bold text-sm text-[var(--color-primary-text)] truncate mt-1">
                  {match.team_b_name || 'TBD'}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <label className="text-xs font-mono text-[var(--color-muted-text)]">Series Wins:</label>
                  <input
                    type="number"
                    min="0"
                    max={requiredWins}
                    value={teamBWins}
                    onChange={(e) => handleTeamBWinsChange(parseInt(e.target.value, 10) || 0)}
                    onClick={(e) => e.stopPropagation()}
                    className="w-14 px-2 py-1 rounded bg-[var(--color-surface)] border border-[var(--color-border)] font-mono font-bold text-center text-sm text-[var(--color-primary-text)]"
                  />
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleWinnerSelect(match.team_b_id);
                  }}
                  className={`mt-2.5 w-full py-1 px-2 rounded text-xs font-mono font-medium transition-colors cursor-pointer ${
                    selectedWinnerId === match.team_b_id
                      ? 'bg-emerald-600 text-white font-bold'
                      : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] hover:border-emerald-500'
                  }`}
                >
                  {selectedWinnerId === match.team_b_id ? '✓ Winner Selected' : 'Declare as Winner'}
                </button>
              </div>
            </div>

            {/* Draw Option (Football Round Robin/League Only) */}
            {isFootball && !isElimination && (
              <div className="mt-3 pt-3 border-t border-[var(--color-border)] flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs font-mono cursor-pointer text-[var(--color-primary-text)]">
                  <input
                    type="checkbox"
                    checked={isDraw}
                    onChange={handleDrawToggle}
                    className="rounded border-[var(--color-border)] text-blue-600 focus:ring-blue-500"
                  />
                  <span>Record as Draw (Tied Match - 1 PT Each)</span>
                </label>
                {isDraw && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-500 border border-blue-500/30">
                    DRAW MATCH
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Individual Game Scores Breakdown */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold font-mono uppercase tracking-wider text-[var(--color-primary-text)]">
                  Individual Game / Set Scores
                </h3>
                <p className="text-[11px] text-[var(--color-muted-text)] font-mono">
                  Enter final point totals for each game in the series.
                </p>
              </div>

              {gameScores.length < getMaxSeriesGames(seriesFormat, match.custom_best_of_target) && (
                <button
                  type="button"
                  onClick={addGameRow}
                  className="px-2.5 py-1 rounded bg-[var(--color-surface-elevated)] border border-[var(--color-border)] hover:border-blue-500 text-xs font-mono text-[var(--color-primary-text)] transition-colors cursor-pointer"
                >
                  + Add Game
                </button>
              )}
            </div>

            <div className="space-y-2">
              {gameScores.map((game, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-3 p-2.5 rounded border border-[var(--color-border)] bg-[var(--color-surface)] font-mono text-xs"
                >
                  <span className="w-16 font-bold text-zinc-400">Game {game.game_number}:</span>

                  {/* Team A score */}
                  <div className="flex-1 flex items-center justify-between gap-2">
                    <span className="truncate max-w-[120px] text-[var(--color-primary-text)] font-medium">
                      {match.team_a_name}
                    </span>
                    <input
                      type="number"
                      min="0"
                      value={game.team_a_score}
                      onChange={(e) => handleGameScoreChange(idx, 'team_a_score', e.target.value)}
                      className="w-16 px-2 py-1 rounded bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-center font-bold text-[var(--color-primary-text)]"
                    />
                  </div>

                  <span className="font-bold text-zinc-400">-</span>

                  {/* Team B score */}
                  <div className="flex-1 flex items-center justify-between gap-2">
                    <input
                      type="number"
                      min="0"
                      value={game.team_b_score}
                      onChange={(e) => handleGameScoreChange(idx, 'team_b_score', e.target.value)}
                      className="w-16 px-2 py-1 rounded bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-center font-bold text-[var(--color-primary-text)]"
                    />
                    <span className="truncate max-w-[120px] text-[var(--color-primary-text)] font-medium text-right">
                      {match.team_b_name}
                    </span>
                  </div>

                  {/* Game Winner Tag */}
                  <div className="w-24 text-right">
                    {game.winner_team_id ? (
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        {game.winner_team_id === match.team_a_id ? 'Team A' : 'Team B'} Win
                      </span>
                    ) : (
                      <span className="text-[10px] text-zinc-400">Tied</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Guidelines Banner */}
          <div className="p-3 rounded bg-blue-500/5 border border-blue-500/20 text-xs font-mono text-[var(--color-muted-text)] space-y-1">
            <div className="font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
              <Shield className="w-3.5 h-3.5" />
              <span>Final Match Result Verification</span>
            </div>
            <p>
              Submitting final scores completes the match fixture, advances the winner in elimination brackets,
              and updates standings for Round Robin or League competitions.
            </p>
          </div>

          {/* Form Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--color-border)]">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded bg-[var(--color-surface-elevated)] border border-[var(--color-border)] text-xs font-mono font-medium text-[var(--color-primary-text)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || Boolean(ineligibilityReason)}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-mono font-medium transition-colors cursor-pointer shadow-xs disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Finalizing Result...</span>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Save & Finalize Result</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
