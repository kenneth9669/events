import React, { useState, useEffect, useMemo } from 'react';
import {
  Printer,
  X,
  Users,
  Calendar,
  CheckCircle2,
  FileText,
  GitFork,
  Award,
} from 'lucide-react';
import type { TournamentRow } from '../../lib/tournaments-service';
import {
  getLocalTournamentsStore,
  fetchTeamsForTournament,
  type TeamRow,
  getDisciplineCategory,
} from '../../lib/tournaments-service';
import {
  fetchMatchesForTournament,
  getTournamentBracketTree,
  type MatchRow,
  type TournamentBracketTree,
  type BracketRound,
} from '../../lib/bracket-service';
import {
  generateTournamentStandingsReport,
  type EnrichedStandingRow,
} from '../../lib/reports-service';
import { resolveVenueInfo } from '../../lib/scheduling-service';
import { resolveTournamentChampionAndRunnerUp } from '../../lib/public-portal-service';

export type PrintableDocumentType =
  | 'summary'
  | 'participants'
  | 'schedule'
  | 'results'
  | 'standings'
  | 'bracket';

interface DocumentTypeOption {
  type: PrintableDocumentType;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

const DOCUMENT_TYPES: DocumentTypeOption[] = [
  {
    type: 'summary',
    label: 'Tournament Summary',
    shortLabel: 'Summary',
    icon: FileText,
    description: 'Comprehensive overview with metadata, dates, venue, and official champions',
  },
  {
    type: 'participants',
    label: 'Participants List',
    shortLabel: 'Participants',
    icon: Users,
    description: 'Official roster of all registered teams, affiliations, and status',
  },
  {
    type: 'schedule',
    label: 'Match Schedule',
    shortLabel: 'Schedule',
    icon: Calendar,
    description: 'Complete fixture calendar with rounds, contenders, venues, and match times',
  },
  {
    type: 'results',
    label: 'Tournament Results',
    shortLabel: 'Results',
    icon: CheckCircle2,
    description: 'Officially finalized match scorecards, series outcomes, and winners',
  },
  {
    type: 'standings',
    label: 'Final Standings',
    shortLabel: 'Standings',
    icon: Award,
    description: 'Final rankings, points table, and tiebreaker hierarchy',
  },
  {
    type: 'bracket',
    label: 'Tournament Bracket',
    shortLabel: 'Bracket',
    icon: GitFork,
    description: 'Printable bracket structure with match rounds and tournament progression',
  },
];

interface PrintableTournamentContentProps {
  tournament: TournamentRow;
  activeDoc: PrintableDocumentType;
  teams: TeamRow[];
  matches: MatchRow[];
  bracketTree: TournamentBracketTree | null;
  standings: EnrichedStandingRow[];
  tiebreakers: string[];
}

export const PrintableTournamentContent: React.FC<PrintableTournamentContentProps> = ({
  tournament,
  activeDoc,
  teams,
  matches,
  bracketTree,
  standings,
  tiebreakers,
}) => {
  const venue = resolveVenueInfo(tournament.venue_id);
  const isEsports = getDisciplineCategory(tournament.sport_type) === 'esports';
  const awards = resolveTournamentChampionAndRunnerUp(tournament, matches, teams);
  const printDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const printTime = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const completedMatches = matches.filter((m) => m.status === 'completed');
  const scheduledMatches = matches.filter(
    (m) => m.status === 'scheduled' || m.status === 'ongoing'
  );
  const postponedMatches = matches.filter(
    (m) => m.status === 'postponed' || m.status === 'cancelled'
  );

  const allBracketRounds: BracketRound[] = useMemo(() => {
    if (!bracketTree) return [];
    const rounds: BracketRound[] = [
      ...(bracketTree.upper_bracket || []),
      ...(bracketTree.lower_bracket || []),
    ];
    if (bracketTree.grand_final) {
      rounds.push({
        round_number: (bracketTree.upper_bracket?.length || 0) + 1,
        round_name: 'Championship / Grand Finals',
        bracket_type: 'final',
        matches: [
          bracketTree.grand_final,
          ...(bracketTree.grand_final_reset ? [bracketTree.grand_final_reset] : []),
        ],
      });
    }
    return rounds;
  }, [bracketTree]);

  return (
    <div className="printable-tournament-record text-zinc-900 bg-white font-sans text-xs space-y-6">
      {/* =================================================================== */}
      {/* DOCUMENT HEADER: Standardized Magsaysay Official Tournament Record */}
      {/* =================================================================== */}
      <div className="text-center border-b-2 border-zinc-900 pb-4">
        <h1 className="text-xl font-black tracking-tight text-zinc-950 uppercase">
          MAGSAYSAY
        </h1>
        <div className="text-xs font-semibold text-zinc-700 uppercase tracking-wider">
          Events & Tournament Management System
        </div>
        <div className="inline-block mt-2 px-3 py-0.5 border border-zinc-800 font-mono text-[11px] font-bold uppercase tracking-wider bg-zinc-100 text-zinc-900">
          {activeDoc === 'summary' && 'Official Tournament Summary'}
          {activeDoc === 'participants' && 'Official Participants Roster'}
          {activeDoc === 'schedule' && 'Official Tournament Match Schedule'}
          {activeDoc === 'results' && 'Official Tournament Match Results'}
          {activeDoc === 'standings' && 'Official Final Tournament Standings'}
          {activeDoc === 'bracket' && 'Official Tournament Elimination Bracket'}
        </div>
      </div>

      {/* =================================================================== */}
      {/* TOURNAMENT METADATA HEADER CARD */}
      {/* =================================================================== */}
      <div className="border border-zinc-300 p-3.5 bg-zinc-50/70 text-xs font-mono space-y-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 pb-2">
          <div>
            <div className="text-[10px] uppercase text-zinc-500 font-bold">Tournament Name</div>
            <div className="text-sm font-bold text-zinc-950 font-sans">{tournament.title}</div>
          </div>
          <div className="sm:text-right">
            <div className="text-[10px] uppercase text-zinc-500 font-bold">Discipline & Category</div>
            <div className="font-semibold text-zinc-900">
              {tournament.sport_type} • {isEsports ? 'Esports' : 'Traditional Sport'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
          <div>
            <span className="text-zinc-500">FORMAT:</span>{' '}
            <strong className="uppercase">{tournament.format.replace('_', ' ')}</strong>
            {tournament.qualification_slots > 0 && ` (Top-${tournament.qualification_slots})`}
          </div>
          <div>
            <span className="text-zinc-500">STATUS:</span>{' '}
            <strong className="uppercase">{tournament.status}</strong>
          </div>
          <div>
            <span className="text-zinc-500">DATES:</span>{' '}
            <strong>
              {tournament.start_date}
              {tournament.end_date ? ` to ${tournament.end_date}` : ''}
            </strong>
          </div>
          <div>
            <span className="text-zinc-500">VENUE:</span>{' '}
            <strong title={venue.address}>{venue.name}</strong>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* DOCUMENT A: TOURNAMENT SUMMARY */}
      {/* =================================================================== */}
      {activeDoc === 'summary' && (
        <div className="space-y-5">
          {/* Official Honors Banner if completed or determined */}
          {tournament.status === 'completed' && awards.champion_name && (
            <div className="border-2 border-amber-600 bg-amber-50/60 p-4 rounded-sm text-center space-y-1 print:border-zinc-800">
              <div className="text-[10px] uppercase font-bold tracking-widest text-amber-900 font-mono">
                Official Championship Placement
              </div>
              <div className="text-base font-black text-amber-950 font-sans flex items-center justify-center gap-1.5">
                <span>🏆 Champion:</span>
                <span>{awards.champion_name}</span>
              </div>
              {awards.runner_up_name && (
                <div className="text-xs font-semibold text-zinc-700 font-sans">
                  🥈 Runner-Up: {awards.runner_up_name}
                </div>
              )}
            </div>
          )}

          {/* Tournament Overview Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="border border-zinc-300 p-3.5 space-y-2">
              <h3 className="font-bold font-sans text-xs uppercase tracking-wide border-b border-zinc-200 pb-1.5 text-zinc-900">
                Participation & Progression
              </h3>
              <table className="w-full text-[11px] font-mono">
                <tbody>
                  <tr className="border-b border-zinc-100">
                    <td className="py-1 text-zinc-500">Registered Teams/Participants:</td>
                    <td className="py-1 text-right font-bold text-zinc-900">{teams.length}</td>
                  </tr>
                  <tr className="border-b border-zinc-100">
                    <td className="py-1 text-zinc-500">Competition Category:</td>
                    <td className="py-1 text-right font-bold text-zinc-900">
                      {isEsports ? 'Esports Division' : 'Traditional Sports'}
                    </td>
                  </tr>
                  <tr className="border-b border-zinc-100">
                    <td className="py-1 text-zinc-500">Tournament Format:</td>
                    <td className="py-1 text-right font-bold text-zinc-900 uppercase">
                      {tournament.format.replace('_', ' ')}
                    </td>
                  </tr>
                  <tr className="border-b border-zinc-100">
                    <td className="py-1 text-zinc-500">Advancement / Playoff Slots:</td>
                    <td className="py-1 text-right font-bold text-zinc-900">
                      {tournament.qualification_slots > 0
                        ? `Top ${tournament.qualification_slots} Qualify`
                        : 'Standard Elimination'}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1 text-zinc-500">Publication Status:</td>
                    <td className="py-1 text-right font-bold text-zinc-900 uppercase">
                      {tournament.publication_status}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="border border-zinc-300 p-3.5 space-y-2">
              <h3 className="font-bold font-sans text-xs uppercase tracking-wide border-b border-zinc-200 pb-1.5 text-zinc-900">
                Match Execution Metrics
              </h3>
              <table className="w-full text-[11px] font-mono">
                <tbody>
                  <tr className="border-b border-zinc-100">
                    <td className="py-1 text-zinc-500">Total Fixtures Generated:</td>
                    <td className="py-1 text-right font-bold text-zinc-900">{matches.length}</td>
                  </tr>
                  <tr className="border-b border-zinc-100">
                    <td className="py-1 text-zinc-500">Officially Completed Matches:</td>
                    <td className="py-1 text-right font-bold text-emerald-700">
                      {completedMatches.length}
                    </td>
                  </tr>
                  <tr className="border-b border-zinc-100">
                    <td className="py-1 text-zinc-500">Scheduled / In-Progress:</td>
                    <td className="py-1 text-right font-bold text-blue-700">
                      {scheduledMatches.length}
                    </td>
                  </tr>
                  <tr className="border-b border-zinc-100">
                    <td className="py-1 text-zinc-500">Postponed / Cancelled:</td>
                    <td className="py-1 text-right font-bold text-amber-700">
                      {postponedMatches.length}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-1 text-zinc-500">Tournament Lifecycle Status:</td>
                    <td className="py-1 text-right font-bold text-zinc-900 uppercase">
                      {tournament.status}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Tournament Guidelines & Rules */}
          {tournament.rules ? (
            <div className="border border-zinc-300 p-3.5 space-y-1.5">
              <h3 className="font-bold font-sans text-xs uppercase tracking-wide border-b border-zinc-200 pb-1 text-zinc-900">
                Official Tournament Rules & Guidelines
              </h3>
              <p className="text-[11px] text-zinc-800 leading-relaxed whitespace-pre-line font-sans">
                {tournament.rules}
              </p>
            </div>
          ) : (
            <div className="border border-zinc-200 p-3 text-[11px] text-zinc-500 italic text-center font-mono">
              Standard municipal competition rules and sports regulations apply.
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* DOCUMENT B: PARTICIPANTS LIST */}
      {/* =================================================================== */}
      {activeDoc === 'participants' && (
        <div className="space-y-4">
          <div className="border border-zinc-300 overflow-hidden">
            <table className="w-full text-left font-mono text-xs border-collapse">
              <thead className="bg-zinc-100 text-zinc-700 uppercase text-[10px] tracking-wider border-b border-zinc-300">
                <tr>
                  <th className="py-2 px-3 text-center w-10">#</th>
                  <th className="py-2 px-3">Team / Competitor Name</th>
                  <th className="py-2 px-3">Organization / Affiliation</th>
                  <th className="py-2 px-3 text-center">Registration Date</th>
                  <th className="py-2 px-3 text-center w-28">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {teams.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-zinc-500 italic">
                      No participating teams or competitors are currently registered for this tournament.
                    </td>
                  </tr>
                ) : (
                  teams.map((team, idx) => (
                    <tr key={team.id} className="hover:bg-zinc-50/50">
                      <td className="py-2 px-3 text-center font-bold text-zinc-600">{idx + 1}</td>
                      <td className="py-2 px-3 font-semibold text-zinc-950 font-sans">
                        {team.name}
                      </td>
                      <td className="py-2 px-3 text-zinc-700">
                        {team.organization || 'Independent / Municipal'}
                      </td>
                      <td className="py-2 px-3 text-center text-zinc-600">
                        {new Date(team.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-2 px-3 text-center">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-zinc-100 border border-zinc-300 text-zinc-800">
                          Active
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex justify-between items-center text-[11px] font-mono text-zinc-600 pt-1">
            <span>Total Registered Competitors: <strong>{teams.length}</strong></span>
            <span>Roster Certified Official</span>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DOCUMENT C: MATCH SCHEDULE */}
      {/* =================================================================== */}
      {activeDoc === 'schedule' && (
        <div className="space-y-4">
          <div className="border border-zinc-300 overflow-hidden">
            <table className="w-full text-left font-mono text-xs border-collapse">
              <thead className="bg-zinc-100 text-zinc-700 uppercase text-[10px] tracking-wider border-b border-zinc-300">
                <tr>
                  <th className="py-2 px-2.5 text-center w-16">Match #</th>
                  <th className="py-2 px-2.5 w-20">Round</th>
                  <th className="py-2 px-3">Contending Teams</th>
                  <th className="py-2 px-2.5">Date</th>
                  <th className="py-2 px-2.5">Time</th>
                  <th className="py-2 px-3">Designated Venue</th>
                  <th className="py-2 px-2.5 text-center w-24">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {matches.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-zinc-500 italic">
                      No match fixtures have been scheduled or generated for this tournament yet.
                    </td>
                  </tr>
                ) : (
                  matches
                    .slice()
                    .sort((a, b) => {
                      if (a.scheduled_time && b.scheduled_time) {
                        return new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime();
                      }
                      if (a.scheduled_time) return -1;
                      if (b.scheduled_time) return 1;
                      return (a.round_number || 1) - (b.round_number || 1);
                    })
                    .map((m) => {
                      const matchVenue = resolveVenueInfo(m.venue_id || tournament.venue_id);
                      const tA = teams.find((t) => t.id === m.team_a_id);
                      const tB = teams.find((t) => t.id === m.team_b_id);
                      const dateStr = m.scheduled_time
                        ? new Date(m.scheduled_time).toLocaleDateString()
                        : 'Unassigned';
                      const timeStr = m.scheduled_time
                        ? new Date(m.scheduled_time).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : 'TBD';

                      return (
                        <tr key={m.id} className="hover:bg-zinc-50/50">
                          <td className="py-2 px-2.5 text-center font-bold text-zinc-800">
                            {m.bracket_node_id || `M-${m.match_number}`}
                          </td>
                          <td className="py-2 px-2.5 text-zinc-700">
                            Round {m.round_number || 1}
                          </td>
                          <td className="py-2 px-3 font-semibold text-zinc-950 font-sans">
                            {tA ? tA.name : 'TBD'}{' '}
                            <span className="text-zinc-400 font-normal font-mono text-[11px]">vs</span>{' '}
                            {tB ? tB.name : 'TBD'}
                          </td>
                          <td className="py-2 px-2.5 text-zinc-700">{dateStr}</td>
                          <td className="py-2 px-2.5 text-zinc-700">{timeStr}</td>
                          <td className="py-2 px-3 text-zinc-700 truncate max-w-[150px]" title={matchVenue.name}>
                            {matchVenue.name}
                          </td>
                          <td className="py-2 px-2.5 text-center">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                m.status === 'completed'
                                  ? 'bg-zinc-100 text-zinc-800 border border-zinc-300'
                                  : m.status === 'postponed'
                                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                                  : m.status === 'ongoing'
                                  ? 'bg-blue-100 text-blue-900 border border-blue-300'
                                  : 'bg-zinc-50 text-zinc-600 border border-zinc-200'
                              }`}
                            >
                              {m.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex justify-between items-center text-[11px] font-mono text-zinc-600 pt-1">
            <span>Total Matches Listed: <strong>{matches.length}</strong></span>
            <span>Chronological Match Order</span>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DOCUMENT D: TOURNAMENT RESULTS */}
      {/* =================================================================== */}
      {activeDoc === 'results' && (
        <div className="space-y-4">
          <div className="p-2.5 bg-zinc-100 border border-zinc-300 text-[11px] font-mono text-zinc-700">
            <strong>NOTICE:</strong> This official record contains only validated and concluded match outcomes. Incomplete, ongoing, or postponed matches are excluded from finalized scoring totals.
          </div>

          <div className="border border-zinc-300 overflow-hidden">
            <table className="w-full text-left font-mono text-xs border-collapse">
              <thead className="bg-zinc-100 text-zinc-700 uppercase text-[10px] tracking-wider border-b border-zinc-300">
                <tr>
                  <th className="py-2 px-2.5 text-center w-16">Match #</th>
                  <th className="py-2 px-2.5 w-20">Round</th>
                  <th className="py-2 px-3">Contenders</th>
                  <th className="py-2 px-3 text-center w-24">Final Score</th>
                  <th className="py-2 px-3">Official Winner</th>
                  <th className="py-2 px-2.5 text-center">Date Concluded</th>
                  <th className="py-2 px-2.5 text-center w-24">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {completedMatches.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-zinc-500 italic">
                      No match results have been officially finalized for this tournament yet.
                    </td>
                  </tr>
                ) : (
                  completedMatches.map((m) => {
                    const tA = teams.find((t) => t.id === m.team_a_id);
                    const tB = teams.find((t) => t.id === m.team_b_id);
                    const winner = teams.find((t) => t.id === m.winner_team_id);
                    const scoreDisplay = `${m.team_a_wins || 0} - ${m.team_b_wins || 0}`;
                    const completedDate = m.completed_at
                      ? new Date(m.completed_at).toLocaleDateString()
                      : m.scheduled_time
                      ? new Date(m.scheduled_time).toLocaleDateString()
                      : 'Finalized';

                    return (
                      <tr key={m.id} className="hover:bg-zinc-50/50">
                        <td className="py-2 px-2.5 text-center font-bold text-zinc-800">
                          {m.bracket_node_id || `M-${m.match_number}`}
                        </td>
                        <td className="py-2 px-2.5 text-zinc-700">
                          Round {m.round_number || 1}
                        </td>
                        <td className="py-2 px-3 font-semibold text-zinc-950 font-sans">
                          {tA ? tA.name : 'Team A'}{' '}
                          <span className="text-zinc-400 font-normal font-mono text-[11px]">vs</span>{' '}
                          {tB ? tB.name : 'Team B'}
                        </td>
                        <td className="py-2 px-3 text-center font-bold text-zinc-950 text-sm">
                          {scoreDisplay}
                        </td>
                        <td className="py-2 px-3 font-bold text-emerald-800 font-sans">
                          {winner ? `🏆 ${winner.name}` : m.is_draw ? '🤝 Draw' : 'Concluded'}
                        </td>
                        <td className="py-2 px-2.5 text-center text-zinc-600">
                          {completedDate}
                        </td>
                        <td className="py-2 px-2.5 text-center">
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-zinc-100 border border-zinc-300 text-zinc-800">
                            Final
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="flex justify-between items-center text-[11px] font-mono text-zinc-600 pt-1">
            <span>Completed Match Records: <strong>{completedMatches.length}</strong></span>
            <span>Scores Officially Verified</span>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DOCUMENT E: FINAL STANDINGS */}
      {/* =================================================================== */}
      {activeDoc === 'standings' && (
        <div className="space-y-4">
          {/* Honors Summary Header if available */}
          {awards.champion_name && (
            <div className="border border-zinc-300 p-3 bg-zinc-50 flex items-center justify-between text-xs font-mono">
              <div className="flex items-center gap-2">
                <span className="text-base">🏆</span>
                <span>
                  Champion: <strong className="text-zinc-950 font-sans">{awards.champion_name}</strong>
                </span>
              </div>
              {awards.runner_up_name && (
                <div className="flex items-center gap-2">
                  <span className="text-base">🥈</span>
                  <span>
                    Runner-Up: <strong className="text-zinc-950 font-sans">{awards.runner_up_name}</strong>
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="border border-zinc-300 overflow-hidden">
            <table className="w-full text-left font-mono text-xs border-collapse">
              <thead className="bg-zinc-100 text-zinc-700 uppercase text-[10px] tracking-wider border-b border-zinc-300">
                <tr>
                  <th className="py-2 px-3 text-center w-12">Rank</th>
                  <th className="py-2 px-3">Team / Competitor</th>
                  <th className="py-2 px-2.5 text-center">P</th>
                  <th className="py-2 px-2.5 text-center">W</th>
                  <th className="py-2 px-2.5 text-center">D</th>
                  <th className="py-2 px-2.5 text-center">L</th>
                  <th className="py-2 px-2.5 text-center">PF</th>
                  <th className="py-2 px-2.5 text-center">PA</th>
                  <th className="py-2 px-2.5 text-center">Diff</th>
                  <th className="py-2 px-3 text-center font-bold text-zinc-950">PTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {standings.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-8 text-center text-zinc-500 italic">
                      Official final standings are not yet available or have not been calculated for this tournament.
                    </td>
                  </tr>
                ) : (
                  standings.map((s) => (
                    <tr key={s.id || s.team_id} className="hover:bg-zinc-50/50">
                      <td className="py-2 px-3 text-center font-bold">
                        {s.rank === 1 ? '🥇 1' : s.rank === 2 ? '🥈 2' : s.rank === 3 ? '🥉 3' : s.rank}
                      </td>
                      <td className="py-2 px-3 font-semibold text-zinc-950 font-sans">
                        {s.team_name}
                      </td>
                      <td className="py-2 px-2.5 text-center text-zinc-700">{s.matches_played}</td>
                      <td className="py-2 px-2.5 text-center text-emerald-800 font-bold">{s.wins}</td>
                      <td className="py-2 px-2.5 text-center text-zinc-600">{s.draws || 0}</td>
                      <td className="py-2 px-2.5 text-center text-red-700">{s.losses}</td>
                      <td className="py-2 px-2.5 text-center text-zinc-600">{s.points_for}</td>
                      <td className="py-2 px-2.5 text-center text-zinc-600">{s.points_against}</td>
                      <td className="py-2 px-2.5 text-center font-bold">
                        {s.point_differential > 0 ? `+${s.point_differential}` : s.point_differential}
                      </td>
                      <td className="py-2 px-3 text-center font-black text-sm text-zinc-950">
                        {s.points}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Tiebreaker Rules Footnote */}
          {tiebreakers.length > 0 && (
            <div className="p-2.5 border border-zinc-200 bg-zinc-50 text-[10px] font-mono text-zinc-600 space-y-1">
              <div className="font-bold text-zinc-900 uppercase">
                Official Tiebreaking Criteria Applied:
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {tiebreakers.map((rule, idx) => (
                  <span key={rule}>
                    {idx + 1}. {rule}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* DOCUMENT F: TOURNAMENT BRACKET */}
      {/* =================================================================== */}
      {activeDoc === 'bracket' && (
        <div className="space-y-4">
          {allBracketRounds.length === 0 ? (
            <div className="border border-zinc-300 p-8 text-center text-zinc-500 italic font-mono">
              {tournament.format === 'round_robin' || tournament.format === 'league'
                ? 'Round Robin and League tournaments use points standings tables. An elimination playoff bracket is available only if Top-N qualification slots have been generated.'
                : 'Tournament elimination bracket has not yet been generated for this tournament.'}
            </div>
          ) : (
            <div className="space-y-4">
              {allBracketRounds.map((round) => (
                <div key={`${round.bracket_type}-${round.round_number}`} className="border border-zinc-300 p-3 space-y-2">
                  <div className="flex items-center justify-between border-b border-zinc-200 pb-1 font-mono">
                    <span className="font-bold text-xs uppercase text-zinc-900">
                      {round.round_name} (Round {round.round_number})
                    </span>
                    <span className="text-[10px] text-zinc-500">
                      {round.matches.length} {round.matches.length === 1 ? 'Fixture' : 'Fixtures'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {round.matches.map((node) => {
                      const isBye = node.is_bye;
                      const hasWinner = Boolean(node.winner_team_id);
                      return (
                        <div
                          key={node.id}
                          className="border border-zinc-200 p-2.5 bg-zinc-50/50 space-y-1.5 font-mono text-[11px]"
                        >
                          <div className="flex items-center justify-between text-[10px] text-zinc-500">
                            <span className="font-bold">{node.bracket_node_id || `Match #${node.match_number}`}</span>
                            <span className="uppercase">{node.status}</span>
                          </div>

                          {/* Team A */}
                          <div
                            className={`flex items-center justify-between p-1 rounded ${
                              node.winner_team_id && node.winner_team_id === node.team_a_id
                                ? 'bg-zinc-200 font-bold text-zinc-950'
                                : 'text-zinc-800'
                            }`}
                          >
                            <span className="truncate">
                              {node.team_a ? node.team_a.name : isBye ? 'BYE' : 'TBD'}
                            </span>
                            <span className="font-bold text-xs ml-2">
                              {node.team_a_wins ?? (node.status === 'completed' ? 0 : '-')}
                            </span>
                          </div>

                          {/* Team B */}
                          <div
                            className={`flex items-center justify-between p-1 rounded ${
                              node.winner_team_id && node.winner_team_id === node.team_b_id
                                ? 'bg-zinc-200 font-bold text-zinc-950'
                                : 'text-zinc-800'
                            }`}
                          >
                            <span className="truncate">
                              {node.team_b ? node.team_b.name : isBye ? 'BYE' : 'TBD'}
                            </span>
                            <span className="font-bold text-xs ml-2">
                              {node.team_b_wins ?? (node.status === 'completed' ? 0 : '-')}
                            </span>
                          </div>

                          {hasWinner && (
                            <div className="text-[10px] text-emerald-800 font-semibold pt-1 border-t border-zinc-200 font-sans">
                              Advances: {node.winner_team_id === node.team_a_id ? node.team_a?.name : node.team_b?.name}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* DOCUMENT FOOTER & OFFICIAL SIGN-OFFS */}
      {/* =================================================================== */}
      <div className="pt-6 border-t border-zinc-300 space-y-6 print:pt-4 print:space-y-4">
        <div className="grid grid-cols-2 gap-8 text-[11px] font-mono">
          <div>
            <div className="text-[10px] uppercase font-bold text-zinc-500">Prepared By:</div>
            <div className="mt-8 border-b border-zinc-400 w-48 print:mt-6"></div>
            <div className="text-zinc-800 font-semibold mt-1">Tournament Coordinator / Admin</div>
            <div className="text-[10px] text-zinc-500">Events & Tournament Operations</div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-zinc-500">Certified Official:</div>
            <div className="mt-8 border-b border-zinc-400 w-48 print:mt-6"></div>
            <div className="text-zinc-800 font-semibold mt-1">Head Tournament Official / Ref</div>
            <div className="text-[10px] text-zinc-500">Magsaysay Sports & Tournament Administration</div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-center text-[10px] font-mono text-zinc-500 border-t border-zinc-200 pt-3">
          <span>Official Magsaysay Tournament Record</span>
          <span>
            Document Generated: {printDate} at {printTime}
          </span>
        </div>
      </div>
    </div>
  );
};

export interface PrintableTournamentDocumentsModalProps {
  isOpen: boolean;
  tournament: TournamentRow | null;
  initialDocumentType?: PrintableDocumentType;
  onClose: () => void;
}

export const PrintableTournamentDocumentsModal: React.FC<PrintableTournamentDocumentsModalProps> = ({
  isOpen,
  tournament,
  initialDocumentType = 'summary',
  onClose,
}) => {
  const [activeDoc, setActiveDoc] = useState<PrintableDocumentType>(initialDocumentType);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [bracketTree, setBracketTree] = useState<TournamentBracketTree | null>(null);
  const [standings, setStandings] = useState<EnrichedStandingRow[]>([]);
  const [tiebreakers, setTiebreakers] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    setActiveDoc(initialDocumentType);
  }, [initialDocumentType, isOpen]);

  useEffect(() => {
    if (!isOpen || !tournament) return;

    let isMounted = true;
    const loadTournamentData = async () => {
      setIsLoading(true);
      try {
        const [teamsRes, matchesRes, treeRes] = await Promise.all([
          fetchTeamsForTournament(tournament.id),
          fetchMatchesForTournament(tournament.id),
          getTournamentBracketTree(tournament),
        ]);

        const standingsReport = generateTournamentStandingsReport(tournament.id);

        if (isMounted) {
          setTeams(teamsRes.data);
          setMatches(matchesRes.data);
          setBracketTree(treeRes.tree);
          setStandings(standingsReport.standings);
          setTiebreakers(standingsReport.tiebreakerRulesApplied || []);
        }
      } catch (err) {
        console.error('Failed to load tournament printable data:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadTournamentData();
    return () => {
      isMounted = false;
    };
  }, [isOpen, tournament]);

  if (!isOpen || !tournament) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:static print:inset-auto">
      {/* Container */}
      <div
        className="w-full max-w-4xl bg-white text-zinc-900 rounded-lg shadow-2xl border border-zinc-300 overflow-hidden print:border-none print:shadow-none print:max-w-none print:w-full print:rounded-none flex flex-col max-h-[92vh] print:max-h-none font-sans"
        role="dialog"
        aria-modal="true"
      >
        {/* Screen Controls Header (strictly hidden during print) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3 border-b border-zinc-200 bg-zinc-100 print:hidden shrink-0">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-zinc-700" />
            <span className="font-mono text-xs font-bold text-zinc-900">
              Printable Tournament Documents
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-200 text-zinc-700 truncate max-w-[200px]">
              {tournament.title}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-medium text-xs shadow-xs cursor-pointer transition-colors"
              title="Print Current Document"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print Document</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded text-zinc-500 hover:text-zinc-800 hover:bg-zinc-200 transition-colors cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Document Type Selector Bar (strictly hidden during print) */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 border-b border-zinc-200 bg-zinc-50 overflow-x-auto print:hidden shrink-0 font-mono text-xs">
          {DOCUMENT_TYPES.map((doc) => {
            const Icon = doc.icon;
            const isActive = activeDoc === doc.type;
            return (
              <button
                key={doc.type}
                type="button"
                onClick={() => setActiveDoc(doc.type)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-[4px] font-semibold transition-colors cursor-pointer whitespace-nowrap text-xs ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white text-zinc-700 border border-zinc-200 hover:bg-zinc-100'
                }`}
                title={doc.description}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{doc.shortLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Scrollable Document Preview Area */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 bg-white print:p-0 print:overflow-visible">
          {isLoading ? (
            <div className="p-12 text-center text-xs text-zinc-500 font-mono">
              Loading official tournament records...
            </div>
          ) : (
            <PrintableTournamentContent
              tournament={tournament}
              activeDoc={activeDoc}
              teams={teams}
              matches={matches}
              bracketTree={bracketTree}
              standings={standings}
              tiebreakers={tiebreakers}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export const PrintableTournamentDocumentsView: React.FC<{
  initialTournamentId?: string;
  onBeforePrint?: () => void;
}> = ({ initialTournamentId, onBeforePrint }) => {
  const allTournaments = getLocalTournamentsStore();
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>(() => {
    if (initialTournamentId && allTournaments.some((t) => t.id === initialTournamentId)) {
      return initialTournamentId;
    }
    return allTournaments.length > 0 ? allTournaments[0].id : '';
  });
  const [activeDoc, setActiveDoc] = useState<PrintableDocumentType>('summary');

  const selectedTournament = useMemo(
    () => allTournaments.find((t) => t.id === selectedTournamentId) || null,
    [allTournaments, selectedTournamentId]
  );

  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [bracketTree, setBracketTree] = useState<TournamentBracketTree | null>(null);
  const [standings, setStandings] = useState<EnrichedStandingRow[]>([]);
  const [tiebreakers, setTiebreakers] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedTournament) return;

    let isMounted = true;
    const loadData = async () => {
      setIsLoading(true);
      try {
        const [teamsRes, matchesRes, treeRes] = await Promise.all([
          fetchTeamsForTournament(selectedTournament.id),
          fetchMatchesForTournament(selectedTournament.id),
          getTournamentBracketTree(selectedTournament),
        ]);

        const standingsReport = generateTournamentStandingsReport(selectedTournament.id);

        if (isMounted) {
          setTeams(teamsRes.data);
          setMatches(matchesRes.data);
          setBracketTree(treeRes.tree);
          setStandings(standingsReport.standings);
          setTiebreakers(standingsReport.tiebreakerRulesApplied || []);
        }
      } catch (err) {
        console.error('Failed to load printable tournament data:', err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadData();
    return () => {
      isMounted = false;
    };
  }, [selectedTournament]);

  const handlePrint = () => {
    if (onBeforePrint) {
      onBeforePrint();
    }
    setTimeout(() => {
      window.print();
    }, 50);
  };

  if (!selectedTournament) {
    return (
      <div className="p-8 text-center text-xs text-[var(--text-muted)] font-mono border border-[var(--border)] rounded-lg bg-[var(--surface)]">
        No tournaments are currently recorded in the system.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Controls Bar (Hidden during print) */}
      <div className="p-4 rounded-lg bg-[var(--surface)] border border-[var(--border)] shadow-xs print:hidden space-y-3 font-mono text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-[var(--primary-accent)]" />
            <span className="font-bold text-[var(--text-primary)]">
              Select Tournament:
            </span>
            <select
              value={selectedTournamentId}
              onChange={(e) => setSelectedTournamentId(e.target.value)}
              className="px-3 py-1.5 rounded border border-[var(--border)] bg-[var(--canvas)] text-[var(--text-primary)] font-semibold cursor-pointer max-w-sm truncate"
            >
              {allTournaments.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title} ({t.sport_type} - {t.format.replace('_', ' ')})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            className="px-4 py-1.5 rounded bg-[var(--primary-accent)] text-white font-semibold hover:opacity-90 transition-opacity cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
            title="Print Current Document"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Document</span>
          </button>
        </div>

        {/* Document Type Selector Tabs */}
        <div className="flex items-center gap-1.5 pt-3 border-t border-[var(--border)] overflow-x-auto">
          {DOCUMENT_TYPES.map((doc) => {
            const Icon = doc.icon;
            const isActive = activeDoc === doc.type;
            return (
              <button
                key={doc.type}
                type="button"
                onClick={() => setActiveDoc(doc.type)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-[4px] font-semibold transition-colors cursor-pointer whitespace-nowrap text-xs ${
                  isActive
                    ? 'bg-[var(--primary-accent)] text-white shadow-xs'
                    : 'bg-[var(--surface-elevated)] text-[var(--text-muted)] border border-[var(--border)] hover:text-[var(--text-primary)]'
                }`}
                title={doc.description}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{doc.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Screen Preview Container */}
      <div className="p-6 sm:p-10 rounded-lg bg-white text-zinc-900 border border-zinc-200 shadow-sm print:p-0 print:border-none print:shadow-none">
        {isLoading ? (
          <div className="p-12 text-center text-xs text-zinc-500 font-mono">
            Loading official tournament records...
          </div>
        ) : (
          <PrintableTournamentContent
            tournament={selectedTournament}
            activeDoc={activeDoc}
            teams={teams}
            matches={matches}
            bracketTree={bracketTree}
            standings={standings}
            tiebreakers={tiebreakers}
          />
        )}
      </div>
    </div>
  );
};
