import React from 'react';
import type { TournamentRow } from '../../lib/tournaments-service';
import {
  getLocalTeamsStore,
  getDisciplineCategory,
} from '../../lib/tournaments-service';
import {
  getLocalMatchesStore,
} from '../../lib/bracket-service';
import {
  getLocalMatchGamesStore,
  calculateTournamentStandings,
} from '../../lib/scorekeeping-service';
import { resolveVenueInfo } from '../../lib/scheduling-service';
import { resolveTournamentChampionAndRunnerUp } from '../../lib/public-portal-service';

export interface PrintableTournamentReportContentProps {
  scope: 'all' | string;
  tournaments: TournamentRow[];
  filterStartDate?: string;
  filterEndDate?: string;
}

export const PrintableTournamentReportContent: React.FC<PrintableTournamentReportContentProps> = ({
  scope,
  tournaments,
  filterStartDate,
  filterEndDate,
}) => {
  const allTeams = getLocalTeamsStore();
  const allMatches = getLocalMatchesStore();
  const allMatchGames = getLocalMatchGamesStore();

  const targetTournaments = scope === 'all'
    ? tournaments
    : tournaments.filter((t) => t.id === scope);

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

  return (
    <div className="printable-tournament-report font-sans text-xs text-zinc-950 bg-white space-y-8">
      {/* =================================================================== */}
      {/* MAIN REPORT HEADER (Magsaysay Branding) */}
      {/* =================================================================== */}
      <div className="text-center border-b-2 border-zinc-950 pb-4">
        <h1 className="text-2xl font-black uppercase text-zinc-950 tracking-tight font-sans">
          MAGSAYSAY
        </h1>
        <div className="text-xs font-semibold text-zinc-700 uppercase tracking-widest mt-0.5">
          Events & Tournament Management System
        </div>
        <div className="inline-block mt-2 px-3 py-0.5 border border-zinc-900 font-mono text-[11px] font-bold uppercase tracking-wider bg-zinc-100 text-zinc-950">
          Official Tournament Records & Reports Engine
        </div>
        <div className="text-[11px] font-mono text-zinc-600 mt-2 flex flex-wrap justify-center gap-x-4">
          <span>
            REPORTING SCOPE:{' '}
            <strong className="text-zinc-900">
              {scope === 'all'
                ? `ALL MUNICIPAL TOURNAMENTS (${targetTournaments.length} Tournaments)`
                : targetTournaments[0]?.title || 'Selected Tournament'}
            </strong>
          </span>
          {(filterStartDate || filterEndDate) && (
            <span>
              FILTERED DATES: {filterStartDate || 'Earliest'} to {filterEndDate || 'Latest'}
            </span>
          )}
          <span>GENERATED: {printDate} at {printTime}</span>
        </div>
      </div>

      {targetTournaments.length === 0 ? (
        <div className="border border-zinc-300 p-8 text-center text-zinc-500 font-mono italic">
          No tournament records match the selected reporting criteria.
        </div>
      ) : (
        targetTournaments.map((t, tIndex) => {
          const isEsports = getDisciplineCategory(t.sport_type) === 'esports';
          const venue = resolveVenueInfo(t.venue_id);
          const tourneyTeams = allTeams.filter((tm) => tm.tournament_id === t.id);
          const tourneyMatches = allMatches.filter((m) => m.tournament_id === t.id);
          const completedMatches = tourneyMatches.filter((m) => m.status === 'completed');
          const scheduledMatches = tourneyMatches.filter(
            (m) => m.status === 'scheduled' || m.status === 'ongoing'
          );
          const postponedMatches = tourneyMatches.filter(
            (m) => m.status === 'postponed' || m.status === 'cancelled'
          );

          // Authoritative honors resolution
          const awards = resolveTournamentChampionAndRunnerUp(t, allMatches, allTeams);

          // Authoritative standings calculation strictly via scorekeeping-service
          const rawStandings = calculateTournamentStandings(
            t,
            tourneyTeams,
            tourneyMatches,
            allMatchGames
          );
          const teamsMap = new Map(tourneyTeams.map((tm) => [tm.id, tm.name]));

          // Tournament duration calculation
          let durationLabel = 'Single Day / Unspecified';
          if (t.start_date) {
            const startD = new Date(t.start_date);
            const endD = t.end_date ? new Date(t.end_date) : t.completed_at ? new Date(t.completed_at) : null;
            if (endD && !isNaN(endD.getTime()) && !isNaN(startD.getTime())) {
              const diffDays = Math.max(1, Math.round((endD.getTime() - startD.getTime()) / (1000 * 3600 * 24)) + 1);
              durationLabel = `${diffDays} Day${diffDays > 1 ? 's' : ''} (${t.start_date} to ${t.end_date || t.start_date})`;
            } else {
              durationLabel = `Started ${t.start_date}`;
            }
          }

          return (
            <div
              key={t.id}
              className={`tournament-record-block border border-zinc-300 p-5 bg-white space-y-6 ${
                tIndex > 0 ? 'print:break-before-page mt-8' : ''
              }`}
            >
              {/* TOURNAMENT SUB-HEADER */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b-2 border-zinc-900 pb-3">
                <div>
                  <div className="text-[10px] font-mono uppercase font-bold text-zinc-500">
                    TOURNAMENT #{tIndex + 1}
                  </div>
                  <h2 className="text-lg font-bold text-zinc-950 font-sans tracking-tight">
                    {t.title}
                  </h2>
                </div>
                <div className="sm:text-right font-mono text-[11px]">
                  <span className="font-bold uppercase text-zinc-900">{t.sport_type}</span> •{' '}
                  <span className="text-zinc-600">{isEsports ? 'Esports' : 'Traditional Sport'}</span>
                </div>
              </div>

              {/* ============================================================= */}
              {/* SECTION 1: TOURNAMENT INFORMATION */}
              {/* ============================================================= */}
              <div className="print-section-info space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider font-mono text-zinc-900 flex items-center gap-1.5 border-b border-zinc-200 pb-1">
                  <span>1.</span>
                  <span>TOURNAMENT INFORMATION</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border border-zinc-200 p-3 bg-zinc-50/70 font-mono text-[11px]">
                  <div>
                    <span className="text-zinc-500 block text-[10px]">FORMAT</span>
                    <strong className="text-zinc-900 uppercase">
                      {t.format.replace('_', ' ')}
                    </strong>
                    {t.qualification_slots > 0 && (
                      <span className="text-zinc-600 block text-[10px]">
                        Top-{t.qualification_slots} Advancement
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[10px]">VENUE</span>
                    <strong className="text-zinc-900 block truncate" title={venue.address}>
                      {venue.name}
                    </strong>
                    <span className="text-zinc-600 block text-[10px] truncate">{venue.address}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[10px]">SCHEDULE DATES</span>
                    <strong className="text-zinc-900 block">
                      {t.start_date}
                      {t.end_date ? ` to ${t.end_date}` : ''}
                    </strong>
                    <span className="text-zinc-600 block text-[10px]">{durationLabel}</span>
                  </div>
                  <div>
                    <span className="text-zinc-500 block text-[10px]">TOURNAMENT STATUS</span>
                    <strong className={`uppercase ${
                      t.status === 'completed' ? 'text-zinc-900' :
                      t.status === 'ongoing' ? 'text-blue-700' :
                      t.status === 'upcoming' ? 'text-emerald-700' : 'text-amber-700'
                    }`}>
                      {t.status}
                    </strong>
                    <span className="text-zinc-600 block text-[10px] uppercase">
                      {t.publication_status}
                    </span>
                  </div>
                </div>
              </div>

              {/* ============================================================= */}
              {/* SECTION 2: PARTICIPANTS */}
              {/* ============================================================= */}
              <div className="print-section-participants space-y-2">
                <div className="flex justify-between items-center border-b border-zinc-200 pb-1">
                  <div className="text-xs font-bold uppercase tracking-wider font-mono text-zinc-900 flex items-center gap-1.5">
                    <span>2.</span>
                    <span>PARTICIPANTS ({tourneyTeams.length} Registered)</span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500">
                    Official Roster on File
                  </span>
                </div>

                <div className="border border-zinc-200 overflow-hidden">
                  <table className="w-full text-left font-mono text-xs border-collapse">
                    <thead className="bg-zinc-100 text-zinc-700 uppercase text-[10px] tracking-wider border-b border-zinc-300">
                      <tr>
                        <th className="py-1.5 px-3 text-center w-10">#</th>
                        <th className="py-1.5 px-3">Team / Competitor Name</th>
                        <th className="py-1.5 px-3">Organization / Affiliation</th>
                        <th className="py-1.5 px-3 text-center">Registration Date</th>
                        <th className="py-1.5 px-3 text-center w-24">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {tourneyTeams.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-4 text-center text-zinc-500 italic">
                            No participating teams or competitors are registered for this tournament.
                          </td>
                        </tr>
                      ) : (
                        tourneyTeams.map((team, idx) => (
                          <tr key={team.id} className="hover:bg-zinc-50/50">
                            <td className="py-1.5 px-3 text-center font-bold text-zinc-600">{idx + 1}</td>
                            <td className="py-1.5 px-3 font-semibold text-zinc-950 font-sans">
                              {team.name}
                            </td>
                            <td className="py-1.5 px-3 text-zinc-700">
                              {team.organization || 'Representative on file'}
                            </td>
                            <td className="py-1.5 px-3 text-center text-zinc-600">
                              {new Date(team.created_at).toLocaleDateString()}
                            </td>
                            <td className="py-1.5 px-3 text-center">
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
              </div>

              {/* ============================================================= */}
              {/* SECTION 3: TOURNAMENT RESULTS (Finalized only) */}
              {/* ============================================================= */}
              <div className="print-section-results space-y-2">
                <div className="flex justify-between items-center border-b border-zinc-200 pb-1">
                  <div className="text-xs font-bold uppercase tracking-wider font-mono text-zinc-900 flex items-center gap-1.5">
                    <span>3.</span>
                    <span>TOURNAMENT RESULTS ({completedMatches.length} Concluded Matches)</span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500">
                    Officially Validated Final Scores Only
                  </span>
                </div>

                <div className="border border-zinc-200 overflow-hidden">
                  <table className="w-full text-left font-mono text-xs border-collapse">
                    <thead className="bg-zinc-100 text-zinc-700 uppercase text-[10px] tracking-wider border-b border-zinc-300">
                      <tr>
                        <th className="py-1.5 px-2.5 text-center w-16">Match #</th>
                        <th className="py-1.5 px-2.5 w-20">Round</th>
                        <th className="py-1.5 px-3">Participating Contenders</th>
                        <th className="py-1.5 px-3 text-center w-24">Final Score</th>
                        <th className="py-1.5 px-3">Official Winner</th>
                        <th className="py-1.5 px-2.5 text-center">Match Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {completedMatches.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-4 text-center text-zinc-500 italic">
                            No match results have been officially finalized for this tournament yet.
                          </td>
                        </tr>
                      ) : (
                        completedMatches.map((m) => {
                          const tA = tourneyTeams.find((tm) => tm.id === m.team_a_id);
                          const tB = tourneyTeams.find((tm) => tm.id === m.team_b_id);
                          const winner = tourneyTeams.find((tm) => tm.id === m.winner_team_id);
                          const scoreDisplay = `${m.team_a_wins || 0} - ${m.team_b_wins || 0}`;
                          const matchDate = m.completed_at
                            ? new Date(m.completed_at).toLocaleDateString()
                            : m.scheduled_time
                            ? new Date(m.scheduled_time).toLocaleDateString()
                            : 'Finalized';

                          return (
                            <tr key={m.id} className="hover:bg-zinc-50/50">
                              <td className="py-1.5 px-2.5 text-center font-bold text-zinc-800">
                                {m.bracket_node_id || `M-${m.match_number}`}
                              </td>
                              <td className="py-1.5 px-2.5 text-zinc-700">
                                Round {m.round_number || 1}
                              </td>
                              <td className="py-1.5 px-3 font-semibold text-zinc-950 font-sans">
                                {tA ? tA.name : 'Team A'}{' '}
                                <span className="text-zinc-400 font-normal font-mono text-[11px]">vs</span>{' '}
                                {tB ? tB.name : 'Team B'}
                              </td>
                              <td className="py-1.5 px-3 text-center font-bold text-zinc-950 text-sm">
                                {scoreDisplay}
                              </td>
                              <td className="py-1.5 px-3 font-bold text-emerald-800 font-sans">
                                {winner ? `🏆 ${winner.name}` : m.is_draw ? '🤝 Draw' : 'Concluded'}
                              </td>
                              <td className="py-1.5 px-2.5 text-center text-zinc-600">
                                {matchDate}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ============================================================= */}
              {/* SECTION 4: CHAMPIONSHIP RESULTS */}
              {/* ============================================================= */}
              <div className="print-section-championship space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider font-mono text-zinc-900 flex items-center gap-1.5 border-b border-zinc-200 pb-1">
                  <span>4.</span>
                  <span>CHAMPIONSHIP RESULTS</span>
                </div>

                {t.status === 'completed' && awards.champion_name ? (
                  <div className="border border-zinc-300 bg-zinc-50/80 p-3.5 space-y-2 font-mono text-[11px]">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-zinc-200 pb-2">
                      <div className="text-base font-bold text-zinc-950 font-sans flex items-center gap-1.5">
                        <span>🏆 Official Champion:</span>
                        <span>{awards.champion_name}</span>
                      </div>
                      {awards.runner_up_name && (
                        <div className="text-xs font-semibold text-zinc-700 font-sans">
                          🥈 Runner-Up: {awards.runner_up_name}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap justify-between text-[11px] text-zinc-700 pt-1">
                      <span>
                        Tournament Completion Date:{' '}
                        <strong>
                          {t.completed_at
                            ? new Date(t.completed_at).toLocaleDateString()
                            : t.end_date || 'Concluded'}
                        </strong>
                      </span>
                      <span>
                        Final Placement Status: <strong>Official Concluded Municipal Record</strong>
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="border border-zinc-200 p-3 bg-zinc-50 text-[11px] font-mono text-zinc-600 italic">
                    Championship results are not yet determined. Tournament is currently in progress / incomplete.
                  </div>
                )}
              </div>

              {/* ============================================================= */}
              {/* SECTION 5: FINAL STANDINGS */}
              {/* ============================================================= */}
              <div className="print-section-standings space-y-2">
                <div className="flex justify-between items-center border-b border-zinc-200 pb-1">
                  <div className="text-xs font-bold uppercase tracking-wider font-mono text-zinc-900 flex items-center gap-1.5">
                    <span>5.</span>
                    <span>FINAL STANDINGS</span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-500">
                    Authoritative Points Table & Ranks
                  </span>
                </div>

                <div className="border border-zinc-200 overflow-hidden">
                  <table className="w-full text-left font-mono text-xs border-collapse">
                    <thead className="bg-zinc-100 text-zinc-700 uppercase text-[10px] tracking-wider border-b border-zinc-300">
                      <tr>
                        <th className="py-1.5 px-3 text-center w-12">Rank</th>
                        <th className="py-1.5 px-3">Team Name</th>
                        <th className="py-1.5 px-2 text-center">P</th>
                        <th className="py-1.5 px-2 text-center">W</th>
                        <th className="py-1.5 px-2 text-center">D</th>
                        <th className="py-1.5 px-2 text-center">L</th>
                        <th className="py-1.5 px-2 text-center">PF</th>
                        <th className="py-1.5 px-2 text-center">PA</th>
                        <th className="py-1.5 px-2 text-center">Diff</th>
                        <th className="py-1.5 px-3 text-center font-bold text-zinc-950">PTS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200">
                      {rawStandings.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-4 text-center text-zinc-500 italic">
                            Official final standings have not yet been determined or calculated for this tournament.
                          </td>
                        </tr>
                      ) : (
                        rawStandings.map((s, idx) => {
                          const teamName = teamsMap.get(s.team_id) || 'Team';
                          return (
                            <tr key={s.id || s.team_id} className="hover:bg-zinc-50/50">
                              <td className="py-1.5 px-3 text-center font-bold">
                                {s.rank === 1 ? '🥇 1' : s.rank === 2 ? '🥈 2' : s.rank === 3 ? '🥉 3' : s.rank || idx + 1}
                              </td>
                              <td className="py-1.5 px-3 font-semibold text-zinc-950 font-sans">
                                {teamName}
                              </td>
                              <td className="py-1.5 px-2 text-center text-zinc-700">{s.matches_played}</td>
                              <td className="py-1.5 px-2 text-center text-emerald-800 font-bold">{s.wins}</td>
                              <td className="py-1.5 px-2 text-center text-zinc-600">{s.draws || 0}</td>
                              <td className="py-1.5 px-2 text-center text-red-700">{s.losses}</td>
                              <td className="py-1.5 px-2 text-center text-zinc-600">{s.points_for}</td>
                              <td className="py-1.5 px-2 text-center text-zinc-600">{s.points_against}</td>
                              <td className="py-1.5 px-2 text-center font-bold">
                                {s.point_differential > 0 ? `+${s.point_differential}` : s.point_differential}
                              </td>
                              <td className="py-1.5 px-3 text-center font-black text-sm text-zinc-950">
                                {s.points}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="text-[10px] font-mono text-zinc-500 pt-0.5">
                  Tiebreaking Criteria: Head-to-Head Result → Point Differential → Total Points Scored → Lower Points Allowed.
                </div>
              </div>

              {/* ============================================================= */}
              {/* SECTION 6: TOURNAMENT STATISTICS */}
              {/* ============================================================= */}
              <div className="print-section-stats space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider font-mono text-zinc-900 flex items-center gap-1.5 border-b border-zinc-200 pb-1">
                  <span>6.</span>
                  <span>TOURNAMENT STATISTICS</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 border border-zinc-200 p-3 bg-zinc-50/70 font-mono text-[11px] text-center">
                  <div className="p-1.5 bg-white border border-zinc-200 rounded-xs">
                    <span className="text-zinc-500 block text-[10px]">TOTAL PARTICIPANTS</span>
                    <strong className="text-sm font-bold text-zinc-950">{tourneyTeams.length} Teams</strong>
                  </div>
                  <div className="p-1.5 bg-white border border-zinc-200 rounded-xs">
                    <span className="text-zinc-500 block text-[10px]">TOTAL MATCHES</span>
                    <strong className="text-sm font-bold text-zinc-950">{tourneyMatches.length} Fixtures</strong>
                  </div>
                  <div className="p-1.5 bg-white border border-zinc-200 rounded-xs">
                    <span className="text-zinc-500 block text-[10px]">COMPLETED</span>
                    <strong className="text-sm font-bold text-emerald-800">{completedMatches.length}</strong>
                  </div>
                  <div className="p-1.5 bg-white border border-zinc-200 rounded-xs">
                    <span className="text-zinc-500 block text-[10px]">SCHEDULED</span>
                    <strong className="text-sm font-bold text-blue-800">{scheduledMatches.length}</strong>
                  </div>
                  <div className="p-1.5 bg-white border border-zinc-200 rounded-xs">
                    <span className="text-zinc-500 block text-[10px]">POSTPONED</span>
                    <strong className="text-sm font-bold text-amber-800">{postponedMatches.length}</strong>
                  </div>
                </div>
              </div>
            </div>
          );
        })
      )}

      {/* =================================================================== */}
      {/* REPORT SIGN-OFFS & CERTIFICATION (Bottom of Printout) */}
      {/* =================================================================== */}
      <div className="print-signatures-block pt-6 border-t-2 border-zinc-950 space-y-6 print:pt-4 print:space-y-4">
        <div className="grid grid-cols-2 gap-8 text-[11px] font-mono">
          <div>
            <div className="text-[10px] uppercase font-bold text-zinc-500">Prepared By:</div>
            <div className="mt-8 border-b border-zinc-400 w-48 print:mt-6"></div>
            <div className="text-zinc-900 font-semibold mt-1">Tournament Coordinator / Admin</div>
            <div className="text-[10px] text-zinc-500">Events & Tournament Operations</div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-zinc-500">Certified Official:</div>
            <div className="mt-8 border-b border-zinc-400 w-48 print:mt-6"></div>
            <div className="text-zinc-900 font-semibold mt-1">Head Tournament Official / Ref</div>
            <div className="text-[10px] text-zinc-500">Magsaysay Sports & Tournament Administration</div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-center text-[10px] font-mono text-zinc-500 border-t border-zinc-200 pt-3">
          <span>Official Magsaysay Reports & Analytics Export Engine</span>
          <span>
            Document Generated: {printDate} at {printTime}
          </span>
        </div>
      </div>
    </div>
  );
};
