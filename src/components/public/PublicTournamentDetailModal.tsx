import React, { useState, useEffect } from 'react';
import {
  X, Trophy, Gamepad2, Users, Calendar, MapPin, Shield, Clock
} from 'lucide-react';
import {
  fetchPublicTournamentDetails,
  type PublicTournamentItem,
  type PublicMatchItem
} from '../../lib/public-portal-service';
import type { TeamRow } from '../../lib/tournaments-service';
import type { StandingRow } from '../../lib/scorekeeping-service';
import type { TournamentBracketTree, BracketRound, BracketNode } from '../../lib/bracket-service';

interface PublicTournamentDetailModalProps {
  isOpen: boolean;
  tournamentId: string | null;
  onClose: () => void;
}

export const PublicTournamentDetailModal: React.FC<PublicTournamentDetailModalProps> = ({
  isOpen,
  tournamentId,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'teams' | 'matches' | 'standings' | 'bracket'>('overview');
  const [tournament, setTournament] = useState<PublicTournamentItem | null>(null);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [matches, setMatches] = useState<PublicMatchItem[]>([]);
  const [standings, setStandings] = useState<StandingRow[]>([]);
  const [bracketTree, setBracketTree] = useState<TournamentBracketTree | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && tournamentId) {
      loadDetails(tournamentId);
    }
  }, [isOpen, tournamentId]);

  const loadDetails = async (id: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchPublicTournamentDetails(id);
      if (res.error || !res.tournament) {
        setError(res.error || 'Tournament not found.');
      } else {
        setTournament(res.tournament);
        setTeams(res.teams);
        setMatches(res.matches);
        setStandings(res.standings);
        setBracketTree(res.bracketTree);
        setActiveTab('overview');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load tournament details');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const isRoundRobinOrLeague = tournament?.format === 'round_robin' || tournament?.format === 'league';
  const isElimination = tournament?.format === 'single_elimination' || tournament?.format === 'double_elimination';

  const teamsMap = new Map(teams.map((t) => [t.id, t.name]));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-xs overflow-y-auto">
      <div
        className="w-full max-w-4xl rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tournament-detail-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className={`p-2 rounded border ${tournament?.discipline_category === 'esports'
              ? 'bg-[var(--accent-esports)]/10 text-[var(--accent-esports)] border-[var(--accent-esports)]/30'
              : 'bg-[var(--accent-sports)]/10 text-[var(--accent-sports)] border-[var(--accent-sports)]/30'
              }`}>
              {tournament?.discipline_category === 'esports' ? (
                <Gamepad2 className="w-6 h-6" />
              ) : (
                <Trophy className="w-6 h-6" />
              )}
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-[var(--canvas)] border border-[var(--border)] text-[var(--text-primary)]">
                  {tournament?.sport_type}
                </span>

                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-wider bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)]">
                  {tournament?.format.replace('_', ' ')}
                </span>

                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${tournament?.status === 'ongoing' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30' :
                  tournament?.status === 'completed' ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30' :
                    'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                  }`}>
                  {tournament?.status}
                </span>
              </div>

              <h2 id="tournament-detail-title" className="text-base sm:text-xl font-bold text-[var(--text-primary)] tracking-tight mt-1 font-heading">
                {tournament?.title || 'Tournament Details'}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center border-b border-[var(--border)] bg-[var(--surface-elevated)] px-5 text-xs font-mono overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`py-3 px-4 border-b-2 font-medium transition-colors cursor-pointer whitespace-nowrap ${activeTab === 'overview'
              ? 'border-[var(--primary-accent)] text-[var(--primary-accent)] font-bold'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
          >
            Overview
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('teams')}
            className={`py-3 px-4 border-b-2 font-medium transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${activeTab === 'teams'
              ? 'border-[var(--primary-accent)] text-[var(--primary-accent)] font-bold'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
          >
            <span>Teams</span>
            <span className="px-1.5 py-0.2 rounded text-[10px] bg-[var(--canvas)] border border-[var(--border)]">
              {teams.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('matches')}
            className={`py-3 px-4 border-b-2 font-medium transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${activeTab === 'matches'
              ? 'border-[var(--primary-accent)] text-[var(--primary-accent)] font-bold'
              : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
          >
            <span>Match Schedule</span>
            <span className="px-1.5 py-0.2 rounded text-[10px] bg-[var(--canvas)] border border-[var(--border)]">
              {matches.length}
            </span>
          </button>

          {isRoundRobinOrLeague && (
            <button
              type="button"
              onClick={() => setActiveTab('standings')}
              className={`py-3 px-4 border-b-2 font-medium transition-colors cursor-pointer whitespace-nowrap ${activeTab === 'standings'
                ? 'border-[var(--primary-accent)] text-[var(--primary-accent)] font-bold'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
            >
              Standings
            </button>
          )}

          {isElimination && (
            <button
              type="button"
              onClick={() => setActiveTab('bracket')}
              className={`py-3 px-4 border-b-2 font-medium transition-colors cursor-pointer whitespace-nowrap ${activeTab === 'bracket'
                ? 'border-[var(--primary-accent)] text-[var(--primary-accent)] font-bold'
                : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
            >
              Bracket View
            </button>
          )}
        </div>

        {/* Content Body */}
        <div className="p-5 max-h-[65vh] overflow-y-auto text-xs font-mono">
          {isLoading ? (
            <div className="p-12 text-center text-[var(--text-muted)]">
              Loading official tournament records...
            </div>
          ) : error ? (
            <div className="p-4 rounded bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-400">
              {error}
            </div>
          ) : !tournament ? null : (
            <div>
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-4">
                  {/* Champion Banner if completed */}
                  {tournament.status === 'completed' && tournament.champion_team_name && (
                    <div className="p-4 rounded border border-amber-500/40 bg-amber-500/10 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded bg-amber-500 text-black font-bold">
                          <Trophy className="w-6 h-6" />
                        </div>
                        <div>
                          <div className="text-[11px] font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                            Tournament Champion & Official Winner
                          </div>
                          <div className="text-base font-bold text-[var(--text-primary)] font-heading">
                            {tournament.champion_team_name}
                          </div>
                          {tournament.runner_up_team_name && (
                            <div className="text-xs text-[var(--text-muted)] mt-0.5">
                              Runner-Up: <strong className="text-[var(--text-primary)]">{tournament.runner_up_team_name}</strong>
                            </div>
                          )}
                        </div>
                      </div>

                      <span className="hidden sm:inline-block px-3 py-1 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-[11px] border border-amber-500/30">
                        OFFICIAL CONCLUDED
                      </span>
                    </div>
                  )}

                  {/* Summary Details Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded border border-[var(--border)] bg-[var(--surface-elevated)]">
                    <div className="flex items-start gap-2.5">
                      <Calendar className="w-4 h-4 text-[var(--primary-accent)] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Tournament Dates</div>
                        <div className="font-semibold text-[var(--text-primary)] text-xs mt-0.5">
                          {new Date(tournament.start_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                          {tournament.end_date && ` — ${new Date(tournament.end_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Designated Venue</div>
                        <div className="font-semibold text-[var(--text-primary)] text-xs mt-0.5">
                          {tournament.venue_name}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {tournament.venue_address}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 pt-2 border-t border-[var(--border)]">
                      <Users className="w-4 h-4 text-[var(--accent-event)] mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Registered Teams</div>
                        <div className="font-semibold text-[var(--text-primary)] text-xs mt-0.5">
                          {teams.length} Teams Registered
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 pt-2 border-t border-[var(--border)]">
                      <Shield className="w-4 h-4 text-purple-500 mt-0.5 shrink-0" />
                      <div>
                        <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider">Format & Advancement</div>
                        <div className="font-semibold text-[var(--text-primary)] text-xs mt-0.5">
                          {tournament.format.replace('_', ' ').toUpperCase()}
                          {tournament.qualification_slots > 0 && ` (Top ${tournament.qualification_slots} Advance)`}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Rules / Guidelines */}
                  {tournament.rules && (
                    <div className="p-4 rounded border border-[var(--border)] bg-[var(--surface)] space-y-1.5">
                      <div className="font-bold text-[11px] text-[var(--text-primary)] uppercase tracking-wider">
                        Tournament Rules & Regulations
                      </div>
                      <p className="text-xs text-[var(--text-primary)] font-sans whitespace-pre-line leading-relaxed">
                        {tournament.rules}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: TEAMS */}
              {activeTab === 'teams' && (
                <div>
                  {teams.length === 0 ? (
                    <div className="p-8 text-center rounded border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                      No participating teams registered yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {teams.map((tm, index) => (
                        <div
                          key={tm.id}
                          className="p-3 rounded border border-[var(--border)] bg-[var(--surface-elevated)] flex items-center justify-between shadow-xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-6 h-6 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center font-bold text-[10px] text-[var(--text-muted)] shrink-0">
                              {index + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-[var(--text-primary)] text-xs truncate">
                                {tm.name}
                              </div>
                              <div className="text-[10px] text-[var(--text-muted)] truncate">
                                {tm.organization || 'Barangay / Community Team'}
                              </div>
                            </div>
                          </div>

                          <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 shrink-0">
                            VERIFIED
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: MATCH SCHEDULE & RESULTS */}
              {activeTab === 'matches' && (
                <div className="space-y-3">
                  {matches.length === 0 ? (
                    <div className="p-8 text-center rounded border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                      No match fixtures scheduled yet for this tournament.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {matches.map((m) => {
                        const isCompleted = m.status === 'completed';
                        const isPostponed = m.status === 'postponed';

                        const dateStr = m.scheduled_time
                          ? new Date(m.scheduled_time).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                          : 'Date TBD';

                        return (
                          <div
                            key={m.id}
                            className="p-3.5 rounded border border-[var(--border)] bg-[var(--surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
                                <span className="font-bold text-[var(--primary-accent)]">
                                  {m.bracket_node_id || `Round ${m.round_number} Match ${m.match_number}`}
                                </span>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {dateStr}
                                </span>
                                <span>•</span>
                                <span className="flex items-center gap-1">
                                  <MapPin className="w-3 h-3" />
                                  {m.venue_name}
                                </span>
                              </div>

                              <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                                <span className={m.winner_team_id === m.team_a_id ? 'text-emerald-600 dark:text-emerald-400 font-extrabold' : ''}>
                                  {m.team_a_name}
                                </span>
                                <span className="text-[var(--text-muted)] text-[11px] font-normal">vs</span>
                                <span className={m.winner_team_id === m.team_b_id ? 'text-emerald-600 dark:text-emerald-400 font-extrabold' : ''}>
                                  {m.team_b_name}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
                              {isCompleted && (
                                <div className="text-right font-bold text-xs">
                                  <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                    {m.is_draw ? `Draw (${m.team_a_wins}-${m.team_b_wins})` : `${m.team_a_wins} - ${m.team_b_wins}`}
                                  </span>
                                </div>
                              )}

                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${isCompleted ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border border-zinc-500/30' :
                                isPostponed ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30' :
                                  m.status === 'ongoing' ? 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/30' :
                                    'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/30'
                                }`}>
                                {m.status}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: STANDINGS */}
              {activeTab === 'standings' && (
                <div>
                  {standings.length === 0 ? (
                    <div className="p-8 text-center rounded border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                      No matches completed yet to compute standings.
                    </div>
                  ) : (
                    <div className="border border-[var(--border)] rounded overflow-hidden">
                      <div className="overflow-x-auto w-full">
                        <table className="w-full text-left text-xs font-mono min-w-[580px]">
                          <thead className="bg-[var(--surface-elevated)] border-b border-[var(--border)] text-[10px] text-[var(--text-muted)] uppercase tracking-wider">
                            <tr>
                              <th className="py-2.5 px-3 text-center w-12">Rank</th>
                              <th className="py-2.5 px-3">Team</th>
                              <th className="py-2.5 px-2 text-center">MP</th>
                              <th className="py-2.5 px-2 text-center">W</th>
                              <th className="py-2.5 px-2 text-center">L</th>
                              <th className="py-2.5 px-2 text-center">D</th>
                              <th className="py-2.5 px-2 text-center">PF</th>
                              <th className="py-2.5 px-2 text-center">PA</th>
                              <th className="py-2.5 px-2 text-center">PD</th>
                              <th className="py-2.5 px-3 text-center font-bold text-blue-600 dark:text-blue-400">PTS</th>
                              <th className="py-2.5 px-3 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border)]">
                            {standings.map((s) => (
                              <tr key={s.id} className="hover:bg-[var(--surface-elevated)]/50 transition-colors">
                                <td className="py-2 px-3 text-center font-bold">
                                  {s.rank === 1 ? '🥇 1' : s.rank === 2 ? '🥈 2' : s.rank === 3 ? '🥉 3' : s.rank}
                                </td>
                                <td className="py-2 px-3 font-bold text-[var(--text-primary)]">
                                  {teamsMap.get(s.team_id) || 'Team'}
                                </td>
                                <td className="py-2 px-2 text-center">{s.matches_played}</td>
                                <td className="py-2 px-2 text-center text-emerald-600 font-bold">{s.wins}</td>
                                <td className="py-2 px-2 text-center text-red-600">{s.losses}</td>
                                <td className="py-2 px-2 text-center text-amber-600">{s.draws}</td>
                                <td className="py-2 px-2 text-center">{s.points_for}</td>
                                <td className="py-2 px-2 text-center">{s.points_against}</td>
                                <td className="py-2 px-2 text-center font-bold">
                                  {s.point_differential > 0 ? `+${s.point_differential}` : s.point_differential}
                                </td>
                                <td className="py-2 px-3 text-center font-extrabold text-blue-600 dark:text-blue-400 text-sm">
                                  {s.points}
                                </td>
                                <td className="py-2 px-3 text-right">
                                  {s.is_qualified ? (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                                      Clinched
                                    </span>
                                  ) : s.is_eliminated ? (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-zinc-500/10 text-zinc-500 border border-zinc-500/20">
                                      Eliminated
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-[var(--text-muted)]">In Contention</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: BRACKET VIEW */}
              {activeTab === 'bracket' && (
                <div>
                  {!bracketTree || bracketTree.upper_bracket.length === 0 ? (
                    <div className="p-8 text-center rounded border border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                      Bracket has not been generated for this elimination tournament yet.
                    </div>
                  ) : (
                    <div className="space-y-6">
                      <div className="overflow-x-auto pb-4">
                        <div className="flex gap-6 min-w-max">
                          {bracketTree.upper_bracket.map((round: BracketRound) => (
                            <div key={round.round_number} className="w-64 space-y-3 shrink-0">
                              <div className="p-2 rounded bg-[var(--surface-elevated)] border border-[var(--border)] text-center font-bold text-xs uppercase tracking-wider text-[var(--text-primary)]">
                                {round.round_name}
                              </div>

                              <div className="space-y-3">
                                {round.matches.map((bm: BracketNode) => {
                                  const teamAName = bm.team_a_id ? teamsMap.get(bm.team_a_id) || 'Team A' : 'TBD';
                                  const teamBName = bm.team_b_id ? teamsMap.get(bm.team_b_id) || 'Team B' : 'TBD';
                                  const isDone = bm.status === 'completed';

                                  return (
                                    <div
                                      key={bm.id}
                                      className="p-2.5 rounded border border-[var(--border)] bg-[var(--surface)] space-y-1.5 shadow-xs"
                                    >
                                      <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                                        <span>{bm.bracket_node_id || `Match ${bm.match_number}`}</span>
                                        <span className={`px-1.5 py-0.2 rounded font-bold uppercase ${isDone ? 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-400' : 'bg-blue-500/10 text-blue-600'
                                          }`}>
                                          {bm.status}
                                        </span>
                                      </div>

                                      <div className="space-y-1">
                                        <div className={`flex items-center justify-between text-xs px-2 py-1 rounded ${bm.winner_team_id === bm.team_a_id ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold' : 'text-[var(--text-primary)]'
                                          }`}>
                                          <span className="truncate">{teamAName}</span>
                                          <span className="font-mono">{bm.team_a_wins}</span>
                                        </div>

                                        <div className={`flex items-center justify-between text-xs px-2 py-1 rounded ${bm.winner_team_id === bm.team_b_id ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold' : 'text-[var(--text-primary)]'
                                          }`}>
                                          <span className="truncate">{teamBName}</span>
                                          <span className="font-mono">{bm.team_b_wins}</span>
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[var(--border)] bg-[var(--surface-elevated)] shrink-0">
          <div className="text-[11px] text-[var(--text-muted)] font-mono">
            Magsaysay Sports & Events Portal
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded text-xs font-semibold bg-[var(--surface)] border border-[var(--border)] text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
