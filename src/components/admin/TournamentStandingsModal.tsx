import React, { useState, useEffect } from 'react';
import {
  Trophy, RefreshCw, CheckCircle2, X, Shield
} from 'lucide-react';
import type { Tournament } from '../../lib/tournaments-service';
import {
  calculateTournamentStandings,
  type StandingRow,
  getLocalMatchGamesStore
} from '../../lib/scorekeeping-service';
import { getLocalTeamsStore } from '../../lib/tournaments-service';
import { getLocalMatchesStore } from '../../lib/bracket-service';

interface TournamentStandingsModalProps {
  isOpen: boolean;
  tournament: Tournament | null;
  onClose: () => void;
}

export const TournamentStandingsModal: React.FC<TournamentStandingsModalProps> = ({
  isOpen,
  tournament,
  onClose,
}) => {
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [teamsMap, setTeamsMap] = useState<Map<string, string>>(new Map());

  useEffect(() => {
    if (isOpen && tournament) {
      loadStandings();
    }
  }, [isOpen, tournament]);

  const loadStandings = () => {
    if (!tournament) return;
    const teams = getLocalTeamsStore().filter((t) => t.tournament_id === tournament.id);
    const matches = getLocalMatchesStore().filter((m) => m.tournament_id === tournament.id);
    const matchGames = getLocalMatchGamesStore();

    const tMap = new Map<string, string>();
    for (const tm of teams) {
      tMap.set(tm.id, tm.name);
    }
    setTeamsMap(tMap);

    const calculated = calculateTournamentStandings(tournament, teams, matches, matchGames);
    setStandings(calculated);
  };

  if (!isOpen || !tournament) return null;

  const isFootball = tournament.sport_type.toLowerCase() === 'football';
  const qualificationSlots = tournament.qualification_slots || 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-4xl rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="standings-modal-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/80 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="standings-modal-title" className="text-base font-bold text-[var(--color-primary-text)] tracking-tight">
                  {tournament.title} Standings
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-primary-text)]">
                  {tournament.format.replace('_', ' ')}
                </span>
                {qualificationSlots > 0 && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                    Top {qualificationSlots} Advance
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--color-muted-text)] font-mono">
                {tournament.sport_type} • Official Municipal Points Table
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadStandings}
              className="p-1.5 rounded text-[var(--color-muted-text)] hover:text-blue-500 hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
              title="Recalculate Standings"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded text-[var(--color-muted-text)] hover:text-[var(--color-primary-text)] hover:bg-[var(--color-surface)] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Table */}
        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {standings.length === 0 ? (
            <div className="p-8 text-center rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-xs font-mono text-[var(--color-muted-text)]">
              No registered teams or matches found for this tournament.
            </div>
          ) : (
            <div className="border border-[var(--color-border)] rounded-md overflow-hidden bg-[var(--color-surface)]">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead className="bg-[var(--color-surface-elevated)] border-b border-[var(--color-border)] text-[11px] text-[var(--color-muted-text)] uppercase tracking-wider">
                    <tr>
                      <th className="py-2.5 px-3 text-center w-12">Rank</th>
                      <th className="py-2.5 px-3">Team</th>
                      <th className="py-2.5 px-2 text-center" title="Matches Played">MP</th>
                      <th className="py-2.5 px-2 text-center" title="Wins">W</th>
                      <th className="py-2.5 px-2 text-center" title="Losses">L</th>
                      <th className="py-2.5 px-2 text-center" title="Draws">D</th>
                      <th className="py-2.5 px-2 text-center" title="Points For / Goals For">PF</th>
                      <th className="py-2.5 px-2 text-center" title="Points Against / Goals Against">PA</th>
                      <th className="py-2.5 px-2 text-center" title="Point Differential">PD</th>
                      <th className="py-2.5 px-3 text-center font-bold text-blue-600 dark:text-blue-400" title="Tournament Points">PTS</th>
                      <th className="py-2.5 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {standings.map((row) => {
                      const teamName = teamsMap.get(row.team_id) || 'Unknown Team';
                      const isRank1 = row.rank === 1;
                      const isClinched = row.is_qualified;
                      const isEliminated = row.is_eliminated;

                      return (
                        <tr
                          key={row.id}
                          className={`hover:bg-[var(--color-surface-elevated)] transition-colors ${
                            isClinched ? 'bg-blue-500/5' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3 text-center font-bold">
                            {isRank1 ? (
                              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px]">
                                1
                              </span>
                            ) : (
                              row.rank
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[var(--color-primary-text)]">
                            <div className="flex items-center gap-1.5">
                              {isRank1 && <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                              <span>{teamName}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-2 text-center text-[var(--color-muted-text)]">{row.matches_played}</td>
                          <td className="py-2.5 px-2 text-center font-bold text-emerald-600 dark:text-emerald-400">{row.wins}</td>
                          <td className="py-2.5 px-2 text-center text-red-500">{row.losses}</td>
                          <td className="py-2.5 px-2 text-center text-[var(--color-muted-text)]">{row.draws}</td>
                          <td className="py-2.5 px-2 text-center text-[var(--color-muted-text)]">{row.points_for}</td>
                          <td className="py-2.5 px-2 text-center text-[var(--color-muted-text)]">{row.points_against}</td>
                          <td className={`py-2.5 px-2 text-center font-bold ${
                            row.point_differential > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : row.point_differential < 0
                              ? 'text-red-500'
                              : 'text-zinc-400'
                          }`}>
                            {row.point_differential > 0 ? `+${row.point_differential}` : row.point_differential}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-sm text-blue-600 dark:text-blue-400">
                            {row.points}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {isClinched ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30">
                                <CheckCircle2 className="w-3 h-3" /> CLINCHED
                              </span>
                            ) : isEliminated ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-zinc-500/10 text-zinc-500">
                                ELIMINATED
                              </span>
                            ) : (
                              <span className="text-[10px] text-zinc-400">CONTENDING</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Tiebreaker & Scoring Legend */}
          <div className="p-3.5 rounded border border-[var(--color-border)] bg-[var(--color-surface-elevated)] space-y-1.5 text-xs font-mono text-[var(--color-muted-text)]">
            <div className="font-bold text-[var(--color-primary-text)] flex items-center gap-1.5 uppercase tracking-wide text-[11px]">
              <Shield className="w-3.5 h-3.5 text-blue-500" />
              <span>Standings Engine & Tie-Breaking Rules</span>
            </div>
            <p>
              • Points System: {isFootball ? 'Football Standard (Win = 3 PTS, Draw = 1 PT, Loss = 0 PTS)' : 'Sport Default (Win = 2 PTS, Draw = 1 PT, Loss = 0 PTS)'}.
            </p>
            <p>
              • Deterministic Tiebreakers: 1. Points &gt; 2. Wins &gt; 3. Head-to-Head Result &gt; 4. Point Differential &gt; 5. Points Scored &gt; 6. Team Name Alphabetical.
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)] font-mono text-xs text-[var(--color-muted-text)]">
          <div>Stage 08 Results & Standings Engine</div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-primary-text)] hover:bg-[var(--color-surface-elevated)] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
