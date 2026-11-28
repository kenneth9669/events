import React from 'react';
import { AlertTriangle, UserCheck, Edit3, X } from 'lucide-react';

interface DuplicateTeamAlertModalProps {
  isOpen: boolean;
  proposedTeamName: string;
  existingTeamName: string;
  onProceedAnyway: () => void;
  onRename: () => void;
  onCancel: () => void;
}

/**
 * Strict Duplicate Team Detection Alert Modal
 *
 * Authoritative Rule:
 * When an admin enters or edits a team name, check for duplicates (trimmed, case-insensitive)
 * within the target tournament scope.
 * If a duplicate exists, warn with an explicit alert modal ("A team named 'X' already exists in this tournament").
 * NEVER automatically merge teams.
 * The administrator retains final authority to:
 * 1. Proceed anyway (keep duplicate name as a distinct entry)
 * 2. Rename team (return focus to name input)
 * 3. Cancel creation/edit
 */
export const DuplicateTeamAlertModal: React.FC<DuplicateTeamAlertModalProps> = ({
  isOpen,
  proposedTeamName,
  existingTeamName,
  onProceedAnyway,
  onRename,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        className="w-full max-w-md bg-white dark:bg-zinc-900 border-2 border-amber-500 rounded shadow-2xl overflow-hidden"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="duplicate-alert-title"
        aria-describedby="duplicate-alert-desc"
      >
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <h3 id="duplicate-alert-title" className="text-sm font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 font-sans">
              Duplicate Team Detected
            </h3>
          </div>
          <button
            onClick={onCancel}
            className="text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 p-1 rounded"
            title="Close warning"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p id="duplicate-alert-desc" className="text-sm text-zinc-900 dark:text-zinc-100 leading-relaxed">
            A team named <strong className="font-semibold text-amber-600 dark:text-amber-400 font-mono">"{existingTeamName}"</strong> already exists in this tournament.
          </p>

          <div className="p-3 bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200 dark:border-zinc-700 rounded text-xs space-y-1.5 font-mono">
            <div className="text-zinc-500 dark:text-zinc-400">Proposed Name: <span className="text-zinc-900 dark:text-zinc-100 font-semibold">{proposedTeamName}</span></div>
            <div className="text-zinc-500 dark:text-zinc-400">Existing Match: <span className="text-amber-600 dark:text-amber-400 font-semibold">{existingTeamName}</span></div>
          </div>

          <div className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed bg-zinc-50 dark:bg-zinc-800/60 p-3 rounded border border-zinc-200 dark:border-zinc-700">
            <strong className="text-zinc-900 dark:text-zinc-100 block mb-1">Magsaysay Tournament Policy:</strong>
            System policy strictly forbids automated team merges. You may rename the team, cancel, or proceed to register this as an independent entry.
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-2 border border-zinc-300 dark:border-zinc-700 rounded text-xs font-semibold text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-center cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onRename}
              className="px-3 py-2 border border-blue-500 text-blue-600 dark:text-blue-400 rounded text-xs font-semibold hover:bg-blue-500/10 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Rename Team
            </button>
            <button
              type="button"
              onClick={onProceedAnyway}
              className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <UserCheck className="w-3.5 h-3.5" />
              Proceed Anyway
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
