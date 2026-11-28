import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import type { MatchScheduleItem } from '../../lib/scheduling-service';

interface PrintableMatchSheetProps {
  isOpen: boolean;
  match?: MatchScheduleItem | null;
  onClose: () => void;
}

export const PrintableMatchSheet: React.FC<PrintableMatchSheetProps> = ({
  isOpen,
  match,
  onClose,
}) => {
  if (!isOpen || !match) return null;

  const handlePrint = () => {
    window.print();
  };

  // Automatically invoke browser print dialog shortly after preview opens
  useEffect(() => {
    if (isOpen && match) {
      const timer = setTimeout(() => {
        try {
          window.print();
        } catch {
          // Ignore if browser print is blocked in headless/sandboxed mode
        }
      }, 350);
      return () => clearTimeout(timer);
    }
  }, [isOpen, match]);

  // Support closing via Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, onClose]);

  const formattedDate = match.scheduled_time
    ? new Date(match.scheduled_time).toLocaleDateString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'Date Unassigned';

  const formattedStartTime = match.scheduled_time
    ? new Date(match.scheduled_time).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Time Unassigned';

  const formattedEndTime = match.scheduled_end_time
    ? new Date(match.scheduled_end_time).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'TBD';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/75 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white print:static print:inset-auto">
      {/* Container */}
      <div
        className="w-full max-w-4xl bg-white text-zinc-900 rounded-lg shadow-2xl border border-zinc-300 overflow-hidden print:border-none print:shadow-none print:max-w-none print:w-full print:rounded-none flex flex-col max-h-[92vh] print:max-h-none font-sans"
        role="dialog"
        aria-modal="true"
        aria-label="Official Match Sheet and Scorecard"
      >
        {/* Screen Controls Header (strictly hidden during printing) */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-zinc-200 bg-zinc-100 print:hidden shrink-0">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-zinc-700" />
            <span className="font-mono text-xs font-bold text-zinc-800">
              Print Preview • Official Tournament Match Sheet
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs cursor-pointer transition-colors"
              title="Print Match Sheet or Save as PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-zinc-200 hover:bg-zinc-300 text-zinc-950 font-bold text-xs shadow-xs cursor-pointer transition-colors border border-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
              title="Close Preview (Esc)"
              aria-label="Close"
            >
              <X className="w-4 h-4 text-zinc-950 font-bold" />
              <span>Close (X)</span>
            </button>
          </div>
        </div>

        {/* Printable Document Body */}
        <div id="printable-match-sheet" className="p-8 sm:p-10 font-sans text-xs bg-white text-zinc-900 space-y-6 print:p-6 print:space-y-4 overflow-y-auto">
          {/* Header */}
          <div className="text-center border-b-2 border-zinc-900 pb-4">
            <h1 className="text-lg font-black tracking-tight text-zinc-950 uppercase mt-0.5">
              Magsaysay Events & Tournaments
            </h1>
            <div className="text-xs font-semibold text-zinc-700 uppercase tracking-wide">
              Events & Tournament Management System
            </div>
            <div className="inline-block mt-2 px-3 py-0.5 border border-zinc-800 font-mono text-[11px] font-bold uppercase tracking-wider bg-zinc-100">
              Official Match Sheet & Scorecard
            </div>
          </div>

          {/* Tournament & Fixture Metadata Grid */}
          <div className="grid grid-cols-2 gap-4 border border-zinc-300 p-3 bg-zinc-50/50 text-xs">
            <div className="space-y-1 font-mono">
              <div>
                <span className="text-zinc-500">TOURNAMENT: </span>
                <span className="font-bold text-zinc-900">{match.tournament_title}</span>
              </div>
              <div>
                <span className="text-zinc-500">DISCIPLINE: </span>
                <span className="font-semibold text-zinc-900">{match.sport_type}</span>
                <span className="text-zinc-500 uppercase text-[10px]"> ({match.discipline_category})</span>
              </div>
              <div>
                <span className="text-zinc-500">SERIES FORMAT: </span>
                <span className="font-bold uppercase text-blue-700">
                  {match.series_format.replace('best_of_', 'Best of ')}
                </span>
              </div>
            </div>

            <div className="space-y-1 font-mono text-right sm:text-left">
              <div>
                <span className="text-zinc-500">MATCH ID: </span>
                <span className="font-bold text-zinc-900">{match.bracket_node_id || `M#${match.match_number}`}</span>
                <span className="text-zinc-500 text-[10px]"> (Round {match.round_number})</span>
              </div>
              <div>
                <span className="text-zinc-500">DATE: </span>
                <span className="font-semibold text-zinc-900">{formattedDate}</span>
              </div>
              <div>
                <span className="text-zinc-500">SCHEDULE: </span>
                <span className="font-semibold text-zinc-900">
                  {formattedStartTime} – {formattedEndTime} ({match.estimated_duration_minutes || 120} min)
                </span>
              </div>
            </div>
          </div>

          {/* Host Venue Information */}
          <div className="border border-zinc-300 p-2.5 bg-zinc-50 font-mono text-xs flex items-center justify-between">
            <div>
              <span className="text-zinc-500">OFFICIAL VENUE: </span>
              <span className="font-bold text-zinc-900">{match.venue_name}</span>
            </div>
            <div className="text-zinc-600 text-[11px]">
              {match.venue_address}
            </div>
          </div>

          {/* Competing Teams Banner */}
          <div className="border-2 border-zinc-900 overflow-hidden">
            <div className="grid grid-cols-2 text-center divide-x-2 divide-zinc-900 bg-zinc-100 py-2 font-mono font-bold text-sm">
              <div className="px-4">
                <span className="text-[10px] text-zinc-500 uppercase block font-sans">TEAM A</span>
                <span className="text-blue-800 text-base">{match.team_a_name}</span>
              </div>
              <div className="px-4">
                <span className="text-[10px] text-zinc-500 uppercase block font-sans">TEAM B</span>
                <span className="text-purple-800 text-base">{match.team_b_name}</span>
              </div>
            </div>

            {/* Scorecard Table for Manual/Table Verification */}
            <table className="w-full border-t-2 border-zinc-900 text-center font-mono text-xs">
              <thead>
                <tr className="bg-zinc-200/80 border-b border-zinc-400 text-[11px]">
                  <th className="py-2 px-3 text-left w-1/3">COMPETITOR</th>
                  <th className="py-2 px-2 border-l border-zinc-400">SET / GAME 1</th>
                  <th className="py-2 px-2 border-l border-zinc-400">SET / GAME 2</th>
                  <th className="py-2 px-2 border-l border-zinc-400">SET / GAME 3</th>
                  <th className="py-2 px-2 border-l border-zinc-400">SET / GAME 4</th>
                  <th className="py-2 px-2 border-l border-zinc-400">SET / GAME 5</th>
                  <th className="py-2 px-3 border-l-2 border-zinc-900 font-bold bg-zinc-300/80">TOTAL WINS</th>
                </tr>
              </thead>
              <tbody className="divide-y border-zinc-400">
                <tr className="h-10">
                  <td className="py-2 px-3 text-left font-bold text-zinc-900">{match.team_a_name}</td>
                  <td className="border-l border-zinc-300"></td>
                  <td className="border-l border-zinc-300"></td>
                  <td className="border-l border-zinc-300"></td>
                  <td className="border-l border-zinc-300"></td>
                  <td className="border-l border-zinc-300"></td>
                  <td className="border-l-2 border-zinc-900 bg-zinc-50 font-bold"></td>
                </tr>
                <tr className="h-10">
                  <td className="py-2 px-3 text-left font-bold text-zinc-900">{match.team_b_name}</td>
                  <td className="border-l border-zinc-300"></td>
                  <td className="border-l border-zinc-300"></td>
                  <td className="border-l border-zinc-300"></td>
                  <td className="border-l border-zinc-300"></td>
                  <td className="border-l border-zinc-300"></td>
                  <td className="border-l-2 border-zinc-900 bg-zinc-50 font-bold"></td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Official Notes & Rules */}
          <div className="border border-zinc-300 p-3 space-y-1 text-[11px] leading-relaxed text-zinc-700">
            <span className="font-mono font-bold text-zinc-900 uppercase">Match Regulations & Verification:</span>
            <p>
              1. Both teams must submit roster lineups 15 minutes prior to scheduled start time.
            </p>
            <p>
              2. Any protests or contestations must be submitted in writing to the Chief Referee within 30 minutes of match conclusion.
            </p>
            <p>
              3. Upon conclusion, all official table scores must be certified by the Chief Referee, Scorer, and Team Captains below.
            </p>
          </div>

          {/* Official Certifications & Signatures Block */}
          <div className="pt-6 border-t-2 border-zinc-900">
            <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-500 mb-6 text-center">
              Official Certification & Signatures
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 text-center font-mono text-[11px]">
              <div>
                <div className="border-b border-zinc-900 pb-1 h-8"></div>
                <span className="block font-bold text-zinc-900 mt-1">Chief Referee</span>
                <span className="text-[9px] text-zinc-500">Signature over printed name</span>
              </div>

              <div>
                <div className="border-b border-zinc-900 pb-1 h-8"></div>
                <span className="block font-bold text-zinc-900 mt-1">Table Scorer</span>
                <span className="text-[9px] text-zinc-500">Signature over printed name</span>
              </div>

              <div>
                <div className="border-b border-zinc-900 pb-1 h-8"></div>
                <span className="block font-bold text-zinc-900 mt-1">Team A Captain</span>
                <span className="text-[9px] text-zinc-500">Signature / Verification</span>
              </div>

              <div>
                <div className="border-b border-zinc-900 pb-1 h-8"></div>
                <span className="block font-bold text-zinc-900 mt-1">Team B Captain</span>
                <span className="text-[9px] text-zinc-500">Signature / Verification</span>
              </div>
            </div>
          </div>

          {/* Footer Identification */}
          <div className="flex items-center justify-between pt-4 border-t border-zinc-200 text-[9px] font-mono text-zinc-500">
            <span>Magsaysay Sports & Esports Tournament Operations</span>
            <span>
              Document ID: MS-{match.id.substring(0, 8)} • Stage 07 Certified
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
